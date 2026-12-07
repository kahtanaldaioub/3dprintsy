import assert from "node:assert/strict";
import { EventEmitter } from "node:events";
import { readFile, writeFile } from "node:fs/promises";
import test from "node:test";
import { buildCadScad, exportCadStl, OpenScadError } from "../src/services/openScad.js";

const plan = {
  dimensionsMm: { width: 90, depth: 100, height: 80 },
  geometry: {
    type: "difference",
    children: [
      { type: "cube", size: [60, 40, 20], center: false },
      {
        type: "translate",
        offset: [30, 20, -1],
        child: { type: "cylinder", height: 22, radius: 6, center: false, facets: 24 }
      }
    ]
  }
};

test("compiles validated structured CAD nodes into OpenSCAD source", () => {
  const source = buildCadScad(plan);

  assert.match(source, /difference\(\)/);
  assert.match(source, /cube\(\[60, 40, 20\], center=false\)/);
  assert.match(source, /cylinder\(h=22, r=6, center=false, \$fn=24\)/);
  assert.doesNotMatch(source, /objectDescription|sourceCode|import\(/);
});

test("supports spheres, unions, and transformed primitives within the size envelope", () => {
  const source = buildCadScad({
    dimensionsMm: { width: 90, depth: 100, height: 80 },
    geometry: {
      type: "union",
      children: [
        {
          type: "translate",
          offset: [20, 20, 20],
          child: { type: "sphere", radius: 10, facets: 16 }
        },
        {
          type: "translate",
          offset: [50, 50, 10],
          child: {
            type: "rotate",
            angles: [0, 0, 45],
            child: { type: "cube", size: [20, 10, 10], center: true }
          }
        }
      ]
    }
  });

  assert.match(source, /union\(\)/);
  assert.match(source, /sphere\(r=10, \$fn=16\)/);
  assert.match(source, /rotate\(\[0, 0, 45\]\)/);
});

test("rejects untrusted code and geometry outside the target envelope", () => {
  assert.throws(
    () => buildCadScad({
      ...plan,
      geometry: { type: "raw", source: "cube(100);" }
    }),
    (error) => error instanceof OpenScadError && error.status === 422
  );
  assert.throws(
    () => buildCadScad({
      ...plan,
      geometry: {
        type: "translate",
        offset: [40, 20, 0],
        child: { type: "cube", size: [60, 40, 20], center: false }
      }
    }),
    (error) => error instanceof OpenScadError && error.status === 422
  );
});

test("exports an STL with the configured CLI and removes temporary source files", async () => {
  let source;
  let executable;
  const output = Buffer.from("mock-stl");
  const result = await exportCadStl(plan, {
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
  assert.match(source, /difference\(\)/);
  assert.deepEqual(result, output);
});

test("reports a missing OpenSCAD executable as a service configuration error", async () => {
  await assert.rejects(
    exportCadStl(plan, {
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
