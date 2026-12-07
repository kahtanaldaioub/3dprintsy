export class PrintabilityServiceError extends Error {
  constructor(status, message, retryAfter = null) {
    super(message);
    this.name = "PrintabilityServiceError";
    this.status = status;
    this.retryAfter = retryAfter;
  }
}

export async function requestPrintabilityAnalysis({
  serviceUrl,
  apiKey,
  contents,
  filename,
  fetchImpl = fetch
}) {
  if (apiKey.length < 32) {
    throw new PrintabilityServiceError(
      503,
      "Printability analysis requires the same random AI_SERVICE_API_KEY of at least 32 characters on the API and Python service."
    );
  }

  const form = new FormData();
  form.append(
    "model",
    new Blob([contents], {
      type: filename.toLowerCase().endsWith(".obj") ? "text/plain" : "model/stl"
    }),
    filename
  );

  let serviceResponse;
  try {
    serviceResponse = await fetchImpl(`${serviceUrl}/analyze`, {
      method: "POST",
      body: form,
      headers: { "X-Service-Key": apiKey },
      signal: AbortSignal.timeout(60_000)
    });
  } catch (error) {
    const timedOut = error.name === "TimeoutError";
    throw new PrintabilityServiceError(
      timedOut ? 504 : 503,
      timedOut
        ? "Printability analysis took too long. Please try again."
        : "Printability analysis is unavailable. Make sure the Python service is running."
    );
  }

  let result;
  try {
    result = await serviceResponse.json();
  } catch {
    result = null;
  }
  if (!serviceResponse.ok) {
    const detail =
      typeof result?.detail === "string"
        ? result.detail
        : "Printability analysis could not process this model.";
    const status = serviceResponse.status === 429
      ? 429
      : serviceResponse.status === 413
        ? 413
        : serviceResponse.status < 500
          ? 422
          : 502;
    throw new PrintabilityServiceError(
      status,
      detail,
      status === 429 ? serviceResponse.headers.get("retry-after") ?? "5" : null
    );
  }
  if (!result || typeof result !== "object" || Array.isArray(result)) {
    throw new PrintabilityServiceError(
      502,
      "Printability analysis returned an invalid response."
    );
  }
  return result;
}
