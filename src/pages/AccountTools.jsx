import { useEffect, useState } from "react";
import { useApp } from "../store.jsx";
import { addDays, explain, rupees } from "../format.js";

const date = value => new Date(value).toLocaleString("en-IN", {dateStyle:"medium", timeStyle:"short"});
const label = text => text.replaceAll("_", " ").toLowerCase();

export function Resource({ path, children }) {
  const { exec } = useApp();
  const [result, setResult] = useState(null);
  const [version, setVersion] = useState(0);
  const reload = () => setVersion(v => v + 1);
  useEffect(() => {
    let active = true;
    setResult(null);
    exec("GET", path).then(r => { if (active) setResult(r); });
    return () => { active = false; };
  }, [path, version, exec]);
  if (!result) return <p role="status">Loading…</p>;
  if (!result.ok) return <p role="alert">{explain(result)} <button className="link" onClick={reload}>Retry</button></p>;
  return children(result.body, reload);
}

function useSubmit() {
  const { exec } = useApp();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  async function submit(path, body, done, method = "POST") {
    if (busy) return;
    setBusy(true);
    setError("");
    const r = await exec(method, path, body);
    setBusy(false);
    if (r.ok) done(r.body);
    else setError(({RESCHEDULE_PENDING:"A date change is already being reviewed.", REFERRAL_USED:"You already applied a referral code.", RESCHEDULE_UNAVAILABLE:"This booking cannot be rescheduled."})[r.body?.error?.code] || explain(r));
  }
  return { submit, busy, error: error && <p role="alert" className="error">{error}</p> };
}

export function Preferences({ field, account }) {
  const { submit, busy, error } = useSubmit();
  const [prefs, setPrefs] = useState(account.preferences);
  const { notify } = useApp();
  const choices = field === "language" ? account.languages : field === "country" ? account.countries : null;
  const options = choices ? Object.entries(choices) : [[true,"Yes"], [false,"No"]];
  return <>
    {field === "notifications" && <p>Show unread count on Account? Ticket emails stay enabled.</p>}
    {field === "bookingForWomen" && <p>Preselect Female for unrestricted seats at checkout?</p>}
    {field === "language" && <p>Save your preferred language. The website currently displays English.</p>}
    {options.map(([value, title]) => <label key={String(value)} className="check">
      <input type="radio" name={field} checked={prefs[field] === value} disabled={busy}
        onChange={() => submit("/account/preferences", {[field]:value}, data => {
          setPrefs(data);
          notify("Preference saved");
        }, "PATCH")} /> {title}
    </label>)}
    {error}
  </>;
}

export function Offer({ item }) {
  const [copyLabel, setCopyLabel] = useState("Copy");
  async function copy() {
    try {
      await navigator.clipboard.writeText(item.code);
      setCopyLabel("Copied");
    } catch {
      setCopyLabel("Select code to copy");
    }
  }
  const discount = item.type === "PERCENT" ? Number(item.value) + "%" : rupees(item.value);
  const terms = [
    Number(item.minimum) > 0 && "Minimum fare " + rupees(item.minimum),
    item.firstBooking && "First booking only",
    item.minPassengers > 1 && "At least " + item.minPassengers + " passengers",
    item.origin && "From " + item.origin,
    item.destination && "To " + item.destination,
    item.operatorId && "Operator ID " + item.operatorId,
    item.perUserLimit && item.perUserLimit + (item.perUserLimit === 1 ? " use" : " uses") + " per account",
  ].filter(Boolean);
  return <>
    {item.title && <h3>{item.title}</h3>}
    <strong className="good-text">{discount} off{item.maximum && " up to " + rupees(item.maximum)}</strong>
    <span className="coupon">Coupon code <b>{item.code}</b> <button className="chip" onClick={copy} aria-live="polite">{copyLabel}</button></span>
    {item.description && <p>{item.description}</p>}
    {terms.length > 0 && <p className="small">{terms.join(" · ")}</p>}
    <span className="muted small">Expires {date(item.expiresAt)}</span>
  </>;
}

export function History({ path }) {
  const [offset, setOffset] = useState(0);
  const { submit, busy, error } = useSubmit();
  const limit = 25;
  return <Resource key={offset} path={path + "?limit=" + limit + "&offset=" + offset}>{({items, unreadCount}, reload) => <>
    {unreadCount != null && <strong>{unreadCount} unread</strong>}
    {path === "/offers" && <button className="link" onClick={() => offset ? setOffset(0) : reload()}>Refresh offers</button>}
    {!items.length && <p>{offset ? "No more results." : path === "/offers" ? "No offers available right now." : "Nothing to show yet."}</p>}
    {items.map(item => <article className="account-entry" key={item.id || item.code}>
      {path === "/payments" && <>
        <strong>{item.currency} {item.amount} · {label(item.status)}</strong>
        <span>{item.provider} · {date(item.createdAt)}</span>
        {item.refunds.map(r => <span key={r.id}>Refund · {item.currency} {r.amount} · {label(r.status)} · {date(r.createdAt)}</span>)}
      </>}
      {path === "/offers" && <Offer item={item} />}
      {path === "/notifications" && <>
        <strong>{label(item.event)} · {date(item.createdAt)}</strong>
        {!item.readAt && <button className="link" disabled={busy} onClick={() => submit("/notifications/" + item.id + "/read", undefined, reload)}>Mark as read</button>}
      </>}
      {path === "/help/requests" && <>
        <strong>{item.topic} · {label(item.status)} · {date(item.createdAt)}</strong>
        {item.requestedDate && <span>Requested date {item.requestedDate}{item.status === "OPEN" && " · Pending review"}</span>}
        <p>{item.message}</p>
        {item.reply && <p><b>Support reply</b> {item.reply}</p>}
      </>}
      {item.bookingId && <a href={"#/booking/" + item.bookingId}>View booking {item.pnr}</a>}
    </article>)}
    {error}
    {offset > 0 && <button className="link" onClick={() => setOffset(offset-limit)}>Previous</button>}
    {items.length === limit && <button className="link" onClick={() => setOffset(offset+limit)}>Next</button>}
  </>}</Resource>;
}

export function Referrals() {
  const { submit, busy, error } = useSubmit();
  return <Resource path="/referrals">{(data, reload) => <>
    <strong>Your referral code</strong><code>{data.code}</code>
    <p>Successful referrals · {data.count}</p>
    {data.applied ? <p>Referral applied.</p> : <form onSubmit={e => {
      e.preventDefault();
      submit("/referrals", {code:e.currentTarget.code.value.trim()}, reload);
    }}>
      <label className="field">Friend’s referral code<input name="code" required maxLength={36} /></label>
      <small>You can apply one code only.</small>
      {error}<button className="btn" disabled={busy}>Apply referral</button>
    </form>}
  </>}</Resource>;
}

const indiaToday = () => new Date().toLocaleDateString("sv-SE", {timeZone:"Asia/Kolkata"});

export function Support({ topics }) {
  const { submit, busy, error } = useSubmit();
  const [version, setVersion] = useState(0);
  const reschedule = !topics;
  const [pending, setPending] = useState(null);
  const [validation, setValidation] = useState("");
  return <>
    {reschedule ? <p>Request a new date for review. Your original ticket stays unchanged. Check My requests for updates.</p>
      : <p>Requests are saved here. Check My requests for replies. No support email is sent.</p>}
    <Resource path="/bookings">{rows => {
      const options = reschedule ? rows.filter(b => b.status === "CONFIRMED" && b.travelDate >= indiaToday()) : rows;
      if (reschedule && !options.length) return <p>No upcoming confirmed tickets.</p>;
      return <form onSubmit={e => {
        e.preventDefault();
        const form = e.currentTarget;
        const data = Object.fromEntries(new FormData(form));
        const id = data.bookingId;
        setValidation("");
        if (reschedule && (data.travelDate <= indiaToday() || data.travelDate === options.find(b => b.id === id)?.travelDate)) {
          setValidation("Choose a future date different from your current travel date.");
          return;
        }
        if (!id || reschedule) delete data.bookingId;
        submit(reschedule ? "/bookings/" + id + "/reschedule" : "/help/requests", data, result => {
          if (reschedule) setPending(result);
          form.reset();
          setVersion(v => v + 1);
        });
      }}>
        {!reschedule && <label className="field">Topic<select name="topic">{topics.map(t => <option key={t}>{t}</option>)}</select></label>}
        <label className="field">Booking<select name="bookingId" required={reschedule}>
          <option value="">{reschedule ? "Choose a ticket" : "General enquiry"}</option>
          {options.map(b => <option key={b.id} value={b.id}>{b.origin} → {b.destination} · {b.travelDate} · {b.pnr || b.id}</option>)}
        </select></label>
        {reschedule && <label className="field">New travel date<input type="date" required name="travelDate" min={addDays(indiaToday(), 1)} /></label>}
        {validation && <p role="alert">{validation}</p>}
        <label className="field">Message{reschedule && " (optional)"}<textarea name="message" required={!reschedule} maxLength={1000} rows={3} /></label>
        {error}<button className="btn" disabled={busy}>{busy ? "Sending…" : "Submit request"}</button>
      </form>;
    }}</Resource>
    {pending ? <p role="status">Pending review for {pending.requestedDate}. <a href={"#/booking/" + pending.bookingId}>View original ticket</a></p>
      : version > 0 && <p role="status">Request received. Check the status below.</p>}
    <h3>My requests</h3><History key={version} path="/help/requests" />
  </>;
}
