import assert from "node:assert/strict";
import test from "node:test";
import { getClientOrigins } from "../src/services/clientOrigins.js";

test("allows both local Vite hostnames by default", () => {
  assert.deepEqual(getClientOrigins(), [
    "http://localhost:5173",
    "http://127.0.0.1:5173"
  ]);
});

test("parses configured origins and rejects an empty allowlist", () => {
  assert.deepEqual(
    getClientOrigins("https://store.example.com, https://admin.example.com "),
    ["https://store.example.com", "https://admin.example.com"]
  );
  assert.throws(() => getClientOrigins(" , "), /CLIENT_ORIGIN must contain/);
});
