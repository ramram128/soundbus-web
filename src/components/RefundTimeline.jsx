import { rupees } from "../format.js";

const labels = {
  REQUESTED: "Refund requested", PENDING: "Gateway processing",
  PROCESSED: "Processed by Razorpay", FAILED: "Processing failed",
};
const date = new Intl.DateTimeFormat("en-IN", {
  day: "numeric", month: "short", year: "numeric", hour: "numeric", minute: "2-digit",
  second: "2-digit", timeZone: "Asia/Kolkata",
});

export function RefundTimeline({ refund }) {
  const { amount, status, seats, reference, timeline = [] } = refund;
  return <section className="refund-history">
    <div className="row between"><b>{seats.length ? "Seat " + seats.join(", ") : "Full booking"}</b>
      <strong>{rupees(amount)}</strong></div>
    <ol>{timeline.map(({ status, at }, i) => <li key={i} className={status.toLowerCase()}>
      <b>{labels[status] || status}</b>
      <time dateTime={at}>{date.format(new Date(at))} IST</time>
    </li>)}</ol>
    {reference && <div className="small muted">Reference {reference}</div>}
    {status === "PROCESSED" && <p className="small">Sent to the original payment method. Your bank may take more time to show the credit.</p>}
    {status === "FAILED" && <p className="small">If this remains unresolved, reply to your ticket email with your booking ID.</p>}
  </section>;
}
