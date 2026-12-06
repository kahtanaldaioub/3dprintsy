import assert from "node:assert/strict";
import test from "node:test";
import { validateGeometry } from "../src/routes/models.js";

const validObj = Buffer.from(
  "v 0 0 0\nv 1 0 0\nv 0 1 0\nf 1 2 3\n",
  "utf8"
);

test("accepts a bounded OBJ mesh and rejects invalid or oversized face records", () => {
  assert.equal(validateGeometry(validObj, "obj"), true);
  assert.equal(validateGeometry(Buffer.from([0xff, 0xfe]), "obj"), false);
  assert.equal(validateGeometry(Buffer.from(`v 0 0 0\n${"x".repeat(65_537)}`), "obj"), false);

  const excessiveFace = `v 0 0 0\nv 1 0 0\nv 0 1 0\nf ${Array(500_004).fill("1").join(" ")}\n`;
  assert.equal(validateGeometry(Buffer.from(excessiveFace), "obj"), false);
});

test("checks binary and text STL triangle limits before storage", () => {
  const binaryStl = Buffer.alloc(134);
  binaryStl.writeUInt32LE(1, 80);
  assert.equal(validateGeometry(binaryStl, "stl"), true);
  assert.equal(validateGeometry(Buffer.from("solid broken\nendsolid broken"), "stl"), false);

  const tooManyTriangles = Buffer.alloc(84 + 50 * 500_001);
  tooManyTriangles.writeUInt32LE(500_001, 80);
  assert.equal(validateGeometry(tooManyTriangles, "stl"), false);
});
