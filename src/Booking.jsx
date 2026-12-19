import { useEffect, useRef, useState } from "react";
import { errorCode, errorText } from "./api.js";

const clock = (iso) => iso.slice(11, 16);
const rupees = (v) =>
  `₹${Number(v).toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
const NAME = /^[A-Za-z][A-Za-z .'-]{0,59}$/;
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const newKey = () =>
  (crypto.randomUUID ? crypto.randomUUID() : String(Math.random()).slice(2) + Date.now()).replaceAll("-", "");

const WHY = {
  SEAT_UNAVAILABLE: "A seat was just taken by someone else. Go back, refresh the seats and pick again.",
  SEATS_LOCKED: "Those seats were just held by someone else. Go back and pick others.",
  BOOKING_DISABLED: "Booking is switched off on this server because it uses real Vaagai data.",
  TRIP_EXPIRED: "This search is too old. Search again.",
  GENDER_RULE: "A women-only or men-only seat needs a passenger of that gender.",
  UNAUTHORIZED: "Please log in again.",
  PAYMENTS_DISABLED: "Payments are not set up on this server yet.",
  TEST_PAYMENT_BLOCKED: "This server uses test payments and the real bus supplier, so paying is switched off to avoid buying real tickets with test money.",
  HOLD_EXPIRED: "The seat hold ran out. Close this and pick the seats again.",
  PAYMENT_MISMATCH: "The payment could not be verified. If money was taken it will be refunded.",
  PAYMENT_NOT_DONE: "The payment is not complete yet. Try again in a moment.",
  PAYMENT_GATEWAY: "The payment service had a problem. Nothing was lost: try again, or check your booking in a minute.",
  PAYMENT_TIMEOUT: "The payment service was slow. Check your booking in a minute before paying again.",
};
const explain = (r) => WHY[errorCode(r)] || errorText(r);

/* Step 2 of 3: who is travelling. Nothing is held until the button is pressed. */
export function Checkout({ trip, seats, board, drop, exec, user, saved, onBooked, onBack }) {
  const [email, setEmail] = useState(user.email || "");
  const [remember, setRemember] = useState(true);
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
  if (!EMAIL.test(email)) problems.push("Enter a valid email");
  for (const s of seats) {
    const p = people[s.number];
    if (!NAME.test(p.name.trim())) problems.push(`Seat ${s.number}: enter the passenger's name`);
    const age = Number(p.age);
    if (!Number.isInteger(age) || age < 1 || age > 120) problems.push(`Seat ${s.number}: age must be 1 to 120`);
    if (!p.gender) problems.push(`Seat ${s.number}: choose a gender`);
  }
  const total = seats.reduce((sum, s) => sum + Math.round(parseFloat(s.fare) * 100) + Math.round(parseFloat(s.tax || 0) * 100), 0);

  const submit = async () => {
    setError("");
    const body = {
      tripKey: trip.tripKey,
      boardingPointId: board,
      droppingPointId: drop,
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
    if (r.ok) {
      if (remember) {
        // Keep these passengers for next time. A failure here must never get in the way of the booking.
        for (const s of seats) {
          const p = people[s.number];
          exec("POST", "/passengers", { name: p.name.trim(), age: Number(p.age), gender: p.gender });
        }
      }
      onBooked(r.body);
    } else setError(explain(r));
  };
  const fill = (number, id) => {
    const found = saved.find((x) => x.id === id);
    if (found) setPeople((p) => ({ ...p, [number]: { name: found.name, age: String(found.age), gender: found.gender } }));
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
              {saved.length > 0 && (
                <label className="field saved">
                  <span>Saved passenger</span>
                  <select value="" onChange={(e) => fill(s.number, e.target.value)}>
                    <option value="">Choose…</option>
                    {saved.map((x) => (
                      <option key={x.id} value={x.id}>{x.name}, {x.age}</option>
                    ))}
                  </select>
                </label>
              )}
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
          <span>Mobile number (your login)</span>
          <input value={user.mobile} disabled />
        </label>
        <label className="field">
          <span>Email</span>
          <input type="email" value={email} maxLength={120} placeholder="for the ticket" onChange={(e) => setEmail(e.target.value)} />
        </label>
      </div>
      <label className="check" style={{ marginTop: 10 }}>
        <input type="checkbox" checked={remember} onChange={(e) => setRemember(e.target.checked)} />
        Save these passengers for next time
      </label>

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
  PAYMENT_PENDING: ["Awaiting payment", "warn"],
  PAID: ["Paid", "warn"],
  CONFIRMING: ["Confirming…", "warn"],
  CONFIRMED: ["Confirmed", "good"],
  CANCELLED: ["Cancelled", "muted"],
  REFUND_PENDING: ["Refund in progress", "warn"],
  REFUNDED: ["Refunded", "muted"],
  EXPIRED: ["Hold expired", "bad"],
  FAILED: ["Failed", "bad"],
};

// Razorpay's Checkout script is loaded only when someone pays.
let checkoutLoading = null;
function loadCheckout() {
  if (window.Razorpay) return Promise.resolve();
  if (!checkoutLoading) {
    checkoutLoading = new Promise((resolve, reject) => {
      const el = document.createElement("script");
      el.src = "https://checkout.razorpay.com/v1/checkout.js";
      el.async = true;
      el.onload = resolve;
      el.onerror = () => {
        checkoutLoading = null;
        reject(new Error("Could not load the payment window"));
      };
      document.body.appendChild(el);
    });
  }
  return checkoutLoading;
}

/* The booking after the hold: countdown, pay, ticket, driver, and per-seat cancel with a refund. */
export function BookingPanel({ booking, onUpdate, onClose, exec, config }) {
  const { data: b, receivedAt } = booking;
  const [now, setNow] = useState(Date.now());
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");
  const [driver, setDriver] = useState(null);
  const [quote, setQuote] = useState(null); // { seat, result }
  const base = `/bookings/${b.id}`;

  const apply = (data) => onUpdate({ data, receivedAt: Date.now() });
  const refresh = async (path = "") => {
    const r = await exec("GET", base + path);
    if (r.ok) apply(r.body);
    else setError(explain(r));
    return r;
  };

  const holding = b.status === "SEATS_HELD" || b.status === "PAYMENT_PENDING";
  const left = holding ? Math.max(0, b.secondsLeft - Math.floor((now - receivedAt) / 1000)) : 0;
  useEffect(() => {
    if (!holding) return undefined;
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, [holding]);
  useEffect(() => {
    if (holding && left === 0) refresh();
  }, [holding, left === 0]);

  // Once confirmed, look for driver details.
  useEffect(() => {
    if (b.status !== "CONFIRMED") return;
    (async () => {
      const r = await exec("GET", base + "/driver");
      if (r.ok) setDriver(r.body);
    })();
  }, [b.status]);

  const pay = async () => {
    setError("");
    setBusy("pay");
    const o = await exec("POST", base + "/pay", {});
    if (!o.ok) {
      setBusy("");
      setError(explain(o));
      return;
    }
    try {
      await loadCheckout();
    } catch (e) {
      setBusy("");
      setError(e.message);
      return;
    }
    refresh(); // the booking now says "awaiting payment"
    const info = o.body;
    const box = new window.Razorpay({
      key: info.keyId,
      amount: info.amount,
      currency: info.currency,
      name: "Sound Bus",
      description: `${b.trip.origin} to ${b.trip.destination}, seats ${b.passengers.map((p) => p.seat).join(", ")}`,
      order_id: info.orderId,
      prefill: { contact: "+91" + info.prefill.contact, email: info.prefill.email, name: info.prefill.name },
      theme: { color: "#0f3d6e" },
      modal: { ondismiss: () => setBusy((x) => (x === "pay" ? "" : x)) },
      handler: async (done) => {
        // Razorpay says it is paid. The server checks that with Razorpay itself before confirming anything.
        setBusy("verify");
        const r = await exec("POST", base + "/pay/verify", {
          razorpayOrderId: done.razorpay_order_id,
          razorpayPaymentId: done.razorpay_payment_id,
          razorpaySignature: done.razorpay_signature,
        });
        setBusy("");
        if (r.ok) apply(r.body);
        else {
          setError(explain(r) + " Your booking status below is refreshed.");
          refresh();
        }
      },
    });
    box.on("payment.failed", (f) => {
      setBusy("");
      setError(`Payment failed${f?.error?.description ? ": " + f.error.description : ""}. You can try again while the seats are held.`);
    });
    box.open();
  };
  const confirmDemo = async () => {
    setError("");
    setBusy("confirm");
    const r = await exec("POST", base + "/confirm", {});
    setBusy("");
    if (r.ok) apply(r.body);
    else setError(explain(r));
  };
  const recheck = async () => {
    setError("");
    setBusy("recheck");
    const r = await exec("POST", base + "/recheck", {});
    setBusy("");
    if (r.ok) apply(r.body);
    else setError(explain(r));
  };
  const preview = async (seat) => {
    setError("");
    setBusy("quote");
    const r = await exec("POST", base + "/cancel/preview", { seat });
    setBusy("");
    if (r.ok) setQuote({ seat, result: r.body });
    else setError(explain(r));
  };
  const cancel = async (seat) => {
    setError("");
    setBusy("cancel");
    const r = await exec("POST", base + "/cancel", { seat });
    setBusy("");
    setQuote(null);
    if (r.ok) apply(r.body.booking);
    else setError(explain(r));
  };

  const [label, tone] = CHIP[b.status] || [b.status, "muted"];
  const mm = String(Math.floor(left / 60)).padStart(2, "0");
  const ss = String(left % 60).padStart(2, "0");
  const pay_ = b.payment;
  const refunded = (pay_?.refunds ?? []).reduce((sum, r) => sum + Math.round(parseFloat(r.amount) * 100), 0);
  const paid = pay_ && pay_.status !== "CREATED";

  return (
    <section className="card booking">
      <div className="seathead">
        <h3 style={{ margin: 0 }}>
          Your booking <span className={`chip ${tone}`}>{label}</span>
        </h3>
        <button className="link" onClick={onClose}>{holding ? "Close (the hold stays until it ends)" : "Close"}</button>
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
          {paid && <div className="small good-text">Paid {rupees(pay_.amount)}</div>}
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
          {paid && Number(quote.result.refund) > 0 && <div className="muted small">The refund goes back to the card or account you paid with.</div>}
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
            Seats are held for <b className={left < 60 ? "bad-text" : ""}>{mm}:{ss}</b>.
            {left < 30 ? " Too little time left to pay. Close this and pick the seats again." : " Pay before the time ends."}
            {config?.paymentsEnabled && (
              <div className="muted small">Test mode: use the Indian test card 4386 2894 0766 0153, any future date, any 3 digit CVV, then any OTP such as 123456. Choose \u201CMaybe later\u201D if it offers to save the card.</div>
            )}
          </div>
          {busy === "verify" ? (
            <span className="muted">Confirming your payment…</span>
          ) : config?.paymentsEnabled ? (
            <button className="primary" disabled={busy === "pay" || left < 30} onClick={pay}>
              {busy === "pay" ? "Opening payment…" : `Pay ${rupees(b.amounts.total)}`}
            </button>
          ) : b.canConfirmWithoutPayment ? (
            <button className="primary" disabled={busy === "confirm" || left === 0} onClick={confirmDemo}>
              {busy === "confirm" ? "Confirming…" : "Confirm booking (demo, no payment)"}
            </button>
          ) : (
            <button className="primary" disabled title="Payments are not set up">Payments not set up</button>
          )}
        </div>
      )}
      {b.status === "CONFIRMING" && (
        <div className="holdbar">
          <div>
            {paid
              ? "Your payment was received. We are waiting for the bus operator to confirm the seats. If they cannot, you are refunded automatically."
              : "The bus operator has not answered yet."}
          </div>
          <button className="primary" disabled={busy === "recheck"} onClick={recheck}>
            {busy === "recheck" ? "Checking…" : "Check again"}
          </button>
        </div>
      )}
      {(b.status === "REFUNDED" || b.status === "REFUND_PENDING") && (
        <div className="notice">
          {b.status === "REFUNDED"
            ? "The booking could not be completed, so your payment was refunded to the card or account you paid with. Banks can take a few working days to show it."
            : "The booking could not be completed. Your refund is on its way."}
        </div>
      )}
      {b.status === "EXPIRED" && <div className="error">The hold ran out. Close this and pick the seats again.{paid ? " If you paid, the money is refunded." : ""}</div>}
      {b.status === "FAILED" && <div className="error">The booking failed. Close this and try again.</div>}
      {error && <div className="error">{error}</div>}

      {pay_ && (
        <div className="paylines">
          <h4>Payment</h4>
          <div className="small">
            {pay_.status === "CREATED" ? "Started" : "Paid"} {rupees(pay_.amount)} with Razorpay
            {pay_.paymentId ? <span className="muted"> · ref {pay_.paymentId}</span> : null}
          </div>
          {pay_.refunds.map((r, i) => (
            <div className="small" key={i}>
              Refund {rupees(r.amount)}{r.seats.length ? ` for seat ${r.seats.join(", ")}` : " of the full payment"} ·{" "}
              <span className={r.status === "PROCESSED" ? "good-text" : "muted"}>{r.status.toLowerCase()}</span>
            </div>
          ))}
        </div>
      )}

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
      <div className="muted small">Booking id {b.id.slice(0, 8)}… · only you can see this booking</div>
    </section>
  );
}
