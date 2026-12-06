import axios from "axios";

export const API_URL = import.meta.env.VITE_API_URL ?? "http://localhost:4000/api";

const client = axios.create({
  baseURL: API_URL,
  headers: { Accept: "application/json" }
});

function requestError(error) {
  return new Error(error.response?.data?.message ?? error.message ?? "The request could not be completed.");
}

export async function api(path, token, options = {}) {
  try {
    const response = await client.request({
      url: path,
      method: options.method ?? "GET",
      data: options.body,
      headers: {
        ...options.headers,
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
        ...(options.body && !(options.body instanceof FormData) ? { "Content-Type": "application/json" } : {})
      }
    });
    return response.data;
  } catch (error) {
    throw requestError(error);
  }
}

export async function fetchModelFile(modelId, token) {
  try {
    const response = await client.get(`/models/${modelId}/file`, {
      headers: { Authorization: `Bearer ${token}` },
      responseType: "arraybuffer"
    });
    return response.data;
  } catch (error) {
    const data = error.response?.data;
    if (data instanceof ArrayBuffer) {
      try {
        const payload = JSON.parse(new TextDecoder().decode(data));
        throw new Error(payload.message ?? error.message);
      } catch (parseError) {
        if (parseError instanceof SyntaxError) throw requestError(error);
        throw parseError;
      }
    }
    throw requestError(error);
  }
}
