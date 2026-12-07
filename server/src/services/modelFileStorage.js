import { readFile } from "node:fs/promises";

export class StoredModelFileError extends Error {
  constructor() {
    super("This model's file is no longer available. Please re-upload or regenerate it.");
    this.name = "StoredModelFileError";
    this.status = 410;
    this.code = "model_file_missing";
  }
}

export async function readStoredModelFile(filePath) {
  try {
    return await readFile(filePath);
  } catch (error) {
    if (error.code !== "ENOENT") throw error;
    throw new StoredModelFileError();
  }
}
