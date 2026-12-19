import { clock, dayOf, hours, rupees } from "../format.js";
import { SeatSelect } from "./SeatSelect.jsx";

function Policy({ rows }) {
  if (!rows.length) return <div className="muted">The operator has not shared a cancellation policy.</div>;
  return (
    <table className="ptable">
      <thead><tr><th>When you cancel</th><th>Refund</th><th>Charge</th></tr></thead>
      <tbody>
        {rows.map((c) => {
          const h = Number(c.hoursBefore.slice(0, 2));
          return (
            <tr key={c.hoursBefore}>
              <td>{h > 0 ? `${h} hours or more before departure` : "Less than that before departure"}</td>
              <td>{Number(c.refundPercent)}%</td>
              <td>{Number(c.chargePercent)}%</td>
            </tr>
          );
        })}
      </tbody>
    </table>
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
          <h3>{trip.operatorName}</h3>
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
          <button className="btn" onClick={() => onTab(open && tab === "seats" ? null : "seats")}>
            {open && tab === "seats" ? "Hide seats" : "View seats"}
          </button>
        </div>
      </div>
      <div className="blinks">
        <button className={tab === "points" ? "on" : ""} onClick={() => onTab(tab === "points" ? null : "points")}>Boarding &amp; dropping points</button>
        <button className={tab === "policy" ? "on" : ""} onClick={() => onTab(tab === "policy" ? null : "policy")}>Cancellation policy</button>
      </div>
      {tab === "seats" && <div className="bpanel"><SeatSelect trip={trip} /></div>}
      {tab === "points" && <div className="bpanel"><Points trip={trip} /></div>}
      {tab === "policy" && <div className="bpanel"><Policy rows={trip.cancellationPolicy} /></div>}
    </article>
  );
}
