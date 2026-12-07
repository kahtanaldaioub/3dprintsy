import assert from "node:assert/strict";
import test from "node:test";
import { generateCadPlan, OpenRouterServiceError, validateCadInput } from "../src/services/openrouter.js";

const input = {
  description: "A compact desk organizer with compartments for pens and small tools.",
  dimensionsMm: { width: 90, depth: 100, height: 80 },
  wallThicknessMm: 3,
  designPreferences: "Minimal form with rounded-looking edges.",
  printingRequirements: "FDM PLA, flat base, and no generated supports."
};

const plan = {
  geometry: {
    type: "difference",
    children: [
      { type: "cube", size: [60, 40, 20], center: false },
      {
        type: "translate",
        offset: [30, 20, -1],
        child: { type: "cylinder", height: 22, radius: 6, center: false, facets: 24 }
      }
    ]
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

test("validates general CAD input and rejects unsafe dimensions", () => {
  assert.deepEqual(validateCadInput(input), input);
  assert.equal(validateCadInput({ ...input, dimensionsMm: { ...input.dimensionsMm, width: 0 } }), null);
  assert.equal(validateCadInput({ ...input, unexpected: "extra" }), null);
});

test("requests OpenRouter JSON and validates generated CAD geometry", async () => {
  let capturedUrl;
  let capturedOptions;
  const result = await generateCadPlan(input, {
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
  assert.equal(body.max_tokens, 4000);
  assert.deepEqual(body.reasoning, { max_tokens: 512 });
  assert.equal(capturedOptions.headers["HTTP-Referer"], "http://localhost:5173");
  assert.equal(body.messages[1].content.includes("90"), true);
  assert.equal(body.messages[0].content.includes("Boolean nodes use type union"), true);
  assert.deepEqual(result.dimensionsMm, input.dimensionsMm);
  assert.equal(result.geometry.type, "difference");
});

test("rejects arbitrary code, malformed nodes, and geometry outside the requested bounds", async () => {
  for (const invalidPlan of [
    { geometry: { type: "cube", size: [60, 40, 20], center: false, sourceCode: "cube(1);" } },
    { geometry: { type: "import", path: "/etc/passwd" } },
    { geometry: { type: "translate", offset: [40, 20, 0], child: { type: "cube", size: [60, 40, 20], center: false } } }
  ]) {
    await assert.rejects(
      generateCadPlan(input, {
        apiKey: "test-key",
        fetchImpl: async () => providerResponse(invalidPlan)
      }),
      (error) => error instanceof OpenRouterServiceError && error.code === "invalid_geometry_plan"
    );
  }
});

test("accepts parsed JSON objects and text-block content from OpenRouter", async () => {
  const parsedResult = await generateCadPlan(input, {
    apiKey: "test-key",
    fetchImpl: async () => rawProviderResponse({
      choices: [{ message: { parsed: plan } }]
    })
  });
  assert.equal(parsedResult.geometry.type, "difference");

  const textBlockResult = await generateCadPlan(input, {
    apiKey: "test-key",
    fetchImpl: async () => rawProviderResponse({
      choices: [{
        message: {
          content: [{ type: "text", text: JSON.stringify(plan) }]
        }
      }]
    })
  });
  assert.equal(textBlockResult.geometry.children[0].type, "cube");

  const bomResponse = await generateCadPlan(input, {
    apiKey: "test-key",
    fetchImpl: async () => new Response(
      `\uFEFF${JSON.stringify({ choices: [{ message: { content: JSON.stringify(plan) } }] })}`,
      { status: 200, headers: { "content-type": "application/json" } }
    )
  });
  assert.equal(bomResponse.geometry.type, "difference");
});

test("maps missing keys, provider access denial, free-model limits, and malformed JSON explicitly", async () => {
  await assert.rejects(
    generateCadPlan(input, { apiKey: "" }),
    (error) => error instanceof OpenRouterServiceError && error.status === 503
  );
  await assert.rejects(
    generateCadPlan(input, {
      apiKey: "test-key",
      fetchImpl: async () => new Response(
        JSON.stringify({ error: { message: "Forbidden" } }),
        { status: 403 }
      )
    }),
    (error) => error instanceof OpenRouterServiceError && error.code === "provider_access_denied"
  );
  await assert.rejects(
    generateCadPlan(input, {
      apiKey: "test-key",
      fetchImpl: async () => new Response(
        JSON.stringify({ error: { message: "Invalid API Key" } }),
        { status: 401 }
      )
    }),
    (error) => error instanceof OpenRouterServiceError && error.code === "invalid_api_key"
  );
  await assert.rejects(
    generateCadPlan(input, {
      apiKey: "test-key",
      fetchImpl: async () => new Response(
        JSON.stringify({ error: { message: "No free models available" } }),
        { status: 402 }
      )
    }),
    (error) => error instanceof OpenRouterServiceError && error.code === "free_model_unavailable"
  );
  await assert.rejects(
    generateCadPlan(input, {
      apiKey: "test-key",
      fetchImpl: async () => new Response("{}", {
        status: 429,
        headers: { "retry-after": "9" }
      })
    }),
    (error) => error instanceof OpenRouterServiceError && error.status === 429 && error.retryAfter === "9"
  );
  await assert.rejects(
    generateCadPlan(input, {
      apiKey: "test-key",
      fetchImpl: async () => rawProviderResponse({
        model: "openrouter/free",
        choices: [{ message: { content: null }, finish_reason: "length" }]
      })
    }),
    (error) =>
      error instanceof OpenRouterServiceError &&
      error.code === "completion_truncated" &&
      error.message.includes("output limit")
  );
  await assert.rejects(
    generateCadPlan(input, {
      apiKey: "test-key",
      fetchImpl: async () => new Response("{", { status: 200 })
    }),
    (error) => error instanceof OpenRouterServiceError && error.code === "malformed_provider_json"
  );
  await assert.rejects(
    generateCadPlan(input, {
      apiKey: "test-key",
      fetchImpl: async () => new Response("<html>gateway error</html>", {
        status: 200,
        headers: { "content-type": "text/html; charset=utf-8" }
      })
    }),
    (error) =>
      error instanceof OpenRouterServiceError &&
      error.code === "malformed_provider_json" &&
      error.message.includes("HTTP 200, content type text/html")
  );
  await assert.rejects(
    generateCadPlan(input, {
      apiKey: "test-key",
      fetchImpl: async () => ({
        status: 200,
        ok: true,
        headers: new Headers({ "content-type": "application/json; charset=utf-8" }),
        text: async () => {
          throw new TypeError("Connection closed while reading.");
        }
      })
    }),
    (error) =>
      error instanceof OpenRouterServiceError &&
      error.code === "provider_response_unavailable" &&
      error.message.includes("HTTP 200, content type application/json")
  );
  await assert.rejects(
    generateCadPlan(input, {
      apiKey: "test-key",
      fetchImpl: async () => ({
        status: 200,
        ok: true,
        headers: new Headers({ "content-type": "application/json" }),
        text: async () => {
          throw new DOMException("The operation was aborted.", "AbortError");
        }
      })
    }),
    (error) =>
      error instanceof OpenRouterServiceError &&
      error.status === 504 &&
      error.code === "provider_timeout"
  );
});
