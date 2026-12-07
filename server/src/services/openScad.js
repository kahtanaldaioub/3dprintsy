import { spawn } from "node:child_process";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { CadGeometryError, validateCadGeometry } from "./cadGeometry.js";

export class OpenScadError extends Error {
  constructor(status, code, message) {
    super(message);
    this.name = "OpenScadError";
    this.status = status;
    this.code = code;
  }
}

function finiteNumber(value) {
  return typeof value === "number" && Number.isFinite(value);
}

function scadNumber(value) {
  if (!finiteNumber(value)) {
    throw new OpenScadError(422, "invalid_plan", "The model plan contains invalid geometry values.");
  }
  return Number(value.toFixed(3)).toString();
}

function renderCadNode(node) {
  if (node.type === "cube") {
    return `cube([${node.size.map(scadNumber).join(", ")}], center=${node.center});`;
  }
  if (node.type === "cylinder") {
    return `cylinder(h=${scadNumber(node.height)}, r=${scadNumber(node.radius)}, center=${node.center}, $fn=${node.facets});`;
  }
  if (node.type === "sphere") {
    return `sphere(r=${scadNumber(node.radius)}, $fn=${node.facets});`;
  }
  if (node.type === "translate" || node.type === "rotate") {
    const values = node.type === "translate" ? node.offset : node.angles;
    return `${node.type}([${values.map(scadNumber).join(", ")}]) {\n${renderCadNode(node.child)}\n}`;
  }
  if (["union", "difference", "intersection", "hull"].includes(node.type)) {
    return `${node.type}() {\n${node.children.map(renderCadNode).join("\n")}\n}`;
  }
  throw new OpenScadError(422, "invalid_plan", "The model contains an unsupported CAD operation.");
}

export function buildCadScad(plan) {
  try {
    const geometry = validateCadGeometry(plan?.geometry, plan?.dimensionsMm);
    return `$fn = 24;\n${renderCadNode(geometry)}\n`;
  } catch (error) {
    if (!(error instanceof CadGeometryError)) throw error;
    throw new OpenScadError(422, "invalid_plan", error.message);
  }
}

function spawnOpenScad(executable, args, { spawnImpl, timeoutMs }) {
  return new Promise((resolve, reject) => {
    let child;
    try {
      child = spawnImpl(executable, args, { windowsHide: true, stdio: ["ignore", "ignore", "pipe"] });
    } catch {
      reject(new OpenScadError(
        503,
        "openscad_unavailable",
        "OpenSCAD CLI could not be started. Install OpenSCAD or set OPENSCAD_PATH."
      ));
      return;
    }

    let stderr = "";
    let timedOut = false;
    let settled = false;
    const finish = (callback, error) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      callback(error);
    };
    const timer = setTimeout(() => {
      timedOut = true;
      child.kill();
    }, timeoutMs);

    child.stderr?.on("data", (chunk) => {
      if (stderr.length < 4096) stderr += chunk.toString().slice(0, 4096 - stderr.length);
    });
    child.once("error", () => {
      finish(reject, new OpenScadError(
        503,
        "openscad_unavailable",
        "OpenSCAD CLI could not be started. Install OpenSCAD or set OPENSCAD_PATH."
      ));
    });
    child.once("close", (code) => {
      if (timedOut) {
        finish(reject, new OpenScadError(
          504,
          "openscad_timeout",
          "OpenSCAD took too long to export this model."
        ));
        return;
      }
      if (code !== 0) {
        finish(reject, new OpenScadError(
          422,
          "openscad_export_failed",
          stderr.trim()
            ? "OpenSCAD could not build this model. Adjust the design and try again."
            : "OpenSCAD could not build this model."
        ));
        return;
      }
      finish(resolve);
    });
  });
}

export async function exportCadStl(plan, {
  executable = process.env.OPENSCAD_PATH || "openscad",
  spawnImpl = spawn,
  timeoutMs = 45_000
} = {}) {
  const scad = buildCadScad(plan);
  const workingDirectory = await mkdtemp(path.join(os.tmpdir(), "3dprintsy-openscad-"));
  const sourcePath = path.join(workingDirectory, "model.scad");
  const outputPath = path.join(workingDirectory, "model.stl");

  try {
    await writeFile(sourcePath, scad, { encoding: "utf8", flag: "wx" });
    await spawnOpenScad(
      executable,
      ["-o", outputPath, sourcePath],
      { spawnImpl, timeoutMs }
    );
    const output = await readFile(outputPath);
    if (output.length === 0) {
      throw new OpenScadError(422, "empty_export", "OpenSCAD produced an empty STL file.");
    }
    return output;
  } catch (error) {
    if (error.code === "ENOENT") {
      throw new OpenScadError(
        503,
        "openscad_unavailable",
        "OpenSCAD CLI could not be started. Install OpenSCAD or set OPENSCAD_PATH."
      );
    }
    throw error;
  } finally {
    await rm(workingDirectory, { recursive: true, force: true });
  }
}
