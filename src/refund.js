// Prices are in paise. The supplier quote remains authoritative.
export function estimate(total, rule) {
  if (!Number.isSafeInteger(total) || total <= 0) return null;
  const raw = rule.refundPercent ?? rule.chargePercent;
  if (!/^\d+(?:\.\d{1,2})?$/.test(String(raw)) || Number(raw) > 100) return null;
  const rate = Math.round(Number(raw) * 100);
  return Math.round(total * (rule.refundPercent == null ? 10000 - rate : rate) / 10000);
}

export function activeRule(rows, windows, reference, now) {
  if (!reference || !/(Z|[+-]\d\d:\d\d)$/.test(reference)) return -1;
  const remaining = (Date.parse(reference) - now) / 1000;
  if (!(remaining > 0) || (windows.length && windows.length !== rows.length)) return -1;
  let previous = Infinity;
  let current = -1;
  for (const [i, row] of rows.entries()) {
    if (!/^\d+:[0-5]\d:[0-5]\d$/.test(row.hoursBefore)) return -1;
    if (windows.length && Number(windows[i].chargePercent) !== Number(row.chargePercent)) return -1;
    const [h, m, s] = row.hoursBefore.split(":").map(Number);
    const threshold = h * 3600 + m * 60 + s;
    if (threshold >= previous) return -1;
    if (remaining >= threshold && current < 0) current = i;
    previous = threshold;
  }
  return current;
}
