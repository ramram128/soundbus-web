import { downloadTicket } from "../api.js";
import { RefundTimeline } from "../components/RefundTimeline.jsx";
import { CancellationPolicy } from "../components/CancellationPolicy.jsx";
import { useCallback, useEffect, useRef, useState } from "react";
import { useApp } from "../store.jsx";
import { cents, clock, dayOf, explain, hours, prettyDate, rupees } from "../format.js";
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
    if (!user) {
      try {
        await requireLogin();
      } catch {
        setState("missing");
      }
      return;
    }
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
  }, [exec, base, requireLogin, user]);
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
    if (b?.status !== "CONFIRMED" || b.id !== id) return;
    let active = true;
    setDriver(null);
    exec("GET", base + "/ticket").then((r) => {
      if (!active || !r.ok) return;
      // A late policy response must never undo a cancellation or a newer payment state.
      setB((current) => current?.id === id && current.status === "CONFIRMED" ? {
        ...current,
        cancellationRefundPolicy: r.body.cancellationRefundPolicy,
        cancellationPolicy: r.body.cancellationPolicy,
        cancellationReferenceTime: r.body.cancellationReferenceTime,
      } : current);
    });
    return () => { active = false; };
  }, [b?.status, b?.id, id, base, exec]);

  const pending = ["PAID", "CONFIRMING", "REFUND_PENDING"].includes(b?.status)
    || b?.payment?.refunds.some((r) => r.status === "PENDING");
  useEffect(() => {
    if (!pending || busy || !user) return;
    const timer = setInterval(() => { if (!document.hidden) load(); }, 30000);
    return () => clearInterval(timer);
  }, [pending, busy, user, load]);

  const checkDriver = async () => {
    setDriver({ id, loading: true });
    const r = await exec("GET", base + "/driver");
    setDriver({ id, ...(r.ok ? r.body : { error: explain(r) }) });
  };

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
  const saveTicket = async () => {
    setError("");
    setBusy("pdf");
    try { await downloadTicket(id); }
    catch (err) { setError(err.message || "Could not download the ticket."); }
    finally { setBusy(""); }
  };
  const activeFare = b.passengers.reduce((sum, p) => sum + (p.cancelled ? 0 : cents(p.fare)), 0);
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
        <div style={{ minWidth: 0 }}>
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
                        <button className="link" disabled={!!busy} onClick={() => post("/cancel/preview", { seat: p.seat }, "quote", (r) => setQuote({ seat: p.seat, r }))}>Check refund</button>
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
                <div>
                  <h4>Driver</h4>
                  {driver?.id === id && driver.available ? (
                    <div className="small">{[driver.name, driver.phone, driver.vehicle].filter(Boolean).join(" / ")}</div>
                  ) : (
                    <>
                      {driver?.id === id && !driver.loading && (
                        <p className="muted small">{driver.error || "Driver details are not available yet. Check closer to departure."}</p>
                      )}
                      <button className="link noprint" disabled={driver?.loading} onClick={checkDriver}>
                        {driver?.loading ? "Checking..." : "Check driver details"}
                      </button>
                    </>
                  )}
                </div>
            )}
          </section>

          {b.status === "CONFIRMED" && (
            <section className="card" aria-labelledby="booking-policy" style={{ marginTop: 18 }}>
              <h3 id="booking-policy">Cancellation policy</h3>
              <CancellationPolicy total={paid ? activeFare : undefined} rows={b.cancellationPolicy} windows={b.cancellationRefundPolicy} reference={b.cancellationReferenceTime} />
              <p className="muted small">Choose a seat to check the exact refund before confirming cancellation.</p>
            </section>
          )}
        </div>

        <aside>
          <section className="card sticky">
            <b>Payment</b>
            <div className="row between"><span className="muted">Fare</span><span>{rupees(b.amounts.fare)}</span></div>
            {Number(b.amounts.tax) > 0 && <div className="row between small muted"><span>includes tax</span><span>{rupees(b.amounts.tax)}</span></div>}
            {paid && <div className="row between"><span className="muted">Paid</span><b className="good-text">{rupees(pm.amount)}</b></div>}
            {pm?.paymentId && <div className="muted small">Razorpay {pm.paymentId}</div>}
            {!!pm?.refunds.length && <>
              <div className="row between"><h4>Refund timeline</h4>
                <button className="link small" onClick={load} disabled={!!busy}>Refresh</button>
              </div>
              {pm.refunds.map((r, i) => <RefundTimeline key={r.reference || i} refund={r} />)}
            </>}
            {b.status === "CANCELLED" && paid && !pm.refunds.length &&
              <p className="muted small">No refund recorded. Check your cancellation charge or refresh the booking.</p>}

            {error && <div className="error">{error}</div>}
            {holding && <CancellationPolicy compact total={activeFare} rows={b.cancellationPolicy} reference={b.cancellationReferenceTime} />}
            {holding && (config?.paymentsEnabled ? (
              pay === "verifying" ? <div className="muted">Confirming your payment…</div> :
              <button className="btn big" disabled={pay === "opening" || left < 30} onClick={doPay}>{pay === "opening" ? "Opening payment…" : `Pay ${rupees(b.amounts.total)}`}</button>
            ) : b.canConfirmWithoutPayment ? (
              <button className="btn big" disabled={busy === "confirm"} onClick={() => post("/confirm", {}, "confirm", apply)}>{busy === "confirm" ? "Confirming…" : "Confirm (demo, no payment)"}</button>
            ) : <button className="btn big" disabled>Payments not set up</button>)}
            {holding && left < 30 && <div className="muted small">Too little time left. Search again.</div>}
            {b.status === "CONFIRMING" && <button className="btn big" disabled={busy === "recheck"} onClick={() => post("/recheck", {}, "recheck", apply)}>{busy === "recheck" ? "Checking…" : "Check again"}</button>}
            {["EXPIRED", "FAILED"].includes(b.status) && <button className="btn big" onClick={() => navigate("/")}>Search again</button>}
            {b.status === "CONFIRMED" && <button className="btn big noprint" disabled={!!busy} onClick={saveTicket}>
              {busy === "pdf" ? "Preparing PDF..." : "Download PDF ticket"}
            </button>}
            {b.status === "CONFIRMED" && <button className="btn ghost noprint" onClick={() => window.print()}>Print ticket</button>}
            <button className="link noprint" onClick={() => navigate("/bookings")}>← My bookings</button>
            <div className="muted small">Booking {b.id.slice(0, 8)}</div>
          </section>
        </aside>
      </div>
    </div>
  );
}
