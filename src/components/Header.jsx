import { useState } from "react";
import { useApp } from "../store.jsx";
import { navigate } from "../router.js";

export function Header({ path }) {
  const { user, requireLogin, logout } = useApp();
  const [menu, setMenu] = useState(false);
  const link = (to, text) => (
    <a href={`#${to}`} className={path === to ? "on" : ""}>{text}</a>
  );
  return (
    <header className="top">
      <div className="wrap row between">
        <a href="#/" className="logo" aria-label="Sound Bus home">
          <span className="mark">S</span> Sound Bus
        </a>
        <nav className="row">
          {link("/", "Bus tickets")}
          {link("/bookings", "My bookings")}
        </nav>
        <div className="acct">
          {user ? (
            <>
              <button className="chip" onClick={() => setMenu(!menu)} aria-expanded={menu}>
                +91 {user.mobile} ▾
              </button>
              {menu && (
                <div className="dropdown" onMouseLeave={() => setMenu(false)}>
                  <button className="link" onClick={() => { setMenu(false); navigate("/bookings"); }}>My bookings</button>
                  <button className="link" onClick={() => { setMenu(false); logout(); navigate("/"); }}>Log out</button>
                </div>
              )}
            </>
          ) : (
            <button className="btn small" onClick={() => requireLogin().catch(() => {})}>Log in</button>
          )}
        </div>
      </div>
    </header>
  );
}
