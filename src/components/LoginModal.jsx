import { useEffect, useState } from "react";
import { setToken } from "../auth.js";
import { explain } from "../format.js";

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/* Log in with an email address and a 6 digit code. In test mode the server also returns the code, so it is shown. */
export function LoginModal({ exec, onLoggedIn, onClose }) {
  const [step, setStep] = useState("email");
  const [email, setEmail] = useState("");
  const [otp, setOtp] = useState("");
  const [devOtp, setDevOtp] = useState("");
  const [emailed, setEmailed] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [wait, setWait] = useState(0);
  const address = email.trim();

  useEffect(() => {
    if (wait <= 0) return undefined;
    const t = setTimeout(() => setWait(wait - 1), 1000);
    return () => clearTimeout(t);
  }, [wait]);
  useEffect(() => {
    const onKey = (e) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  const ask = async () => {
    setError("");
    setBusy(true);
    const r = await exec("POST", "/auth/otp/request", { email: address });
    setBusy(false);
    if (r.ok) {
      setDevOtp(r.body.devOtp || "");
      setEmailed(r.body.devOtp ? r.body.emailSent === true : true);
      setOtp("");
      setStep("code");
      setWait(30);
    } else setError(explain(r));
  };
  const check = async () => {
    setError("");
    setBusy(true);
    const r = await exec("POST", "/auth/otp/verify", { email: address, otp });
    setBusy(false);
    if (r.ok) {
      setToken(r.body.token);
      onLoggedIn(r.body.user);
    } else setError(explain(r));
  };

  return (
    <div className="overlay" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className="modal" role="dialog" aria-label="Log in">
        <button className="x" onClick={onClose} aria-label="Close">×</button>
        <h2>Log in or sign up</h2>
        {step === "email" ? (
          <>
            <p className="muted">Enter your email address. We email you a 6 digit code.</p>
            <label className="field">
              <span>Email address</span>
              <input
                autoFocus
                type="email"
                autoComplete="email"
                maxLength={120}
                placeholder="name@example.com"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                onKeyDown={(e) => e.key === "Enter" && EMAIL.test(address) && !busy && ask()}
              />
            </label>
            <button className="btn big" disabled={!EMAIL.test(address) || busy} onClick={ask}>
              {busy ? "Sending…" : "Send code"}
            </button>
          </>
        ) : (
          <>
            <p className="muted">
              {emailed ? <>We emailed a code to <b>{address}</b>.</> : <>Enter the code for <b>{address}</b>.</>} It works for 5 minutes.
            </p>
            {devOtp && (
              <div className="devotp">
                Test mode{emailed ? "" : ": no email is sent"}. Your code is <b className="devcode">{devOtp}</b>{" "}
                <button className="link" onClick={() => setOtp(devOtp)}>Fill it in</button>
              </div>
            )}
            <label className="field">
              <span>6 digit code</span>
              <input
                autoFocus
                inputMode="numeric"
                autoComplete="one-time-code"
                maxLength={6}
                value={otp}
                onChange={(e) => setOtp(e.target.value.replace(/\D/g, ""))}
                onKeyDown={(e) => e.key === "Enter" && otp.length === 6 && !busy && check()}
              />
            </label>
            <button className="btn big" disabled={otp.length !== 6 || busy} onClick={check}>
              {busy ? "Checking…" : "Log in"}
            </button>
            <div className="row between small">
              <button className="link" onClick={() => setStep("email")}>← Change email</button>
              <button className="link" disabled={wait > 0 || busy} onClick={ask}>
                {wait > 0 ? `Send again in ${wait}s` : "Send a new code"}
              </button>
            </div>
          </>
        )}
        {error && <div className="error">{error}</div>}
      </div>
    </div>
  );
}
