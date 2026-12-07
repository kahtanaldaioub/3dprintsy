import assert from "node:assert/strict";
import test from "node:test";
import { PrintabilityServiceError, requestPrintabilityAnalysis } from "../src/services/printability.js";

const analysis = {
  status: "pass",
  dimensions_mm: [90, 100, 80],
  triangle_count: 12,
  issues: []
};

test("forwards the generated STL and shared key to the existing analysis service", async () => {
  let capturedUrl;
  let capturedOptions;
  const result = await requestPrintabilityAnalysis({
    serviceUrl: "http://127.0.0.1:8000",
    apiKey: "a".repeat(32),
    contents: Buffer.from("stl"),
    filename: "stand.stl",
    fetchImpl: async (url, options) => {
      capturedUrl = url;
      capturedOptions = options;
      return new Response(JSON.stringify(analysis), { status: 200 });
    }
  });

  assert.equal(capturedUrl, "http://127.0.0.1:8000/analyze");
  assert.equal(capturedOptions.headers["X-Service-Key"], "a".repeat(32));
  assert.equal(capturedOptions.body.get("model").name, "stand.stl");
  assert.deepEqual(result, analysis);
});

test("maps rejected service credentials and invalid responses explicitly", async () => {
  await assert.rejects(
    requestPrintabilityAnalysis({
      serviceUrl: "http://127.0.0.1:8000",
      apiKey: "short",
      contents: Buffer.from("stl"),
      filename: "stand.stl"
    }),
    (error) => error instanceof PrintabilityServiceError && error.status === 503
  );
  await assert.rejects(
    requestPrintabilityAnalysis({
      serviceUrl: "http://127.0.0.1:8000",
      apiKey: "a".repeat(32),
      contents: Buffer.from("stl"),
      filename: "stand.stl",
      fetchImpl: async () => new Response(JSON.stringify({ detail: "Invalid key." }), { status: 401 })
    }),
    (error) => error instanceof PrintabilityServiceError && error.status === 422
  );
  await assert.rejects(
    requestPrintabilityAnalysis({
      serviceUrl: "http://127.0.0.1:8000",
      apiKey: "a".repeat(32),
      contents: Buffer.from("stl"),
      filename: "stand.stl",
      fetchImpl: async () => new Response("not-json", { status: 200 })
    }),
    (error) => error instanceof PrintabilityServiceError && error.status === 502
  );
});
