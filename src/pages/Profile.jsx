import { useState } from "react";
import { useApp } from "../store.jsx";
import { explain } from "../format.js";

export default function Profile() {
  const { user, requireLogin } = useApp();
  if (!user) return <div className="wrap section"><div className="empty">
    <h2>My profile</h2><button className="btn" onClick={() => requireLogin().catch(() => {})}>Log in to manage your profile</button>
  </div></div>;
  return <Editor key={user.id} user={user} />;
}

function Editor({ user }) {
  const { exec, updateProfile, notify } = useApp();
  const [form, setForm] = useState({ name: user.name, mobile: user.mobile, age: user.age || "", gender: user.gender || "" });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const field = (k) => ({ value: form[k], onChange: e => setForm({ ...form, [k]: e.target.value }) });
  const save = async (e) => {
    e.preventDefault();
    setBusy(true);
    setError("");
    const changes = Object.fromEntries(Object.entries(form).filter(([k, v]) => String(user[k] ?? "") !== String(v)));
    if (changes.age) changes.age = Number(changes.age);
    if (!Object.keys(changes).length) { setBusy(false); return notify("Your profile is up to date."); }
    const r = await exec("PATCH", "/auth/me", changes);
    setBusy(false);
    if (!r.ok) return setError(r.status === 400 ? "Check your name, mobile, age and gender." : explain(r));
    updateProfile(r.body);
    notify("Profile saved");
  };
  return <section className="wrap section account-page">
    <h1>My profile</h1>
    <form className="card profile-form" onSubmit={save}>
      <label className="field">Verified email<input readOnly value={user.email} /></label>
      <label className="field">Full name<input {...field("name")} autoComplete="name" maxLength={60} required={!!user.name} pattern="[A-Za-z][A-Za-z .'\-]*" /></label>
      <label className="field">Mobile number (+91)<input {...field("mobile")} type="tel" required={!!user.mobile} maxLength={10} pattern="[6-9][0-9]{9}" title="Enter a 10-digit Indian mobile number" /></label>
      <div className="two">
        <label className="field">Age<input {...field("age")} type="number" min="1" max="120" required={!!user.age} /></label>
        <label className="field">Gender<select {...field("gender")} required={!!user.gender}>
          <option value="">Select gender</option>
          {["Male","Female","Other","Prefer not to say"].map(g => <option key={g}>{g}</option>)}
        </select></label>
      </div>
      <p className="muted small">Changes apply to your account. Existing tickets and saved passenger details stay the same.</p>
      {error && <div role="alert" className="error">{error}</div>}
      <button disabled={busy} className="btn big">{busy ? "Saving..." : "Save changes"}</button>
    </form>
    <a className="link" href="#/bookings">View my bookings</a>
  </section>;
}
