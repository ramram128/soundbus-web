export const cents = value => Math.round(Number(value || 0) * 100);
export const route = b => [b.origin, b.destination].filter(Boolean).join(" → ") || "Journey unavailable";
export const refunds = b => b.payments.flatMap(p => p.refunds);
export const receipts = b => [...b.payments, ...b.cancellations, ...refunds(b)].filter(r => r.receipt);
export const istDay = iso => iso ? new Date(Date.parse(iso) + 19800000).toISOString().slice(0, 10) : "";

export function mode(b) {
  if (b.training) return "Training";
  if (!b.payments.length) return "No payment";
  const modes = new Set(b.payments.map(p => p.mode));
  if (modes.size !== 1) return "Mixed";
  return { test: "Test", live: "Live" }[b.payments[0].mode] || "Unverified";
}

export function amounts(b) {
  const paid = b.payments.reduce((sum,p) => sum + (p.receipt ? cents(p.amount) : 0), 0);
  const returned = refunds(b).reduce((sum,r) => sum + (r.status === "PROCESSED" ? cents(r.amount) : 0), 0);
  const pending = refunds(b).reduce((sum,r) => sum + (r.status === "PENDING" ? cents(r.amount) : 0), 0);
  return {paid, returned, pending, net:paid-returned};
}

export function matches(b, filters) {
  const {search, from, to, date, status, operator, supplier, payment, refund, environment} = filters;
  if (environment && mode(b)!==environment || operator && b.operator!==operator ||
      supplier && b.supplier!==supplier || status && b.status!==status ||
      (payment || filters.method) && !b.payments.some(p=>(!payment || p.status===payment) && (!filters.method || p.method===filters.method)) ||
      refund && !refunds(b).some(r=>r.status===refund)) return false;
  const dates = date==="payment" ? b.payments.map(p=>istDay(p.captured)).filter(Boolean)
    : date==="travel" ? [b.travelDate] : [b.date];
  if ((from || to) && !dates.some(d=>(!from || d>=from) && (!to || d<=to))) return false;
  if (!search?.trim()) return true;
  const terms = [b.id,b.pnr,b.name,b.mobile,b.email,b.contact.email,b.contact.mobile,b.coupon,route(b),b.operator,
    ...b.payments.flatMap(p=>[p.id,p.reference,p.order]),...refunds(b).flatMap(r=>[r.id,r.reference]),
    ...receipts(b).map(r=>r.receipt)];
  return terms.join(" ").toLowerCase().includes(search.trim().toLowerCase());
}
