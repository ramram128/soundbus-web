import { useEffect, useRef, useState } from "react";
import { errorCode, errorText } from "./api.js";

const clock = (iso) => iso.slice(11, 16);
const rupees = (v) =>
  `₹${Number(v).toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
const NAME = /^[A-Za-z][A-Za-z .'-]{0,59}$/;
const MOBILE = /^[6-9][0-9]{9}$/;
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const newKey = () =>
  (crypto.randomUUID ? crypto.randomUUID() : String(Math.random()).slice(2) + Date.now()).replaceAll("-", "");

const WHY = {
  SEAT_UNAVAILABLE: "A seat was just taken by someone else. Go back, refresh the seats and pick again.",
  SEATS_LOCKED: "Those seats were just held by someone else. Go back and pick others.",
  BOOKING_DISABLED: "Booking is switched off on this server because it uses real Vaagai data.",
  TRIP_EXPIRED: "This search is too old. Search again.",
  GENDER_RULE: "A women-only or men-only seat needs a passenger of that gender.",
};
const explain = (r) => WHY[errorCode(r)] || errorText(r);

/* Step 2 of 3: who is travelling. Nothing is held until the button is pressed. */
export function Checkout({ trip, seats, board, drop, exec, onBooked, onBack }) {
  const [mobile, setMobile] = useState("");
  const [email, setEmail] = useState("");
  const [people, setPeople] = useState(() =>
    Object.fromEntries(
      seats.map((s) => [s.number, { name: "", age: "", gender: s.status === "female" ? "Female" : s.status === "male" ? "Male" : "" }])
    )
  );
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const attempt = useRef({ digest: "", key: "" });

  const set = (n, field, v) => setPeople((p) => ({ ...p, [n]: { ...p[n], [field]: v } }));
  const problems = [];
  if (!MOBILE.test(mobile)) problems.push("Enter a 10 digit mobile number");
  if (!EMAIL.test(email)) problems.push("Enter a valid email");
  for (const s of seats) {
    const p = people[s.number];
    if (!NAME.test(p.name.trim())) problems.push(`Seat ${s.number}: enter the passenger's name`);
    const age = Number(p.age);
    if (!Number.isInteger(age) || age < 1 || age > 120) problems.push(`Seat ${s.number}: age must be 1 to 120`);
    if (!p.gender) problems.push(`Seat ${s.number}: choose a gender`);
  }
  const total = seats.reduce((sum, s) => sum + Math.round(parseFloat(s.fare) * 100), 0);

  const submit = async () => {
    setError("");
    const body = {
      tripKey: trip.tripKey,
      boardingPointId: board,
      droppingPointId: drop,
      mobile,
      email: email.trim(),
      passengers: seats.map((s) => ({
        seat: s.number,
        name: people[s.number].name.trim(),
        age: Number(people[s.number].age),
        gender: people[s.number].gender,
      })),
    };
    // The same details reuse one key, so pressing twice or retrying after a network error never holds twice.
    const digest = JSON.stringify(body);
    if (attempt.current.digest !== digest) attempt.current = { digest, key: newKey() };
    setBusy(true);
    const r = await exec("POST", "/bookings", body, { "Idempotency-Key": attempt.current.key });
    setBusy(false);
    if (r.ok) onBooked(r.body);
    else setError(explain(r));
  };

  return (
    <div className="seatpanel">
      <div className="seathead">
        <b>Passenger details</b>
        <button className="link" onClick={onBack}>← Back to seats</button>
      </div>
      <div className="muted small" style={{ marginBottom: 10 }}>
        {trip.origin} → {trip.destination} · seats {seats.map((s) => s.number).join(", ")} · {rupees(total / 100)}
      </div>

      <div className="people">
        {seats.map((s) => {
          const p = people[s.number];
          const fixed = s.status === "female" || s.status === "male";
          return (
            <div className="person" key={s.number}>
              <div className="pseat">Seat {s.number}</div>
              <label className="field">
                <span>Name</span>
                <input value={p.name} maxLength={60} onChange={(e) => set(s.number, "name", e.target.value)} />
              </label>
              <label className="field narrow">
                <span>Age</span>
                <input inputMode="numeric" value={p.age} maxLength={3} onChange={(e) => set(s.number, "age", e.target.value.replace(/\D/g, ""))} />
              </label>
              <label className="field narrow">
                <span>Gender</span>
                <select value={p.gender} disabled={fixed} onChange={(e) => set(s.number, "gender", e.target.value)}>
                  <option value="">Choose</option>
                  <option>Male</option>
                  <option>Female</option>
                </select>
              </label>
              {fixed && <div className="muted small">{s.status === "female" ? "Women-only seat" : "Men-only seat"}</div>}
            </div>
          );
        })}
      </div>

      <div className="pickup">
        <label className="field">
          <span>Mobile number</span>
          <input inputMode="numeric" value={mobile} maxLength={10} placeholder="10 digits" onChange={(e) => setMobile(e.target.value.replace(/\D/g, ""))} />
        </label>
        <label className="field">
          <span>Email</span>
          <input type="email" value={email} maxLength={120} placeholder="for the ticket" onChange={(e) => setEmail(e.target.value)} />
        </label>
      </div>

      {error && <div className="error">{error}</div>}
      <div className="summary">
        <span className="muted small">{problems.length ? problems[0] : "Seats are held for a few minutes after this."}</span>
        <button className="primary" disabled={busy || problems.length > 0} onClick={submit}>
          {busy ? "Holding seats…" : `Hold seats · ${rupees(total / 100)}`}
        </button>
      </div>
    </div>
  );
}

const CHIP = {
  SEATS_HELD: ["Seats held", "warn"],
  CONFIRMING: ["Confirming…", "warn"],
  CONFIRMED: ["Confirmed", "good"],
  CANCELLED: ["Cancelled", "muted"],
  EXPIRED: ["Hold expired", "bad"],
  FAILED: ["Failed", "bad"],
};

/* The booking after the hold: countdown, confirm, ticket, driver, and per-seat cancel. */
export function BookingPanel({ booking, onUpdate, onClose, exec }) {
  const { data: b, token, receivedAt } = booking;
  const auth = { "X-Booking-Token": token };
  const [now, setNow] = useState(Date.now());
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");
  const [driver, setDriver] = useState(null);
  const [quote, setQuote] = useState(null); // { seat, result }
  const base = `/bookings/${b.id}`;

  const apply = (data) => onUpdate({ ...booking, data, receivedAt: Date.now() });
  const refresh = async (path = "") => {
    const r = await exec("GET", base + path, undefined, auth);
    if (r.ok) apply(r.body);
    else setError(explain(r));
    return r;
  };

  const holding = b.status === "SEATS_HELD";
  const left = holding ? Math.max(0, b.secondsLeft - Math.floor((now - receivedAt) / 1000)) : 0;
  useEffect(() => {
    if (!holding) return undefined;
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, [holding]);
  useEffect(() => {
    if (holding && left === 0) refresh();
  }, [holding, left === 0]);

  // Once confirmed, check the ticket with the supplier and look for driver details.
  useEffect(() => {
    if (b.status !== "CONFIRMED") return;
    (async () => {
      const r = await exec("GET", base + "/driver", undefined, auth);
      if (r.ok) setDriver(r.body);
    })();
  }, [b.status]);

  const confirm = async () => {
    setError("");
    setBusy("confirm");
    const r = await exec("POST", base + "/confirm", {}, auth);
    setBusy("");
    if (r.ok) apply(r.body);
    else setError(explain(r));
  };
  const preview = async (seat) => {
    setError("");
    setBusy("quote");
    const r = await exec("POST", base + "/cancel/preview", { seat }, auth);
    setBusy("");
    if (r.ok) setQuote({ seat, result: r.body });
    else setError(explain(r));
  };
  const cancel = async (seat) => {
    setError("");
    setBusy("cancel");
    const r = await exec("POST", base + "/cancel", { seat }, auth);
    setBusy("");
    setQuote(null);
    if (r.ok) apply(r.body.booking);
    else setError(explain(r));
  };

  const [label, tone] = CHIP[b.status] || [b.status, "muted"];
  const mm = String(Math.floor(left / 60)).padStart(2, "0");
  const ss = String(left % 60).padStart(2, "0");
  const refunded = b.cancellations.reduce((s, c) => s + Math.round(parseFloat(c.refund) * 100), 0);

  return (
    <section className="card booking">
      <div className="seathead">
        <h3 style={{ margin: 0 }}>
          Your booking <span className={`chip ${tone}`}>{label}</span>
        </h3>
        <button className="link" onClick={onClose}>{b.status === "SEATS_HELD" ? "Close (hold stays until it ends)" : "Close"}</button>
      </div>

      <div className="grid2">
        <div>
          <div className="title">{b.trip.origin} → {b.trip.destination}</div>
          <div className="muted">{b.trip.operatorName} · {b.trip.busType.trim()}</div>
          <div className="muted small">
            {b.travelDate} · departs {clock(b.trip.departure)} · arrives {clock(b.trip.arrival)}
          </div>
          <div className="small">Board: {clock(b.trip.boarding.time)} {b.trip.boarding.name}</div>
          <div className="small">Drop: {clock(b.trip.dropping.time)} {b.trip.dropping.name}</div>
          {b.pnr && <div className="pnr">PNR <b>{b.pnr}</b></div>}
        </div>
        <div className="amounts">
          <div className="price">{rupees(b.amounts.total)}</div>
          <div className="muted small">Fare {rupees(b.amounts.fare)}{Number(b.amounts.tax) ? ` (includes ${rupees(b.amounts.tax)} tax)` : ""}</div>
          {refunded > 0 && <div className="small good-text">Refunded so far: {rupees(refunded / 100)}</div>}
        </div>
      </div>

      <table className="plist">
        <thead>
          <tr><th>Seat</th><th>Passenger</th><th>Age</th><th>Gender</th><th>Fare</th><th /></tr>
        </thead>
        <tbody>
          {b.passengers.map((p) => (
            <tr key={p.seat} className={p.cancelled ? "gone" : ""}>
              <td><b>{p.seat}</b></td>
              <td>{p.name}</td>
              <td>{p.age}</td>
              <td>{p.gender}</td>
              <td>{rupees(p.fare)}</td>
              <td className="right">
                {p.cancelled ? (
                  <span className="muted small">cancelled</span>
                ) : b.status === "CONFIRMED" ? (
                  <button className="link" disabled={!!busy} onClick={() => preview(p.seat)}>Cancel seat</button>
                ) : null}
              </td>
            </tr>
          ))}
        </tbody>
      </table>

      {quote && (
        <div className="quote">
          <b>Cancel seat {quote.seat}?</b> Fare {rupees(quote.result.fare)} · charge {rupees(quote.result.charge)} ·{" "}
          <b>refund {rupees(quote.result.refund)}</b>
          <div className="row-actions">
            <button className="danger" disabled={busy === "cancel"} onClick={() => cancel(quote.seat)}>
              {busy === "cancel" ? "Cancelling…" : "Yes, cancel this seat"}
            </button>
            <button className="link" onClick={() => setQuote(null)}>Keep it</button>
          </div>
        </div>
      )}

      {holding && (
        <div className="holdbar">
          <div>
            Seats are held for <b className={left < 60 ? "bad-text" : ""}>{mm}:{ss}</b>. Confirm before the time ends.
          </div>
          {b.canConfirmWithoutPayment ? (
            <button className="primary" disabled={busy === "confirm" || left === 0} onClick={confirm}>
              {busy === "confirm" ? "Confirming…" : "Confirm booking (demo, no payment)"}
            </button>
          ) : (
            <button className="primary" disabled title="Payment is not built yet">Pay (coming next)</button>
          )}
        </div>
      )}
      {b.status === "EXPIRED" && <div className="error">The hold ran out. Close this and pick the seats again.</div>}
      {b.status === "FAILED" && <div className="error">The booking failed. Nothing was charged. Close this and try again.</div>}
      {b.status === "CONFIRMING" && (
        <div className="holdbar">
          <div>The supplier has not answered yet. Check again to see if the ticket went through.</div>
          <button className="primary" disabled={busy === "confirm"} onClick={confirm}>Check and confirm</button>
        </div>
      )}
      {error && <div className="error">{error}</div>}

      {b.status === "CONFIRMED" && (
        <div className="grid2 ticketinfo">
          <div>
            <h4>Cancellation policy</h4>
            <ul>
              {(b.cancellationPolicy || []).map((c) => (
                <li key={c.hoursBefore}>
                  {Number(c.hoursBefore.slice(0, 2)) > 0 ? `${c.hoursBefore.slice(0, 2)}h or more before` : "Under the last window"}: refund {c.refundPercent}%
                </li>
              ))}
            </ul>
          </div>
          <div>
            <h4>Driver</h4>
            {driver === null ? (
              <div className="muted small">Checking…</div>
            ) : driver.available ? (
              <div className="small">{driver.name || "—"}<br />{driver.phone || ""}<br />{driver.vehicle || ""}</div>
            ) : (
              <div className="muted small">Driver details are not shared yet. They usually appear close to departure.</div>
            )}
            <button className="link small" onClick={() => refresh("/ticket")}>Refresh ticket status</button>
          </div>
        </div>
      )}
      <div className="muted small">
        Your booking link is private to this browser. Booking id {b.id.slice(0, 8)}…
      </div>
    </section>
  );
}
