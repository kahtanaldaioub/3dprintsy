import { randomUUID } from "node:crypto";
import { readFile, unlink } from "node:fs/promises";
import path from "node:path";
import { Router } from "express";
import multer from "multer";
import { authenticate } from "../middleware/authenticate.js";
import { ModelFile } from "../models/ModelFile.js";
import mongoose from "mongoose";

const maxFileSize = 25 * 1024 * 1024;
const maxTriangles = 500_000;
const maxVertices = maxTriangles * 3;
const maxTextLineCharacters = 65_536;
const acceptedFormats = new Set(["stl", "obj"]);

function fileFormat(originalName) {
  const extension = path.extname(originalName).slice(1).toLowerCase();
  return acceptedFormats.has(extension) ? extension : null;
}

function validateObj(buffer) {
  let text;
  try {
    text = new TextDecoder("utf-8", { fatal: true }).decode(buffer);
  } catch {
    return false;
  }

  let vertexCount = 0;
  let triangleCount = 0;
  for (const line of text.split(/\r\n|\n|\r/)) {
    if (line.length > maxTextLineCharacters) return false;
    const record = line.split("#", 1)[0].trim();
    if (!record) continue;
    const [kind, ...values] = record.split(/\s+/);
    if (kind === "v") {
      if (values.length < 3 || values.slice(0, 3).some((value) => !Number.isFinite(Number(value)))) {
        return false;
      }
      vertexCount += 1;
      if (vertexCount > maxVertices) return false;
    } else if (kind === "f") {
      if (values.length < 3) return false;
      if (values.some((value) => !/^[+-]?\d+(?:\/[^/]*\/?[^/]*)?$/.test(value) || Number(value.split("/", 1)[0]) === 0)) {
        return false;
      }
      triangleCount += values.length - 2;
      if (triangleCount > maxTriangles) return false;
    }
  }
  return vertexCount >= 3 && triangleCount > 0;
}

function validateTextStl(buffer) {
  let text;
  try {
    text = new TextDecoder("utf-8", { fatal: true }).decode(buffer);
  } catch {
    return false;
  }
  if (!/^\s*solid\b/i.test(text)) return false;

  let facetCount = 0;
  let vertexCount = 0;
  for (const line of text.split(/\r\n|\n|\r/)) {
    if (line.length > maxTextLineCharacters) return false;
    const record = line.trim();
    if (/^facet\s+normal\s+/i.test(record)) facetCount += 1;
    else if (/^vertex\s+/i.test(record)) vertexCount += 1;
    if (facetCount > maxTriangles) return false;
  }
  return facetCount > 0 && vertexCount === facetCount * 3;
}

export function validateGeometry(buffer, format) {
  if (format === "obj") {
    return validateObj(buffer);
  }

  if (buffer.length >= 84) {
    const triangleCount = buffer.readUInt32LE(80);
    if (84 + triangleCount * 50 === buffer.length) {
      return triangleCount > 0 && triangleCount <= maxTriangles;
    }
  }
  return validateTextStl(buffer);
}

export function modelRouter(uploadDirectory) {
  const router = Router();
  const analysisServiceUrl = (
    process.env.AI_SERVICE_URL ?? "http://127.0.0.1:8000"
  ).replace(/\/+$/, "");
  const analysisServiceApiKey = process.env.AI_SERVICE_API_KEY ?? "";
  const storage = multer.diskStorage({
    destination: uploadDirectory,
    filename: (_request, _file, callback) => callback(null, `${randomUUID()}.upload`)
  });
  const upload = multer({
    storage,
    limits: { fileSize: maxFileSize, files: 1 },
    fileFilter: (_request, file, callback) => {
      if (!fileFormat(file.originalname)) {
        callback(Object.assign(new Error("Upload an STL or OBJ model."), { status: 400 }));
        return;
      }
      callback(null, true);
    }
  });

  router.use(authenticate);

  router.get("/", async (request, response) => {
    const models = await ModelFile.find({ owner: request.userId })
      .sort({ createdAt: -1 })
      .select("-storageName");
    response.json({ models });
  });

  router.post("/", upload.single("model"), async (request, response) => {
    if (!request.file) {
      response.status(400).json({ message: "Choose an STL or OBJ file to upload." });
      return;
    }

    const format = fileFormat(request.file.originalname);
    const valid = validateGeometry(await readFile(request.file.path), format);
    if (!valid) {
      await unlink(request.file.path);
      response.status(400).json({ message: "This file does not contain a valid STL or OBJ mesh." });
      return;
    }

    try {
      const model = await ModelFile.create({
        owner: request.userId,
        originalName: path.basename(request.file.originalname).slice(0, 180),
        format,
        size: request.file.size,
        storageName: request.file.filename
      });
      response.status(201).json({
        model: {
          id: model.id,
          originalName: model.originalName,
          format: model.format,
          size: model.size,
          createdAt: model.createdAt
        }
      });
    } catch (error) {
      await unlink(request.file.path);
      throw error;
    }
  });

  router.post("/:id/analyze", async (request, response) => {
    if (!mongoose.isValidObjectId(request.params.id)) {
      response.status(404).json({ message: "Model not found." });
      return;
    }

    const model = await ModelFile.findOne({
      _id: request.params.id,
      owner: request.userId
    });
    if (!model) {
      response.status(404).json({ message: "Model not found." });
      return;
    }
    if (analysisServiceApiKey.length < 32) {
      response.status(503).json({
        message: "Printability analysis requires the same random AI_SERVICE_API_KEY of at least 32 characters on the API and Python service."
      });
      return;
    }

    const modelPath = path.join(uploadDirectory, model.storageName);
    const contents = await readFile(modelPath);
    const form = new FormData();
    form.append(
      "model",
      new Blob([contents], {
        type: model.format === "obj" ? "text/plain" : "model/stl"
      }),
      model.originalName
    );

    let serviceResponse;
    try {
      serviceResponse = await fetch(`${analysisServiceUrl}/analyze`, {
        method: "POST",
        body: form,
        headers: { "X-Service-Key": analysisServiceApiKey },
        signal: AbortSignal.timeout(60_000)
      });
    } catch (error) {
      const timedOut = error.name === "TimeoutError";
      console.error(
        `Printability service request ${timedOut ? "timed out" : "failed"} for model ${model.id}.`
      );
      response
        .status(timedOut ? 504 : 503)
        .json({
          message: timedOut
            ? "Printability analysis took too long. Please try again."
            : "Printability analysis is unavailable. Make sure the Python service is running."
        });
      return;
    }

    const result = await serviceResponse.json().catch(() => null);
    if (!serviceResponse.ok) {
      const detail =
        typeof result?.detail === "string"
          ? result.detail
          : "Printability analysis could not process this model.";
      if (serviceResponse.status === 429) {
        response.set("Retry-After", serviceResponse.headers.get("retry-after") ?? "5");
      }
      const status = serviceResponse.status === 429
        ? 429
        : serviceResponse.status === 413
          ? 413
          : serviceResponse.status < 500
            ? 422
            : 502;
      response.status(status).json({ message: detail });
      return;
    }

    model.analysis = result;
    model.analyzedAt = new Date();
    await model.save();

    response.json({
      analysis: result,
      analyzedAt: model.analyzedAt
    });
  });

  router.get("/:id/file", async (request, response) => {
    if (!mongoose.isValidObjectId(request.params.id)) {
      response.status(404).json({ message: "Model not found." });
      return;
    }
    const model = await ModelFile.findOne({ _id: request.params.id, owner: request.userId });
    if (!model) {
      response.status(404).json({ message: "Model not found." });
      return;
    }
    response.type(model.format === "obj" ? "text/plain" : "model/stl");
    response.set("Content-Disposition", `inline; filename="${encodeURIComponent(model.originalName)}"`);
    response.send(await readFile(path.join(uploadDirectory, model.storageName)));
  });

  return router;
}
