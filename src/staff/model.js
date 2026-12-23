import { ymd, addDays } from "../format.js";

export const day = (offset = 0) => addDays(ymd(new Date()), offset);
// Never send staff credentials to a customer-supplied ?api= override.
const base = import.meta.env.VITE_API_BASE ?? "/api";
export const sessionKey = "soundbus.staff." + base;

export async function staffRequest(path, method="GET", body, pdf=false) {
  const token = sessionStorage.getItem(sessionKey);
  const headers = {};
  if (token && path!=="/staff/login") headers.Authorization = "Bearer " + token;
  if (body) headers["Content-Type"] = "application/json";
  const res = await fetch(base+path, { method, headers, body: JSON.stringify(body), cache:"no-store", redirect:"error" });
  if (pdf && res.ok) {
    const type = pdf==="xlsx" ? "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" : "application/pdf";
    if (!res.headers.get("content-type")?.startsWith(type)) throw new Error("Document unavailable.");
    return res.blob();
  }
  const data = await res.json().catch(()=>null);
  if (!res.ok || !data) {
    const message = res.status===401 ? (path==="/staff/login" ? "Check your email and password." : "Session expired. Sign in again.")
      : res.status===429 ? "Too many attempts. Please try later."
      : data?.error?.message || "Unable to load staff data. Check your API connection.";
    throw Object.assign(new Error(message), {status:res.status});
  }
  return data;
}
