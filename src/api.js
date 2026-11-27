import { handleLocalApi } from "./localStore.js";

const TOKEN_KEY = "todoapp.token";

let memoryToken = null;

export function getToken() {
  if (memoryToken) return memoryToken;
  try {
    if (typeof sessionStorage !== "undefined") {
      const s = sessionStorage.getItem(TOKEN_KEY);
      if (s) {
        memoryToken = s;
        return s;
      }
    }
    if (typeof localStorage !== "undefined") {
      const l = localStorage.getItem(TOKEN_KEY);
      if (l) {
        memoryToken = l;
        return l;
      }
    }
  } catch {
    /* ignore storage errors */
  }
  return null;
}

export function setToken(token) {
  memoryToken = token || null;
  try {
    if (token) {
      if (typeof sessionStorage !== "undefined") sessionStorage.setItem(TOKEN_KEY, token);
      if (typeof localStorage !== "undefined") localStorage.setItem(TOKEN_KEY, token);
    } else {
      if (typeof sessionStorage !== "undefined") sessionStorage.removeItem(TOKEN_KEY);
      if (typeof localStorage !== "undefined") localStorage.removeItem(TOKEN_KEY);
    }
  } catch {
    /* ignore storage errors */
  }
}

export async function api(path, { method = "GET", body } = {}) {
  // If in browser or localStorage is available, handle locally for 100% reliable persistence
  if (typeof window !== "undefined" || typeof localStorage !== "undefined") {
    const token = getToken();
    return await handleLocalApi(path, { method, body, token });
  }

  const headers = {};
  const token = getToken();
  if (token) headers.Authorization = `Bearer ${token}`;
  if (body !== undefined) headers["Content-Type"] = "application/json";

  const res = await fetch(`/api${path}`, {
    method,
    headers,
    body: body !== undefined ? JSON.stringify(body) : undefined
  });

  let data = null;
  try {
    data = await res.json();
  } catch {
    /* empty or non-JSON response */
  }

  if (!res.ok) {
    const error = new Error((data && data.error) || `Request failed (${res.status})`);
    error.status = res.status;
    throw error;
  }
  return data;
}
