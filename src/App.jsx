import { useEffect, useMemo, useRef, useState } from "react";
import { call, send, errorText, BASE, usingCustomBase, resetBase } from "./api.js";
import { Checkout, BookingPanel } from "./Booking.jsx";
import { Login } from "./Login.jsx";
import { clearToken, getToken } from "./auth.js";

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

/*
 * City picker, modelled on redBus: click an empty box and you see the main cities.
 * Type and the matching main cities come first, then the smaller stops along routes.
 * Lists from /origins and /destinations carry a `main` flag. The "any station" list does not.
 */
function Picker({ label, options, value, onChange, disabled, hint }) {
  const [text, setText] = useState("");
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const selected = options.find((o) => o.id === value);
  const hasFlags = options.some((o) => o.main);
  const editing = useRef(false);

  // Keep the box in step with the chosen place. Skip it when the change came from the user typing,
  // otherwise clearing the choice would also wipe what they are typing.
  useEffect(() => {
    if (editing.current) {
      editing.current = false;
      return;
    }
    setText(selected ? selected.name : "");
  }, [value, options]);

  const q = text.trim().toLowerCase();
  const typing = q !== "" && !(selected && q === selected.name.toLowerCase());

  // Nothing typed: the popular cities. Typing: best match first, meaning names that start with the
  // text, then main cities before stops, then A to Z.
  const list = useMemo(() => {
    if (!typing) return hasFlags ? options.filter((o) => o.main).slice(0, 12) : [];
    const rank = (o) => [o.name.toLowerCase().startsWith(q) ? 0 : 1, o.main ? 0 : 1];
    return options
      .filter((o) => o.name.toLowerCase().includes(q))
      .sort((a, b) => {
        const [x, y] = [rank(a), rank(b)];
        return x[0] - y[0] || x[1] - y[1] || a.name.localeCompare(b.name);
      })
      .slice(0, 20);
  }, [options, q, typing, hasFlags]);
  const flat = list;
  const pick = (o) => {
    onChange(o.id);
    setText(o.name);
    setOpen(false);
  };
  const onKey = (e) => {
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setOpen(true);
      setActive((i) => Math.min(i + 1, flat.length - 1));
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setActive((i) => Math.max(i - 1, 0));
    } else if (e.key === "Enter" && open && flat[active]) {
      e.preventDefault();
      pick(flat[active]);
    } else if (e.key === "Escape") {
      setOpen(false);
    }
  };

  const row = (o, i) => (
    <div
      key={o.id}
      role="option"
      aria-selected={i === active}
      className={`opt${i === active ? " active" : ""}`}
      onMouseDown={(e) => {
        e.preventDefault();
        pick(o);
      }}
      onMouseEnter={() => setActive(i)}
    >
      <span>{o.name}</span>
      <small className="muted">
        {hasFlags && !o.main ? "stop · " : ""}
        {o.state}
      </small>
    </div>
  );

  return (
    <label className="field combo">
      <span>{label}</span>
      <input
        value={text}
        disabled={disabled}
        placeholder={hint}
        autoComplete="off"
        onFocus={() => {
          setOpen(true);
          setActive(0);
        }}
        onBlur={() => {
          setOpen(false);
          setText(selected ? selected.name : "");
        }}
        onKeyDown={onKey}
        onChange={(e) => {
          setText(e.target.value);
          setOpen(true);
          setActive(0);
          if (value) {
            editing.current = true;
            onChange("");
          }
        }}
      />
      {open && !disabled && (
        <div className="menu" role="listbox">
          {flat.length === 0 && (
            <div className="grp">{typing ? "No match" : hasFlags ? "No places" : "Type to search"}</div>
          )}
          {flat.length > 0 && <div className="grp">{!typing ? "Popular cities" : hasFlags ? "Best matches" : "Stations"}</div>}
          {flat.map((o, i) => row(o, i))}
        </div>
      )}
    </label>
  );
}

const MAX_SEATS = 6;
const cents = (v) => Math.round(parseFloat(v) * 100);
const rupees = (c) => `₹${(c / 100).toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
const DECK = { lower: "Lower deck", upper: "Upper deck" };

/*
 * Seat map for one bus. Rows run across the bus and columns run along it, so a cell sits at
 * grid column = row and grid row = column. Only "available" seats can be picked. Seats reserved
 * for women or men stay locked until passenger details exist. Nothing is booked from here.
 */
function SeatPanel({ trip, run, exec, config, user, saved, onNeedLogin, onBooked }) {
  const [map, setMap] = useState(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const [picked, setPicked] = useState([]);
  const [board, setBoard] = useState(trip.boardingPoints[0]?.id ?? "");
  const [drop, setDrop] = useState(trip.droppingPoints[0]?.id ?? "");
  const [step, setStep] = useState("seats");
  const [wantsContinue, setWantsContinue] = useState(false);

  // Someone who pressed Continue before logging in carries straight on once they are in.
  useEffect(() => {
    if (user && wantsContinue) {
      setWantsContinue(false);
      setStep("details");
    }
  }, [user, wantsContinue]);

  const load = async () => {
    setLoading(true);
    setError("");
    const r = await run(`/trips/${trip.tripKey}/seats`, {});
    setLoading(false);
    if (r.ok) {
      setMap(r.body);
      // forget picks that are no longer free
      const free = new Set(r.body.seats.filter((x) => x.status === "available").map((x) => x.number));
      setPicked((p) => p.filter((n) => free.has(n)));
    } else {
      setMap(null);
      setError(r.status === 404 ? "This trip has expired. Search again." : errorText(r));
    }
  };
  useEffect(() => {
    load();
  }, [trip.tripKey]);

  const bySeat = useMemo(() => new Map((map?.seats ?? []).map((x) => [x.number, x])), [map]);

  // Per deck: the cells to draw, and where each column of the layout lands on screen. Columns with
  // nothing to draw are dropped, because some buses leave empty filler cells after every berth.
  const layouts = useMemo(() => {
    const out = {};
    for (const deck of map?.decks ?? []) {
      const cells = map.seats.filter((x) => x.deck === deck && (x.number || x.status === "washroom"));
      const used = [...new Set(cells.map((x) => x.column))].sort((a, b) => a - b);
      out[deck] = { cells, lane: new Map(used.map((c, i) => [c, i + 1])) };
    }
    return out;
  }, [map]);
  const toggle = (seat) => {
    setPicked((p) => {
      if (p.includes(seat.number)) return p.filter((n) => n !== seat.number);
      return p.length >= MAX_SEATS ? p : [...p, seat.number];
    });
  };
  const fare = picked.reduce((sum, n) => sum + cents(bySeat.get(n).fare), 0);
  const tax = picked.reduce((sum, n) => sum + cents(bySeat.get(n).tax), 0);

  if (loading && !map) return <div className="seatpanel muted">Loading seats…</div>;
  if (error)
    return (
      <div className="seatpanel">
        <div className="error">{error}</div>
        <button className="link" onClick={load}>Try again</button>
      </div>
    );

  if (step === "details")
    return (
      <Checkout
        trip={trip}
        seats={picked.map((n) => bySeat.get(n))}
        board={board}
        drop={drop}
        exec={exec}
        user={user}
        saved={saved}
        onBack={() => {
          setStep("seats");
          load();
        }}
        onBooked={(data) => {
          setPicked([]);
          setStep("seats");
          onBooked(data);
        }}
      />
    );

  return (
    <div className="seatpanel">
      <div className="seathead">
        <div>
          <b>{map.seatsAvailable} seats available</b>
          <span className="muted"> · pick up to {MAX_SEATS}</span>
        </div>
        <button className="link" onClick={load} disabled={loading}>
          {loading ? "Refreshing…" : "Refresh"}
        </button>
      </div>
      <div className="legend">
        {[
          ["s-available chair", "Available"],
          ["s-picked chair", "Selected"],
          ["s-booked chair", "Booked"],
          ["s-female chair", "Women only"],
          ["s-male chair", "Men only"],
          ["s-available chair", "Seater"],
          ["s-available sleeper", "Sleeper"],
        ].map(([c, t], i) => (
          <span key={i}>
            <i className={`seat mini ${c}`} /> {t}
          </span>
        ))}
      </div>

      <div className="decks">
        {map.decks.map((deck) => (
          <div key={deck} className="deck">
            <div className="deckhead">
              <span className="deckname">{map.decks.length > 1 ? DECK[deck] ?? deck : "Seats"}</span>
              {deck === map.decks[0] && (
                <svg className="wheel" viewBox="0 0 24 24" width="24" height="24" aria-label="Driver">
                  <circle cx="12" cy="12" r="9" fill="none" stroke="currentColor" strokeWidth="2" />
                  <circle cx="12" cy="12" r="2.2" fill="currentColor" />
                  <path d="M12 14.2V21M9.9 11 3.6 9.4M14.1 11l6.3-1.6" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
                </svg>
              )}
            </div>
            <div className="front">▲ front</div>
            <div
              className="seatgrid"
              style={{ gridTemplateColumns: `repeat(${map.rows}, 42px)` }}
            >
              {layouts[deck].cells.map((x) => {
                  if (!x.number)
                    return (
                      <div key={`wc-${x.row}-${x.column}`} className="wc" style={{ gridColumn: x.row, gridRow: layouts[deck].lane.get(x.column) }} title="Washroom">
                        WC
                      </div>
                    );
                  const chosen = picked.includes(x.number);
                  const open = x.status === "available";
                  const cls = chosen ? "s-picked" : `s-${x.status}`;
                  const why =
                    x.status === "female" ? "Reserved for women"
                    : x.status === "male" ? "Reserved for men"
                    : x.status === "booked" ? "Already booked"
                    : "";
                  return (
                    <button
                      key={x.number}
                      className={`seat ${cls} ${x.kind === "sleeper" ? "sleeper" : "chair"}`}
                      style={{ gridColumn: x.row, gridRow: layouts[deck].lane.get(x.column) }}
                      disabled={!open}
                      title={`${x.kind === "sleeper" ? "Sleeper" : "Seat"} ${x.number} · ₹${x.fare}${why ? " · " + why : ""}`}
                      onClick={() => toggle(x)}
                    >
                      <span className="num">{x.number}</span>
                    </button>
                  );
                })}
            </div>
          </div>
        ))}
      </div>

      <div className="pickup">
        <label className="field">
          <span>Boarding point</span>
          <select value={board} onChange={(e) => setBoard(e.target.value)}>
            {trip.boardingPoints.map((p) => (
              <option key={p.id} value={p.id}>
                {clock(p.time)} · {p.name}
              </option>
            ))}
          </select>
        </label>
        <label className="field">
          <span>Dropping point</span>
          <select value={drop} onChange={(e) => setDrop(e.target.value)}>
            {trip.droppingPoints.map((p) => (
              <option key={p.id} value={p.id}>
                {clock(p.time)} · {p.name}
              </option>
            ))}
          </select>
        </label>
      </div>

      <div className="summary">
        <div>
          {picked.length === 0 ? (
            <span className="muted">Pick a seat to see the fare</span>
          ) : (
            <>
              <b>Seat{picked.length > 1 ? "s" : ""} {picked.join(", ")}</b>
              <span className="muted"> · {rupees(fare + tax)}{tax ? ` (includes ${rupees(tax)} tax)` : ""}</span>
            </>
          )}
        </div>
        <button
          className="primary"
          disabled={picked.length === 0 || !config?.bookingEnabled}
          title={config?.bookingEnabled ? "" : "Booking is switched off on this server"}
          onClick={() => {
            if (user) setStep("details");
            else {
              setWantsContinue(true);
              onNeedLogin();
            }
          }}
        >
          Continue
        </button>
      </div>
      <div className="muted small">
        {config?.bookingEnabled
          ? user
            ? "Next you enter passenger details. The seats are held for a few minutes while you pay."
            : "You need to log in before you can book. Your seat choice is kept."
          : "Booking is switched off on this server because it uses real Vaagai data, so you can look but not book."}
      </div>
    </div>
  );
}

function TripCard({ trip, run, exec, config, user, saved, onNeedLogin, onBooked }) {
  const [open, setOpen] = useState(false);
  const [seatsOpen, setSeatsOpen] = useState(false);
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
          <div className="muted small">+ taxes</div>
          <div className={trip.seatsLeft < 6 ? "seats low" : "seats"}>{trip.seatsLeft} seats left</div>
          <button className="select" onClick={() => setSeatsOpen(!seatsOpen)}>
            {seatsOpen ? "Hide seats" : "Select seats"}
          </button>
          <button className="link" onClick={() => setOpen(!open)}>
            {open ? "Hide details" : "Details"}
          </button>
        </div>
      </div>
      {seatsOpen && <SeatPanel trip={trip} run={run} exec={exec} config={config} user={user} saved={saved} onNeedLogin={onNeedLogin} onBooked={onBooked} />}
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
  const [config, setConfig] = useState(null);
  const [booking, setBooking] = useState(null); // { data, receivedAt }
  const [user, setUser] = useState(null);
  const [saved, setSaved] = useState([]); // saved passengers
  const [showLogin, setShowLogin] = useState(false);
  const [list, setList] = useState(null); // my bookings, when open

  const run = async (path, params) => {
    const r = await call(path, params);
    setLog((l) => [r, ...l].slice(0, 12));
    return r;
  };

  // Any request, logged. `run` above is for searches, this one also sends bodies and headers.
  const exec = async (method, path, body, headers = {}) => {
    const r = method === "GET" ? await call(path, {}, headers) : await send(method, path, body ?? {}, headers);
    setLog((l) => [r, ...l].slice(0, 12));
    // A login that has run out or was ended elsewhere: ask for a new one instead of failing quietly.
    if (r.status === 401 && getToken() && !path.startsWith("/auth/otp")) {
      clearToken();
      setUser(null);
      setSaved([]);
      setShowLogin(true);
    }
    return r;
  };
  const onBooked = (data) => {
    setBooking({ data, receivedAt: Date.now() });
    setList(null);
  };
  const closeBooking = () => setBooking(null);
  const loggedIn = (u) => {
    setUser(u);
    setShowLogin(false);
    exec("GET", "/passengers").then((r) => r.ok && setSaved(r.body));
  };
  const logout = async () => {
    await exec("POST", "/auth/logout", {});
    clearToken();
    setUser(null);
    setSaved([]);
    setBooking(null);
    setList(null);
  };
  const openList = async () => {
    if (list) return setList(null);
    const r = await exec("GET", "/bookings");
    if (r.ok) setList(r.body);
  };
  const openBooking = async (id) => {
    const r = await exec("GET", `/bookings/${id}`);
    if (r.ok) {
      setBooking({ data: r.body, receivedAt: Date.now() });
      setList(null);
      window.scrollTo({ top: 0, behavior: "smooth" });
    }
  };

  // what the backend allows, and who is logged in
  useEffect(() => {
    call("/config").then((r) => r.ok && setConfig(r.body));
    if (!getToken()) return;
    (async () => {
      const r = await call("/auth/me");
      if (r.ok) loggedIn(r.body);
      else clearToken();
    })();
  }, []);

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
          <div className="whoami">
            {user ? (
              <>
                <span className="muted small">+91 {user.mobile}</span>
                <button className="link small" onClick={openList}>My bookings</button>
                <button className="link small" onClick={logout}>Log out</button>
              </>
            ) : (
              <button className="link small" onClick={() => setShowLogin(true)}>Log in</button>
            )}
          </div>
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

      {showLogin && !user && <Login exec={exec} onLoggedIn={loggedIn} onClose={() => setShowLogin(false)} />}

      {list && (
        <section className="card">
          <div className="seathead">
            <h3 style={{ margin: 0 }}>My bookings</h3>
            <button className="link" onClick={() => setList(null)}>Close</button>
          </div>
          {list.length === 0 && <div className="muted">No bookings yet.</div>}
          {list.map((x) => (
            <div className="mybooking" key={x.id}>
              <div>
                <b>{x.origin} → {x.destination}</b> <span className="muted small">{x.travelDate} · seats {x.seats.join(", ")}</span>
                <div className="muted small">{x.pnr ? `PNR ${x.pnr} · ` : ""}₹{x.total}</div>
              </div>
              <div>
                <span className={`chip ${x.status === "CONFIRMED" ? "good" : ["EXPIRED", "FAILED"].includes(x.status) ? "bad" : "muted"}`}>{x.status.replaceAll("_", " ").toLowerCase()}</span>{" "}
                <button className="link" onClick={() => openBooking(x.id)}>Open</button>
              </div>
            </div>
          ))}
        </section>
      )}

      {booking && <BookingPanel booking={booking} onUpdate={setBooking} onClose={closeBooking} exec={exec} config={config} />}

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
            <TripCard key={t.tripKey} trip={t} run={run} exec={exec} config={config} user={user} saved={saved} onNeedLogin={() => setShowLogin(true)} onBooked={onBooked} />
          ))}
        </section>
      )}

      <DebugPanel log={log} />
    </div>
  );
}
