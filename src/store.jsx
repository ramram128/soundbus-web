import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { call, send } from "./api.js";
import { clearToken, getToken } from "./auth.js";
import { LoginModal } from "./components/LoginModal.jsx";

// The request log lives outside React so that every request does not re-draw the whole page.
export const logStore = {
  items: [],
  subs: new Set(),
  push(r) {
    logStore.items = [r, ...logStore.items].slice(0, 30);
    logStore.subs.forEach((f) => f());
  },
  subscribe(f) {
    logStore.subs.add(f);
    return () => logStore.subs.delete(f);
  },
  get: () => logStore.items,
};
export const useLog = () => useSyncExternalStore(logStore.subscribe, logStore.get);

const Ctx = createContext(null);
export const useApp = () => useContext(Ctx);

export function AppProvider({ children }) {
  const [user, setUser] = useState(null);
  const [config, setConfig] = useState(null);
  const [health, setHealth] = useState("checking");
  const [saved, setSaved] = useState([]);
  const [toast, setToast] = useState(null);
  const [loginReq, setLoginReq] = useState(null);
  const toastTimer = useRef(null);

  const notify = useCallback((text, tone = "info") => {
    setToast({ text, tone });
    clearTimeout(toastTimer.current);
    toastTimer.current = setTimeout(() => setToast(null), 5000);
  }, []);

  const exec = useCallback(async (method, path, body, headers = {}) => {
    const r = method === "GET" ? await call(path, {}, headers) : await send(method, path, body ?? {}, headers);
    logStore.push(path.startsWith("/auth/") ? { ...r, body: null } : r);
    // A login that ran out or was ended elsewhere: forget it, and let the page ask again.
    if (r.status === 401 && getToken() && !path.startsWith("/auth/otp")) {
      clearToken();
      setUser(null);
      setSaved([]);
    }
    return r;
  }, []);

  const loadSaved = useCallback(async () => {
    const r = await exec("GET", "/passengers");
    if (r.ok) setSaved(r.body);
  }, [exec]);

  const loggedIn = useCallback(
    (u) => {
      setUser(u);
      loadSaved();
      setLoginReq((req) => {
        if (req) req.resolve(u);
        return null;
      });
    },
    [loadSaved]
  );

  useEffect(() => {
    exec("GET", "/config").then((r) => r.ok && setConfig(r.body));
    exec("GET", "/ready").then((r) => setHealth(r.ok ? "ready" : r.status === 0 ? "offline" : "not ready"));
    if (getToken()) exec("GET", "/auth/me").then((r) => (r.ok ? loggedIn(r.body) : clearToken()));
  }, []);

  const requireLogin = useCallback(
    () => (user ? Promise.resolve(user) : new Promise((resolve, reject) => setLoginReq({ resolve, reject }))),
    [user]
  );
  const logout = useCallback(async () => {
    await exec("POST", "/auth/logout", {});
    clearToken();
    setUser(null);
    setSaved([]);
  }, [exec]);

  const value = useMemo(
    () => ({ user, updateProfile: setUser, config, health, saved, loadSaved, exec, requireLogin, logout, notify }),
    [user, config, health, saved, loadSaved, exec, requireLogin, logout, notify]
  );

  return (
    <Ctx.Provider value={value}>
      {children}
      {loginReq && (
        <LoginModal
          exec={exec}
          onLoggedIn={loggedIn}
          onClose={() => {
            loginReq.reject(new Error("cancelled"));
            setLoginReq(null);
          }}
        />
      )}
      {toast && (
        <div className={`toast ${toast.tone}`} role="status" onClick={() => setToast(null)}>
          {toast.text}
        </div>
      )}
    </Ctx.Provider>
  );
}
