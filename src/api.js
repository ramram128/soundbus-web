import { getToken } from "./auth.js";

const DEFAULT_BASE = import.meta.env.VITE_API_BASE ?? "/api";

// run-backend.bat prints a link like  https://soundbus-web.vercel.app/?api=https://xxxx.trycloudflare.com
// The address is remembered in this browser. Only a free Cloudflare tunnel or a local address is accepted,
// so a crafted link cannot point the site at an arbitrary server.
const ALLOWED = /^(https:\/\/[a-z0-9-]+\.trycloudflare\.com|http:\/\/(localhost|127\.0\.0\.1)(:\d{2,5})?)$/;

function chooseBase() {
  try {
    const url = new URL(window.location.href);
    const wanted = url.searchParams.get("api");
    if (wanted !== null) {
      const clean = wanted.trim().replace(/\/+$/, "");
      if (wanted === "reset") localStorage.removeItem("apiBase");
      else if (ALLOWED.test(clean)) localStorage.setItem("apiBase", clean);
      url.searchParams.delete("api");
      window.history.replaceState(null, "", url.pathname + url.search + url.hash);
    }
    const saved = localStorage.getItem("apiBase");
    if (saved && ALLOWED.test(saved)) return saved;
  } catch {
    /* storage or URL not available: use the default */
  }
  return DEFAULT_BASE;
}

export const BASE = chooseBase();
export const usingCustomBase = BASE !== DEFAULT_BASE;
export function resetBase() {
  try {
    localStorage.removeItem("apiBase");
  } catch {
    /* ignore */
  }
  window.location.reload();
}

// Every call returns the same shape so the UI (and the debug panel) can show it as-is.
async function request(method, path, params = {}, body = undefined, headers = {}) {
  const qs = new URLSearchParams(
    Object.entries(params).filter(([, v]) => v !== "" && v != null && v !== false)
  ).toString();
  const url = `${BASE}${path}${qs ? "?" + qs : ""}`;
  const started = performance.now();
  const token = getToken();
  const login = token ? { Authorization: `Bearer ${token}` } : {};
  const sent = body === undefined ? { ...login, ...headers } : { "Content-Type": "application/json", ...login, ...headers };
  try {
    const res = await fetch(url, {
      method,
      headers: sent,
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    let parsed;
    if (res.ok && path.endsWith("/ticket.pdf") && res.headers.get("Content-Type")?.startsWith("application/pdf")) {
      parsed = await res.blob();
    } else {
      const text = await res.text();
      try {
        parsed = JSON.parse(text);
      } catch {
        parsed = text;
      }
    }
    return {
      method,
      ok: res.ok,
      status: res.status,
      ms: Math.round(performance.now() - started),
      url,
      requestId: res.headers.get("X-Request-Id"),
      body: parsed,
    };
  } catch (e) {
    return {
      method,
      ok: false,
      status: 0,
      ms: Math.round(performance.now() - started),
      url,
      requestId: null,
      body: null,
      error: "Cannot reach the backend. Start it with run-backend.bat and open the link it prints.",
    };
  }
}

export const call = (path, params = {}, headers = {}) => request("GET", path, params, undefined, headers);
export const send = (method, path, body, headers = {}) => request(method, path, {}, body, headers);

export function errorCode(r) {
  return (r.body && r.body.error && r.body.error.code) || "";
}

export function errorText(r) {
  if (r.error) return r.error;
  const e = r.body && r.body.error;
  return e ? `${e.message} (${e.code})` : `Request failed with status ${r.status}`;
}

export async function downloadTicket(id) {
  const token = getToken();
  if (!token) throw new Error("Log in again to download your ticket.");
  const res = await fetch(`${BASE}/bookings/${id}/ticket.pdf`, {
    headers: { Authorization: `Bearer ${token}` }, cache: "no-store",
  });
  if (!res.ok || !res.headers.get("content-type")?.startsWith("application/pdf")) {
    throw new Error("Ticket unavailable. Refresh the booking and check its status.");
  }
  const link = document.createElement("a");
  link.href = URL.createObjectURL(await res.blob());
  link.download = `SoundBus-${id}.pdf`;
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(link.href), 60000);
}
