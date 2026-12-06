import assert from "node:assert/strict";
import test from "node:test";
import { getShippingEstimate } from "../src/services/shipping.js";

test("provides local and inter-governorate delivery estimates", () => {
  assert.deepEqual(getShippingEstimate("Latakia", "delivery"), {
    feeSyp: 25000,
    estimatedDays: "1–2 days"
  });
  assert.deepEqual(getShippingEstimate("Aleppo", "delivery"), {
    feeSyp: 50000,
    estimatedDays: "2–5 days"
  });
});

test("pickup is free and unsupported locations or methods are rejected", () => {
  assert.deepEqual(getShippingEstimate("Latakia", "pickup"), {
    feeSyp: 0,
    estimatedDays: "Ready in 1–3 days"
  });
  assert.equal(getShippingEstimate("Somewhere", "delivery"), null);
  assert.equal(getShippingEstimate("Latakia", "overnight"), null);
});

test("rejects invalid configured shipping fees", () => {
  const previous = process.env.DELIVERY_FEE_OTHER_SYP;
  process.env.DELIVERY_FEE_OTHER_SYP = "-1";
  try {
    assert.throws(() => getShippingEstimate("Aleppo", "delivery"), /non-negative whole number/);
  } finally {
    if (previous === undefined) delete process.env.DELIVERY_FEE_OTHER_SYP;
    else process.env.DELIVERY_FEE_OTHER_SYP = previous;
  }
});
