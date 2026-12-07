import mongoose from "mongoose";

const modelGenerationSchema = new mongoose.Schema(
  {
    provider: { type: String, enum: ["openrouter"], required: true },
    providerModel: { type: String, required: true },
    objectType: { type: String, enum: ["phone_stand"], required: true },
    description: { type: String, required: true, maxlength: 1200 },
    designPreferences: { type: String, maxlength: 800, default: "" },
    printingRequirements: { type: String, required: true, maxlength: 800 },
    dimensionsMm: {
      width: { type: Number, required: true },
      depth: { type: Number, required: true },
      height: { type: Number, required: true }
    },
    wallThicknessMm: { type: Number, required: true },
    features: { type: [String], required: true },
    geometryParameters: { type: mongoose.Schema.Types.Mixed, required: true },
    generatedAt: { type: Date, required: true }
  },
  { _id: false, strict: "throw" }
);

const modelFileSchema = new mongoose.Schema(
  {
    owner: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
      index: true
    },
    originalName: { type: String, required: true, maxlength: 180 },
    format: { type: String, enum: ["stl", "obj"], required: true },
    size: { type: Number, required: true },
    storageName: { type: String, required: true, unique: true },
    generation: { type: modelGenerationSchema, default: null },
    analysis: { type: mongoose.Schema.Types.Mixed, default: null },
    analyzedAt: { type: Date, default: null }
  },
  { timestamps: true }
);

export const ModelFile = mongoose.model("ModelFile", modelFileSchema);
