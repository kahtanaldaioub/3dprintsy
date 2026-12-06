const GOVERNORATES = new Set([
  "Latakia",
  "Damascus",
  "Rural Damascus",
  "Aleppo",
  "Homs",
  "Hama",
  "Tartus",
  "Idlib",
  "Deir ez-Zor",
  "Raqqa",
  "Al-Hasakah",
  "Daraa",
  "As-Suwayda",
  "Quneitra"
]);

function readFee(name, fallback) {
  const fee = Number(process.env[name] ?? fallback);
  if (!Number.isSafeInteger(fee) || fee < 0) {
    throw new Error(`${name} must be a non-negative whole number of SYP.`);
  }
  return fee;
}

export function getShippingEstimate(governorate, deliveryMethod) {
  if (!GOVERNORATES.has(governorate)) {
    return null;
  }
  if (deliveryMethod === "pickup") {
    return { feeSyp: 0, estimatedDays: "Ready in 1–3 days" };
  }
  if (deliveryMethod !== "delivery") {
    return null;
  }
  if (governorate === "Latakia") {
    return {
      feeSyp: readFee("DELIVERY_FEE_LATAKIA_SYP", 25000),
      estimatedDays: "1–2 days"
    };
  }
  return {
    feeSyp: readFee("DELIVERY_FEE_OTHER_SYP", 50000),
    estimatedDays: "2–5 days"
  };
}

export const syrianGovernorates = [...GOVERNORATES];
