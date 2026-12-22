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
  const [restoring, setRestoring] = useState(() => Boolean(getToken()));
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
    const token = getToken();
    const r = method === "GET" ? await call(path, {}, headers) : await send(method, path, body ?? {}, headers);
    logStore.push(path.startsWith("/auth/") ? { ...r, body: null } : r.body instanceof Blob ? { ...r, body: "[PDF]" } : r);
    // A login that ran out or was ended elsewhere: forget it, and let the page ask again.
    if (r.status === 401 && token && token === getToken() && !path.startsWith("/auth/otp")) {
      clearToken();
      setUser(null);
      setSaved([]);
    }
    if (r.status === 401 && token && !getToken() && path === "/account") {
      const guest = await call("/account");
      logStore.push(guest);
      return guest;
    }
    return r;
  }, []);

  const loadSaved = useCallback(async () => {
    const r = await exec("GET", "/passengers");
    if (r.ok) setSaved(r.body);
  }, [exec]);

  const loggedIn = useCallback(
    (u) => {
      if (u.signupRequired) {
        setLoginReq((req) => ({ ...req, profile: u }));
        return;
      }
      setUser(u);
      loadSaved();
      setLoginReq((req) => {
        req?.resolve?.(u);
        return null;
      });
    },
    [loadSaved]
  );

  useEffect(() => {
    exec("GET", "/config").then((r) => r.ok && setConfig(r.body));
    exec("GET", "/ready").then((r) => setHealth(r.ok ? "ready" : r.status === 0 ? "offline" : "not ready"));
    const token = getToken();
    if (token) exec("GET", "/auth/me").then((r) => {
      if (r.ok && token === getToken()) loggedIn(r.body);
    }).finally(() => setRestoring(false));
    else setRestoring(false);
  }, []);

  const requireLogin = useCallback(
    (signup = false) => (user ? Promise.resolve(user) : new Promise((resolve, reject) =>
      setLoginReq(req => ({ ...req, resolve, reject, signup: signup === true })))),
    [user]
  );
  const logout = useCallback(async () => {
    await exec("POST", "/auth/logout", {});
    clearToken();
    setUser(null);
    setSaved([]);
  }, [exec]);

  const editProfile = useCallback(() => { window.location.hash = "/profile"; }, []);
  const value = useMemo(
    () => ({ user, updateProfile: setUser, config, health, saved, loadSaved, exec, requireLogin, logout, notify, editProfile }),
    [user, config, health, saved, loadSaved, exec, requireLogin, logout, notify, editProfile]
  );

  return (
    <Ctx.Provider value={value}>
      {restoring ? <div className="wrap section" role="status">Loading account…</div> : children}
      {loginReq && (
        <LoginModal
          exec={exec}
          profile={loginReq.profile} signupMode={loginReq.signup}
          onLoggedIn={loggedIn}
          onClose={() => {
            if (loginReq.profile) logout();
            loginReq.reject?.(new Error("cancelled"));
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
