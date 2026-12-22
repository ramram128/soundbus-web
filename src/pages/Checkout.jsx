import { CancellationPolicy } from "../components/CancellationPolicy.jsx";
import { useEffect, useMemo, useRef, useState } from "react";
import { useApp } from "../store.jsx";
import { cents, centsToRupees, clock, explain, hours, newKey, prettyDate, dayOf } from "../format.js";
import { navigate } from "../router.js";
import { PageIntro } from "../components/PageIntro.jsx";
import { preloadCheckout } from "../payment.js";

const NAME = /^[A-Za-z][A-Za-z .'-]{0,59}$/;
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const MOBILE = /^[6-9][0-9]{9}$/;

export default function Checkout({ query }) {
  const { exec, user, saved, requireLogin, loadSaved } = useApp();
  const { trip: tripKey, seats: seatsCsv = "", bp, dp } = query;
  const wanted = useMemo(() => seatsCsv.split(",").filter(Boolean), [seatsCsv]);
  const [data, setData] = useState({ trip: null, seats: [], error: "", loading: true });
  const [email, setEmail] = useState("");
  const [mobile, setMobile] = useState("");
  const [people, setPeople] = useState({});
  const [remember, setRemember] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const attempt = useRef({ digest: "", key: "" });

  // The trip and the seats are fetched again from the server, so a refresh or a shared link still works.
  useEffect(() => {
    let alive = true;
    preloadCheckout();
    (async () => {
      const [t, m] = await Promise.all([exec("GET", `/trips/${tripKey}`), exec("GET", `/trips/${tripKey}/seats`)]);
      if (!alive) return;
      if (!t.ok || !m.ok) return setData({ trip: null, seats: [], error: (t.status === 404 || m.status === 404) ? "This search is too old. Please search again." : explain(t.ok ? m : t), loading: false });
      const by = new Map(m.body.seats.map((x) => [x.number, x]));
      const seats = wanted.map((n) => by.get(n));
      const bad = seats.find((s) => !s || s.status !== "available" && s.status !== "female" && s.status !== "male");
      if (!wanted.length || bad)
        return setData({ trip: t.body, seats: [], error: "One of these seats is no longer available. Go back and choose again.", loading: false });
      setData({ trip: t.body, layout: m.body, seats, error: "", loading: false });
      setPeople(Object.fromEntries(seats.map((s) => [s.number, { name: "", age: "", gender: s.status === "female" ? "Female" : s.status === "male" ? "Male" : "" }])));
    })();
    return () => {
      alive = false;
    };
  }, [tripKey, seatsCsv]);
  useEffect(() => {
    if (user && !email) setEmail(user.email || "");
    if (user && !mobile) setMobile(user.mobile || "");
  }, [user]);

  const { trip, seats } = data;
  useEffect(() => {
    if (!user || !seats.length) return;
    let active = true;
    exec("GET", "/account/preferences").then(r => {
      if (!active || !r.ok || !r.body.bookingForWomen) return;
      setPeople(current => Object.fromEntries(Object.entries(current).map(([seat, person]) =>
        [seat, person.gender ? person : { ...person, gender: "Female" }]
      )));
    });
    return () => { active = false; };
  }, [user, seats, exec]);
  const board = trip?.boardingPoints.find((p) => p.id === bp);
  const drop = trip?.droppingPoints.find((p) => p.id === dp);
  const fare = seats.reduce((s, x) => s + cents(x.fare), 0);
  const tax = seats.reduce((s, x) => s + cents(x.tax), 0);

  const set = (n, field, v) => setPeople((p) => ({ ...p, [n]: { ...p[n], [field]: v } }));
  const fill = (n, id) => {
    const found = saved.find((x) => x.id === id);
    if (found) setPeople((p) => ({ ...p, [n]: { name: found.name, age: String(found.age), gender: found.gender } }));
  };
  const problems = [];
  if (!MOBILE.test(mobile)) problems.push("Enter a 10 digit mobile number");
  if (!EMAIL.test(email.trim())) problems.push("Enter a valid email address");
  for (const s of seats) {
    const p = people[s.number];
    if (!p) continue;
    if (!NAME.test(p.name.trim())) problems.push(`Seat ${s.number}: enter the passenger's name`);
    const age = Number(p.age);
    if (!Number.isInteger(age) || age < 1 || age > 120) problems.push(`Seat ${s.number}: age must be 1 to 120`);
    if (!p.gender) problems.push(`Seat ${s.number}: choose a gender`);
  }
  if (!board || !drop) problems.push("The boarding or dropping point is missing");

  const submit = async () => {
    setError("");
    try {
      await requireLogin(); // asks to log in if needed, then carries on
    } catch {
      return; // closed the login box
    }
    const body = {
      tripKey,
      boardingPointId: bp,
      droppingPointId: dp,
      email: email.trim(),
      mobile,
      passengers: seats.map((s) => ({ seat: s.number, name: people[s.number].name.trim(), age: Number(people[s.number].age), gender: people[s.number].gender })),
    };
    // The same details reuse one key, so pressing twice or retrying after a network error never holds twice.
    const digest = JSON.stringify(body);
    if (attempt.current.digest !== digest) attempt.current = { digest, key: newKey() };
    setBusy(true);
    const r = await exec("POST", "/bookings", body, { "Idempotency-Key": attempt.current.key });
    if (!r.ok) {
      setBusy(false);
      return setError(explain(r));
    }
    if (remember) {
      // Keep these passengers for next time. A failure here must never get in the way of the booking.
      Promise.all(Object.values(people).map((p) => exec("POST", "/passengers", { name: p.name.trim(), age: Number(p.age), gender: p.gender }))).then(loadSaved);
    }
    navigate(`/booking/${r.body.id}?pay=1`, { replace: true });
  };

  if (data.loading) return <div className="wrap section"><div className="skeleton tall" /></div>;
  if (data.error)
    return (
      <div className="wrap section">
        <div className="empty">
          <b>{data.error}</b>
          <p><button className="btn" onClick={() => history.back()}>Go back</button></p>
        </div>
      </div>
    );

  const nextDay = dayOf(trip.arrival) !== dayOf(trip.departure);
  return (
    <div className="wrap checkout">
      <div className="cleft">
        <PageIntro backLabel="Back to seats" pill="STEP 2 OF 3" title="Passenger details" sub="Add the details of everyone travelling. Your seats are held when you press Proceed to pay." />
        {seats.map((s) => {
          const p = people[s.number];
          if (!p) return null;
          const fixed = s.status === "female" || s.status === "male";
          return (
            <section className="card" key={s.number}>
              <div className="row between">
                <b>Passenger · Seat {s.number}</b>
                {saved.length > 0 && (
                  <select className="savedpick" value="" onChange={(e) => fill(s.number, e.target.value)} aria-label="Use a saved passenger">
                    <option value="">Use saved passenger…</option>
                    {saved.map((x) => <option key={x.id} value={x.id}>{x.name}, {x.age}</option>)}
                  </select>
                )}
              </div>
              <div className="pgrid">
                <label className="field"><span>Name</span>
                  <input value={p.name} maxLength={60} onChange={(e) => set(s.number, "name", e.target.value)} />
                </label>
                <label className="field narrow"><span>Age</span>
                  <input inputMode="numeric" value={p.age} maxLength={3} onChange={(e) => set(s.number, "age", e.target.value.replace(/\D/g, ""))} />
                </label>
                <div className="field"><span>Gender</span>
                  <div className="seg">
                    {["Male", "Female"].map((g) => (
                      <button key={g} type="button" className={p.gender === g ? "on" : ""} disabled={fixed && p.gender !== g} onClick={() => set(s.number, "gender", g)}>{g}</button>
                    ))}
                  </div>
                </div>
              </div>
              {fixed && <div className="muted small">{s.status === "female" ? "This is a women-only seat." : "This is a men-only seat."}</div>}
            </section>
          );
        })}

        <section className="card">
          <b>Contact details</b>
          <p className="muted small">The bus crew may call this number. SoundBus sends tickets and refund updates to your verified account email.</p>
          <div className="pgrid two">
            <label className="field"><span>Mobile number</span>
              <div className="prefix"><i>+91</i>
                <input inputMode="numeric" maxLength={10} value={mobile} placeholder="10 digit number" onChange={(e) => setMobile(e.target.value.replace(/\D/g, ""))} />
              </div>
            </label>
            <label className="field"><span>Email</span>
              <input type="email" value={email} maxLength={120} placeholder="name@example.com" onChange={(e) => setEmail(e.target.value)} />
            </label>
          </div>
          <label className="check"><input type="checkbox" checked={remember} onChange={(e) => setRemember(e.target.checked)} /> Save these passengers for next time</label>
        </section>
      </div>

      <aside className="cright">
        <section className="card" style={{ display: "grid", gap: 8 }}>
          <b>{trip.origin} → {trip.destination}</b>
          <div className="muted small">{trip.operatorName} · {trip.busType.trim()}</div>
          <div className="tl">
            <div><b>{clock(trip.departure)}</b> <span className="muted">{prettyDate(dayOf(trip.departure))}</span><br /><span className="small">{board?.name}</span></div>
            <div className="muted small">{hours(trip.durationMinutes)}</div>
            <div><b>{clock(trip.arrival)}</b>{nextDay && <sup> +1</sup>} <span className="muted">{prettyDate(dayOf(trip.arrival))}</span><br /><span className="small">{drop?.name}</span></div>
          </div>
          <hr />
          <div className="row between"><span>Seats</span><b>{seats.map((s) => s.number).join(", ")}</b></div>
          <div className="row between small"><span className="muted">Base fare</span><span>{centsToRupees(fare)}</span></div>
          {tax > 0 && <div className="row between small"><span className="muted">Taxes</span><span>{centsToRupees(tax)}</span></div>}
          <div className="row between total"><span>Total</span><b>{centsToRupees(fare + tax)}</b></div>
          <p className="muted small">Review the <a className="link" href="#/terms" target="_blank" rel="noopener">terms</a>, <a className="link" href="#/privacy" target="_blank" rel="noopener">privacy policy</a> and <a className="link" href="#/refunds" target="_blank" rel="noopener">refund policy</a> before paying.</p>
          {error && <div className="error">{error}</div>}
          <button className="btn big" disabled={busy || problems.length > 0} onClick={submit}>
            {busy ? "Holding your seats…" : `Proceed to pay ${centsToRupees(fare + tax)}`}
          </button>
          <div className="muted small center">{problems.length ? problems[0] : "Your seats are held for a few minutes while you pay."}</div>
        </section>
        <section className="card" aria-labelledby="checkout-policy">
          <h3 id="checkout-policy">Cancellation policy</h3>
          <CancellationPolicy total={fare + tax}
            rows={data.layout.cancellationPolicy?.length ? data.layout.cancellationPolicy : trip.cancellationPolicy}
            reference={data.layout.cancellationReferenceTime || trip.cancellationReferenceTime} />
        </section>
      </aside>
    </div>
  );
}
