import { useState } from "react";
import { useApp, useLog } from "../store.jsx";
import { BASE, resetBase, usingCustomBase } from "../api.js";

/* For testing only: which backend this page talks to, and the last requests. */
export function DevTools() {
  const { health, config } = useApp();
  const log = useLog();
  const [open, setOpen] = useState(false);
  const [which, setWhich] = useState(null);
  return (
    <footer className="foot">
      <div className="wrap">
        <div className="row between">
          <span className="muted small">
            Sound Bus · test build · backend {health}
            {config ? ` · ${config.supplier}${config.paymentsEnabled ? " · payments on" : " · payments off"}` : ""}
          </span>
          <button className="link small" onClick={() => setOpen(!open)}>{open ? "Hide" : "Developer tools"}</button>
        </div>
        {open && (
          <div className="dev">
            <div className="muted small">
              API: {usingCustomBase ? BASE : "default (this site's /api)"}
              {usingCustomBase && <button className="link small" onClick={resetBase}> · reset</button>}
            </div>
            {log.length === 0 && <div className="muted small">No requests yet.</div>}
            {log.map((r, i) => (
              <div key={i} className="logrow">
                <button className="link" onClick={() => setWhich(which === i ? null : i)}>
                  <span className={r.ok ? "ok" : "bad"}>{r.status || "ERR"}</span> {r.method} {r.url}
                </button>
                <span className="muted"> {r.ms} ms</span>
                {which === i && <pre>{JSON.stringify(r.body ?? r.error, null, 2).slice(0, 3000)}</pre>}
              </div>
            ))}
          </div>
        )}
      </div>
    </footer>
  );
}
