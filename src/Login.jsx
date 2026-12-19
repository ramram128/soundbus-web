import { useEffect, useState } from "react";
import { errorCode, errorText } from "./api.js";
import { setToken } from "./auth.js";

const MOBILE = /^[6-9][0-9]{9}$/;
const WHY = {
  OTP_WAIT: "Please wait about 30 seconds before asking for another code.",
  OTP_LIMIT: "Too many codes were asked for this number. Try again in an hour.",
  OTP_INVALID: "That code is wrong or has expired. Check it, or ask for a new one.",
  SMS_NOT_CONFIGURED: "This server cannot send codes yet. Ask whoever runs it to turn on test mode.",
};
const explain = (r) => WHY[errorCode(r)] || errorText(r);

/* Log in with a mobile number and a 6 digit code. In test mode the server returns the code, so it is shown here. */
export function Login({ exec, onLoggedIn, onClose }) {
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
    <section className="card login">
      <div className="seathead">
        <h3 style={{ margin: 0 }}>Log in</h3>
        <button className="link" onClick={onClose}>Close</button>
      </div>
      {step === "mobile" ? (
        <>
          <div className="muted small">Enter your mobile number. We send a 6 digit code to log you in.</div>
          <div className="loginrow">
            <label className="field">
              <span>Mobile number</span>
              <input
                autoFocus
                inputMode="numeric"
                maxLength={10}
                placeholder="10 digits"
                value={mobile}
                onChange={(e) => setMobile(e.target.value.replace(/\D/g, ""))}
                onKeyDown={(e) => e.key === "Enter" && MOBILE.test(mobile) && !busy && ask()}
              />
            </label>
            <button className="primary" disabled={!MOBILE.test(mobile) || busy} onClick={ask}>
              {busy ? "Sending…" : "Send code"}
            </button>
          </div>
        </>
      ) : (
        <>
          <div className="muted small">We sent a code to {mobile}. It works for 5 minutes.</div>
          {devOtp && (
            <div className="devotp">
              Test mode: no SMS is sent. Your code is <b className="devcode">{devOtp}</b>{" "}
              <button className="link" onClick={() => setOtp(devOtp)}>Fill it in</button>
            </div>
          )}
          <div className="loginrow">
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
            <button className="primary" disabled={otp.length !== 6 || busy} onClick={check}>
              {busy ? "Checking…" : "Log in"}
            </button>
          </div>
          <div className="row-actions">
            <button className="link" onClick={() => setStep("mobile")}>← Change number</button>
            <button className="link" disabled={wait > 0 || busy} onClick={ask}>
              {wait > 0 ? `Send again in ${wait}s` : "Send a new code"}
            </button>
          </div>
        </>
      )}
      {error && <div className="error">{error}</div>}
    </section>
  );
}
