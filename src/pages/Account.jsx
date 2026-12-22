import { Resource, Preferences, Referrals, History, Support } from "./AccountTools.jsx";
import { ArrowLeft, Bell, BookOpen, CalendarDays, ChevronRight, CircleHelp, CreditCard, Globe, Languages, LogOut, Search, Tag, Ticket, TicketX, UserRound, Users, Venus } from "lucide-react";
import { useApp } from "../store.jsx";
import { useState } from "react";
import MyBookings from "./MyBookings.jsx";
import "./account.css";

const items = [
  ["details", "My details", UserRound],
  ["bookings", "My bookings", Ticket],
  ["payments", "Payments", CreditCard],
  ["offers", "Offers", Tag],
  ["referrals", "Referrals", Users],
  ["about", "About Sound Bus", BookOpen],
  ["help", "Help", CircleHelp],
  ["cancel", "Cancel ticket", TicketX],
  ["reschedule", "Reschedule ticket", CalendarDays],
  ["search", "Search ticket", Search],
  ["language", "Language", Languages],
  ["notifications", "Notifications", Bell],
  ["country", "Country", Globe],
  ["women", "Booking for women", Venus],
];

function Login() {
  const { requireLogin } = useApp();
  const login = () => requireLogin().catch(() => {});
  return <>
    <h2>Log in to manage your bookings</h2>
    <button className="btn" onClick={login}>Log in</button>
    <p>Don’t have an account? <button className="link" onClick={() => requireLogin(true).catch(() => {})}>Sign up</button></p>
  </>;
}

function Details() {
  const { user, editProfile, saved } = useApp();
  if (!user) return <Login />;
  return <>
    <dl>{["name", "email", "mobile", "age", "gender"].map(k =>
      <div key={k}><dt>{k}</dt><dd>{user[k] || "—"}</dd></div>)}</dl>
    <button className="btn" onClick={editProfile}>Edit profile</button>
    <h3>Saved passengers</h3>
    {saved.length ? saved.map(p => <p key={p.id}>{p.name} · {p.age} · {p.gender}</p>) : <p>No saved passengers yet.</p>}
  </>;
}

const fields = {language:"language", country:"country", women:"bookingForWomen", notifications:"notifications"};

function TicketSearch() {
  const [query, setQuery] = useState("");
  return <>
    <form onSubmit={e => {
      e.preventDefault();
      setQuery(e.currentTarget.elements.q.value.trim());
    }}>
      <label className="field">Full PNR or booking ID
        <input name="q" type="search" required maxLength={191} onChange={() => setQuery("")} />
      </label>
      <button className="btn">Search ticket</button>
    </form>
    {query ? <Resource key={query} path={"/tickets/search?q=" + encodeURIComponent(query)}>{({items}) =>
      items.length ? items.map(b => <a key={b.id} href={"#/booking/" + b.id}>
        {b.pnr || b.id} · {b.travelDate} · {b.status}
      </a>) : <p>No matching ticket found.</p>
    }</Resource> : <MyBookings mode="search" />}
  </>;
}

function Panel({ section, account }) {
  const { user } = useApp();
  if (section === "about") return <Resource path="/about">{data => <>
    <h2>{data.name}</h2><p>{data.description}</p><a className="btn" href="#/">Find buses</a>
  </>}</Resource>;
  if (section === "offers") return <History path="/offers" />;
  if (section === "help") return <Resource path="/help">{data => <>
    {data.faqs.map(f => <details key={f.question}><summary>{f.question}</summary><p>{f.answer}</p></details>)}
    <h3>Contact support</h3>
    {user ? <Support topics={data.topics} /> : <Login />}
  </>}</Resource>;
  if (!user) return <Login />;
  if (fields[section]) return <>
    <Preferences field={fields[section]} account={account} />
    {section === "notifications" && <History path="/notifications" />}
  </>;
  if (section === "details") return <Details />;
  if (section === "search") return <TicketSearch />;
  if (section === "payments") return <History path="/payments" />;
  if (section === "referrals") return <Referrals />;
  if (section === "reschedule") return <Support />;
  return <>
    {section === "cancel" && <p>Choose a ticket and select Cancel seat to preview your refund.</p>}
    <MyBookings mode={section} />
  </>;
}

export default function Account({ section }) {
  const { user, logout, editProfile } = useApp();
  const current = items.find(([id]) => id === section);
  return <div className="wrap section account-page">
    <a className="account-back" href={current ? "#/account" : "#/"}><ArrowLeft size={17} /> {current ? "Account" : "Home"}</a>
    <h1>{current ? current[1] : "Account"}</h1>
    <Resource key={(user?.id || "guest") + section} path="/account">{account => {
      const prefs = account.preferences;
      const values = {
        language: account.languages[prefs.language],
        country: account.countries[prefs.country],
        women: prefs.bookingForWomen ? "Yes" : "No",
        notifications: account.unreadCount ? account.unreadCount + " unread" : "",
      };
      const row = ([id, title, Icon]) => (
        <a className="account-row" key={id} href={id === "bookings" ? "#/bookings" : "#/account/" + id}>
          <Icon size={20} /><strong>{title}</strong>
          <span>{values[id]}</span><ChevronRight size={17} />
        </a>
      );
      return current ? <section className="account-card account-content">
        <Panel section={section} account={account} />
      </section> : <>
        <section className="account-card identity">
          {user ? <><h2>{user.name}</h2><p>{user.email}</p><button className="link" onClick={editProfile}>Edit profile</button></> : <Login />}
        </section>
        <div className="account-card">{items.slice(0,3).map(row)}</div>
        <h2>More</h2>
        <div className="account-card">{items.slice(3).map(row)}</div>
        {user && <button className="account-row account-card" onClick={logout}><LogOut size={18} /> Log out</button>}
      </>;
    }}</Resource>
  </div>;
}
