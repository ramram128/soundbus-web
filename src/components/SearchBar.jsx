import { useState } from "react";
import { ArrowLeftRight, CalendarDays, MapPin, Search } from "lucide-react";
import { Picker } from "./Picker.jsx";
import { useApp } from "../store.jsx";
import { useAllStations, useDestinations, useOrigins } from "../cities.js";
import { addDays, today } from "../format.js";

export function SearchBar({ initial = {}, onSearch, hero = false }) {
  const { exec } = useApp();
  const [date, setDate] = useState(initial.date || addDays(today(), 1));
  const [from, setFrom] = useState(initial.from || "");
  const [to, setTo] = useState(initial.to || "");
  const [fromName, setFromName] = useState(initial.fn || "");
  const [toName, setToName] = useState(initial.tn || "");
  const [all, setAll] = useState(false);

  const origins = useOrigins(exec, date);
  const dests = useDestinations(exec, all ? "" : from, date);
  const stations = useAllStations(exec, all);
  const fromOptions = all ? stations.list : origins.list;
  const toOptions = all ? stations.list.filter((s) => s.id !== from) : dests.list;
  const ok = from && to && from !== to && date;

  const swap = () => {
    setFrom(to);
    setTo(from);
    setFromName(toName);
    setToName(fromName);
  };
  const go = () => ok && onSearch({ from, to, date, fn: fromName, tn: toName });

  const days = (
        <div className="quick-days">
          <button className="chip" aria-pressed={date === today()} onClick={() => setDate(today())}>Today</button>
          <button className="chip" aria-pressed={date === addDays(today(),1)} onClick={() => setDate(addDays(today(),1))}>Tomorrow</button>
        </div>
  );
  return (
    <div className={`searchbar${hero ? " hero" : ""}`}>
      <div className="srow">
        <Picker
          label="From"
          icon={<MapPin size={19} />}
          options={fromOptions}
          value={from}
          nameHint={fromName}
          hint={origins.loading || stations.loading ? "Loading…" : "Leaving from"}
          onChange={(id, o) => {
            if (id !== from) {
              setTo("");
              setToName("");
            }
            setFrom(id);
            setFromName(o ? o.name : "");
          }}
        />
        <button className="swap" onClick={swap} disabled={!from && !to} title="Swap" aria-label="Swap From and To"><ArrowLeftRight size={17} /></button>
        <Picker
          label="To"
          icon={<MapPin size={19} />}
          options={toOptions}
          value={to}
          nameHint={toName}
          disabled={!from}
          hint={!from ? "Choose From first" : dests.loading ? "Loading…" : "Going to"}
          onChange={(id, o) => {
            setTo(id);
            setToName(o ? o.name : "");
          }}
        />
        <label className="picker datebox">
          <span className="picon" aria-hidden="true"><CalendarDays size={19} /></span>
          <span className="pbody">
            <span className="plabel">Travel date</span>
            <input type="date" value={date} min={today()} onChange={(e) => e.target.value && setDate(e.target.value)} />
          </span>
        </label>
        {!hero && days}
        <button aria-label="Search buses" className="btn search" disabled={!ok} onClick={go}><Search size={19} /> <span>Search buses</span></button>
      </div>
      <div className="srow2">
        {hero && days}
        <label className="check">
          <input type="checkbox" checked={all} onChange={(e) => setAll(e.target.checked)} />
          Search all stations
        </label>
        {!all && origins.list.length > 0 && (
          <span className="muted small">{origins.list.length} cities have buses on this date</span>
        )}
      </div>
    </div>
  );
}
