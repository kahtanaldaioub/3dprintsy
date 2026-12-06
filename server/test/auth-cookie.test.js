import assert from "node:assert/strict";
import test from "node:test";
import { authCookieName, authCookieOptions, clearAuthCookie, readAuthCookie, setAuthCookie } from "../src/services/authCookie.js";

test("reads only the HttpOnly session cookie from a request", () => {
  const request = { get: () => `theme=dark; ${authCookieName}=signed.jwt.value` };
  assert.equal(readAuthCookie(request), "signed.jwt.value");
  assert.equal(readAuthCookie({ get: () => "theme=dark" }), "");
});

test("creates secure cookie options and rejects insecure cross-site cookies", () => {
  const originalNodeEnv = process.env.NODE_ENV;
  const originalSameSite = process.env.AUTH_COOKIE_SAME_SITE;
  try {
    process.env.NODE_ENV = "development";
    delete process.env.AUTH_COOKIE_SAME_SITE;
    assert.deepEqual(authCookieOptions(), {
      httpOnly: true,
      secure: false,
      sameSite: "lax",
      path: "/api"
    });
    process.env.AUTH_COOKIE_SAME_SITE = "none";
    assert.throws(() => authCookieOptions(), /requires production HTTPS/);
    process.env.NODE_ENV = "production";
    assert.equal(authCookieOptions().secure, true);
  } finally {
    if (originalNodeEnv === undefined) delete process.env.NODE_ENV;
    else process.env.NODE_ENV = originalNodeEnv;
    if (originalSameSite === undefined) delete process.env.AUTH_COOKIE_SAME_SITE;
    else process.env.AUTH_COOKIE_SAME_SITE = originalSameSite;
  }
});

test("sets and clears the same host-only session cookie", () => {
  const calls = [];
  const response = {
    cookie: (...args) => calls.push(["set", ...args]),
    clearCookie: (...args) => calls.push(["clear", ...args])
  };
  setAuthCookie(response, "signed.jwt.value");
  clearAuthCookie(response);
  assert.equal(calls[0][1], authCookieName);
  assert.equal(calls[0][2], "signed.jwt.value");
  assert.equal(calls[0][3].httpOnly, true);
  assert.equal(calls[0][3].maxAge, 7 * 24 * 60 * 60 * 1000);
  assert.deepEqual(calls[1][2], calls[0][3] && authCookieOptions());
});
