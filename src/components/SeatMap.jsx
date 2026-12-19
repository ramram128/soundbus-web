import { useMemo } from "react";

const DECK = { lower: "Lower deck", upper: "Upper deck" };

/*
 * The seat map. Rows run across the bus and columns run along it, so a cell sits at grid column = row and
 * grid row = column. Columns with nothing in them are dropped, because some buses leave empty filler cells
 * after every berth. Only "available" seats can be picked.
 */
export function SeatMap({ map, picked, onToggle }) {
  const layouts = useMemo(() => {
    const out = {};
    for (const deck of map.decks) {
      const cells = map.seats.filter((x) => x.deck === deck && (x.number || x.status === "washroom"));
      const used = [...new Set(cells.map((x) => x.column))].sort((a, b) => a - b);
      out[deck] = { cells, lane: new Map(used.map((c, i) => [c, i + 1])) };
    }
    return out;
  }, [map]);

  return (
    <div className="seatmap">
      <div className="legend">
        {[
          ["s-available chair", "Available"],
          ["s-picked chair", "Selected"],
          ["s-booked chair", "Booked"],
          ["s-female chair", "Women only"],
          ["s-male chair", "Men only"],
        ].map(([c, t]) => (
          <span key={t}><i className={`seat mini ${c}`} /> {t}</span>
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
            <div className="seatgrid" style={{ gridTemplateColumns: `repeat(${map.rows}, 42px)` }}>
              {layouts[deck].cells.map((x) => {
                const place = { gridColumn: x.row, gridRow: layouts[deck].lane.get(x.column) };
                if (!x.number)
                  return (
                    <div key={`wc-${x.row}-${x.column}`} className="wc" style={place} title="Washroom">WC</div>
                  );
                const chosen = picked.includes(x.number);
                const why =
                  x.status === "female" ? "Reserved for women" : x.status === "male" ? "Reserved for men" : x.status === "booked" ? "Already booked" : "";
                return (
                  <button
                    key={x.number}
                    className={`seat ${chosen ? "s-picked" : `s-${x.status}`} ${x.kind === "sleeper" ? "sleeper" : "chair"}`}
                    style={place}
                    disabled={x.status !== "available"}
                    title={`${x.kind === "sleeper" ? "Sleeper" : "Seat"} ${x.number} · ₹${x.fare}${Number(x.tax) ? ` + ₹${x.tax} tax` : ""}${why ? " · " + why : ""}`}
                    onClick={() => onToggle(x)}
                  >
                    <span className="num">{x.number}</span>
                  </button>
                );
              })}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
