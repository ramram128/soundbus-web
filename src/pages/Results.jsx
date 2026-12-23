import { Offer } from "./AccountTools.jsx";
import { ArrowRight, BusFront, CalendarDays, SlidersHorizontal, ArrowLeft, CircleHelp, Snowflake, Bed, IndianRupee, Timer, Armchair } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { SearchBar } from "../components/SearchBar.jsx";
import { BusCard } from "../components/BusCard.jsx";
import { useApp } from "../store.jsx";
import { BUCKETS, hours, rupees, addDays, bucket, clock, explain, prettyDate, today } from "../format.js";
import { navigate, qs } from "../router.js";
import { goSearch } from "./Home.jsx";

// A search is remembered for the visit, so Back and Forward are instant. After 45 seconds it is refreshed.
const tripCache = new Map();
function useTrips(exec, p) {
  const key = `${p.from}:${p.to}:${p.date}`;
  const [state, setState] = useState(() => ({ rows: tripCache.get(key)?.rows ?? null, error: "", loading: !tripCache.has(key) }));
  useEffect(() => {
    let alive = true;
    const hit = tripCache.get(key);
    setState({ rows: hit?.rows ?? null, error: "", loading: !hit });
    if (hit && Date.now() - hit.at < 45000) return undefined;
    exec("GET", `/trips/search?${qs(p)}`).then((r) => {
      if (!alive) return;
      if (r.ok) {
        tripCache.set(key, { at: Date.now(), rows: r.body });
        setState({ rows: r.body, error: "", loading: false });
      } else setState((s) => ({ ...s, error: explain(r), loading: false }));
    });
    return () => {
      alive = false;
    };
  }, [key]);
  return state;
}

const EMPTY = { ac: [], seat: [], dep: [], arr: [], ops: [], max: null };
const SORTS = [["departure", "Departure", 1], ["arrival", "Arrival", 1], ["duration", "Duration", 1], ["price", "Price", 1], ["seats", "Seats available", -1]];
const SORT_BY = {
  departure: (t) => t.departure,
  arrival: (t) => t.arrival,
  duration: (t) => t.durationMinutes,
  price: (t) => Number(t.price),
  seats: (t) => t.seatsLeft,
};
const kindOf = (t) => (t.ac ? "ac" : "nonac");
const hasSeat = (t, k) => t.seatType.includes(k);

function Check({ on, onChange, label, count }) {
  const Icon = /AC/i.test(label) && label.length <= 6 ? Snowflake : /sleeper/i.test(label) ? Bed : /seater/i.test(label) ? Armchair : /AM|PM/.test(label) ? Timer : BusFront;
  return (
    <label className="fcheck">
      <Icon size={17}/>
      <input type="checkbox" checked={on} onChange={onChange} />
      <span>{label}</span>
      {count != null && <small className="muted">({count})</small>}
    </label>
  );
}

function OfferStrip() {
  const { exec, user } = useApp();
  const [items, setItems] = useState([]);
  useEffect(() => {
    let active = true;
    setItems([]);
    exec("GET", "/offers?limit=25&offset=0").then(r => {
      if (active && r.ok && Array.isArray(r.body?.items)) setItems(r.body.items);
    });
    return () => { active = false; };
  }, [exec, user?.id]);
  if (!items.length) return null;
  return <section className="offer-strip" aria-label="Offers">
    {items.map(item => <article key={item.id || item.code}><Offer item={item}/></article>)}
  </section>;
}

export default function Results({ query }) {
  const { exec } = useApp();
  const p = { from: query.from, to: query.to, date: query.date };
  const valid = p.from && p.to && p.date;
  const { rows, error, loading } = useTrips(exec, valid ? p : { from: "", to: "", date: "" });
  const [f, setF] = useState(EMPTY);
  const [sort, setSort] = useState({ key: "departure", dir: 1 });
  const [open, setOpen] = useState(null); // { key, tab }
  const [compact, setCompact] = useState(false);
  useEffect(() => {
    const update = () => setCompact(window.scrollY > 145);
    update();
    window.addEventListener("scroll", update, { passive: true });
    return () => window.removeEventListener("scroll", update);
  }, []);
  const [showFilters, setShowFilters] = useState(false);

  useEffect(() => {
    setF(EMPTY);
    setOpen(null);
    setShowFilters(false);
  }, [p.from, p.to, p.date]);

  const all = rows || [];
  const prices = all.map((t) => Number(t.price));
  const [minP, maxP] = prices.length ? [Math.min(...prices), Math.max(...prices)] : [0, 0];
  const operators = useMemo(() => [...new Set(all.map((t) => t.operatorName))].sort(), [all]);
  const count = (fn) => all.filter(fn).length;

  const shown = useMemo(() => {
    const keep = (t) =>
      (!f.ac.length || f.ac.includes(kindOf(t))) &&
      (!f.seat.length || f.seat.some((k) => hasSeat(t, k))) &&
      (!f.dep.length || f.dep.includes(bucket(clock(t.departure)))) &&
      (!f.arr.length || f.arr.includes(bucket(clock(t.arrival)))) &&
      (!f.ops.length || f.ops.includes(t.operatorName)) &&
      (f.max == null || Number(t.price) <= f.max);
    const by = SORT_BY[sort.key];
    return all
      .filter(keep)
      .sort((a, b) => (by(a) < by(b) ? -sort.dir : by(a) > by(b) ? sort.dir : 0));
  }, [all, f, sort]);

  const toggle = (group, v) => setF((s) => ({ ...s, [group]: s[group].includes(v) ? s[group].filter((x) => x !== v) : [...s[group], v] }));
  const dirty = f.ac.length || f.seat.length || f.dep.length || f.arr.length || f.ops.length || f.max != null;
  const pickSort = (key, first) => setSort((s) => (s.key === key ? { key, dir: -s.dir } : { key, dir: first }));
  const goDate = (d) => navigate("/search?" + qs({ ...query, date: d }));

  if (!valid) return <div className="wrap section"><div className="empty">Choose where you are travelling from and to.</div></div>;

  return (
    <>
      <div className="journey">
        <div className="wrap">
          <a href="#/" aria-label="Back to search"><ArrowLeft /></a>
          <div>
            <h1 className="rroute">{query.fn || all[0]?.origin || "From"} <ArrowRight size={18}/> {query.tn || all[0]?.destination || "To"}</h1>
            {rows && <small className="muted">{all.length} {all.length === 1 ? "bus" : "buses"}</small>}
          </div>
          <div className="datenav">
            <button disabled={p.date <= today()} onClick={() => goDate(addDays(p.date,-1))} aria-label="Previous day">&lsaquo;</button>
            <CalendarDays size={16}/>{prettyDate(p.date)}
            <button onClick={() => goDate(addDays(p.date,1))} aria-label="Next day">&rsaquo;</button>
          </div>
        </div>
      </div>
      <section className={compact ? "resultbar compact" : "resultbar"}>
        <div className="wrap">
          <SearchBar key={qs(query)} initial={{ ...p, fn: query.fn, tn: query.tn }} onSearch={goSearch} />
        </div>
      </section>
      <a className="help-fab" href="#/account/help"><CircleHelp size={19}/> Help</a>

      <div className="wrap results">
        {showFilters && <button aria-label="Close filters" className="filter-shade" onClick={() => setShowFilters(false)} />}
        <aside onKeyDown={e => { if (e.key === "Escape") setShowFilters(false); }} className={`filters${showFilters ? " show" : ""}`}>
          <div className="row between">
            <b className="filter-title"><SlidersHorizontal size={17} /> Filter buses</b>
            <button className="filterbtn btn" onClick={() => setShowFilters(false)}>Done</button>
            {dirty ? <button className="link small" onClick={() => setF(EMPTY)}>Clear all</button> : null}
          </div>
          <div className="fgroup">
            <h4>Bus type</h4>
            <Check on={f.ac.includes("ac")} onChange={() => toggle("ac", "ac")} label="AC" count={count((t) => t.ac)} />
            <Check on={f.ac.includes("nonac")} onChange={() => toggle("ac", "nonac")} label="Non-AC" count={count((t) => !t.ac)} />
          </div>
          <div className="fgroup">
            <h4>Seat type</h4>
            <Check on={f.seat.includes("seater")} onChange={() => toggle("seat", "seater")} label="Seater" count={count((t) => hasSeat(t, "seater"))} />
            <Check on={f.seat.includes("sleeper")} onChange={() => toggle("seat", "sleeper")} label="Sleeper" count={count((t) => hasSeat(t, "sleeper"))} />
          </div>
          <div className="fgroup">
            <h4>Departure time</h4>
            {BUCKETS.map(([k, l]) => (
              <Check key={k} on={f.dep.includes(k)} onChange={() => toggle("dep", k)} label={l} count={count((t) => bucket(clock(t.departure)) === k)} />
            ))}
          </div>
          <div className="fgroup">
            <h4>Arrival time</h4>
            {BUCKETS.map(([k, l]) => (
              <Check key={k} on={f.arr.includes(k)} onChange={() => toggle("arr", k)} label={l} count={count((t) => bucket(clock(t.arrival)) === k)} />
            ))}
          </div>
          {maxP > minP && (
            <div className="fgroup">
              <h4>Price up to <b>₹{f.max ?? maxP}</b></h4>
              <input
                type="range"
                min={minP}
                max={maxP}
                step={Math.max(1, Math.round((maxP - minP) / 50))}
                value={f.max ?? maxP}
                onChange={(e) => setF((s) => ({ ...s, max: Number(e.target.value) >= maxP ? null : Number(e.target.value) }))}
              />
              <div className="row between small muted"><span>₹{minP}</span><span>₹{maxP}</span></div>
            </div>
          )}
          {operators.length > 1 && (
            <div className="fgroup">
              <h4>Bus operator</h4>
              {operators.map((o) => (
                <Check key={o} on={f.ops.includes(o)} onChange={() => toggle("ops", o)} label={o} count={count((t) => t.operatorName === o)} />
              ))}
            </div>
          )}
        </aside>

        <main className="list">
          {shown.length > 0 && (
            <div className="trip-picks" aria-label="Quick sorts">
              {[
                ["price", "Lowest fare", IndianRupee, rupees, 1],
                ["duration", "Fastest trip", Timer, hours, 1],
                ["seats", "Most seats", Armchair, n => n + " left", -1],
              ].map(([key, title, Icon, format, dir]) => {
                const values = shown.map(SORT_BY[key]);
                const best = dir === 1 ? Math.min(...values) : Math.max(...values);
                return (
                  <button key={key} aria-pressed={sort.key === key && sort.dir === dir}
                    onClick={() => setSort({ key, dir })}>
                    <Icon size={21} />
                    <span>{title}<strong>{format(best)}</strong></span>
                  </button>
                );
              })}
            </div>
          )}
          <div className="result-tools">
          <div className="row between wrapmobile">
            <div>
              <b>{loading && !rows ? "Searching…" : `${shown.length} bus${shown.length === 1 ? "" : "es"}`}</b>
              {rows && shown.length !== all.length && <span className="muted"> of {all.length}</span>}
            </div>
            <button aria-expanded={showFilters} className="btn ghost filterbtn" onClick={() => setShowFilters(!showFilters)}>{showFilters ? "Hide filters" : "Filters"}{dirty ? " •" : ""}</button>
          </div>
          <div className="sorts">
            <span className="muted small">Sort by</span>
            {SORTS.map(([k, label, first]) => (
              <button key={k} className={sort.key === k ? "on" : ""} onClick={() => pickSort(k, first)}>
                {label} {sort.key === k ? (sort.dir === 1 ? "↑" : "↓") : ""}
              </button>
            ))}
          </div>

          </div>
          {loading && !rows && [0, 1, 2].map((i) => <div key={i} className="skeleton" />)}
          {error && !rows && <div className="error">{error}</div>}
          {rows && shown.length === 0 && (
            <div className="empty">
              {all.length === 0 ? (
                <>
                  <b>No buses on {prettyDate(p.date)}.</b>
                  <p className="muted">Try the next day, or another route.</p>
                  <button className="btn" onClick={() => goDate(addDays(p.date, 1))}>Check {prettyDate(addDays(p.date, 1))}</button>
                </>
              ) : (
                <>
                  <b>No buses match these filters.</b>
                  <p><button className="btn" onClick={() => setF(EMPTY)}>Clear all filters</button></p>
                </>
              )}
            </div>
          )}
          {shown.length > 0 && <OfferStrip />}
          {shown.map((t) => (
            <BusCard
              key={t.tripKey}
              trip={t}
              tab={open?.key === t.tripKey ? open.tab : null}
              onTab={(tab) => setOpen(tab ? { key: t.tripKey, tab } : null)}
            />
          ))}
        </main>
      </div>
    </>
  );
}
