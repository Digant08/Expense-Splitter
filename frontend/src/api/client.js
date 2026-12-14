// Centralizing the base URL makes it easy to swap localhost for a deployed
// Render/Railway URL in Week 4 using Vite's VITE_API_URL env variable.
const API_BASE_URL = import.meta.env.VITE_API_URL || "http://localhost:8000";

const TOKEN_STORAGE_KEY = "iitr_splitwise_token";

export function getStoredToken() {
  return localStorage.getItem(TOKEN_STORAGE_KEY);
}

export function setStoredToken(token) {
  localStorage.setItem(TOKEN_STORAGE_KEY, token);
}

export function clearStoredToken() {
  localStorage.removeItem(TOKEN_STORAGE_KEY);
}

/**
 * Unified fetch wrapper that attaches the JWT Bearer header and converts
 * FastAPI error payloads into readable Error messages for the UI.
 */
export async function apiRequest(path, options = {}) {
  const token = getStoredToken();
  const headers = {
    "Content-Type": "application/json",
    ...(options.headers || {}),
  };

  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }

  const response = await fetch(`${API_BASE_URL}${path}`, {
    ...options,
    headers,
  });

  // Parse JSON safely even on empty responses (e.g., 204 No Content).
  const text = await response.text();
  const data = text ? JSON.parse(text) : null;

  if (!response.ok) {
    // FastAPI validation errors return detail as an array of { msg } objects;
    // custom HTTPExceptions return detail as a plain string.
    let message = "Something went wrong. Please try again.";
    if (data && typeof data.detail === "string") {
      message = data.detail;
    } else if (data && Array.isArray(data.detail) && data.detail.length > 0) {
      message = data.detail.map((err) => err.msg).join(", ");
    }
    const error = new Error(message);
    error.status = response.status;
    throw error;
  }

  return data;
}
