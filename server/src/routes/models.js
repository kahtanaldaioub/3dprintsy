import { randomUUID } from "node:crypto";
import { readFile, unlink, writeFile } from "node:fs/promises";
import path from "node:path";
import { Router } from "express";
import multer from "multer";
import { authenticate } from "../middleware/authenticate.js";
import { ModelFile } from "../models/ModelFile.js";
import mongoose from "mongoose";
import { generateCadPlan, OpenRouterServiceError, validateCadInput } from "../services/openrouter.js";
import { exportCadStl, OpenScadError } from "../services/openScad.js";
import { PrintabilityServiceError, requestPrintabilityAnalysis } from "../services/printability.js";
import { readStoredModelFile } from "../services/modelFileStorage.js";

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

  router.post("/generate", async (request, response) => {
    const input = validateCadInput(request.body);
    if (!input) {
      response.status(400).json({
        message: "Enter a model description, valid target dimensions, wall thickness, design preferences, and print requirements."
      });
      return;
    }

    let plan;
    try {
      plan = await generateCadPlan(input);
    } catch (error) {
      if (!(error instanceof OpenRouterServiceError)) throw error;
      if (error.retryAfter) response.set("Retry-After", error.retryAfter);
      response.status(error.status).json({ message: error.message, code: error.code });
      return;
    }

    let contents;
    try {
      contents = await exportCadStl(plan);
    } catch (error) {
      if (!(error instanceof OpenScadError)) throw error;
      response.status(error.status).json({ message: error.message, code: error.code });
      return;
    }

    if (contents.length > maxFileSize) {
      response.status(413).json({ message: "The generated model exceeds the 25 MB upload limit." });
      return;
    }
    if (!validateGeometry(contents, "stl")) {
      response.status(502).json({
        message: "OpenSCAD produced an invalid STL file. Please try generating the model again."
      });
      return;
    }

    const storageName = `${randomUUID()}.upload`;
    const modelPath = path.join(uploadDirectory, storageName);
    await writeFile(modelPath, contents, { flag: "wx" });

    let model;
    try {
      model = await ModelFile.create({
        owner: request.userId,
        originalName: "ai-generated-model.stl",
        format: "stl",
        size: contents.length,
        storageName,
        generation: {
          provider: "openrouter",
          providerModel: "openrouter/free",
          description: input.description,
          designPreferences: input.designPreferences,
          printingRequirements: input.printingRequirements,
          dimensionsMm: plan.dimensionsMm,
          wallThicknessMm: plan.wallThicknessMm,
          geometry: plan.geometry,
          generatedAt: new Date()
        }
      });
    } catch (error) {
      await unlink(modelPath);
      throw error;
    }

    let analysis = null;
    let analysisStatus = "unavailable";
    let analysisMessage = "";
    try {
      analysis = await requestPrintabilityAnalysis({
        serviceUrl: analysisServiceUrl,
        apiKey: analysisServiceApiKey,
        contents,
        filename: model.originalName
      });
      model.analysis = analysis;
      model.analyzedAt = new Date();
      try {
        await model.save();
        analysisStatus = "completed";
      } catch (error) {
        console.error(`Could not save printability results for generated model ${model.id}.`);
        analysisMessage = "The STL was saved, but its printability report could not be saved.";
      }
    } catch (error) {
      if (!(error instanceof PrintabilityServiceError)) throw error;
      analysisMessage = error.message;
    }

    const analyzedDimensions = analysis?.dimensions_mm;
    const previewDimensionsMm = Array.isArray(analyzedDimensions) &&
      analyzedDimensions.length === 3 &&
      analyzedDimensions.every((dimension) => Number.isFinite(Number(dimension)))
      ? {
          width: Number(analyzedDimensions[0]),
          depth: Number(analyzedDimensions[1]),
          height: Number(analyzedDimensions[2])
        }
      : plan.dimensionsMm;

    response.status(201).json({
      generationStatus: "completed",
      model: {
        id: model.id,
        originalName: model.originalName,
        format: model.format,
        size: model.size,
        createdAt: model.createdAt,
        generation: model.generation,
        analysis: model.analysis,
        analyzedAt: model.analyzedAt
      },
      printability: {
        status: analysisStatus,
        analysis,
        message: analysisMessage || null
      },
      preview: {
        modelId: model.id,
        fileUrl: `/models/${model.id}/file`,
        format: model.format,
        dimensionsMm: previewDimensionsMm,
        viewer: "threejs"
      }
    });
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
    const modelPath = path.join(uploadDirectory, model.storageName);
    const contents = await readStoredModelFile(modelPath);
    let result;
    try {
      result = await requestPrintabilityAnalysis({
        serviceUrl: analysisServiceUrl,
        apiKey: analysisServiceApiKey,
        contents,
        filename: model.originalName
      });
    } catch (error) {
      if (!(error instanceof PrintabilityServiceError)) throw error;
      if (error.retryAfter) response.set("Retry-After", error.retryAfter);
      response.status(error.status).json({ message: error.message });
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
    response.send(await readStoredModelFile(path.join(uploadDirectory, model.storageName)));
  });

  return router;
}
