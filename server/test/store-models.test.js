import assert from "node:assert/strict";
import mongoose from "mongoose";
import test from "node:test";
import { Order } from "../src/models/Order.js";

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
