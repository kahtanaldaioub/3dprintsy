import assert from "node:assert/strict";
import mongoose from "mongoose";
import test from "node:test";
import { Order } from "../src/models/Order.js";
import { ModelFile } from "../src/models/ModelFile.js";

const owner = new mongoose.Types.ObjectId();
const product = new mongoose.Types.ObjectId();

test("validates a store order without a custom model or material", () => {
  const order = new Order({
    owner,
    type: "store",
    items: [{
      product,
      nameEn: "Planter",
      nameAr: "أصيص",
      quantity: 2,
      unitPriceSyp: 125000,
      lineTotalSyp: 250000
    }],
    quantity: 2,
    shipping: { governorate: "Latakia", city: "Latakia", deliveryMethod: "pickup", feeSyp: 0 },
    paymentMethod: "cod",
    subtotalSyp: 250000,
    totalSyp: 250000
  });
  assert.equal(order.validateSync(), undefined);
});

test("validates a text-only custom design request", () => {
  const order = new Order({
    owner,
    type: "custom_design",
    designBrief: "A small replacement latch for a kitchen cupboard.",
    material: "PLA",
    quantity: 1
  });
  assert.equal(order.validateSync(), undefined);
});

test("keeps uploaded-file custom print orders tied to a model", () => {
  const order = new Order({
    owner,
    type: "custom_print",
    material: "PLA",
    quantity: 1
  });
  assert.ok(order.validateSync().errors.model);
});

test("validates AI-generated CAD metadata on the existing model record", () => {
  const model = new ModelFile({
    owner,
    originalName: "ai-generated-model.stl",
    format: "stl",
    size: 1024,
    storageName: "generated.upload",
    generation: {
      provider: "openrouter",
      providerModel: "openrouter/free",
      description: "A compact desk organizer with compartments for pens and small tools.",
      designPreferences: "Minimal form.",
      printingRequirements: "FDM PLA.",
      dimensionsMm: { width: 90, depth: 100, height: 80 },
      wallThicknessMm: 3,
      geometry: {
        type: "cube",
        size: [60, 40, 20],
        center: false
      },
      generatedAt: new Date()
    }
  });

  assert.equal(model.validateSync(), undefined);
});

test("continues to read existing phone-stand generation metadata", () => {
  const model = new ModelFile({
    owner,
    originalName: "ai-phone-stand.stl",
    format: "stl",
    size: 1024,
    storageName: "legacy-generated.upload",
    generation: {
      provider: "openrouter",
      providerModel: "openrouter/free",
      objectType: "phone_stand",
      description: "A stable desk phone stand.",
      designPreferences: "Minimal form.",
      printingRequirements: "FDM PLA.",
      dimensionsMm: { width: 90, depth: 100, height: 80 },
      wallThicknessMm: 3,
      features: ["front_lip", "inclined_back_panel", "rear_support_rib"],
      geometryParameters: { inclineDegrees: 20 },
      generatedAt: new Date()
    }
  });

  assert.equal(model.validateSync(), undefined);
});
