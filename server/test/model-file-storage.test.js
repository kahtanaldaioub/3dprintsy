import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import { readStoredModelFile, StoredModelFileError } from "../src/services/modelFileStorage.js";

test("reports missing stored models as a recoverable gone-file error", async () => {
  const missingPath = path.join(os.tmpdir(), `missing-model-${randomUUID()}.upload`);
  await assert.rejects(
    readStoredModelFile(missingPath),
    (error) => error instanceof StoredModelFileError &&
      error.status === 410 &&
      error.code === "model_file_missing"
  );
});
