import { useEffect, useMemo, useRef, useState } from "react";
import { call, errorText, BASE, usingCustomBase, resetBase } from "./api.js";

const pad = (n) => String(n).padStart(2, "0");
function localDate(offsetDays) {
  const d = new Date();
  d.setDate(d.getDate() + offsetDays);
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}
const tomorrow = () => localDate(1);
// The backend sends ISO times in India time. Slice the text so the browser's timezone never shifts them.
const clock = (iso) => iso.slice(11, 16);
const day = (iso) => iso.slice(0, 10);
const hours = (m) => `${Math.floor(m / 60)}h ${pad(m % 60)}m`;

/* A text box with a suggestion list. It reports an id once the text matches one option. */
function Picker({ label, options, value, onChange, disabled, hint }) {
  const [text, setText] = useState("");
  const listId = useRef(`list-${Math.random().toString(36).slice(2)}`).current;
  const byLabel = useMemo(() => {
    const m = new Map();
    options.forEach((o) => m.set(`${o.name} (${o.id})`, o.id));
    return m;
  }, [options]);

  useEffect(() => {
    const o = options.find((x) => x.id === value);
    setText(o ? `${o.name} (${o.id})` : "");
  }, [value, options]);

  // Filter by what was typed first, then cap, so every one of the 4,000+ stations stays reachable.
  const shown = useMemo(() => {
    const q = text.trim().toLowerCase();
    const hits = q ? options.filter((o) => `${o.name} (${o.id})`.toLowerCase().includes(q)) : options;
    return hits.slice(0, 80);
  }, [options, text]);

  return (
    <label className="field">
      <span>{label}</span>
      <input
        list={listId}
        value={text}
        disabled={disabled}
        placeholder={hint}
        onChange={(e) => {
          setText(e.target.value);
          onChange(byLabel.get(e.target.value) ?? "");
        }}
      />
      <datalist id={listId}>
        {shown.map((o) => (
          <option key={o.id} value={`${o.name} (${o.id})`}>
            {o.state}
          </option>
        ))}
      </datalist>
    </label>
  );
}

function TripCard({ trip }) {
  const [open, setOpen] = useState(false);
  const nextDay = day(trip.arrival) !== day(trip.departure);
  return (
    <div className="trip">
      <div className="row main">
        <div className="times">
          <b>{clock(trip.departure)}</b>
          <span className="arrow">→</span>
          <b>{clock(trip.arrival)}</b>
          {nextDay && <small className="plus">+1 day</small>}
          <div className="muted">{hours(trip.durationMinutes)}</div>
        </div>
        <div className="info">
          <div className="title">
            {trip.origin} → {trip.destination}
          </div>
          <div className="muted">
            {trip.operatorName} · {trip.busType.trim()}
          </div>
          <div className="tags">
            <span className="tag">{trip.ac ? "AC" : "Non-AC"}</span>
            <span className="tag">{trip.seatType.replace("seatersleeper", "seater + sleeper")}</span>
            <span className="tag">operator {trip.operatorId}</span>
          </div>
        </div>
        <div className="buy">
          <div className="price">₹{trip.price}</div>
          <div className={trip.seatsLeft < 6 ? "seats low" : "seats"}>{trip.seatsLeft} seats left</div>
          <button className="link" onClick={() => setOpen(!open)}>
            {open ? "Hide details" : "Details"}
          </button>
        </div>
      </div>
      {open && (
        <div className="details">
          <div>
            <h4>Boarding points ({trip.boardingPoints.length})</h4>
            <ul>
              {trip.boardingPoints.map((p) => (
                <li key={p.id}>
                  {clock(p.time)} · {p.name} <small className="muted">id {p.id} / glb {p.globalId}</small>
                </li>
              ))}
            </ul>
          </div>
          <div>
            <h4>Dropping points ({trip.droppingPoints.length})</h4>
            <ul>
              {trip.droppingPoints.map((p) => (
                <li key={p.id}>
                  {clock(p.time)} · {p.name} <small className="muted">id {p.id} / glb {p.globalId}</small>
                </li>
              ))}
            </ul>
          </div>
          <div>
            <h4>Cancellation policy</h4>
            <ul>
              {trip.cancellationPolicy.map((c) => (
                <li key={c.hoursBefore}>
                  {Number(c.hoursBefore.slice(0, 2)) > 0 ? `${c.hoursBefore.slice(0, 2)}h or more before` : "Under the last window"}
                  : refund {c.refundPercent}%, charge {c.chargePercent}%
                </li>
              ))}
            </ul>
            <small className="muted">tripKey {trip.tripKey.slice(0, 16)}…</small>
          </div>
        </div>
      )}
    </div>
  );
}

function DebugPanel({ log }) {
  const [open, setOpen] = useState(null);
  return (
    <section className="card">
      <h3>Request log</h3>
      {log.length === 0 && <div className="muted">Nothing yet.</div>}
      {log.map((r, i) => (
        <div key={i} className="logrow">
          <button className="link" onClick={() => setOpen(open === i ? null : i)}>
            <span className={r.ok ? "ok" : "bad"}>{r.status || "ERR"}</span> {r.url}
          </button>
          <span className="muted">
            {" "}
            {r.ms} ms {r.requestId ? `· ${r.requestId.slice(0, 8)}` : ""}
          </span>
          {open === i && <pre>{JSON.stringify(r.body ?? r.error, null, 2).slice(0, 4000)}</pre>}
        </div>
      ))}
    </section>
  );
}

export default function App() {
  const [date, setDate] = useState(tomorrow());
  const [anyStation, setAnyStation] = useState(false);
  const [stations, setStations] = useState([]);
  const [origins, setOrigins] = useState([]);
  const [destinations, setDestinations] = useState([]);
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [filters, setFilters] = useState({ ac: "", seatType: "", sort: "departure", maxPrice: "" });
  const [trips, setTrips] = useState(null);
  const [loading, setLoading] = useState("");
  const [error, setError] = useState("");
  const [health, setHealth] = useState("checking");
  const [log, setLog] = useState([]);

  const run = async (path, params) => {
    const r = await call(path, params);
    setLog((l) => [r, ...l].slice(0, 12));
    return r;
  };

  // backend status
  useEffect(() => {
    (async () => {
      const r = await call("/ready");
      setHealth(r.ok ? "ready" : r.status === 0 ? "offline" : "not ready");
    })();
  }, []);

  // origins for the chosen date
  useEffect(() => {
    setFrom("");
    setTo("");
    setDestinations([]);
    setTrips(null);
    setError("");
    if (anyStation) return;
    setLoading("origins");
    run("/origins", { date }).then((r) => {
      setLoading("");
      if (r.ok) setOrigins(r.body);
      else {
        setOrigins([]);
        setError(errorText(r));
      }
    });
  }, [date, anyStation]);

  // every station (only when asked)
  useEffect(() => {
    if (!anyStation || stations.length) return;
    setLoading("stations");
    run("/stations", {}).then((r) => {
      setLoading("");
      if (r.ok) setStations(r.body);
      else setError(errorText(r));
    });
  }, [anyStation]);

  // destinations for the chosen origin
  useEffect(() => {
    setTo("");
    setTrips(null);
    if (anyStation || !from) {
      setDestinations([]);
      return;
    }
    setLoading("destinations");
    run("/destinations", { from, date }).then((r) => {
      setLoading("");
      if (r.ok) setDestinations(r.body);
      else {
        setDestinations([]);
        setError(errorText(r));
      }
    });
  }, [from]);

  const search = async () => {
    setError("");
    setLoading("trips");
    const r = await run("/trips/search", {
      from,
      to,
      date,
      ac: filters.ac,
      seatType: filters.seatType,
      sort: filters.sort,
      maxPrice: filters.maxPrice,
    });
    setLoading("");
    if (r.ok) setTrips(r.body);
    else {
      setTrips(null);
      setError(errorText(r));
    }
  };

  const fromOptions = anyStation ? stations : origins;
  const toOptions = anyStation ? stations.filter((s) => s.id !== from) : destinations;
  const canSearch = from && to && from !== to && !loading;
  const swap = () => {
    if (!anyStation) return;
    setFrom(to);
    setTo(from);
  };

  return (
    <div className="page">
      <header>
        <h1>Sound Bus · Testing Console</h1>
        <div className="status">
          <span className={`pill ${health === "ready" ? "good" : "warn"}`}>backend: {health}</span>
          <div className="muted small">
            {usingCustomBase ? BASE.replace("https://", "") : "default backend"}
            {usingCustomBase && (
              <button className="link" onClick={resetBase}>
                {" "}
                · reset
              </button>
            )}
          </div>
        </div>
      </header>

      <section className="card">
        <div className="grid">
          <Picker
            label="From"
            options={fromOptions}
            value={from}
            onChange={setFrom}
            hint={loading === "origins" || loading === "stations" ? "Loading…" : "Type a city"}
          />
          <button className="swap" onClick={swap} disabled={!anyStation} title={anyStation ? "Swap" : "Swap needs 'Any station'"}>
            ⇄
          </button>
          <Picker
            label="To"
            options={toOptions}
            value={to}
            onChange={setTo}
            disabled={!from}
            hint={!from ? "Choose From first" : loading === "destinations" ? "Loading…" : "Type a city"}
          />
          <label className="field">
            <span>Date</span>
            <input type="date" value={date} min={localDate(0)} onChange={(e) => setDate(e.target.value)} />
          </label>
        </div>

        <div className="grid filters">
          <label className="field">
            <span>Type</span>
            <select value={filters.ac} onChange={(e) => setFilters({ ...filters, ac: e.target.value })}>
              <option value="">Any</option>
              <option value="true">AC</option>
              <option value="false">Non-AC</option>
            </select>
          </label>
          <label className="field">
            <span>Seats</span>
            <select value={filters.seatType} onChange={(e) => setFilters({ ...filters, seatType: e.target.value })}>
              <option value="">Any</option>
              <option value="seater">Seater</option>
              <option value="sleeper">Sleeper</option>
            </select>
          </label>
          <label className="field">
            <span>Sort</span>
            <select value={filters.sort} onChange={(e) => setFilters({ ...filters, sort: e.target.value })}>
              <option value="departure">Earliest</option>
              <option value="-departure">Latest</option>
              <option value="price">Cheapest</option>
              <option value="-price">Priciest</option>
              <option value="duration">Fastest</option>
              <option value="-seatsLeft">Most seats</option>
            </select>
          </label>
          <label className="field">
            <span>Max price ₹</span>
            <input
              inputMode="decimal"
              placeholder="e.g. 1200"
              value={filters.maxPrice}
              onChange={(e) => setFilters({ ...filters, maxPrice: e.target.value.replace(/[^0-9.]/g, "") })}
            />
          </label>
        </div>

        <div className="actions">
          <label className="check">
            <input type="checkbox" checked={anyStation} onChange={(e) => setAnyStation(e.target.checked)} />
            Any station (all stations, not only ones with buses)
          </label>
          <button className="primary" disabled={!canSearch} onClick={search}>
            {loading === "trips" ? "Searching…" : "Search buses"}
          </button>
        </div>
        {!anyStation && origins.length > 0 && (
          <div className="muted small">
            {origins.length} origins have service on {date}
            {from && destinations.length > 0 ? ` · ${destinations.length} destinations from here` : ""}. The list is a shortlist from
            the supplier, so a pair can still return no buses.
          </div>
        )}
        {error && <div className="error">{error}</div>}
      </section>

      {trips && (
        <section>
          <h2>
            {trips.length} {trips.length === 1 ? "bus" : "buses"} found
          </h2>
          {trips.length === 0 && (
            <div className="card empty">
              No buses for this route and date. Try another destination, another date, or loosen the filters.
            </div>
          )}
          {trips.map((t) => (
            <TripCard key={t.tripKey} trip={t} />
          ))}
        </section>
      )}

      <DebugPanel log={log} />
    </div>
  );
}
