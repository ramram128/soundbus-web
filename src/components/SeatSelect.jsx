import { CancellationPolicy } from "../components/CancellationPolicy.jsx";
import { useCallback, useEffect, useMemo, useState } from "react";
import { SeatMap } from "./SeatMap.jsx";
import { useApp } from "../store.jsx";
import { cents, centsToRupees, clock, explain } from "../format.js";
import { navigate, qs } from "../router.js";
import { preloadCheckout } from "../payment.js";

const MAX_SEATS = 6;

function PointList({ points, value, onPick }) {
  const [q, setQ] = useState("");
  const shown = q ? points.filter((p) => `${p.name} ${p.address}`.toLowerCase().includes(q.toLowerCase())) : points;
  return (
    <div>
      {points.length > 8 && (
        <input className="pfilter" placeholder="Search a place" value={q} onChange={(e) => setQ(e.target.value)} />
      )}
      <div className="points">
        {shown.map((p) => (
          <label key={p.id} className={`point${value === p.id ? " on" : ""}`}>
            <input type="radio" name="pt" checked={value === p.id} onChange={() => onPick(p.id)} />
            <span className="ptime">{clock(p.time)}</span>
            <span className="pname"><b>{p.name}</b>{p.address && p.address !== p.name && <small>{p.address}</small>}</span>
          </label>
        ))}
        {shown.length === 0 && <div className="muted small">No match</div>}
      </div>
    </div>
  );
}

/* Pick seats, then a boarding and a dropping point. Continue goes to the passenger details page. */
export function SeatSelect({ trip }) {
  const { exec } = useApp();
  const [map, setMap] = useState(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const [picked, setPicked] = useState([]);
  const [board, setBoard] = useState(trip.boardingPoints.length === 1 ? trip.boardingPoints[0].id : "");
  const [drop, setDrop] = useState(trip.droppingPoints.length === 1 ? trip.droppingPoints[0].id : "");
  const [tab, setTab] = useState(trip.boardingPoints.length === 1 ? "drop" : "board"); // a single boarding point is already chosen

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    const r = await exec("GET", `/trips/${trip.tripKey}/seats`);
    setLoading(false);
    if (r.ok) {
      setMap(r.body);
      const free = new Set(r.body.seats.filter((x) => x.status === "available").map((x) => x.number));
      setPicked((p) => p.filter((n) => free.has(n))); // forget picks that are no longer free
    } else {
      setMap(null);
      setError(r.status === 404 ? "This search is too old. Search again." : explain(r));
    }
  }, [exec, trip.tripKey]);
  useEffect(() => {
    load();
    preloadCheckout(); // so the payment window opens instantly later
  }, [load]);

  const bySeat = useMemo(() => new Map((map?.seats ?? []).map((x) => [x.number, x])), [map]);
  const toggle = (seat) =>
    setPicked((p) => (p.includes(seat.number) ? p.filter((n) => n !== seat.number) : p.length >= MAX_SEATS ? p : [...p, seat.number]));

  const fare = picked.reduce((s, n) => s + cents(bySeat.get(n)?.fare), 0);
  const tax = picked.reduce((s, n) => s + cents(bySeat.get(n)?.tax), 0);
  const ready = picked.length > 0 && board && drop;
  const hint = picked.length === 0 ? "Select your seats" : !board ? "Choose a boarding point" : !drop ? "Choose a dropping point" : "";

  if (loading && !map) return <div className="panel muted">Loading seats…</div>;
  if (error) return <div className="panel"><div className="error">{error}</div><button className="link" onClick={load}>Try again</button></div>;

  return (
    <div className="seatselect">
      <div className="ssleft">
        <div className="row between">
          <b>{map.seatsAvailable} seats available</b>
          <button className="link small" onClick={load} disabled={loading}>{loading ? "Refreshing…" : "Refresh"}</button>
        </div>
        <SeatMap map={map} picked={picked} onToggle={toggle} />
        <div className="muted small">Pick up to {MAX_SEATS} seats.</div>
      </div>

      <aside className="ssright">
        <div className="tabs">
          <button className={tab === "board" ? "on" : ""} onClick={() => setTab("board")}>
            Boarding point {board && "✓"}
          </button>
          <button className={tab === "drop" ? "on" : ""} onClick={() => setTab("drop")}>
            Dropping point {drop && "✓"}
          </button>
        </div>
        {tab === "board" ? (
          <PointList points={trip.boardingPoints} value={board} onPick={(id) => { setBoard(id); if (!drop) setTab("drop"); }} />
        ) : (
          <PointList points={trip.droppingPoints} value={drop} onPick={setDrop} />
        )}

        <div className="summary">
          {picked.length > 0 ? (
            <>
              <div className="row between"><span>Seats</span><b>{picked.join(", ")}</b></div>
              <div className="row between small muted"><span>Fare</span><span>{centsToRupees(fare)}</span></div>
              {tax > 0 && <div className="row between small muted"><span>Tax</span><span>{centsToRupees(tax)}</span></div>}
              <div className="row between total"><span>Total</span><b>{centsToRupees(fare + tax)}</b></div>
              <CancellationPolicy compact total={fare + tax}
                rows={map.cancellationPolicy?.length ? map.cancellationPolicy : trip.cancellationPolicy}
                reference={map.cancellationReferenceTime || trip.cancellationReferenceTime} />
            </>
          ) : (
            <div className="muted small">Your selected seats and fare appear here.</div>
          )}
          <button
            className="btn big"
            disabled={!ready}
            onClick={() => navigate("/checkout?" + qs({ trip: trip.tripKey, seats: picked.join(","), bp: board, dp: drop }))}
          >
            {ready ? "Continue" : hint}
          </button>
        </div>
      </aside>
    </div>
  );
}
