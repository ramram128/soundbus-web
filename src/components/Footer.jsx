import { Brand } from "./Brand.jsx";
import { DevTools } from "./DevTools.jsx";

export function Footer() {
  return (
    <footer className="site-footer">
      <div className="shell">
        <div className="footer-identity">
          <Brand />
          <nav aria-label="Footer">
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
