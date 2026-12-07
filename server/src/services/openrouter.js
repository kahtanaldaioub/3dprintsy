import { CadGeometryError, validateCadGeometry } from "./cadGeometry.js";

const openRouterChatEndpoint = "https://openrouter.ai/api/v1/chat/completions";
const openRouterModel = "openrouter/free";
const responseLimitBytes = 64 * 1024;
const cadInstructions = [
  "Create a printable CAD model from the user's description using only the allowed structured geometry nodes below.",
  "Return exactly one JSON object with one property: geometry.",
  "A node is one of:",
  '{"type":"cube","size":[x,y,z],"center":false}',
  '{"type":"cylinder","height":h,"radius":r,"center":false,"facets":24}',
  '{"type":"sphere","radius":r,"facets":24}',
  '{"type":"translate","offset":[x,y,z],"child":NODE}',
  '{"type":"rotate","angles":[x,y,z],"child":NODE}',
  "Boolean nodes use type union, difference, intersection, or hull. For example: {\"type\":\"union\",\"children\":[NODE,NODE]}.",
  "Use exact node properties only. Cube sizes and cylinder heights must be 0.1 to 250 mm; cylinder and sphere radii must be 0.1 to 125 mm; facets must be an integer from 8 to 32; center must be true or false; offsets must be -250 to 250 mm; rotation angles must be -360 to 360 degrees.",
  "Combine primitives with boolean operations and transforms. Use the user's target dimensions as an outer bounding box in millimeters, with coordinates starting at [0,0,0]. Keep the final solid inside that box.",
  "Treat the requested wall thickness as a design target where the model has walls; the finished mesh still needs human review for local thickness and printability. Keep shapes simple enough to render and print.",
  "Do not return OpenSCAD source, functions, variables, imports, file paths, comments, explanations, markdown, or extra JSON fields.",
  "Prefer a concise design with about 5 to 20 geometry nodes. Use no more than 64 nodes and 12 levels of nesting. Each boolean operation must contain 2 to 12 children. Use only finite numeric values."
].join(" ");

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

export function validateCadInput(value) {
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

function validatePlan(plan, input) {
  if (!hasExactKeys(plan, ["geometry"])) {
    throw new OpenRouterServiceError(
      502,
      "invalid_plan",
      "The AI returned a plan that does not match the supported CAD format."
    );
  }

  try {
    return {
      dimensionsMm: { ...input.dimensionsMm },
      wallThicknessMm: input.wallThicknessMm,
      geometry: validateCadGeometry(plan.geometry, input.dimensionsMm)
    };
  } catch (error) {
    if (!(error instanceof CadGeometryError)) throw error;
    throw new OpenRouterServiceError(502, "invalid_geometry_plan", error.message);
  }
}

export async function generateCadPlan(input, {
  apiKey = process.env.OPENROUTER_API_KEY ?? "",
  fetchImpl = fetch,
  timeoutMs = 60_000
} = {}) {
  if (!apiKey.trim()) {
    throw new OpenRouterServiceError(
      503,
      "missing_api_key",
      "AI generation is not configured. Set OPENROUTER_API_KEY in the server environment."
    );
  }

  const requestSignal = AbortSignal.timeout(timeoutMs);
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
        max_tokens: 4000,
        reasoning: { max_tokens: 512 },
        response_format: { type: "json_object" },
        messages: [
          {
            role: "system",
            content: cadInstructions
          },
          {
            role: "user",
            content: JSON.stringify({
              objectDescription: input.description,
              targetDimensionsMm: input.dimensionsMm,
              minimumWallThicknessMm: input.wallThicknessMm,
              designPreferences: input.designPreferences,
              printingRequirements: input.printingRequirements
            })
          }
        ]
      }),
      signal: requestSignal
    });
  } catch (error) {
    if (requestSignal.aborted || error.name === "TimeoutError" || error.name === "AbortError") {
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

  let responseText;
  try {
    responseText = await response.text();
  } catch (error) {
    const contentType = response.headers.get("content-type")?.split(";", 1)[0].trim() || "unknown";
    if (requestSignal.aborted || error.name === "TimeoutError" || error.name === "AbortError") {
      throw new OpenRouterServiceError(
        504,
        "provider_timeout",
        "OpenRouter timed out while generating the CAD response. Please retry."
      );
    }
    throw new OpenRouterServiceError(
      503,
      "provider_response_unavailable",
      `OpenRouter's response body could not be read (HTTP ${response.status}, content type ${contentType}, ${error.name}). Please retry.`
    );
  }
  if (Buffer.byteLength(responseText) > responseLimitBytes) {
    throw new OpenRouterServiceError(
      502,
      "provider_response_too_large",
      "The AI provider returned an unexpectedly large response."
    );
  }

  let providerResult;
  try {
    providerResult = JSON.parse(responseText.replace(/^\uFEFF/, ""));
  } catch {
    const contentType = response.headers.get("content-type")?.split(";", 1)[0].trim() || "unknown";
    throw new OpenRouterServiceError(
      502,
      "malformed_provider_json",
      `OpenRouter returned a non-JSON response (HTTP ${response.status}, content type ${contentType}). Please retry; if this persists, check the backend connection to OpenRouter.`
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
      if (choice?.finish_reason === "length") {
        throw new OpenRouterServiceError(
          502,
          "completion_truncated",
          "The AI model reached its output limit before completing the CAD plan. Try a shorter description or retry."
        );
      }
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
      if (choice?.finish_reason === "length") {
        throw new OpenRouterServiceError(
          502,
          "completion_truncated",
          "The AI model reached its output limit before completing the CAD plan. Try a shorter description or retry."
        );
      }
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
