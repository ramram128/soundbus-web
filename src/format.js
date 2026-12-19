const pad = (n) => String(n).padStart(2, "0");

// The backend sends times in India time as text. Slice the text so the browser's timezone never shifts them.
export const clock = (iso) => (iso || "").slice(11, 16);
export const dayOf = (iso) => (iso || "").slice(0, 10);
export const hours = (m) => `${Math.floor(m / 60)}h ${pad(m % 60)}m`;
export const cents = (v) => Math.round(parseFloat(v || 0) * 100);

export function rupees(v) {
  const n = Number(v);
  const whole = Number.isInteger(n);
  return "₹" + n.toLocaleString("en-IN", { minimumFractionDigits: whole ? 0 : 2, maximumFractionDigits: 2 });
}
export const centsToRupees = (c) => rupees(c / 100);

export const ymd = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
export const today = () => ymd(new Date());
export function addDays(s, n) {
  const d = new Date(s + "T12:00:00");
  d.setDate(d.getDate() + n);
  return ymd(d);
}
export function prettyDate(s) {
  return new Date(s + "T12:00:00").toLocaleDateString("en-IN", { weekday: "short", day: "numeric", month: "short" });
}

export const BUCKETS = [
  ["night", "Before 6 AM"],
  ["morning", "6 AM to 12 PM"],
  ["afternoon", "12 PM to 6 PM"],
  ["evening", "After 6 PM"],
];
export function bucket(hhmm) {
  const h = Number(hhmm.slice(0, 2));
  return h < 6 ? "night" : h < 12 ? "morning" : h < 18 ? "afternoon" : "evening";
}

export const newKey = () =>
  (crypto.randomUUID ? crypto.randomUUID() : String(Math.random()).slice(2) + Date.now()).replaceAll("-", "");

// Plain words for the codes the backend answers with.
const WHY = {
  SEAT_UNAVAILABLE: "A seat was just taken by someone else. Go back, pick again and refresh the seats.",
  SEATS_LOCKED: "Those seats were just held by someone else. Go back and pick others.",
  BOOKING_DISABLED: "Booking is switched off on this server.",
  TRIP_EXPIRED: "This search is too old. Please search again.",
  GENDER_RULE: "A women-only or men-only seat needs a passenger of that gender.",
  UNAUTHORIZED: "Please log in again.",
  PAYMENTS_DISABLED: "Payments are not set up on this server yet.",
  TEST_PAYMENT_BLOCKED: "Paying is switched off to avoid buying real tickets with test money.",
  HOLD_EXPIRED: "The seat hold ran out. Please select the seats again.",
  PAYMENT_MISMATCH: "The payment could not be verified. If money was taken it will be refunded.",
  PAYMENT_NOT_DONE: "The payment is not complete yet. Try again in a moment.",
  PAYMENT_GATEWAY: "The payment service had a problem. Nothing was lost. Check your booking in a minute.",
  PAYMENT_TIMEOUT: "The payment service was slow. Check your booking in a minute before paying again.",
  OTP_WAIT: "Please wait about 30 seconds before asking for another code.",
  OTP_LIMIT: "Too many codes were asked for this number. Try again in an hour.",
  OTP_INVALID: "That code is wrong or has expired. Check it, or ask for a new one.",
  SMS_NOT_CONFIGURED: "This server cannot send codes yet.",
};
export function explain(r) {
  if (r.error) return r.error;
  const code = r.body && r.body.error && r.body.error.code;
  if (code && WHY[code]) return WHY[code];
  return r.body && r.body.error ? r.body.error.message : `Something went wrong (status ${r.status}).`;
}
export const errorCode = (r) => (r.body && r.body.error && r.body.error.code) || "";
