import assert from "node:assert/strict";
import test from "node:test";
import { generatePhoneStandPlan, OpenRouterServiceError, validatePhoneStandInput } from "../src/services/openrouter.js";

const input = {
  description: "A stable desk phone stand with a cable opening.",
  dimensionsMm: { width: 90, depth: 100, height: 80 },
  wallThicknessMm: 3,
  designPreferences: "Minimal form with a comfortable viewing angle.",
  printingRequirements: "FDM PLA, flat base, and no generated supports."
};

const plan = {
  objectType: "phone_stand",
  dimensionsMm: { width: 90, depth: 100, height: 80 },
  wallThicknessMm: 3,
  features: ["front_lip", "inclined_back_panel", "rear_support_rib", "cable_slot"],
  geometryParameters: {
    inclineDegrees: 20,
    baseThicknessMm: 3,
    lipHeightMm: 10,
    lipDepthMm: 12,
    rearSupportThicknessMm: 4
  }
};

function providerResponse(content, status = 200, headers = {}) {
  return new Response(
    JSON.stringify({
      choices: [{ message: { content: typeof content === "string" ? content : JSON.stringify(content) } }]
    }),
    { status, headers: { "content-type": "application/json", ...headers } }
  );
}

function rawProviderResponse(result, status = 200) {
  return new Response(JSON.stringify(result), {
    status,
    headers: { "content-type": "application/json" }
  });
}

test("validates the phone-stand input and rejects unsafe dimensions", () => {
  assert.deepEqual(validatePhoneStandInput(input), input);
  assert.equal(validatePhoneStandInput({ ...input, dimensionsMm: { ...input.dimensionsMm, width: 0 } }), null);
  assert.equal(validatePhoneStandInput({ ...input, unexpected: "extra" }), null);
});

test("requests OpenRouter free-model JSON and validates the returned plan", async () => {
  let capturedUrl;
  let capturedOptions;
  const result = await generatePhoneStandPlan(input, {
    apiKey: "test-key",
    fetchImpl: async (url, options) => {
      capturedUrl = url;
      capturedOptions = options;
      return providerResponse(plan);
    }
  });

  assert.equal(capturedUrl, "https://openrouter.ai/api/v1/chat/completions");
  assert.equal(capturedOptions.headers.Authorization, "Bearer test-key");
  const body = JSON.parse(capturedOptions.body);
  assert.equal(body.model, "openrouter/free");
  assert.equal(body.response_format.type, "json_object");
  assert.equal(capturedOptions.headers["HTTP-Referer"], "http://localhost:5173");
  assert.equal(body.messages[1].content.includes("90"), true);
  assert.equal(body.messages[0].content.includes('"lipHeightMm":{"minimum":5,"maximum":20}'), true);
  assert.equal(result.dimensionsMm.width, 90);
  assert.equal(result.geometryParameters.inclineDegrees, 20);
});

test("rejects extra fields and altered requested dimensions from OpenRouter", async () => {
  await assert.rejects(
    generatePhoneStandPlan(input, {
      apiKey: "test-key",
      fetchImpl: async () => providerResponse({ ...plan, sourceCode: "cube(1);" })
    }),
    (error) => error instanceof OpenRouterServiceError && error.status === 502
  );
  await assert.rejects(
    generatePhoneStandPlan(input, {
      apiKey: "test-key",
      fetchImpl: async () => providerResponse({
        ...plan,
        dimensionsMm: { ...plan.dimensionsMm, width: 91 }
      })
    }),
    (error) => error instanceof OpenRouterServiceError && error.code === "invalid_plan_dimensions"
  );
  await assert.rejects(
    generatePhoneStandPlan(input, {
      apiKey: "test-key",
      fetchImpl: async () => providerResponse({
        ...plan,
        geometryParameters: { ...plan.geometryParameters, inclineDegrees: 40 }
      })
    }),
    (error) =>
      error instanceof OpenRouterServiceError &&
      error.code === "invalid_geometry_parameters" &&
      error.message.includes("inclineDegrees (10-35 degrees)")
  );
});

test("accepts parsed JSON objects and text-block content from OpenRouter", async () => {
  const parsedResult = await generatePhoneStandPlan(input, {
    apiKey: "test-key",
    fetchImpl: async () => rawProviderResponse({
      choices: [{ message: { parsed: plan } }]
    })
  });
  assert.equal(parsedResult.dimensionsMm.width, 90);

  const textBlockResult = await generatePhoneStandPlan(input, {
    apiKey: "test-key",
    fetchImpl: async () => rawProviderResponse({
      choices: [{
        message: {
          content: [{ type: "text", text: JSON.stringify(plan) }]
        }
      }]
    })
  });
  assert.equal(textBlockResult.geometryParameters.inclineDegrees, 20);
});

test("maps missing keys, provider access denial, free-model limits, and malformed JSON explicitly", async () => {
  await assert.rejects(
    generatePhoneStandPlan(input, { apiKey: "" }),
    (error) => error instanceof OpenRouterServiceError && error.status === 503
  );
  await assert.rejects(
    generatePhoneStandPlan(input, {
      apiKey: "test-key",
      fetchImpl: async () => new Response(
        JSON.stringify({ error: { message: "Forbidden" } }),
        { status: 403 }
      )
    }),
    (error) => error instanceof OpenRouterServiceError && error.code === "provider_access_denied"
  );
  await assert.rejects(
    generatePhoneStandPlan(input, {
      apiKey: "test-key",
      fetchImpl: async () => new Response(
        JSON.stringify({ error: { message: "Invalid API Key" } }),
        { status: 401 }
      )
    }),
    (error) => error instanceof OpenRouterServiceError && error.code === "invalid_api_key"
  );
  await assert.rejects(
    generatePhoneStandPlan(input, {
      apiKey: "test-key",
      fetchImpl: async () => new Response(
        JSON.stringify({ error: { message: "No free models available" } }),
        { status: 402 }
      )
    }),
    (error) => error instanceof OpenRouterServiceError && error.code === "free_model_unavailable"
  );
  await assert.rejects(
    generatePhoneStandPlan(input, {
      apiKey: "test-key",
      fetchImpl: async () => new Response("{}", {
        status: 429,
        headers: { "retry-after": "9" }
      })
    }),
    (error) => error instanceof OpenRouterServiceError && error.status === 429 && error.retryAfter === "9"
  );
  await assert.rejects(
    generatePhoneStandPlan(input, {
      apiKey: "test-key",
      fetchImpl: async () => rawProviderResponse({
        model: "openrouter/free",
        choices: [{ message: { content: null }, finish_reason: "length" }]
      })
    }),
    (error) =>
      error instanceof OpenRouterServiceError &&
      error.code === "missing_structured_content" &&
      error.message.includes("finish reason length")
  );
  await assert.rejects(
    generatePhoneStandPlan(input, {
      apiKey: "test-key",
      fetchImpl: async () => new Response("{", { status: 200 })
    }),
    (error) => error instanceof OpenRouterServiceError && error.code === "malformed_provider_json"
  );
});
