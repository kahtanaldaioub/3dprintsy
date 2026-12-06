export const authCookieName = "kothar_session";

const sessionLifetimeMs = 7 * 24 * 60 * 60 * 1000;

export function authCookieOptions() {
  const sameSite = (process.env.AUTH_COOKIE_SAME_SITE ?? "lax").toLowerCase();
  if (!["lax", "strict", "none"].includes(sameSite)) {
    throw new Error("AUTH_COOKIE_SAME_SITE must be lax, strict, or none.");
  }
  if (sameSite === "none" && process.env.NODE_ENV !== "production") {
    throw new Error("AUTH_COOKIE_SAME_SITE=none requires production HTTPS.");
  }
  return {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite,
    path: "/api"
  };
}

export function setAuthCookie(response, token) {
  response.cookie(authCookieName, token, {
    ...authCookieOptions(),
    maxAge: sessionLifetimeMs
  });
}

export function clearAuthCookie(response) {
  response.clearCookie(authCookieName, authCookieOptions());
}

export function readAuthCookie(request) {
  const prefix = `${authCookieName}=`;
  const cookies = (request.get("cookie") ?? "").split(";");
  const sessionCookie = cookies.map((cookie) => cookie.trim()).find((cookie) => cookie.startsWith(prefix));
  return sessionCookie?.slice(prefix.length) || "";
}
