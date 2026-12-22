import { useEffect, useState } from "react";
import { estimate, activeRule } from "../refund.js";
import { centsToRupees, clock, dayOf, prettyDate } from "../format.js";

function condition(row) {
  if (row.description) return row.description;
  const [h, m] = String(row.hoursBefore || "").split(":").map(Number);
  if (!Number.isFinite(h)) return "Time unavailable";
  if (!h && !m) return "Remaining time before departure";
  return `${h}h${m ? " " + m + "m" : ""} or more before departure`;
}

export function CancellationPolicy({ rows = [], windows = [], reference, total, compact = false }) {
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    if (!reference) return;
    const timer = setInterval(() => setNow(Date.now()), 15000);
    return () => clearInterval(timer);
  }, [reference]);
  const dated = windows.length > 0;
  const rules = dated ? windows : rows;
  if (!rules.length) return <p className="muted small">No cancellation terms available.</p>;
  const index = activeRule(rows, windows, reference, now);
  const amount = index >= 0 ? estimate(total, rules[index]) : null;
  const schedule = (
    <>
      {reference && <p className="muted small">Service departure {prettyDate(dayOf(reference))}, {clock(reference)} IST</p>}
      <table className="ptable">
        <thead><tr><th>When you cancel{dated ? " (IST)" : ""}</th><th>Charge</th><th>{total ? "Est. refund" : "Refund"}</th></tr></thead>
        <tbody>
          {rules.map((row, i) => {
            const refund = estimate(total, row);
            return (
              <tr key={i} className={i === index ? "refund-active" : ""}>
                <td>{condition(row)}{i === index && <strong> (now)</strong>}</td>
                <td>{Number(row.chargePercent)}%</td>
                <td>{refund != null ? centsToRupees(refund) : row.refundPercent != null ? Number(row.refundPercent) + "%" : "-"}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
      {total > 0 && <p className="muted small">Estimate for all active seats. The operator confirms the exact refund per seat before cancellation.</p>}
    </>
  );
  return (
    <div className="refund-policy">
      {amount != null && <div className="row between small"><span>Estimated refund now</span><b>{centsToRupees(amount)}</b></div>}
      {compact ? <details><summary>Cancellation policy</summary>{schedule}</details> : schedule}
    </div>
  );
}
