const BASE = import.meta.env.VITE_API_BASE ?? "/api";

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
      error: "Cannot reach the backend. Is it running on port 3000?",
    };
  }
}

export function errorText(r) {
  if (r.error) return r.error;
  const e = r.body && r.body.error;
  return e ? `${e.message} (${e.code})` : `Request failed with status ${r.status}`;
}
