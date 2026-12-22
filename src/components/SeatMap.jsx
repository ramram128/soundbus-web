import { useMemo } from "react";

const DECK = { lower: "Lower deck", upper: "Upper deck" };

/*
 * The seat map. Rows run across the bus and columns run along it, so a cell sits at grid column = row and
 * grid row = column. Columns with nothing in them are dropped, because some buses leave empty filler cells
 * after every berth. Only "available" seats can be picked.
 */
export function SeatMap({ map, picked, onToggle }) {
  const { layouts, tracks, aisle } = useMemo(() => {
    const out = {};
    for (const deck of map.decks) {
      const cells = map.seats.filter((x) => x.deck === deck && (x.number || x.status === "washroom"));
      const used = [...new Set(cells.map((x) => x.column))].sort((a, b) => a - b);
      // Each chair takes one slot. Reserve two slots for a berth even
      // when the API omits its second column on sleeper-only decks.
      const lane = new Map();
      const freeAt = new Map();
      let next = 1;
      for (const column of used) {
        const current = cells.filter(x => x.column === column);
        for (const cell of current) next = Math.max(next, freeAt.get(cell.row) ?? 1);
        lane.set(column, next);
        for (const cell of current) freeAt.set(cell.row, next + (cell.kind === "sleeper" ? 2 : 1));
        next += current.every(x => x.kind === "sleeper") && !used.includes(Number(column) + 1) ? 2 : 1;
      }
      out[deck] = { cells, lane };
    }
    // Keep the same cross-section on both decks, including any supplied aisle.
    const rows = Number(map.rows);
    const occupied = new Set(Object.values(out).flatMap(({ cells }) => cells.map(x => Number(x.row))));
    const compact = (rows === 3 || rows === 4) && occupied.size === rows;
    const aisle = compact ? rows - 1 : Infinity;
    const tracks = Array.from({ length: rows }, (_, i) => {
      return occupied.has(i + 1) ? "minmax(0, 42px)" : "minmax(0, 26px)";
    });
    if (compact) tracks.splice(aisle - 1, 0, "minmax(0, 26px)");
    return { layouts: out, aisle, tracks: tracks.join(" ") };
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
              {deck === (map.decks.includes("lower") ? "lower" : map.decks[0]) && (
                <svg className="wheel" viewBox="0 0 24 24" width="24" height="24" aria-label="Driver">
                  <circle cx="12" cy="12" r="9" fill="none" stroke="currentColor" strokeWidth="2" />
                  <circle cx="12" cy="12" r="2.2" fill="currentColor" />
                  <path d="M12 14.2V21M9.9 11 3.6 9.4M14.1 11l6.3-1.6" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
                </svg>
              )}
            </div>
            <div className="seatgrid" style={{ gridTemplateColumns: tracks }}>
              {layouts[deck].cells.map((x) => {
                const lane = layouts[deck].lane;
                const start = lane.get(x.column);
                const span = x.kind === "sleeper";
                const place = { gridColumn: x.row >= aisle ? Number(x.row) + 1 : x.row, gridRow: span ? start + " / span 2" : start };
                if (!x.number)
                  return (
                    <div key={`wc-${x.row}-${x.column}`} className="wc" style={place} title="Washroom">WC</div>
                  );
                const chosen = picked.includes(x.number);
                const why =
                  x.status === "female" ? "Reserved for women" : x.status === "male" ? "Reserved for men" : x.status === "booked" ? "Already booked" : "";
                const label = [span ? "Sleeper" : "Seat", x.number, why].filter(Boolean).join(" ");
                return (
                  <button
                    key={x.number}
                    className={`seat ${chosen ? "s-picked" : `s-${x.status}`} ${x.kind === "sleeper" ? "sleeper" : "chair"}`}
                    style={place}
                    aria-pressed={chosen}
                    aria-label={label + " \u20b9" + x.fare}
                    disabled={x.status !== "available"}
                    title={`${x.kind === "sleeper" ? "Sleeper" : "Seat"} ${x.number} · ₹${x.fare}${Number(x.tax) ? ` + ₹${x.tax} tax` : ""}${why ? " · " + why : ""}`}
                    onClick={() => onToggle(x)}
                  >
                    <span className="seat-shape" aria-hidden="true">
                      {!span && (
                        <svg viewBox="0 0 34 34" fill="var(--fill)" stroke="currentColor" strokeWidth="1.8">
                          <rect x="4.5" y="2" width="25" height="27" rx="4" />
                          <path d="M2 15a3 3 0 0 1 6 0v9q0 3 3 3h12q3 0 3-3v-9a3 3 0 0 1 6 0v14q0 3-3 3H5q-3 0-3-3Z" />
                        </svg>
                      )}
                      {chosen && <b>{x.number}</b>}
                      {(x.status === "female" || x.status === "male") && (
                        <svg className="person" viewBox="0 0 12 22" fill="currentColor">
                          <circle cx="6" cy="3" r="2.4" />
                          <path d={x.status === "female" ? "M4 6h4l3 9H8v6H4v-6H1Z" : "M2 8q0-2 2-2h4q2 0 2 2v7H8v6H4v-6H2Z"} />
                        </svg>
                      )}
                    </span>
                    <span className="seat-price">{x.status === "booked" ? "Sold" : "\u20b9" + Number(x.fare)}</span>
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
