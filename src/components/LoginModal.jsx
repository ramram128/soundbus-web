import { useEffect, useState } from "react";
import { setToken } from "../auth.js";
import { explain } from "../format.js";

const MOBILE = /^[6-9][0-9]{9}$/;

/* Log in with a mobile number and a 6 digit code. In test mode the server returns the code, so it is shown. */
export function LoginModal({ exec, onLoggedIn, onClose }) {
  const [step, setStep] = useState("mobile");
  const [mobile, setMobile] = useState("");
  const [otp, setOtp] = useState("");
  const [devOtp, setDevOtp] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [wait, setWait] = useState(0);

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
    const r = await exec("POST", "/auth/otp/request", { mobile });
    setBusy(false);
    if (r.ok) {
      setDevOtp(r.body.devOtp || "");
      setOtp("");
      setStep("code");
      setWait(30);
    } else setError(explain(r));
  };
  const check = async () => {
    setError("");
    setBusy(true);
    const r = await exec("POST", "/auth/otp/verify", { mobile, otp });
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
        {step === "mobile" ? (
          <>
            <p className="muted">Enter your mobile number. We send a 6 digit code.</p>
            <label className="field">
              <span>Mobile number</span>
              <div className="prefix"><i>+91</i>
                <input
                  autoFocus
                  inputMode="numeric"
                  maxLength={10}
                  placeholder="10 digit number"
                  value={mobile}
                  onChange={(e) => setMobile(e.target.value.replace(/\D/g, ""))}
                  onKeyDown={(e) => e.key === "Enter" && MOBILE.test(mobile) && !busy && ask()}
                />
              </div>
            </label>
            <button className="btn big" disabled={!MOBILE.test(mobile) || busy} onClick={ask}>
              {busy ? "Sending…" : "Send code"}
            </button>
          </>
        ) : (
          <>
            <p className="muted">We sent a code to +91 {mobile}. It works for 5 minutes.</p>
            {devOtp && (
              <div className="devotp">
                Test mode: no SMS is sent. Your code is <b className="devcode">{devOtp}</b>{" "}
                <button className="link" onClick={() => setOtp(devOtp)}>Fill it in</button>
              </div>
            )}
            <label className="field">
              <span>6 digit code</span>
              <input
                autoFocus
                inputMode="numeric"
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
              <button className="link" onClick={() => setStep("mobile")}>← Change number</button>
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
