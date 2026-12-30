export const API_BASE = import.meta.env.VITE_API_URL || "http://127.0.0.1:8000";

function formatFieldName(field) {
  if (!field) return "";
  const clean = String(field).replace(/_/g, " ");
  return clean.charAt(0).toUpperCase() + clean.slice(1);
}

function cleanValidationMessage(msg) {
  if (!msg) return "Invalid input";
  return String(msg)
    .replace(/^Value error,\s*/i, "")
    .replace(/^value is not a valid email address:\s*/i, "Enter a valid email address — ");
}

function extractFieldErrors(detail) {
  if (!Array.isArray(detail)) return null;
  const map = {};
  for (const item of detail) {
    if (!item || typeof item !== "object") continue;
    const field = Array.isArray(item.loc) ? item.loc[item.loc.length - 1] : null;
    if (field && typeof field === "string" && !map[field]) {
      map[field] = cleanValidationMessage(item.msg);
    }
  }
  return Object.keys(map).length > 0 ? map : null;
}

function formatDetail(detail) {
  if (!detail) return "Something went wrong. Please try again.";
  if (typeof detail === "string") return detail;
  if (Array.isArray(detail) && detail.length > 0) {
    const messages = detail.map((item) => {
      const field = Array.isArray(item?.loc) ? item.loc[item.loc.length - 1] : null;
      const msg = cleanValidationMessage(item?.msg);
      return field ? `${formatFieldName(field)}: ${msg}` : msg;
    });
    return messages.join(" · ");
  }
  return "Request validation failed. Please review your input.";
}

export class ApiError extends Error {
  constructor(message, status = 0, fieldErrors = null) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.fieldErrors = fieldErrors;
  }
}

export async function apiRequest(path, { method = "GET", body, token } = {}) {
  const headers = {};
  if (body !== undefined) {
    headers["Content-Type"] = "application/json";
  }
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }

  let res;
  try {
    res = await fetch(`${API_BASE}${path}`, {
      method,
      headers,
      body: body !== undefined ? JSON.stringify(body) : undefined,
    });
  } catch {
    throw new ApiError("Unable to reach the ExtraPlate server at " + API_BASE, 0);
  }

  let data = null;
  const contentType = res.headers.get("content-type") || "";
  if (contentType.includes("application/json")) {
    data = await res.json();
  }

  if (!res.ok) {
    throw new ApiError(formatDetail(data?.detail), res.status, extractFieldErrors(data?.detail));
  }

  return data;
}
