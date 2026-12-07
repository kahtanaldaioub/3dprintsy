import { spawn } from "node:child_process";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";

const allowedFeatures = new Set([
  "front_lip",
  "inclined_back_panel",
  "rear_support_rib",
  "cable_slot",
  "side_guides"
]);
const requiredFeatures = ["front_lip", "inclined_back_panel", "rear_support_rib"];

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

export function buildPhoneStandScad(plan) {
  const dimensions = plan?.dimensionsMm;
  const parameters = plan?.geometryParameters;
  if (
    plan?.objectType !== "phone_stand" ||
    !dimensions ||
    !parameters ||
    !["width", "depth", "height"].every((axis) => finiteNumber(dimensions[axis])) ||
    ["width", "depth", "height"].some((axis) =>
      dimensions[axis] < 30 || dimensions[axis] > 250
    ) ||
    !finiteNumber(plan.wallThicknessMm) ||
    plan.wallThicknessMm < 1.2 ||
    plan.wallThicknessMm > 8 ||
    plan.wallThicknessMm > Math.min(dimensions.width, dimensions.depth, dimensions.height) * 0.2 ||
    !Array.isArray(plan.features) ||
    new Set(plan.features).size !== plan.features.length ||
    plan.features.some((feature) => !allowedFeatures.has(feature)) ||
    requiredFeatures.some((feature) => !plan.features.includes(feature)) ||
    !finiteNumber(parameters.inclineDegrees) ||
    parameters.inclineDegrees < 10 ||
    parameters.inclineDegrees > 35 ||
    !finiteNumber(parameters.baseThicknessMm) ||
    parameters.baseThicknessMm < plan.wallThicknessMm ||
    parameters.baseThicknessMm > 12 ||
    !finiteNumber(parameters.lipHeightMm) ||
    parameters.lipHeightMm < 5 ||
    parameters.lipHeightMm > dimensions.height * 0.25 ||
    !finiteNumber(parameters.lipDepthMm) ||
    parameters.lipDepthMm < 4 ||
    parameters.lipDepthMm > dimensions.depth * 0.3 ||
    !finiteNumber(parameters.rearSupportThicknessMm) ||
    parameters.rearSupportThicknessMm < plan.wallThicknessMm ||
    parameters.rearSupportThicknessMm > 16
  ) {
    throw new OpenScadError(422, "invalid_plan", "The model plan is invalid for the phone-stand template.");
  }

  const width = scadNumber(dimensions.width);
  const depth = scadNumber(dimensions.depth);
  const height = scadNumber(dimensions.height);
  const wallThickness = scadNumber(plan.wallThicknessMm);
  const baseThickness = scadNumber(parameters.baseThicknessMm);
  const lipHeight = scadNumber(parameters.lipHeightMm);
  const lipDepth = scadNumber(parameters.lipDepthMm);
  const supportThickness = scadNumber(parameters.rearSupportThicknessMm);
  const backLowerY = dimensions.depth - plan.wallThicknessMm * 2;
  const backLowerZ = parameters.baseThicknessMm;
  const backUpperZ = dimensions.height - plan.wallThicknessMm;
  const backUpperY = backLowerY -
    (backUpperZ - backLowerZ) * Math.tan(parameters.inclineDegrees * Math.PI / 180);
  if (
    backUpperY <= parameters.lipDepthMm + plan.wallThicknessMm ||
    backLowerY + plan.wallThicknessMm >= dimensions.depth ||
    backUpperZ <= backLowerZ
  ) {
    throw new OpenScadError(
      422,
      "unsupported_dimensions",
      "Those dimensions do not leave enough room for the supported phone-stand geometry."
    );
  }

  const hasFeature = (feature) => plan.features.includes(feature);
  const cableSlot = hasFeature("cable_slot");
  const sideGuides = hasFeature("side_guides");
  const upperBraceZ = dimensions.height * 0.55;
  const upperBraceY = backLowerY -
    (upperBraceZ - backLowerZ) * Math.tan(parameters.inclineDegrees * Math.PI / 180) +
    plan.wallThicknessMm * 0.35;

  return [
    "$fn = 32;",
    `width = ${width};`,
    `depth = ${depth};`,
    `height = ${height};`,
    `wall = ${wallThickness};`,
    `base_t = ${baseThickness};`,
    `lip_h = ${lipHeight};`,
    `lip_d = ${lipDepth};`,
    `rib_t = ${supportThickness};`,
    `back_lower_y = ${scadNumber(backLowerY)};`,
    `back_upper_y = ${scadNumber(backUpperY)};`,
    `back_upper_z = ${scadNumber(backUpperZ)};`,
    `brace_y = ${scadNumber(upperBraceY)};`,
    `brace_z = ${scadNumber(upperBraceZ)};`,
    "eps = 0.02;",
    "difference() {",
    "  union() {",
    "    cube([width, depth, base_t]);",
    "    translate([0, 0, base_t - eps]) cube([width, lip_d, lip_h + eps]);",
    "    hull() {",
    "      translate([0, back_lower_y, base_t - eps]) cube([width, wall, wall + eps]);",
    "      translate([0, back_upper_y, back_upper_z]) cube([width, wall, wall]);",
    "    }",
    "    hull() {",
    "      translate([0, depth * 0.45, base_t - eps]) cube([width, rib_t, wall + eps]);",
    "      translate([0, brace_y, brace_z]) cube([width, rib_t, rib_t]);",
    "    }",
    sideGuides
      ? "    translate([0, lip_d + wall, base_t - eps]) cube([wall, depth * 0.3, wall * 2]);"
      : "",
    sideGuides
      ? "    translate([width - wall, lip_d + wall, base_t - eps]) cube([wall, depth * 0.3, wall * 2]);"
      : "",
    "  }",
    cableSlot
      ? "  translate([width / 2 - 5, -eps, -eps]) cube([10, lip_d + 2 * eps, base_t + lip_h + 2 * eps]);"
      : "",
    "}"
  ].filter(Boolean).join("\n");
}

function spawnOpenScad(executable, args, { spawnImpl, timeoutMs }) {
  return new Promise((resolve, reject) => {
    let child;
    try {
      child = spawnImpl(executable, args, { windowsHide: true, stdio: ["ignore", "ignore", "pipe"] });
    } catch (error) {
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

export async function exportPhoneStandStl(plan, {
  executable = process.env.OPENSCAD_PATH || "openscad",
  spawnImpl = spawn,
  timeoutMs = 45_000
} = {}) {
  const scad = buildPhoneStandScad(plan);
  const workingDirectory = await mkdtemp(path.join(os.tmpdir(), "3dprintsy-openscad-"));
  const sourcePath = path.join(workingDirectory, "phone-stand.scad");
  const outputPath = path.join(workingDirectory, "phone-stand.stl");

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
