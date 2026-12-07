const openRouterChatEndpoint = "https://openrouter.ai/api/v1/chat/completions";
const openRouterModel = "openrouter/free";
const responseLimitBytes = 64 * 1024;
const allowedFeatures = [
  "front_lip",
  "inclined_back_panel",
  "rear_support_rib",
  "cable_slot",
  "side_guides"
];
const requiredFeatures = ["front_lip", "inclined_back_panel", "rear_support_rib"];

const planSchema = {
  type: "object",
  additionalProperties: false,
  properties: {
    objectType: { type: "string", enum: ["phone_stand"] },
    dimensionsMm: {
      type: "object",
      additionalProperties: false,
      properties: {
        width: { type: "number" },
        depth: { type: "number" },
        height: { type: "number" }
      },
      required: ["width", "depth", "height"]
    },
    wallThicknessMm: { type: "number" },
    features: {
      type: "array",
      items: { type: "string", enum: allowedFeatures }
    },
    geometryParameters: {
      type: "object",
      additionalProperties: false,
      properties: {
        inclineDegrees: { type: "number", minimum: 10, maximum: 35 },
        baseThicknessMm: { type: "number", minimum: 1.2, maximum: 12 },
        lipHeightMm: { type: "number", minimum: 5, maximum: 62.5 },
        lipDepthMm: { type: "number", minimum: 4, maximum: 75 },
        rearSupportThicknessMm: { type: "number", minimum: 1.2, maximum: 16 }
      },
      required: [
        "inclineDegrees",
        "baseThicknessMm",
        "lipHeightMm",
        "lipDepthMm",
        "rearSupportThicknessMm"
      ]
    }
  },
  required: [
    "objectType",
    "dimensionsMm",
    "wallThicknessMm",
    "features",
    "geometryParameters"
  ]
};

const geometryParameterKeys = [
  "inclineDegrees",
  "baseThicknessMm",
  "lipHeightMm",
  "lipDepthMm",
  "rearSupportThicknessMm"
];

export class OpenRouterServiceError extends Error {
  constructor(status, code, message, retryAfter = null) {
    super(message);
    this.name = "OpenRouterServiceError";
    this.status = status;
    this.code = code;
    this.retryAfter = retryAfter;
  }
}

function isRecord(value) {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

function hasExactKeys(value, keys) {
  return isRecord(value) &&
    Object.keys(value).length === keys.length &&
    keys.every((key) => Object.hasOwn(value, key));
}

function isFiniteNumber(value) {
  return typeof value === "number" && Number.isFinite(value);
}

function getGeometryLimits(input) {
  return {
    inclineDegrees: { minimum: 10, maximum: 35 },
    baseThicknessMm: { minimum: input.wallThicknessMm, maximum: 12 },
    lipHeightMm: { minimum: 5, maximum: input.dimensionsMm.height * 0.25 },
    lipDepthMm: { minimum: 4, maximum: input.dimensionsMm.depth * 0.3 },
    rearSupportThicknessMm: { minimum: input.wallThicknessMm, maximum: 16 }
  };
}

function validatePlan(plan, input) {
  if (
    !hasExactKeys(plan, [
      "objectType",
      "dimensionsMm",
      "wallThicknessMm",
      "features",
      "geometryParameters"
    ]) ||
    plan.objectType !== "phone_stand" ||
    !hasExactKeys(plan.dimensionsMm, ["width", "depth", "height"]) ||
    !hasExactKeys(plan.geometryParameters, geometryParameterKeys) ||
    !isFiniteNumber(plan.wallThicknessMm) ||
    !Array.isArray(plan.features) ||
    plan.features.length < requiredFeatures.length ||
    plan.features.length > allowedFeatures.length ||
    new Set(plan.features).size !== plan.features.length ||
    plan.features.some((feature) => !allowedFeatures.includes(feature)) ||
    requiredFeatures.some((feature) => !plan.features.includes(feature))
  ) {
    throw new OpenRouterServiceError(
      502,
      "invalid_plan",
      "The AI returned a plan that does not match the supported phone-stand schema."
    );
  }

  const dimensions = plan.dimensionsMm;
  for (const axis of ["width", "depth", "height"]) {
    if (
      !isFiniteNumber(dimensions[axis]) ||
      Math.abs(dimensions[axis] - input.dimensionsMm[axis]) > 0.01
    ) {
      throw new OpenRouterServiceError(
        502,
        "invalid_plan_dimensions",
        "The AI did not preserve the requested dimensions. Please try again."
      );
    }
  }

  if (
    !Number.isFinite(plan.wallThicknessMm) ||
    Math.abs(plan.wallThicknessMm - input.wallThicknessMm) > 0.01
  ) {
    throw new OpenRouterServiceError(
      502,
      "invalid_wall_thickness",
      "The AI did not preserve the requested wall thickness. Please try again."
    );
  }

  const parameters = plan.geometryParameters;
  const geometryLimits = getGeometryLimits(input);
  const invalidParameters = Object.entries(geometryLimits)
    .filter(([name, limits]) =>
      !isFiniteNumber(parameters[name]) ||
      parameters[name] < limits.minimum ||
      parameters[name] > limits.maximum
    )
    .map(([name, limits]) =>
      `${name} (${limits.minimum}-${limits.maximum} ${name === "inclineDegrees" ? "degrees" : "mm"})`
    );
  if (invalidParameters.length) {
    throw new OpenRouterServiceError(
      502,
      "invalid_geometry_parameters",
      `The AI returned geometry parameters outside the supported printing limits: ${invalidParameters.join(", ")}. Please retry.`
    );
  }

  return {
    objectType: "phone_stand",
    dimensionsMm: { ...input.dimensionsMm },
    wallThicknessMm: input.wallThicknessMm,
    features: [...plan.features],
    geometryParameters: { ...parameters }
  };
}

export function validatePhoneStandInput(value) {
  if (!isRecord(value) || !hasExactKeys(value, [
    "description",
    "dimensionsMm",
    "wallThicknessMm",
    "designPreferences",
    "printingRequirements"
  ])) {
    return null;
  }

  const { description, dimensionsMm, wallThicknessMm, designPreferences, printingRequirements } = value;
  if (
    typeof description !== "string" ||
    description.trim().length < 8 ||
    description.trim().length > 1200 ||
    !hasExactKeys(dimensionsMm, ["width", "depth", "height"]) ||
    !["width", "depth", "height"].every((axis) =>
      isFiniteNumber(dimensionsMm[axis]) && dimensionsMm[axis] >= 30 && dimensionsMm[axis] <= 250
    ) ||
    !isFiniteNumber(wallThicknessMm) ||
    wallThicknessMm < 1.2 ||
    wallThicknessMm > 8 ||
    wallThicknessMm > Math.min(dimensionsMm.width, dimensionsMm.depth, dimensionsMm.height) * 0.2 ||
    typeof designPreferences !== "string" ||
    designPreferences.trim().length > 800 ||
    typeof printingRequirements !== "string" ||
    printingRequirements.trim().length < 5 ||
    printingRequirements.trim().length > 800
  ) {
    return null;
  }

  return {
    description: description.trim(),
    dimensionsMm: {
      width: dimensionsMm.width,
      depth: dimensionsMm.depth,
      height: dimensionsMm.height
    },
    wallThicknessMm,
    designPreferences: designPreferences.trim(),
    printingRequirements: printingRequirements.trim()
  };
}

export async function generatePhoneStandPlan(input, {
  apiKey = process.env.OPENROUTER_API_KEY ?? "",
  fetchImpl = fetch,
  timeoutMs = 30_000
} = {}) {
  if (!apiKey.trim()) {
    throw new OpenRouterServiceError(
      503,
      "missing_api_key",
      "AI generation is not configured. Set OPENROUTER_API_KEY in the server environment."
    );
  }

  let response;
  try {
    response = await fetchImpl(openRouterChatEndpoint, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json",
        Accept: "application/json",
        "HTTP-Referer": "http://localhost:5173",
        "X-Title": "3DPrintsy"
      },
      body: JSON.stringify({
        model: openRouterModel,
        temperature: 0.1,
        max_tokens: 2000,
        response_format: { type: "json_object" },
        messages: [
          {
            role: "system",
            content: [
              "Return one JSON object matching the required phone_stand plan exactly.",
              `The object must conform to this JSON Schema: ${JSON.stringify(planSchema)}.`,
              `For this request, follow these inclusive geometry parameter ranges exactly: ${JSON.stringify(getGeometryLimits(input))}.`,
              "Create a validated parametric plan for the supported phone_stand OpenSCAD template only.",
              "Return the exact requested dimensions and wall thickness.",
              "Choose only supported features. front_lip, inclined_back_panel, and rear_support_rib are mandatory.",
              "Never return source code, explanations, markdown, or extra fields.",
              "Choose practical geometry parameters within every stated range. Never exceed a range to satisfy a design preference."
            ].join(" ")
          },
          {
            role: "user",
            content: JSON.stringify({
              objectDescription: input.description,
              dimensionsMm: input.dimensionsMm,
              wallThicknessMm: input.wallThicknessMm,
              designPreferences: input.designPreferences,
              printingRequirements: input.printingRequirements
            })
          }
        ]
      }),
      signal: AbortSignal.timeout(timeoutMs)
    });
  } catch (error) {
    if (error.name === "TimeoutError" || error.name === "AbortError") {
      throw new OpenRouterServiceError(
        504,
        "provider_timeout",
        "AI generation timed out. Please try again."
      );
    }
    throw new OpenRouterServiceError(
      503,
      "provider_unavailable",
      "The AI generation service is unavailable. Please try again shortly."
    );
  }

  if (response.status === 401) {
    throw new OpenRouterServiceError(
      503,
      "invalid_api_key",
      "OpenRouter rejected the API key. Check OPENROUTER_API_KEY in the server environment."
    );
  }
  if (response.status === 403) {
    throw new OpenRouterServiceError(
      503,
      "provider_access_denied",
      "OpenRouter denied access to this request. Check account permissions and whether the current network or region is supported."
    );
  }
  if (response.status === 402) {
    throw new OpenRouterServiceError(
      503,
      "free_model_unavailable",
      "OpenRouter could not provide a free model for this request. Check free-model availability and account limits."
    );
  }
  if (response.status === 429) {
    throw new OpenRouterServiceError(
      429,
      "rate_limited",
      "AI generation is rate limited. Please wait and try again.",
      response.headers.get("retry-after")
    );
  }
  if (!response.ok) {
    throw new OpenRouterServiceError(
      response.status >= 500 ? 503 : 502,
      response.status >= 500 ? "provider_unavailable" : "provider_request_failed",
      response.status >= 500
        ? "The AI provider is temporarily unavailable. Please try again."
        : "The AI provider rejected the generation request."
    );
  }

  const contentLength = Number(response.headers.get("content-length") ?? 0);
  if (contentLength > responseLimitBytes) {
    throw new OpenRouterServiceError(
      502,
      "provider_response_too_large",
      "The AI provider returned an unexpectedly large response."
    );
  }

  let providerResult;
  try {
    const text = await response.text();
    if (Buffer.byteLength(text) > responseLimitBytes) {
      throw new Error("Response exceeded the configured size limit.");
    }
    providerResult = JSON.parse(text);
  } catch {
    throw new OpenRouterServiceError(
      502,
      "malformed_provider_json",
      "The AI provider returned malformed JSON. Please try again."
    );
  }

  const choice = providerResult?.choices?.[0];
  const message = choice?.message;
  let plan;
  if (isRecord(message?.parsed)) {
    plan = message.parsed;
  } else if (isRecord(message?.content)) {
    plan = message.content;
  } else {
    let content = message?.content;
    if (Array.isArray(content)) {
      content = content
        .filter((part) => isRecord(part) && part.type === "text" && typeof part.text === "string")
        .map((part) => part.text)
        .join("\n");
    }
    if (typeof content !== "string" || !content.trim()) {
      const diagnostics = [
        typeof providerResult?.model === "string" ? `model ${providerResult.model}` : "",
        typeof choice?.finish_reason === "string" ? `finish reason ${choice.finish_reason}` : ""
      ].filter(Boolean);
      throw new OpenRouterServiceError(
        502,
        "missing_structured_content",
        `OpenRouter returned an empty completion${diagnostics.length ? ` (${diagnostics.join(", ")})` : ""}. Please retry.`
      );
    }

    try {
      plan = JSON.parse(content);
    } catch {
      throw new OpenRouterServiceError(
        502,
        "malformed_plan_json",
        "The AI provider returned malformed plan JSON. Please try again."
      );
    }
  }

  if (!isRecord(plan)) {
    throw new OpenRouterServiceError(
      502,
      "invalid_plan",
      "The AI provider returned a plan that is not a JSON object."
    );
  }

  return validatePlan(plan, input);
}
