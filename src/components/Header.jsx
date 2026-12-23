import { BusFront, Tickets, CircleUserRound } from "lucide-react";
import { Brand } from "./Brand.jsx";

export function Header({ path }) {

  const link = (to, text) => (
    <a href={`#${to}`} aria-current={path === to || (to === "/" && path === "/search") ? "page" : undefined}>{to === "/" ? <BusFront size={22}/> : <Tickets size={18}/>}{text}</a>
  );
  return (
    <header className="topbar">
      <div className="shell nav">
        <Brand />
        <nav aria-label="Main navigation">
          {link("/", "Bus tickets")}
          {link("/bookings", "My bookings")}
          <a className="staff-link" href="#/staff">Staff</a>
          <a className="account" href="#/account" aria-current={path.startsWith("/account") ? "page" : undefined}>
            <CircleUserRound size={19} /> Account
          </a>
        </nav>
      </div>
    </header>
  );
}
