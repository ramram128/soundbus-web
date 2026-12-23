import Accounts from "./Accounts.jsx";
import { useEffect, useRef, useState } from "react";
import {
  LayoutDashboard, Users, Contact, Building2, BusFront, Route, Tickets, Wallet, CreditCard,
  BadgePercent, TicketPercent, Image, ChartColumn, Settings, PanelLeft, Bell, ArrowUpRight,
  Plus, Pencil, Download, Search, X, History, ChevronLeft, ChevronRight, ExternalLink, Check,
} from "lucide-react";
import { useApp } from "../store.jsx";
import { rupees } from "../format.js";
import { day, staffRequest, sessionKey } from "./model.js";
import "./staff.css";

const menu = {
  dashboard: ["Overview", LayoutDashboard, "Workspace"],
  customers: ["Customers", Users],
  staff: ["Staff access", Contact],
  operators: ["Operators", Building2, "Operations"],
  buses: ["Buses", BusFront],
  routes: ["Routes & schedules", Route],
  bookings: ["Bookings", Tickets],
  accounts: ["Accounts", Wallet, "Finance"],
  payments: ["Payments", CreditCard],
  reports: ["Reports", ChartColumn],
  offers: ["Offers", BadgePercent, "Marketing"],
  coupons: ["Coupons", TicketPercent],
  banners: ["Banners", Image],
  settings: ["Settings", Settings, "Platform"],
};
const url = key => "#/staff/" + key;
const numberTypes = ["integer", "count", "money", "percent", "number"];
const label = row => row[Object.keys(row)[1]];
function display(data, key, row, field) {
  const type = data.schemas[key][field];
  const value = row[field];
  if (type?.[0] === "@") {
    const item = data[type.slice(1)].find(r => r.id === value);
    return field === "Booking" ? value : item ? label(item) || item.Email || value : value;
  }
  if (field === "Value") return row.Type === "Flat" ? rupees(value) : value + "%";
  return type === "money" ? rupees(value) : value;
}

function csv(title, rows) {
  if (!rows.length) return;
  const quote = value => {
    const text = String(value);
    return '"' + (/^\s*[=+@-]/.test(text) ? "'" : "") + text.replaceAll('"','""') + '"';
  };
  const content = [Object.keys(rows[0]), ...rows.map(Object.values)].map(row => row.map(quote).join(",")).join("\r\n");
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob(["\ufeff", content], { type: "text/csv;charset=utf-8" }));
  a.download = title + ".csv";
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}

function Modal({ title, close, children }) {
  const ref = useRef(null);
  useEffect(() => { ref.current.showModal(); }, []);
  return <dialog ref={ref} aria-label={title} onCancel={close}>
    <div className="sa-line"><h3>{title}</h3><button aria-label="Close" onClick={close}><X /></button></div>
    {children}
  </dialog>;
}

function Editor({ data, section, row, save, close }) {
  const [error, setError] = useState("");
  const [pending, setPending] = useState(null);
  const [busy, setBusy] = useState(false);
  async function confirm() {
    setBusy(true);
    try { await save(pending); }
    catch (err) { setError(err.message); setPending(null); setBusy(false); }
  }
  function submit(e) {
    e.preventDefault();
    const values = Object.fromEntries(new FormData(e.currentTarget));
    for (const [name, type] of Object.entries(data.schemas[section])) {
      values[name] = values[name].trim();
      if (!values[name]) return setError("Please complete " + name);
      if (numberTypes.includes(type)) values[name] = Number(values[name]);
    }
    if (values.Starts > values.Expires) return setError("Expiry must be on or after the start date.");
    if (values.Type === "Percent" && values.Value > 100) return setError("Maximum discount is 100%.");
    if (values.Used > values.Limit) return setError("Usage exceeds the coupon limit.");
    for (const field of ["Code","Email","Registration"]) {
      if (values[field] && data[section].some(r => r.id !== row?.id && r[field].toLowerCase() === values[field].toLowerCase()))
        return setError(field + " is already in use.");
    }
    setPending(values);
  }
  return <Modal title={(row ? "Edit " + row.id : "New record") + " · " + menu[section][0]} close={close}>
    <form hidden={!!pending} onSubmit={submit}>
      <div className="sa-fields">
        {Object.entries(data.schemas[section]).map(([name,type]) => {
          const options = Array.isArray(type) ? type.map(v=>[v,v]) : type.startsWith("@") ?
            data[type.slice(1)].map(r=>[r.id,r.id + " · " + label(r)]) : null;
          const props = { name, required:true,
            readOnly: name==="Used" || (name==="Email" && section!=="operators" && !!row?.Email),
            defaultValue:row?.[name] ?? (name==="Used" ? 0 : type==="date" ? day() : "") };
          return <label key={name}>{name}
            {options ? <select {...props}><option value="" disabled>Select</option>
              {options.map(([id,text])=><option key={id} value={id}>{text}</option>)}</select> :
              numberTypes.includes(type) ? <input {...props} type="number" min={type==="integer"?1:0} max={type==="percent"?100:undefined} step={["count","integer"].includes(type)?1:0.01} /> :
              <input {...props} type={type} maxLength={160} />}
          </label>;
        })}
        {section==="staff" && <label>{row ? "New password (optional)" : "Password"}
          <input name="Password" type="password" autoComplete="new-password" required={!row} minLength={12} maxLength={128} />
        </label>}
      </div>
      {error && <p role="alert">{error}</p>}
      <button className="sa-primary">Review changes</button>
    </form>
    {pending && <>
      <dl>{Object.entries(pending).map(([k,v])=><div key={k}><dt>{k}</dt><dd>{k==="Password" ? (v ? "••••••••" : "Unchanged") : v}</dd></div>)}</dl>
      <div className="sa-line"><button disabled={busy} onClick={()=>setPending(null)}>Back</button>
        <button className="sa-primary" disabled={busy} onClick={confirm}><Check /> Confirm changes</button></div>
    </>}
  </Modal>;
}

function Table({ data, section, rows, edit, history, compact=false }) {
  const fields = compact ? ["Customer","Route","Amount","Status"] : Object.keys(data.schemas[section]);
  return <div className="sa-scroll"><table>
    <thead><tr><th>ID</th>{fields.map(f=><th key={f}>{f}</th>)}{edit && <th>Actions</th>}</tr></thead>
    <tbody>{rows.map(row=><tr key={row.id}><td>{data.canViewAccounts && data.locked.includes(row.id) && ["bookings","payments"].includes(section)
        ? <a href={"#/staff/accounts/"+(section==="payments"?row.Booking:row.id)}>{row.id} ↗</a> : row.id}</td>
      {fields.map(field=><td key={field}>{field==="Status" ?
        <span className="sa-state" data-status={row.Status}>{row.Status}</span> :
        display(data,section,row,field)}</td>)}
      {edit && <td><div className="sa-actions">
        {history && <button title="Booking history" onClick={()=>history(row)}><History /></button>}
        {data.locked.includes(row.id) ? <small>System</small> :
          data.writable.includes(section) && row.id!==data.profile.id &&
          <button aria-label={"Edit "+row.id} onClick={()=>edit(row)}><Pencil /></button>}
      </div></td>}
    </tr>)}</tbody>
  </table>{!rows.length && <p className="sa-note">No matching records.</p>}</div>;
}

function Records({ section, data, update }) {
  const [query,setQuery] = useState("");
  const [status,setStatus] = useState("");
  const [page,setPage] = useState(0);
  const [editing,edit] = useState(null);
  const [customer,history] = useState(null);
  const fields = data.schemas[section];
  const rows = data[section].filter(row => (!status || row.Status===status) &&
    [row.id,...Object.keys(fields).map(f=>display(data,section,row,f))].join(" ").toLowerCase().includes(query.trim().toLowerCase()));
  const current = Math.min(page,Math.max(0,Math.ceil(rows.length/8)-1));
  async function save(values) {
    await update(editing.id, values);
    edit(null);
    setQuery(""); setStatus(""); setPage(0);
  }
  return <>
    {section==="accounts" && <Metrics data={data} />}
    <section className="sa-card">
      <div className="sa-line">
        <label className="sa-search"><Search /><input placeholder="Search records" aria-label="Search records" value={query} onChange={e=>{setQuery(e.target.value);setPage(0)}} /></label>
        {fields.Status && <select aria-label="Filter status" value={status} onChange={e=>{setStatus(e.target.value);setPage(0)}}>
          <option value="">All statuses</option>{[...new Set([...fields.Status,...data[section].map(r=>r.Status)])].map(s=><option key={s}>{s}</option>)}</select>}
        <button disabled={!rows.length} onClick={()=>csv(section,rows)}><Download /> CSV</button>
        {data.writable.includes(section) && (section!=="settings" || !data.settings.length) && <button className="sa-primary" onClick={()=>edit({})}><Plus /> Add new</button>}
      </div>
      <Table data={data} section={section} rows={rows.slice(current*8,current*8+8)} edit={data.writable.includes(section) || section==="customers" ? edit : null} history={section==="customers"?history:null} />
      <div className="sa-line"><span>{rows.length} records · Page {current+1} of {Math.max(1,Math.ceil(rows.length/8))}</span>
        <button aria-label="Previous" disabled={!current} onClick={()=>setPage(current-1)}><ChevronLeft /></button>
        <button aria-label="Next" disabled={(current+1)*8>=rows.length} onClick={()=>setPage(current+1)}><ChevronRight /></button>
      </div>
    </section>
    {editing && <Editor section={section} data={data} row={editing.id?editing:null} save={save} close={()=>edit(null)} />}
    {customer && <Modal title={customer.Name+" · Booking history"} close={()=>history(null)}>
      <Table section="bookings" data={data} rows={data.bookings.filter(r=>r.Customer===customer.id)} />
    </Modal>}
  </>;
}

function totals(rows) {
  const amount = type => rows.reduce((n,r)=>n+(r.Type===type && r.Status==="Posted"?r.Amount:0),0);
  const Income=amount("Income"), Expense=amount("Expense"), Settlement=amount("Settlement");
  return { Income, Expense, Settlement, Net: Income-Expense-Settlement };
}

function Metrics({data, summary}) {
  const items = summary || Object.entries(totals(data.accounts)).map(([name,value])=>[name,rupees(value),Wallet,"accounts"]);
  return <div className="sa-metrics">{items.map(([name,value,Icon,key])=>
    <a className="sa-card" href={url(key)} key={name}><Icon /><span>{name}</span><strong>{value}</strong><ArrowUpRight /></a>
  )}</div>;
}

function Overview({ data, reports }) {
  const [range,setRange] = useState(7);
  const [metric,setMetric] = useState("Income");
  const [focus,setFocus] = useState(null);
  const days = Array.from({length:range},(_,i)=>{
    const Date = day(i-range+1);
    return {Date, ...totals(data.accounts.filter(r=>r.Date===Date)), Bookings:data.bookings.filter(r=>r.Date===Date).length};
  });
  const bookings=data.bookings.filter(r=>r.Date>=days[0].Date && r.Date<=day()).sort((a,b)=>b.Date.localeCompare(a.Date));
  const sum = field => days.reduce((n,d)=>n+d[field],0);
  const peak = Math.max(1,...days.map(d=>d[metric]));
  const current = days[focus] || days.at(-1);
  const counts = new Map();
  for (const b of bookings) counts.set(b.Route, (counts.get(b.Route)||0)+1);
  const routes = Array.from(counts, ([id,count])=>({id,count,Route:data.routes.find(r=>r.id===id)?.Route || id}))
    .sort((a,b)=>b.count-a.count).slice(0,4);
  return <>
    <div className="sa-period">
      <span>{days[0].Date} — {day()}</span>
      <select aria-label="Period" value={range} onChange={e=>{setRange(Number(e.target.value));setFocus(null)}}>
        <option value="7">Last 7 days</option><option value="30">Last 30 days</option>
      </select>
      <button onClick={()=>csv("soundbus-report",days)}><Download /> Export report</button>
    </div>
    <Metrics data={data} summary={[
      ["Posted income",rupees(sum("Income")),Wallet,"accounts"],
      ["Bookings",bookings.length,Tickets,"bookings"],
      ["Net after payouts",rupees(sum("Net")),ChartColumn,"reports"],
      ["Active buses now",data.buses.filter(r=>r.Status==="Active").length,BusFront,"buses"],
    ]} />
    <div className="sa-charts">
      <section className="sa-card">
        <div className="sa-line"><h3>Daily activity</h3>
          <select aria-label="Chart metric" value={metric} onChange={e=>setMetric(e.target.value)}>
            {["Income","Bookings","Expense"].map(m=><option key={m}>{m}</option>)}
          </select>
        </div>
        <div className="sa-readout">{current.Date} · <b>{metric==="Bookings"?current.Bookings:rupees(current[metric])}</b></div>
        <div className="sa-bars">{days.map((d,i)=>
          <button key={d.Date} aria-label={d.Date+" "+metric+" "+d[metric]} aria-pressed={d===current}
            onMouseEnter={()=>setFocus(i)} onFocus={()=>setFocus(i)} onClick={()=>setFocus(i)}>
            <i style={{height:d[metric]/peak*100+"%"}}/><small>{range===7||i%5===0?d.Date.slice(-2):""}</small>
          </button>)}
        </div>
      </section>
      <section className="sa-card">
        <div className="sa-line"><h3>Top routes</h3><a href={url("routes")}>Routes ↗</a></div>
        {routes.map(r=><div className="sa-rank" key={r.id}><span>{r.Route}</span><b>{r.count}</b>
          <progress value={r.count} max={routes[0].count||1} /></div>)}
      </section>
    </div>
    <section className="sa-card">
      {reports ? <>
        <div className="sa-line"><h3>Daily report</h3></div>
        <div className="sa-scroll"><table><thead><tr>{Object.keys(days[0]).map(k=><th key={k}>{k}</th>)}</tr></thead>
        <tbody>{days.slice().reverse().map(d=><tr key={d.Date}>{Object.entries(d).map(([k,v])=><td key={k}>{["Date","Bookings"].includes(k)?v:rupees(v)}</td>)}</tr>)}</tbody></table></div>
      </> : <>
        <div className="sa-line"><h3>Recent bookings</h3><a href={url("bookings")}>View all ↗</a></div>
        <Table data={data} section="bookings" rows={bookings.slice(0,5)} compact />
      </>}
    </section>
  </>;
}

function StaffLogin({ onLogin, message }) {
  const [busy,setBusy] = useState(false);
  const [error,setError] = useState("");
  async function submit(e) {
    e.preventDefault();
    setBusy(true);
    try {
      const credentials = Object.fromEntries(new FormData(e.currentTarget));
      const result = await staffRequest("/staff/login", "POST", credentials);
      sessionStorage.setItem(sessionKey,result.token);
      onLogin();
    } catch (err) { setError(err.message); setBusy(false); }
  }
  return <main className="sa sa-login">
    <form className="sa-card" onSubmit={submit}>
      <BusFront /><h1>Staff sign in</h1>
      <label>Work email<input type="email" autoComplete="username" name="email" required /></label>
      <label>Password<input name="password" type="password" autoComplete="current-password" required /></label>
      {(error||message) && <p role="alert">{error||message}</p>}
      <button disabled={busy} className="sa-primary">{busy ? "Signing in…" : "Sign in"}</button>
      <a href="#/">Back to Sound Bus</a>
    </form>
  </main>;
}

export default function Staff({ section, bookingId }) {
  const { notify } = useApp();
  const [data,setData] = useState(null);
  const [loading,setLoading] = useState(!!sessionStorage.getItem(sessionKey));
  const [message,setMessage] = useState("");
  const [collapsed,setCollapsed] = useState(false);
  const [drawer,setDrawer] = useState(false);
  const [popup,setPopup] = useState("");
  const version = useRef(0);
  function reset(error="") {
    version.current++;
    sessionStorage.removeItem(sessionKey);
    setData(null); setPopup(""); setMessage(error); setLoading(false);
  }
  async function load() {
    if (!sessionStorage.getItem(sessionKey)) return;
    const id = ++version.current;
    try {
      const next = await staffRequest("/staff");
      if (id===version.current) { setData(next); setMessage(""); }
    } catch (err) {
      if (id!==version.current) return;
      if (err.status===401 || err.status===403) reset(err.message);
      else setMessage(err.message);
    } finally { if (version.current===id) setLoading(false); }
  }
  async function update(id, values) {
    try {
      await staffRequest("/staff/"+section+(id ? "/"+id : ""), id ? "PUT" : "POST", values);
    } catch (err) {
      if (err.status===401) reset(err.message);
      throw err;
    }
    notify("Changes saved");
    await load();
  }
  useEffect(()=>{
    setDrawer(false); setPopup(""); load();
    const refresh = () => { if (!document.hidden) load(); };
    const timer = setInterval(refresh,60000);
    window.addEventListener("focus",refresh);
    return ()=>{ version.current++; clearInterval(timer); window.removeEventListener("focus",refresh); };
  },[section]);
  if (loading) return <p className="wrap section" role="status">Loading staff panel…</p>;
  if (!data && sessionStorage.getItem(sessionKey)) return <div className="wrap section" role="alert">
    {message} <button onClick={load}>Retry</button> <button onClick={()=>reset()}>Sign in again</button></div>;
  if (!data) return <StaffLogin message={message} onLogin={()=>{setLoading(true);load();}} />;
  if (!Object.hasOwn(menu,section)) section="dashboard";
  const alerts = [["operators","Pending"],["bookings","Refund pending"],["payments","Pending"],["accounts","Pending"]]
    .map(([key,status])=>[key,status,data[key].filter(r=>r.Status===status).length]).filter(r=>r[2]);
  const name = data.profile.name || data.profile.email;
  return <div className={"sa"+(collapsed?" sa-small":"")+(drawer?" sa-open":"")}>
    {drawer && <button className="sa-shade" aria-label="Close menu" onClick={()=>setDrawer(false)} />}
    <aside>
      <a className="sa-brand" href="#/staff"><BusFront /><span>sound<b>bus</b></span></a>
      <div className="sa-links">{Object.entries(menu).filter(([key])=>key!=="accounts" || data.canViewAccounts).map(([key,[title,Icon,group]])=>
        <div key={key}>{group && <small>{group}</small>}
          <a href={url(key)} title={title} aria-label={title} aria-current={key===section?"page":undefined} onClick={()=>setDrawer(false)}>
            <Icon /><span>{title}</span>
          </a>
        </div>)}</div>
      <a href="#/" title="Customer site" className="sa-back"><ExternalLink /><span>Customer site</span></a>
    </aside>
    <main>
      <header>
        <button aria-label="Toggle sidebar" onClick={()=>matchMedia("(max-width: 850px)").matches?setDrawer(!drawer):setCollapsed(!collapsed)}><PanelLeft /></button>
        <h1>{menu[section][0]}</h1>
        <button aria-label="Notifications" onClick={()=>setPopup("Notifications")}><Bell />{alerts.length}</button>
        <button className="sa-profile" aria-label="Profile" onClick={()=>setPopup("Staff profile")}><b>{name[0]}</b><span>{name}</span></button>
      </header>
      <div className="sa-content">
        {message && <p role="alert">{message} <button onClick={load}>Retry</button></p>}
        {["payments","bookings","accounts"].includes(section) &&
          <p className="sa-note">System records are read-only. Manual entries do not issue tickets, collect money or trigger refunds.</p>}
        {section==="dashboard" || section==="reports" ? <Overview data={data} reports={section==="reports"} /> :
          section==="accounts" ? data.canViewAccounts ?
            <Accounts key={bookingId} initialId={bookingId} revision={data} csv={csv}>
              <Records section="accounts" data={data} update={update} />
            </Accounts> : <p role="alert">Finance access required.</p> :
          <Records key={section} section={section} data={data} update={update} />}
      </div>
    </main>
    {popup && <Modal title={popup} close={()=>setPopup("")}>
      {popup==="Notifications" ? alerts.length ? alerts.map(([key,status,n])=>
        <a key={key} className="sa-line" href={url(key)} onClick={()=>setPopup("")}>{menu[key][0]} · {status} ({n}) <ArrowUpRight /></a>
      ) : <p className="sa-note">All caught up.</p> :
        <div className="sa-note"><h3>{name}</h3><p>{data.profile.email} · {data.profile.position} · {data.profile.access}</p>
          <button onClick={()=>{staffRequest("/auth/logout","POST",{}).catch(()=>notify("Session cleared on this device")); reset();}}>Sign out</button></div>}
    </Modal>}
  </div>;
}
