import { SearchBar } from "../components/SearchBar.jsx";
import { useApp } from "../store.jsx";
import { addDays, today } from "../format.js";
import { navigate, qs } from "../router.js";

// [from name, from id, to name, to id]. The ids are the supplier's own.
const POPULAR = {
  vaagai: [["Chennai", "1", "Coimbatore", "3"], ["Salem", "74", "Chennai", "1"], ["Chennai", "1", "Bangalore", "1079"], ["Coimbatore", "3", "Chennai", "1"], ["Erode", "14", "Chennai", "1"], ["Chennai", "1", "Madurai", "2"]],
  mock: [["Chennai", "1", "Bengaluru", "2"], ["Bengaluru", "2", "Chennai", "1"], ["Chennai", "1", "Coimbatore", "3"], ["Coimbatore", "3", "Chennai", "1"], ["Salem", "74", "Chennai", "1"], ["Chennai", "1", "Madurai", "5"]],
};

export const goSearch = (p) => navigate("/search?" + qs({ from: p.from, to: p.to, date: p.date, fn: p.fn, tn: p.tn }));

export default function Home() {
  const { config } = useApp();
  const routes = POPULAR[config?.supplier === "mock" ? "mock" : "vaagai"];
  return (
    <>
      <section className="herobg">
        <div className="wrap">
          <h1>Book bus tickets in a few clicks</h1>
          <p>Pick a city, choose your seat, pay securely and you are done.</p>
          <SearchBar hero onSearch={goSearch} />
        </div>
      </section>
      <section className="wrap section">
        <h2>Popular routes</h2>
        <div className="routes">
          {routes.map(([fn, from, tn, to]) => (
            <button key={fn + tn} className="route" onClick={() => goSearch({ from, to, fn, tn, date: addDays(today(), 1) })}>
              <b>{fn}</b> <span>→</span> <b>{tn}</b>
            </button>
          ))}
        </div>
      </section>
      <section className="wrap section">
        <div className="perks">
          <div><b>Choose your exact seat</b><p>See the real seat map, decks and which seats are women only.</p></div>
          <div><b>Pay safely</b><p>Payments go through Razorpay. Your card details never touch our server.</p></div>
          <div><b>Cancel and get a refund</b><p>Cancel one seat at a time. Refunds go back to the way you paid.</p></div>
        </div>
      </section>
    </>
  );
}
