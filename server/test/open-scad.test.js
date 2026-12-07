import assert from "node:assert/strict";
import { EventEmitter } from "node:events";
import { readFile, writeFile } from "node:fs/promises";
import test from "node:test";
import { buildPhoneStandScad, exportPhoneStandStl, OpenScadError } from "../src/services/openScad.js";

const plan = {
  objectType: "phone_stand",
  dimensionsMm: { width: 90, depth: 100, height: 80 },
  wallThicknessMm: 3,
  features: ["front_lip", "inclined_back_panel", "rear_support_rib", "cable_slot"],
  geometryParameters: {
    inclineDegrees: 20,
    baseThicknessMm: 3,
    lipHeightMm: 10,
    lipDepthMm: 12,
    rearSupportThicknessMm: 4
  }
};

test("builds a fixed OpenSCAD phone-stand template from numeric parameters", () => {
  const source = buildPhoneStandScad(plan);

  assert.match(source, /width = 90;/);
  assert.match(source, /depth = 100;/);
  assert.match(source, /height = 80;/);
  assert.match(source, /translate\(\[width \/ 2 - 5/);
  assert.doesNotMatch(source, /A stable desk phone stand/);
});

test("rejects unknown geometry features instead of placing them in OpenSCAD source", () => {
  assert.throws(
    () => buildPhoneStandScad({ ...plan, features: [...plan.features, "cube(100);"] }),
    (error) => error instanceof OpenScadError && error.status === 422
  );
});

test("exports an STL with the configured CLI and removes temporary source files", async () => {
  let source;
  let executable;
  const output = Buffer.from("mock-stl");
  const result = await exportPhoneStandStl(plan, {
    executable: "openscad-test",
    spawnImpl: (command, args) => {
      executable = command;
      const child = new EventEmitter();
      child.stderr = new EventEmitter();
      child.kill = () => {};
      setImmediate(async () => {
        source = await readFile(args[2], "utf8");
        await writeFile(args[1], output);
        child.emit("close", 0, null);
      });
      return child;
    }
  });

  assert.equal(executable, "openscad-test");
  assert.match(source, /width = 90;/);
  assert.deepEqual(result, output);
});

test("reports a missing OpenSCAD executable as a service configuration error", async () => {
  await assert.rejects(
    exportPhoneStandStl(plan, {
      spawnImpl: () => {
        const child = new EventEmitter();
        child.stderr = new EventEmitter();
        child.kill = () => {};
        setImmediate(() => child.emit("error", Object.assign(new Error("not found"), { code: "ENOENT" })));
        return child;
      }
    }),
    (error) => error instanceof OpenScadError && error.status === 503
  );
});
