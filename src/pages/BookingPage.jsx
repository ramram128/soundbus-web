import { useCallback, useEffect, useRef, useState } from "react";
import { useApp } from "../store.jsx";
import { clock, dayOf, explain, hours, prettyDate, rupees } from "../format.js";
import { navigate } from "../router.js";
import { startPayment } from "../payment.js";

const BANNER = {
  SEATS_HELD: ["Complete your payment", "Your seats are held. Pay before the time runs out.", "warn"],
  PAYMENT_PENDING: ["Complete your payment", "Your seats are held. Pay before the time runs out.", "warn"],
  PAID: ["Payment received", "We are confirming your seats with the bus operator.", "warn"],
  CONFIRMING: ["Confirming your seats", "We are waiting for the bus operator to answer.", "warn"],
  CONFIRMED: ["Booking confirmed", "Your seats are booked. Have a safe journey.", "good"],
  CANCELLED: ["Booking cancelled", "All seats were cancelled.", "muted"],
  REFUND_PENDING: ["Refund in progress", "The booking could not be completed. Your refund is on its way.", "warn"],
  REFUNDED: ["Refunded", "The booking could not be completed, so your payment was refunded.", "muted"],
  EXPIRED: ["Hold expired", "The seats were released. Please search again.", "bad"],
  FAILED: ["Booking failed", "Nothing was booked. Please try again.", "bad"],
};

export default function BookingPage({ id, query }) {
  const { exec, config, user, requireLogin } = useApp();
  const [b, setB] = useState(null);
  const [got, setGot] = useState(0); // when it arrived, to count the hold down without trusting the clock
  const [state, setState] = useState("loading"); // loading | ready | missing
  const [pay, setPay] = useState("idle"); // idle | opening | verifying
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");
  const [driver, setDriver] = useState(null);
  const [quote, setQuote] = useState(null);
  const [now, setNow] = useState(Date.now());
  const auto = useRef(false);
  const base = `/bookings/${id}`;

  const apply = (data) => {
    setB(data);
    setGot(Date.now());
    setState("ready");
  };
  const load = useCallback(async () => {
    const r = await exec("GET", base);
    if (r.ok) return apply(r.body);
    if (r.status === 401) {
      try {
        await requireLogin();
      } catch {
        return setState("missing");
      }
      return; // the effect below reloads once the user is known
    }
    setState("missing");
  }, [exec, base, requireLogin]);
  useEffect(() => {
    setState("loading");
    load();
  }, [id, user]);

  const holding = b && (b.status === "SEATS_HELD" || b.status === "PAYMENT_PENDING");
  const left = holding ? Math.max(0, b.secondsLeft - Math.floor((now - got) / 1000)) : 0;
  useEffect(() => {
    if (!holding) return undefined;
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, [holding]);
  useEffect(() => {
    if (holding && left === 0) load();
  }, [holding, left === 0]);

  useEffect(() => {
    if (b?.status !== "CONFIRMED") return;
    exec("GET", base + "/driver").then((r) => r.ok && setDriver(r.body));
  }, [b?.status]);

  const doPay = useCallback(
    () =>
      startPayment({
        exec,
        booking: b,
        explain,
        onState: setPay,
        onBooking: (nb) => (nb ? apply(nb) : load()),
        onError: setError,
      }),
    [exec, b, load]
  );
  // "Proceed to pay" on the checkout page lands here with ?pay=1, and the payment window opens by itself once.
  useEffect(() => {
    if (query.pay === "1" && holding && config?.paymentsEnabled && !auto.current) {
      auto.current = true;
      navigate(`/booking/${id}`, { replace: true });
      doPay();
    }
  }, [query.pay, holding, config?.paymentsEnabled]);

  const post = async (path, body, key, then) => {
    setError("");
    setBusy(key);
    const r = await exec("POST", base + path, body);
    setBusy("");
    if (r.ok) then(r.body);
    else setError(explain(r));
  };

  if (state === "loading") return <div className="wrap section"><div className="skeleton tall" /></div>;
  if (state === "missing")
    return (
      <div className="wrap section">
        <div className="empty"><b>We could not find this booking.</b>
          <p className="muted">It may belong to a different account.</p>
          <button className="btn" onClick={() => navigate("/bookings")}>My bookings</button></div>
      </div>
    );

  const [title, sub, tone] = BANNER[b.status] || [b.status, "", "muted"];
  const mm = String(Math.floor(left / 60)).padStart(2, "0");
  const ss = String(left % 60).padStart(2, "0");
  const pm = b.payment;
  const paid = pm && pm.status !== "CREATED";
  const refunded = (pm?.refunds ?? []).reduce((s, r) => s + parseFloat(r.amount), 0);
  const t = b.trip;
  const nextDay = dayOf(t.arrival) !== dayOf(t.departure);
  const dur = Math.round((Date.parse(t.arrival) - Date.parse(t.departure)) / 60000);

  return (
    <div className="wrap section narrowpage">
      <div className={`banner ${tone}`}>
        <div><h1>{title}</h1><p>{sub}</p></div>
        {holding && <div className="clock"><small>Time left</small><b className={left < 60 ? "bad-text" : ""}>{mm}:{ss}</b></div>}
      </div>

      <div className="bookgrid">
        <section className="card ticket">
          <div className="row between">
            <div><small className="muted">PNR</small><div className="pnrbig">{b.pnr || "—"}</div></div>
            <div className="right"><small className="muted">Total</small><div className="pnrbig">{rupees(b.amounts.total)}</div></div>
          </div>
          <hr />
          <div className="tl big">
            <div><b>{clock(t.departure)}</b><div className="muted small">{prettyDate(dayOf(t.departure))}</div><div>{t.boarding.name}</div><div className="muted small">Boarding at {clock(t.boarding.time)}</div></div>
            <div className="muted small center">{t.origin} → {t.destination}<br />{hours(dur)}</div>
            <div className="right"><b>{clock(t.arrival)}{nextDay && <sup> +1</sup>}</b><div className="muted small">{prettyDate(dayOf(t.arrival))}</div><div>{t.dropping.name}</div><div className="muted small">Dropping at {clock(t.dropping.time)}</div></div>
          </div>
          <div className="muted small">{t.operatorName} · {t.busType.trim()}</div>
          <hr />
          <table className="ptable">
            <thead><tr><th>Seat</th><th>Passenger</th><th>Age</th><th>Gender</th><th>Fare</th><th className="noprint" /></tr></thead>
            <tbody>
              {b.passengers.map((p) => (
                <tr key={p.seat} className={p.cancelled ? "gone" : ""}>
                  <td><b>{p.seat}</b></td><td>{p.name}</td><td>{p.age}</td><td>{p.gender}</td><td>{rupees(p.fare)}</td>
                  <td className="right noprint">
                    {p.cancelled ? <span className="muted small">cancelled</span> : b.status === "CONFIRMED" ? (
                      <button className="link" disabled={!!busy} onClick={() => post("/cancel/preview", { seat: p.seat }, "quote", (r) => setQuote({ seat: p.seat, r }))}>Cancel seat</button>
                    ) : null}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>

          {quote && (
            <div className="quote noprint">
              <b>Cancel seat {quote.seat}?</b> Fare {rupees(quote.r.fare)} · charge {rupees(quote.r.charge)} · <b>refund {rupees(quote.r.refund)}</b>
              {paid && Number(quote.r.refund) > 0 && <div className="muted small">The refund goes back to the way you paid.</div>}
              <div className="row">
                <button className="btn danger" disabled={busy === "cancel"} onClick={() => post("/cancel", { seat: quote.seat }, "cancel", (r) => { setQuote(null); apply(r.booking); })}>
                  {busy === "cancel" ? "Cancelling…" : "Yes, cancel this seat"}
                </button>
                <button className="link" onClick={() => setQuote(null)}>Keep it</button>
              </div>
            </div>
          )}

          {b.status === "CONFIRMED" && (
            <div className="two">
              <div>
                <h4>Cancellation policy</h4>
                <ul className="plain small">
                  {(b.cancellationPolicy || []).map((c) => (
                    <li key={c.hoursBefore}>{Number(c.hoursBefore.slice(0, 2)) > 0 ? `${Number(c.hoursBefore.slice(0, 2))} hours or more before` : "Less than that before"}: {Number(c.refundPercent)}% refund</li>
                  ))}
                </ul>
              </div>
              <div>
                <h4>Driver</h4>
                {driver === null ? <span className="muted small">Checking…</span> : driver.available ? (
                  <div className="small">{driver.name || "—"}<br />{driver.phone || ""}<br />{driver.vehicle || ""}</div>
                ) : <span className="muted small">Driver details are not shared yet. They usually appear close to departure.</span>}
              </div>
            </div>
          )}
        </section>

        <aside>
          <section className="card sticky">
            <b>Payment</b>
            <div className="row between"><span className="muted">Fare</span><span>{rupees(b.amounts.fare)}</span></div>
            {Number(b.amounts.tax) > 0 && <div className="row between small muted"><span>includes tax</span><span>{rupees(b.amounts.tax)}</span></div>}
            {paid && <div className="row between"><span className="muted">Paid</span><b className="good-text">{rupees(pm.amount)}</b></div>}
            {pm?.paymentId && <div className="muted small">Razorpay {pm.paymentId}</div>}
            {pm?.refunds.map((r, i) => (
              <div key={i} className="row between small"><span>Refund{r.seats.length ? ` · seat ${r.seats.join(", ")}` : ""}</span><span className={r.status === "PROCESSED" ? "good-text" : "muted"}>{rupees(r.amount)} · {r.status.toLowerCase()}</span></div>
            ))}
            {refunded > 0 && <div className="muted small">Refunds reach your bank in a few working days.</div>}

            {error && <div className="error">{error}</div>}
            {holding && (config?.paymentsEnabled ? (
              pay === "verifying" ? <div className="muted">Confirming your payment…</div> :
              <button className="btn big" disabled={pay === "opening" || left < 30} onClick={doPay}>{pay === "opening" ? "Opening payment…" : `Pay ${rupees(b.amounts.total)}`}</button>
            ) : b.canConfirmWithoutPayment ? (
              <button className="btn big" disabled={busy === "confirm"} onClick={() => post("/confirm", {}, "confirm", apply)}>{busy === "confirm" ? "Confirming…" : "Confirm (demo, no payment)"}</button>
            ) : <button className="btn big" disabled>Payments not set up</button>)}
            {holding && left < 30 && <div className="muted small">Too little time left. Search again.</div>}
            {b.status === "CONFIRMING" && <button className="btn big" disabled={busy === "recheck"} onClick={() => post("/recheck", {}, "recheck", apply)}>{busy === "recheck" ? "Checking…" : "Check again"}</button>}
            {["EXPIRED", "FAILED"].includes(b.status) && <button className="btn big" onClick={() => navigate("/")}>Search again</button>}
            {b.status === "CONFIRMED" && <button className="btn ghost noprint" onClick={() => window.print()}>Print ticket</button>}
            <button className="link noprint" onClick={() => navigate("/bookings")}>← My bookings</button>
            <div className="muted small">Booking {b.id.slice(0, 8)}</div>
          </section>
        </aside>
      </div>
    </div>
  );
}
