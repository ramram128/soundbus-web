import { Brand } from "./Brand.jsx";
import { DevTools } from "./DevTools.jsx";

export function Footer() {
  return (
    <footer className="site-footer">
      <div className="shell">
        <div className="footer-identity">
          <Brand />
          <nav className="policy-links" aria-label="Footer">
            <a href="#/privacy">Privacy</a>
            <a href="#/terms">Terms</a>
            <a href="#/refunds">Refund policy</a>
            <a href="#/">Bus tickets</a>
            <a href="#/bookings">My bookings</a>
          </nav>
          <span className="muted small">© {new Date().getFullYear()} Sound Bus</span>
        </div>
        <DevTools />
      </div>
    </footer>
  );
}
