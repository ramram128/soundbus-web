import { useEffect, useState } from "react";
import { ArrowLeft, Download, Mail, Printer, RefreshCw } from "lucide-react";
import { staffRequest } from "./model.js";
import { amounts, cents, istDay, matches, mode, receipts, refunds, route } from "./finance.js";
import "./accounts.css";
import Operations, { GatewayCheck } from "./Operations.jsx";

const endpoint = "/staff/finance/transactions";
const currency = new Intl.NumberFormat("en-IN", {style:"currency", currency:"INR"});
const money = n => currency.format(n / 100);
const fare = n => n == null ? "Unavailable" : money(cents(n));
const stamp = value => value ? new Date(value).toLocaleString("en-IN", {
  dateStyle:"medium", timeStyle:"short", timeZone:"Asia/Kolkata"
}) : "Unavailable";
const label = value => value?.replaceAll("_"," ").toLowerCase();
const empty = {search:"",date:"booking",from:"",to:"",environment:"",status:"",payment:"",method:"",refund:"",operator:"",supplier:""};
const distinct = values => [...new Set(values.filter(Boolean))].sort();

function useFinance(path, refresh) {
  const [state,set] = useState({});
  useEffect(()=>{
    let current = true;
    staffRequest(path).then(data=>{ if(current) set({data}); })
      .catch(e=>{ if(current) set({error:e.message}); });
    return ()=>{ current=false; };
  },[path,refresh]);
  return state;
}

function Figures({rows}) {
  const totals = {paid:0,returned:0,pending:0,net:0};
  for (const b of rows) {
    const values = amounts(b);
    for (const k of Object.keys(totals)) totals[k] += values[k];
  }
  return <div className="fin-stats">
    {Object.entries({paid:"Collected",returned:"Refunded",pending:"Pending refunds",net:"Net collections"}).map(([k,title])=>
      <div key={k} className="sa-card"><span>{title}</span><strong>{money(totals[k])}</strong></div>)}
  </div>;
}

function Documents({booking, number, title, canEmail}) {
  const [busy,setBusy] = useState(false);
  const [note,setNote] = useState("");
  const [error,setError] = useState("");
  const ticket = number==="ticket";
  async function act(action) {
    const email = action==="email";
    if (email && !window.confirm("Send this document to the registered address " + booking.email + "?")) return;
    const preview = action==="print" ? window.open("about:blank","_blank") : null;
    if (action==="print" && !preview) return setError("Allow pop-ups to open the printable PDF.");
    setBusy(true); setError(""); setNote("");
    try {
      const path = endpoint + "/" + booking.id + "/" + number;
      if (email) {
        await staffRequest(path,"POST");
        setNote("Email sent to " + booking.email);
      } else {
        const blob = await staffRequest(path,"GET",undefined,true);
        const url = URL.createObjectURL(blob);
        if (preview) { preview.opener=null; preview.location.replace(url); }
        else {
          const a = document.createElement("a");
          a.href=url; a.download=(ticket ? "SoundBus-ticket-"+booking.id : number)+".pdf";
          a.click();
        }
        setTimeout(()=>URL.revokeObjectURL(url),120000);
      }
    } catch(e) { preview?.close(); setError(e.message); }
    finally { setBusy(false); }
  }
  return <div className="fin-doc">
    <div><strong>{title}</strong>{!ticket && <small>{number}</small>}</div>
    <button disabled={busy} onClick={()=>act("download")}><Download/> PDF</button>
    <button disabled={busy} onClick={()=>act("print")}><Printer/> Print PDF</button>
    {canEmail && <button disabled={busy} onClick={()=>act("email")}><Mail/> Email</button>}
    {note && <span role="status">{note}</span>}{error && <span role="alert">{error}</span>}
  </div>;
}

function Info({title, fields}) {
  return <section className="sa-card fin-panel"><h3>{title}</h3>
    <dl>{Object.entries(fields).map(([k,v])=><div key={k}><dt>{k}</dt><dd>{v || "—"}</dd></div>)}</dl>
  </section>;
}

function Detail({id, back, refresh, canEmail, canEdit, reload}) {
  const {data:b,error}=useFinance(endpoint+"/"+id,refresh);
  const nav=<button onClick={back}><ArrowLeft/> Back to accounts</button>;
  if (!b) return <>{nav}<p role="status">{error || "Loading transaction…"}</p></>;
  const {trip:t,amounts:a}=b;
  const docs = (number,title)=>number && <Documents booking={b} canEmail={canEmail} number={number} title={title}/>;
  return <div className="fin-detail">
    <div>{nav}</div>
    <section className="sa-card fin-panel fin-hero">
      <span>{mode(b)} · {label(b.status)} · PNR {b.pnr || "unassigned"}</span>
      <h2>{route(b)}</h2><small>Booking {b.id} · {stamp(b.created)} IST</small>
    </section>
    <Figures rows={[b]}/>
    <div className="fin-pair">
      <Info title="Journey" fields={{Supplier:b.supplier,Operator:b.operator,"Operator ID":b.operatorId,Bus:t.busType,
        "Travel date":b.travelDate,Departure:stamp(t.departure),Arrival:stamp(t.arrival),
        Boarding:t.boarding?.name,"Boarding time":stamp(t.boarding?.time),Drop:t.dropping?.name,"Drop time":stamp(t.dropping?.time)}}/>
      <Info title="Customer" fields={{Name:b.name,"Customer ID":b.customerId,"Customer since":stamp(b.customerSince),"Earlier tickets":String(b.previousBookings),"Registered email":b.email,
        "Registered mobile":b.mobile,"Booking email":b.contact.email,"Booking mobile":b.contact.mobile}}/>
    </div>
    <section className="sa-card"><h3 className="sa-line">Passengers</h3><div className="sa-scroll"><table>
      <thead><tr>{["Seat","Name","Age","Gender","Fare","Status"].map(k=><th key={k}>{k}</th>)}</tr></thead>
      <tbody>{b.passengers.map(p=><tr key={p.seat}><td>{p.seat}</td><td>{p.name}</td><td>{p.age}</td><td>{p.gender}</td>
        <td>{fare(p.fare)}</td><td>{p.cancelled?"Cancelled":label(b.status)}</td></tr>)}</tbody>
    </table></div>{b.canTicket && docs("ticket","Travel ticket")}</section>
    <div className="fin-pair">
      <Info title="Fare breakdown" fields={{"Supplier fare including tax":fare(a.fare),"Tax included":fare(a.tax),Markup:fare(a.markup),
        Coupon:b.coupon,Discount:fare(a.discount),"Booking total":fare(a.total)}}/>
      <section className="sa-card fin-panel"><h3>Cancellation policy</h3>
        {!b.cancellationPolicy.length && <p>No terms recorded.</p>}
        {b.cancellationPolicy.map((r,i)=><p key={i}>{r.description || r.hoursBefore+" before departure"} · {r.chargePercent}% charge</p>)}
      </section>
    </div>
    <h3>Payment and refund history</h3>
    {!b.payments.length && <p>No gateway payment recorded.</p>}
    {b.payments.map(p=><section key={p.id} className="sa-card fin-flow">
      <Info title={p.provider+" · "+label(p.status)+" · "+fare(p.amount)} fields={{
        "Order ID":p.order,"Payment ID":p.reference,Mode:p.mode,Method:p.method?.toUpperCase(),"Order created":stamp(p.created),
        "Capture recorded":stamp(p.captured),"Last check":stamp(p.checked)}}/>
      <GatewayCheck payment={p} canEdit={canEdit} reload={reload}/>
      {docs(p.receipt,"Payment receipt")}
      {p.refunds.map(r=><div className="fin-refund" key={r.id}>
        <h4>Refund · {fare(r.amount)} · {label(r.status)}</h4>
        <p>{r.reference || r.id} · {r.seats.length?"Seats "+r.seats.join(", "):"Payment adjustment"}</p>
        <ol>{(r.timeline.length?r.timeline:[{status:r.status,at:r.updated}]).map((e,i)=>
          <li key={i}>{label(e.status)} · {stamp(e.at)} IST</li>)}</ol>
        {docs(r.receipt,"Refund receipt")}
      </div>)}
    </section>)}
    {b.cancellations.map(c=><section key={c.seat} className="sa-card fin-panel">
      <h3>Seat {c.seat} cancelled · {stamp(c.at)} IST</h3>
      <p>Charge {fare(c.charge)} · Expected refund {fare(c.refund)}</p>
      {docs(c.receipt,"Cancellation receipt")}
    </section>)}
    <p className="sa-note">Receipt PDFs exclude internal costs. Print PDF opens the browser PDF viewer.
      {!canEmail && " Email requires edit access and configured SMTP."}</p>
  </div>;
}

export default function Accounts({children, csv, initialId, revision}) {
  const [tab,setTab]=useState("Overview");
  const [filters,setFilters]=useState(empty);
  const [page,setPage]=useState(0);
  const [id,setId]=useState(initialId);
  const [refresh,setRefresh]=useState(revision);
  const {data,error}=useFinance(endpoint,refresh);
  useEffect(()=>{setRefresh(revision);},[revision]);
  const reload=()=>setRefresh({});
  const retry=<button onClick={reload}><RefreshCw/> Refresh</button>;
  if (!data) return <div className="sa-line"><span role="status">{error || "Loading accounts…"}</span>{retry}</div>;
  if (id) return <Detail key={id} id={id} refresh={refresh} canEdit={revision.profile.access!=="View"} reload={reload} canEmail={data.canEmail} back={()=>{
    if(initialId) window.location.replace("#/staff/accounts");
    setId(null);
  }}/>;
  const items=data.items;
  const field = key => ({value:filters[key],onChange:e=>{setPage(0);setFilters({...filters,[key]:e.target.value});}});
  const select = (key,title,options)=><select aria-label={title} {...field(key)}>
    <option value="">{title}</option>{distinct(options).map(v=><option key={v} value={v}>{v.replaceAll("_"," ")}</option>)}
  </select>;
  const rows=items.filter(b=>matches(b,filters) && (tab!=="Receipts" || receipts(b).length) &&
    (tab!=="Refunds" || refunds(b).length));
  const live=rows.filter(b=>mode(b)==="Live");
  const pages=Math.max(1,Math.ceil(rows.length/10));
  const current=Math.min(page,pages-1);
  const exportRows=()=>csv("ticket-accounts",rows.map(b=>{
    const a=amounts(b);
    return {Booking:b.id,PNR:b.pnr||"",Date:b.date,Travel:b.travelDate,Mode:mode(b),Route:route(b),
      Seats:b.seats.join(", "),Status:b.status,Total:b.total,Collected:(a.paid/100).toFixed(2),
      Refunded:(a.returned/100).toFixed(2),Pending:(a.pending/100).toFixed(2),Net:(a.net/100).toFixed(2),
      Receipts:receipts(b).map(r=>r.receipt).join(", ")};
  }));
  return <div className="fin">
    <div className="fin-tabs">{["Overview","Transactions","Receipts","Refunds","Suppliers","Earnings","Expenses","Approvals","Ledger"].map(t=>
      <button key={t} aria-pressed={tab===t} onClick={()=>{setTab(t);setPage(0);}}>{t}</button>)}{retry}</div>
    {["Suppliers","Earnings","Expenses","Approvals"].includes(tab) ?
      <Operations key={tab} tab={tab} profile={revision.profile} items={items} revision={refresh} reload={reload} open={setId}/> :
    tab==="Ledger" ? <><p className="sa-note">Live transactions and manual entries. Training and unverified payments are excluded.</p>{children}</> : <>
      <section className="sa-card fin-panel">
        <div className="fin-filters">
          <input type="search" aria-label="Search transactions" placeholder="PNR, customer, phone, email, receipt or reference" {...field("search")}/>
          {select("environment","All modes",items.map(mode))}
          {select("status","Booking status",items.map(b=>b.status))}
          {select("payment","Payment status",items.flatMap(b=>b.payments.map(p=>p.status)))}
          {select("method","Payment method",items.flatMap(b=>b.payments.map(p=>p.method)))}
          {select("refund","Refund status",items.flatMap(b=>refunds(b).map(r=>r.status)))}
          {select("supplier","All suppliers",items.map(b=>b.supplier))}
          {select("operator","All operators",items.map(b=>b.operator))}
        </div>
        <div className="fin-tabs">
          <select aria-label="Date type" {...field("date")}><option value="booking">Booked</option><option value="travel">Travelling</option><option value="payment">Captured</option></select>
          <select aria-label="Quick dates" value="" onChange={e=>{
            if (!e.target.value) return;
            const now=Date.now();
            const ago=n=>istDay(new Date(now-n*86400000).toISOString());
            const range=e.target.value;
            setFilters({...filters, from:range==="month"?ago(0).slice(0,8)+"01":ago(Number(range)),to:ago(range==="1"?1:0)});
            setPage(0);
          }}><option value="">Quick dates</option><option value="0">Today</option><option value="1">Yesterday</option>
            <option value="6">Last 7 days</option><option value="month">This month</option></select>
          <label>From <input type="date" {...field("from")}/></label><label>To <input type="date" {...field("to")}/></label>
          <button onClick={()=>{setFilters(empty);setPage(0);}}>Reset</button>
          <button disabled={!rows.length} onClick={exportRows}><Download/> CSV</button>
        </div>
      </section>
      <div><h3>{filters.environment || "Live"} · {filters.environment?rows.length:live.length} bookings</h3>
        <p className="sa-note">Lifetime amounts for matching bookings · dates in IST.
          {!filters.environment && " Totals exclude test, training, mixed and unverified records. Select a mode to inspect those totals."}</p>
        <Figures rows={filters.environment?rows:live}/>
      </div>
      {tab==="Overview" && <div className="fin-pair">
        <section className="sa-card fin-panel"><h3>Booking status · all matching modes</h3>
          {distinct(rows.map(b=>b.status)).map(status=>{
            const n=rows.filter(b=>b.status===status).length;
            return <div className="fin-bar" key={status}><span>{label(status)}</span><progress value={n} max={rows.length}/><b>{n}</b></div>;
          })}
        </section>
        <section className="sa-card fin-panel"><h3>Needs attention</h3>
          {["PENDING","FAILED","REVIEW"].map(status=><p key={status}>{rows.flatMap(refunds).filter(r=>r.status===status).length} {label(status)} refunds</p>)}
          <p>{rows.filter(b=>b.status==="NEEDS_REVIEW").length} bookings flagged for review</p>
          <button onClick={()=>{setTab("Refunds");setPage(0);}}>Review refunds</button>
        </section>
      </div>}
      <section className="sa-card">
        <div className="sa-line"><h3>{tab==="Overview"?"Recent transactions":tab}</h3><span>{rows.length} bookings</span></div>
        <div className="sa-scroll"><table>
          <thead><tr>{["PNR / Booked","Customer","Journey / Seats","Mode / Status","Collected","Refunds","Receipts",""].map(k=><th key={k}>{k}</th>)}</tr></thead>
          <tbody>{rows.slice(current*10,current*10+10).map(b=><tr key={b.id}>
            <td>{b.pnr || b.id.slice(0,8)}<small>{b.date}</small></td>
            <td>{b.name || b.email}<small>{b.contact.mobile}</small></td>
            <td>{route(b)}<small>{b.seats.join(", ")}</small></td>
            <td>{mode(b)}<small>{label(b.status)}</small></td>
            <td>{money(amounts(b).paid)}<small>{label(b.payments[0]?.status) || "No payment"}</small></td>
            <td>{refunds(b).map(r=><small key={r.id}>{fare(r.amount)} · {label(r.status)}</small>)}</td>
            <td>{receipts(b).map(r=><small key={r.receipt} title={r.receipt}>{tab==="Receipts"?r.receipt:r.receipt.slice(0,15)+"…"}</small>)}</td>
            <td><div className="sa-actions"><button onClick={()=>{setId(b.id);window.scrollTo(0,0);}}>View</button></div></td>
          </tr>)}</tbody>
        </table></div>
        {!rows.length && <p className="sa-line">No matching bookings.</p>}
        <div className="sa-line"><span>Page {current+1} of {pages}</span>
          <button disabled={!current} onClick={()=>setPage(current-1)}>Previous</button>
          <button disabled={current+1>=pages} onClick={()=>setPage(current+1)}>Next</button>
        </div>
      </section>
    </>}
  </div>;
}
