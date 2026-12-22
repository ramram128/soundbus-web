import { useEffect, useState } from "react";
import { getToken, setToken } from "../auth.js";
import { explain } from "../format.js";

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/* Log in with an email address and a 6 digit code. In test mode the server also returns the code, so it is shown. */
export function LoginModal({ profile, signupMode, exec, onLoggedIn, onClose }) {
  const [signup, setSignup] = useState(Boolean(profile || signupMode));
  const [sent, setSent] = useState(Boolean(profile));
  const [email, setEmail] = useState(profile?.email || "");
  const [otp, setOtp] = useState("");
  const [devOtp, setDevOtp] = useState("");
  const [emailed, setEmailed] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [wait, setWait] = useState(0);
  const address = email.trim();
  const [signupToken, setSignupToken] = useState(profile ? getToken() : "");
  const [name, setName] = useState("");
  const [mobile, setMobile] = useState("");
  const [age, setAge] = useState("");
  const [gender, setGender] = useState("");
  const close = () => {
    if (busy) return;
    if (signupToken && !profile) exec("POST", "/auth/logout", {}, { Authorization: `Bearer ${signupToken}` });
    onClose();
  };

  useEffect(() => {
    if (wait <= 0) return undefined;
    const t = setTimeout(() => setWait(wait - 1), 1000);
    return () => clearTimeout(t);
  }, [wait]);
  useEffect(() => {
    const onKey = (e) => e.key === "Escape" && close();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose, busy, signupToken]);

  const ask = async () => {
    setError("");
    setBusy(true);
    const r = await exec("POST", "/auth/otp/request", { email: address });
    setBusy(false);
    if (r.ok) {
      setDevOtp(r.body.devOtp || "");
      setEmailed(r.body.devOtp ? r.body.emailSent === true : true);
      setOtp("");
      setSent(true);
      setWait(30);
    } else setError(explain(r));
  };
  const submit = async (event) => {
    event.preventDefault();
    if (busy) return;
    if (!sent) return ask();
    setBusy(true);
    setError("");
    let token = signupToken;
    if (!token) {
      const r = await exec("POST", "/auth/otp/verify", { email: address, otp });
      if (!r.ok) {
        setBusy(false);
        return setError(explain(r));
      }
      token = r.body.token;
      // Existing accounts always keep their saved profile, even on the signup tab.
      if (!r.body.user.signupRequired) {
        setToken(token);
        return onLoggedIn(r.body.user);
      }
      setSignupToken(token);
      if (!signup) {
        setSignup(true);
        setBusy(false);
        return;
      }
    }
    const r = await exec("PATCH", "/auth/me", { name: name.trim(), mobile, age: Number(age), gender },
      { Authorization: `Bearer ${token}` });
    setBusy(false);
    if (r.ok) {
      setToken(token);
      onLoggedIn(r.body);
    } else if (r.status === 401) {
      setSignupToken("");
      setSent(false);
      setOtp("");
      setError("Please verify your email again to finish signing up.");
    } else setError(r.status === 400 ? "Check your name, mobile number, age and gender." : explain(r));
  };

  return (
    <div className="overlay" onMouseDown={(e) => e.target === e.currentTarget && close()}>
      <div className="modal" role="dialog" aria-modal="true" aria-labelledby="auth-title">
        <button className="x" onClick={close} aria-label="Close">&times;</button>
        <h2 id="auth-title">{signup ? "Create your account" : "Welcome back"}</h2>
        {!signupToken && (
          <div className="tabs">
            {[false, true].map((mode) => (
              <button key={String(mode)} className={signup === mode ? "on" : ""} aria-pressed={signup === mode}
                disabled={busy} onClick={() => { setSignup(mode); setError(""); }}>
                {mode ? "Sign up" : "Log in"}
              </button>
            ))}
          </div>
        )}
        <form onSubmit={submit} style={{ display: "grid", gap: 12 }}>
          <label className="field">
            <span>Email address{signupToken ? " (verified)" : ""}</span>
            <input required autoFocus type="email" autoComplete="email" maxLength={120} disabled={sent || busy}
              placeholder="name@example.com" value={email} onChange={(e) => setEmail(e.target.value)} />
          </label>
          {signup && (
            <>
            <label className="field">
              <span>Full name</span>
              <input required autoComplete="name" maxLength={60} pattern="[A-Za-z][A-Za-z .'\-]*"
                title="Use letters, spaces, periods, apostrophes or hyphens" value={name} onChange={(e) => setName(e.target.value)} />
            </label>
            <label className="field">
              <span>Mobile number (+91)</span>
              <input required type="tel" inputMode="numeric" autoComplete="tel-national" maxLength={10}
                pattern="[6-9][0-9]{9}" title="Enter a 10-digit Indian mobile number" value={mobile}
                onChange={(e) => setMobile(e.target.value.replace(/\D/g, ""))} />
            </label>
            <div style={{ display: "grid", gridTemplateColumns: "1fr 2fr", gap: 10 }}>
            <label className="field">
              <span>Age</span>
              <input required type="number" inputMode="numeric" min={1} max={120} value={age} onChange={(e) => setAge(e.target.value)} />
            </label>
            <label className="field">
              <span>Gender</span>
              <select required value={gender} onChange={(e) => setGender(e.target.value)}>
                <option value="">Select gender</option>
                {["Male", "Female", "Other", "Prefer not to say"].map((g) => <option key={g}>{g}</option>)}
              </select>
            </label>
            </div>
            </>
          )}
          {sent && !signupToken && (
            <>
              <p className="muted small" role="status">
                {emailed ? "Check your inbox and Spam for the newest code. It expires in 5 minutes." : "Use the test code below."}
              </p>
              {devOtp && (
                <div className="devotp">
                  Test code <b className="devcode">{devOtp}</b>{" "}
                  <button type="button" className="link" onClick={() => setOtp(devOtp)}>Fill it in</button>
                </div>
              )}
              <label className="field">
                <span>6-digit email code</span>
                <input required autoFocus inputMode="numeric" autoComplete="one-time-code" maxLength={6}
                  value={otp} onChange={(e) => setOtp(e.target.value.replace(/\D/g, ""))} />
              </label>
              <div className="row between small">
                <button type="button" className="link" disabled={busy}
                  onClick={() => { setSent(false); setOtp(""); setError(""); }}>Change email</button>
                <button type="button" className="link" disabled={wait > 0 || busy} onClick={ask}>
                  {wait > 0 ? `Send again in ${wait}s` : "Send a new code"}
                </button>
              </div>
            </>
          )}
          {error && <div role="alert" className="error">{error}</div>}
          <button type="submit" className="btn big"
            disabled={busy || !EMAIL.test(address) || (sent && !signupToken && otp.length !== 6)}>
            {busy ? "Please wait..." : !sent ? "Send code" : signupToken ? "Finish sign up" : signup ? "Verify and sign up" : "Verify and log in"}
          </button>
        </form>
      </div>
    </div>
  );
}
