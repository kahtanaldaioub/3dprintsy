const defaultClientOrigins = "http://localhost:5173,http://127.0.0.1:5173";

export function getClientOrigins(value = defaultClientOrigins) {
  const origins = value.split(",").map((origin) => origin.trim()).filter(Boolean);
  if (!origins.length) {
    throw new Error("CLIENT_ORIGIN must contain at least one browser origin.");
  }
  return origins;
}

export function isTrustedClientOrigin(origin, allowedOrigins) {
  return !origin || allowedOrigins.includes(origin);
}
