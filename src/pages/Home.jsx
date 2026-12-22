import { ArrowRight, Armchair, BusFront, Printer, ShieldCheck, Ticket, Undo2 } from "lucide-react";
import { SearchBar } from "../components/SearchBar.jsx";
import { useApp } from "../store.jsx";
import { addDays, today } from "../format.js";
import { navigate, qs } from "../router.js";

// [from name, from id, to name, to id]. The ids are the supplier's own.
const POPULAR = {
  vaagai: [["Chennai", "1", "Coimbatore", "3"], ["Salem", "74", "Chennai", "1"], ["Chennai", "1", "Bangalore", "1079"], ["Coimbatore", "3", "Chennai", "1"], ["Erode", "14", "Chennai", "1"], ["Chennai", "1", "Madurai", "2"], ["Chennai", "1", "Salem", "74"], ["Trichy", "225", "Chennai", "1"]],
  mock: [["Chennai", "1", "Bengaluru", "2"], ["Bengaluru", "2", "Chennai", "1"], ["Chennai", "1", "Coimbatore", "3"], ["Coimbatore", "3", "Chennai", "1"], ["Salem", "74", "Chennai", "1"], ["Chennai", "1", "Madurai", "5"], ["Madurai", "5", "Chennai", "1"], ["Salem", "74", "Bengaluru", "2"]],
};

export const goSearch = (p) => navigate("/search?" + qs({ from: p.from, to: p.to, date: p.date, fn: p.fn, tn: p.tn }));

export default function Home() {
  const { config } = useApp();
  const routes = POPULAR[config?.supplier === "mock" ? "mock" : "vaagai"].slice(0, 4);
  return (
    <>
      <section className="hero">
        <div className="hero-scene">
          <img className="hero-coach" src="/mountain-highway.jpg" width="2172" height="724"
            fetchPriority="high" alt="" />
          <div className="shell hero-content">
            <p className="eyebrow">Intercity bus tickets</p>
            <h1>Find your <br />next ride.</h1>
            <p className="hero-copy">Compare buses, choose your seat and book your trip across South India.</p>
          </div>
        </div>
        <div className="shell hero-search">
          <SearchBar hero onSearch={goSearch} />
        </div>
      </section>

      <section className="shell section">
        <div className="section-heading">
          <h2>Popular routes</h2>
          <p className="muted">Explore frequently travelled routes across South India.</p>
        </div>
        <div className="route-grid">
          {routes.map(([fn, from, tn, to]) => (
            <button key={fn + tn} className="route" onClick={() => goSearch({ from, to, fn, tn, date: addDays(today(), 1) })}>
              <span className="route-icon"><BusFront size={20} /></span>
              <span className="route-cities"><b>{fn}</b> <ArrowRight size={15} /> <b>{tn}</b></span>
              <span className="route-bottom"><span>Tomorrow</span><strong>View buses <ArrowRight size={14} /></strong></span>
            </button>
          ))}
        </div>
      </section>

      <section className="shell section">
        <div className="section-heading"><h2>Why Sound Bus</h2></div>
        <div className="perks">
          <div className="perk"><span className="route-icon"><Armchair size={20} /></span><div><b>Choose your exact seat</b><p>See the real seat map and decks, and which seats are women only.</p></div></div>
          <div className="perk"><span className="route-icon"><ShieldCheck size={20} /></span><div><b>Pay safely</b><p>Payments go through Razorpay. Your card details never touch our server.</p></div></div>
          <div className="perk"><span className="route-icon"><Undo2 size={20} /></span><div><b>Cancel and get a refund</b><p>Cancel one seat at a time. Refunds go back to the way you paid.</p></div></div>
        </div>
      </section>

      <section className="shell">
        <div className="manage">
          <div className="row between">
            <h2>Manage your ticket</h2>
            <a className="manage-link" href="#/bookings">Open my bookings</a>
          </div>
          <p>See your seats and PNR, print the ticket, or cancel a seat and see the refund first.</p>
          <div className="manage-grid">
            <a href="#/bookings"><Ticket size={18} /> My bookings</a>
            <a href="#/bookings"><Printer size={18} /> Print a ticket</a>
            <a href="#/bookings"><Undo2 size={18} /> Cancel and refund</a>
          </div>
        </div>
      </section>
    </>
  );
}
