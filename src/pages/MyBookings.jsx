import { useEffect, useState } from "react";
import { useApp } from "../store.jsx";
import { clock, explain, prettyDate, rupees, today } from "../format.js";
import { navigate } from "../router.js";
import { PageIntro } from "../components/PageIntro.jsx";

const TONE = { CONFIRMED: "good", EXPIRED: "bad", FAILED: "bad", CANCELLED: "muted", REFUNDED: "muted" };
const LABEL = { SEATS_HELD: "Awaiting payment", PAYMENT_PENDING: "Awaiting payment", PAID: "Paid", CONFIRMING: "Confirming", CONFIRMED: "Confirmed", CANCELLED: "Cancelled", REFUND_PENDING: "Refund in progress", REFUNDED: "Refunded", EXPIRED: "Expired", FAILED: "Failed" };
const TABS = [
  ["all", "All", () => true],
  ["upcoming", "Upcoming", (b) => b.status === "CONFIRMED" && b.travelDate >= today()],
  ["past", "Completed", (b) => b.status === "CONFIRMED" && b.travelDate < today()],
  ["cancelled", "Cancelled", (b) => ["CANCELLED", "REFUNDED", "REFUND_PENDING"].includes(b.status)],
];

export default function MyBookings({ mode }) {
  const { exec, user, requireLogin } = useApp();
  const [rows, setRows] = useState(null);
  const [error, setError] = useState("");
  const [tab, setTab] = useState("all");
  const [term, setTerm] = useState("");

  useEffect(() => {
    if (!user) return;
    exec("GET", "/bookings").then((r) => (r.ok ? setRows(r.body) : setError(explain(r))));
  }, [user]);

  if (!user)
    return (
      <div className="wrap section">
        <div className="empty">
          <b>Log in to see your bookings</b>
          <p><button className="btn" onClick={() => requireLogin().catch(() => {})}>Log in</button></p>
        </div>
      </div>
    );
  const filter = TABS.find((t) => t[0] === tab)[2];
  const shown = (rows || []).filter(filter).filter((b) => {
    if (mode === "cancel") return b.status === "CONFIRMED" && b.travelDate >= today();
    if (mode === "search") return [b.pnr, b.id, b.origin, b.destination, b.travelDate].join(" ").toLowerCase().includes(term.trim().toLowerCase());
    return true;
  });
  return (
    <div className={mode ? "account-trips" : "wrap section narrowpage"}>
      {mode === "search" && <label className="field">Filter my bookings<input type="search" value={term} onChange={e => setTerm(e.target.value)} placeholder="City or YYYY-MM-DD" /></label>}
      {!mode && <>
      <PageIntro back="#/" backLabel="Home" pill="YOUR TRIPS" title="My bookings" sub="Upcoming, completed and cancelled trips." />
      <div className="sorts">
        {TABS.map(([k, label]) => <button key={k} className={tab === k ? "on" : ""} onClick={() => setTab(k)}>{label}</button>)}
      </div>
      </>}
      {error && <div className="error">{error}</div>}
      {!rows && !error && [0, 1].map((i) => <div key={i} className="skeleton" />)}
      {rows && shown.length === 0 && <div className="empty">No bookings here yet.</div>}
      {shown.map((b) => (
        <button key={b.id} className="mybook" onClick={() => navigate(`/booking/${b.id}`)}>
          <div>
            <b>{b.origin} → {b.destination}</b>
            <div className="muted small">{prettyDate(b.travelDate)}{b.departure ? ` · departs ${clock(b.departure)}` : ""} · seats {b.seats.join(", ")}</div>
            {b.pnr && <div className="muted small">PNR {b.pnr}</div>}
          </div>
          <div className="right">
            <b>{rupees(b.total)}</b>
            <div><span className={`chip2 ${TONE[b.status] || "warn"}`}>{LABEL[b.status] || b.status}</span></div>
          </div>
        </button>
      ))}
    </div>
  );
}
