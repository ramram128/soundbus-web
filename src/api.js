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
export async function call(path, params = {}) {
  const qs = new URLSearchParams(
    Object.entries(params).filter(([, v]) => v !== "" && v != null && v !== false)
  ).toString();
  const url = `${BASE}${path}${qs ? "?" + qs : ""}`;
  const started = performance.now();
  try {
    const res = await fetch(url);
    const text = await res.text();
    let body = text;
    try {
      body = JSON.parse(text);
    } catch {
      /* not JSON */
    }
    return {
      ok: res.ok,
      status: res.status,
      ms: Math.round(performance.now() - started),
      url,
      requestId: res.headers.get("X-Request-Id"),
      body,
    };
  } catch (e) {
    return {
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

export function errorText(r) {
  if (r.error) return r.error;
  const e = r.body && r.body.error;
  return e ? `${e.message} (${e.code})` : `Request failed with status ${r.status}`;
}
