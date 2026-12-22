import { useEffect, useState } from "react";
import { useApp } from "../store.jsx";
import { CancellationPolicy } from "./CancellationPolicy.jsx";
import { BusFront, MapPinned, ShieldCheck, ChevronDown, ChevronUp } from "lucide-react";
import { clock, dayOf, hours, rupees } from "../format.js";
import { SeatSelect } from "./SeatSelect.jsx";

function TripPolicy({ trip }) {
  const { exec } = useApp();
  const [layout, setLayout] = useState(null);
  useEffect(() => {
    let active = true;
    exec("GET", `/trips/${trip.tripKey}/seats`).then((r) => {
      if (active) setLayout(r.ok ? r.body : {});
    });
    return () => { active = false; };
  }, [exec, trip.tripKey]);
  return (
    <>
      {!layout && <p className="muted small">Checking the latest cancellation terms...</p>}
      {layout && !layout.cancellationPolicy?.length && trip.cancellationPolicy?.length > 0 &&
        <p className="muted small">Showing the terms from your search.</p>}
      <CancellationPolicy
        rows={layout?.cancellationPolicy?.length ? layout.cancellationPolicy : trip.cancellationPolicy}
        reference={layout?.cancellationReferenceTime || trip.cancellationReferenceTime}
      />
    </>
  );
}

function Points({ trip }) {
  const list = (title, rows) => (
    <div>
      <h4>{title}</h4>
      <ul className="plain">
        {rows.map((p) => (
          <li key={p.id}><b>{clock(p.time)}</b> {p.name}{p.address && p.address !== p.name ? <small className="muted"> · {p.address}</small> : null}</li>
        ))}
      </ul>
    </div>
  );
  return (
    <div className="two">
      {list("Boarding points", trip.boardingPoints)}
      {list("Dropping points", trip.droppingPoints)}
    </div>
  );
}

export function BusCard({ trip, tab, onTab }) {
  const open = !!tab;
  const nextDay = dayOf(trip.arrival) !== dayOf(trip.departure);
  const seat = trip.seatType.replace("seatersleeper", "seater + sleeper");
  return (
    <article className={`bus${open ? " open" : ""}`}>
      <div className="bmain">
        <div className="bop">
          <h3><BusFront size={19} />{trip.operatorName}</h3>
          <div className="muted">{trip.busType.trim()}</div>
          <div className="tags">
            <span className="tag">{trip.ac ? "AC" : "Non-AC"}</span>
            <span className="tag">{seat}</span>
          </div>
        </div>
        <div className="btimes">
          <div><b>{clock(trip.departure)}</b><small>{trip.origin}</small></div>
          <div className="dur"><span>{hours(trip.durationMinutes)}</span></div>
          <div><b>{clock(trip.arrival)}{nextDay && <sup> +1</sup>}</b><small>{trip.destination}</small></div>
        </div>
        <div className="bprice"><small>Starting from</small><b>{rupees(trip.price)}</b><small>+ taxes</small></div>
        <div className="bseats"><span className={trip.seatsLeft < 6 ? "low" : ""}>{trip.seatsLeft} seats left</span></div>
        <div className="bact">
          <button className="btn" aria-expanded={tab === "seats"} onClick={() => onTab(open && tab === "seats" ? null : "seats")}>
            {open && tab === "seats" ? "Hide seats" : "View seats"} {tab === "seats" ? <ChevronUp size={16} /> : <ChevronDown size={16} />}
          </button>
        </div>
      </div>
      <div className="blinks">
        <button className={tab === "points" ? "on" : ""} onClick={() => onTab(tab === "points" ? null : "points")}><MapPinned size={15} /> Boarding &amp; dropping points</button>
        <button className={tab === "policy" ? "on" : ""} onClick={() => onTab(tab === "policy" ? null : "policy")}><ShieldCheck size={15} /> Cancellation policy</button>
      </div>
      {tab === "seats" && <div className="bpanel"><SeatSelect trip={trip} /></div>}
      {tab === "points" && <div className="bpanel"><Points trip={trip} /></div>}
      {tab === "policy" && <div className="bpanel"><TripPolicy key={trip.tripKey} trip={trip} /></div>}
    </article>
  );
}
