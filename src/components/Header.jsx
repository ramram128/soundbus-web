import { useState } from "react";
import { ChevronDown, LogIn, Ticket, LogOut, UserRound } from "lucide-react";
import { Brand } from "./Brand.jsx";
import { useApp } from "../store.jsx";
import { navigate } from "../router.js";

export function Header({ path }) {
  const { user, requireLogin, logout } = useApp();
  const [menu, setMenu] = useState(false);
  const link = (to, text) => (
    <a href={`#${to}`} aria-current={path === to ? "page" : undefined}>{text}</a>
  );
  return (
    <header className="topbar">
      <div className="shell nav">
        <Brand />
        <nav aria-label="Main navigation">
          {link("/", "Bus tickets")}
          {link("/bookings", "My bookings")}
          <div className="acct">
            {user ? (
              <>
                <button className="account" onClick={() => setMenu(!menu)} aria-expanded={menu}>
                  <span className="account-name">{user.email}</span> <ChevronDown size={15} />
                </button>
                {menu && (
                  <div className="dropdown" onMouseLeave={() => setMenu(false)}>
                    <button onClick={() => { setMenu(false); navigate("/profile"); }}><UserRound size={16} /> My profile</button>
                    <button onClick={() => { setMenu(false); navigate("/bookings"); }}><Ticket size={16} /> My bookings</button>
                    <button onClick={() => { setMenu(false); logout(); navigate("/"); }}><LogOut size={16} /> Log out</button>
                  </div>
                )}
              </>
            ) : (
              <button className="account" onClick={() => requireLogin().catch(() => {})}><LogIn size={16} /> Log in / Sign up</button>
            )}
          </div>
        </nav>
      </div>
    </header>
  );
}
