from __future__ import annotations

import unittest
from unittest.mock import patch

import trimesh

from app.analyzer import MAX_FILE_BYTES, MAX_TRIANGLES, AnalysisSettings, analyze_mesh


def tetrahedron_obj() -> bytes:
    return b"""\
v 0 0 0
v 20 0 0
v 0 20 0
v 0 0 20
f 1 3 2
f 1 2 4
f 1 4 3
f 2 3 4
"""


def open_triangle_obj() -> bytes:
    return b"""\
v 0 0 0
v 20 0 0
v 0 20 0
f 1 2 3
"""


class AnalyzeMeshTests(unittest.TestCase):
    def test_checks_valid_obj_geometry_and_returns_measurements(self) -> None:
        report = analyze_mesh(tetrahedron_obj(), "tetrahedron.obj")

        self.assertEqual(report["status"], "review")
        self.assertEqual(report["dimensions_mm"], [20.0, 20.0, 20.0])
        self.assertEqual(report["triangle_count"], 4)
        self.assertTrue(report["is_watertight"])
        self.assertEqual(report["component_count"], 1)
        self.assertGreater(report["volume_mm3"], 0)
        self.assertEqual(report["build_volume_mm"], [220.0, 220.0, 250.0])
        self.assertIn(
            "overhangs",
            {issue["code"] for issue in report["issues"]},
        )
        self.assertTrue(any("units" in limitation.lower() for limitation in report["limitations"]))

    def test_loads_stl_with_duplicated_triangle_vertices(self) -> None:
        box = trimesh.creation.box(extents=(20, 30, 40))
        stl_contents = bytes(box.export(file_type="stl"))

        report = analyze_mesh(stl_contents, "box.stl")

        self.assertTrue(report["is_watertight"])
        self.assertEqual(report["dimensions_mm"], [20.0, 30.0, 40.0])
        self.assertEqual(report["triangle_count"], 12)

    def test_flags_open_mesh_as_a_failure(self) -> None:
        report = analyze_mesh(open_triangle_obj(), "open.obj")

        self.assertEqual(report["status"], "fail")
        self.assertFalse(report["is_watertight"])
        self.assertIn(
            "non_watertight",
            {issue["code"] for issue in report["issues"]},
        )

    def test_flags_models_outside_the_configured_build_volume(self) -> None:
        report = analyze_mesh(
            tetrahedron_obj(),
            "part.obj",
            AnalysisSettings(build_volume_mm=(10, 10, 10)),
        )

        self.assertEqual(report["status"], "fail")
        self.assertIn(
            "exceeds_build_volume",
            {issue["code"] for issue in report["issues"]},
        )

    def test_rejects_empty_unsupported_and_oversized_files(self) -> None:
        with self.assertRaisesRegex(ValueError, "empty"):
            analyze_mesh(b"", "empty.obj")
        with self.assertRaisesRegex(ValueError, "STL or OBJ"):
            analyze_mesh(tetrahedron_obj(), "model.gcode")
        with self.assertRaisesRegex(ValueError, "25 MB"):
            analyze_mesh(b"x" * (MAX_FILE_BYTES + 1), "large.obj")

    def test_rejects_malformed_meshes(self) -> None:
        with self.assertRaisesRegex(ValueError, "triangle mesh|parsed|geometry"):
            analyze_mesh(b"this is not a mesh", "broken.obj")

    def test_preflights_obj_triangle_limits_before_loading(self) -> None:
        contents = (
            "v 0 0 0\nv 1 0 0\nv 0 1 0\n"
            + "f 1 2 3\n" * (MAX_TRIANGLES + 1)
        ).encode()

        with patch("app.analyzer._load_mesh") as load_mesh:
            with self.assertRaisesRegex(ValueError, "500,000 triangles"):
                analyze_mesh(contents, "excessive.obj")
        load_mesh.assert_not_called()

    def test_preflights_binary_stl_triangle_limits_before_loading(self) -> None:
        triangle_count = MAX_TRIANGLES + 1
        contents = bytearray(84 + triangle_count * 50)
        contents[80:84] = triangle_count.to_bytes(4, byteorder="little")

        with patch("app.analyzer._load_mesh") as load_mesh:
            with self.assertRaisesRegex(ValueError, "500,000 triangles"):
                analyze_mesh(bytes(contents), "excessive.stl")
        load_mesh.assert_not_called()

    def test_rejects_non_finite_obj_coordinates_during_preflight(self) -> None:
        contents = b"v nan 0 0\nv 1 0 0\nv 0 1 0\nf 1 2 3\n"
        with self.assertRaisesRegex(ValueError, "invalid vertex coordinates"):
            analyze_mesh(contents, "non-finite.obj")


if __name__ == "__main__":
    unittest.main()
