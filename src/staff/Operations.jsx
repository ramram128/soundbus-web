import { useEffect, useState } from "react";
import { Download, RefreshCw } from "lucide-react";
import { staffRequest } from "./model.js";
import { istDay } from "./finance.js";

const api="/staff/finance/";
const inr=new Intl.NumberFormat("en-IN",{style:"currency",currency:"INR"});
const money=n=>n==null?"Awaiting verification":inr.format(n);
const today=()=>istDay(new Date().toISOString());

export function GatewayCheck({payment:p, canEdit, reload}) {
  const [busy,setBusy]=useState(false);
  const [message,setMessage]=useState("");
  const c=p.check || {};
  async function check() {
    setBusy(true); setMessage("");
    try {
      await staffRequest(api+"payments/"+p.id+"/verify","POST");
      reload();
    } catch(e){setMessage(e.message);}
    finally{setBusy(false);}
  }
  if(!p.receipt) return null;
  return <div className="fin-panel">
    <div className="fin-tabs">
      <strong>{c.at ? (c.matched?"Gateway matched":"Check discrepancies"):"Gateway verification pending"}</strong>
      {canEdit && <button disabled={busy} onClick={check}><RefreshCw/>{busy?"Checking...":"Verify with Razorpay"}</button>}
    </div>
    {message && <p role="alert">{message}</p>}
    {c.at && <>
      <small>{c.mode} / Checked {new Date(c.at).toLocaleString("en-IN",{timeZone:"Asia/Kolkata"})} IST</small>
      {!!c.problems?.length && <p role="alert">{c.problems.join(", ")}</p>}
      <dl>{[["Gateway fee",c.fee],["Reported fee tax",c.tax],["Gateway refunded",c.refunded]].map(([k,v])=>
        <div key={k}><dt>{k}</dt><dd>{money(v)}</dd></div>)}</dl>
      {c.refunds?.map(id=><p key={id}>Verified refund {id}</p>)}
    </>}
    <small>Checks the payment, order, amount and linked refunds. Test mode simulates settlement.</small>
  </div>;
}

function EntryForm({kind, data, submit, busy, booking, payment}) {
  return <form key={kind+data.mode} className="fin-form" onSubmit={e=>{
    e.preventDefault();
    const form=e.currentTarget;
    const fields=Object.fromEntries(new FormData(form));
    submit("entries",{...fields,kind,mode:data.mode,booking,payment},()=>form.reset());
  }}>
    {kind==="Expense" && <>
      <label>Category<select name="category" required>{data.categories.map(c=><option key={c}>{c}</option>)}</select></label>
      <label>Vendor<input name="vendor" required maxLength={100}/></label>
    </>}
    <label>Amount (INR)<input name="amount" type="number" min="0.01" step="0.01" required /></label>
    <label>Date<input name="day" type="date" defaultValue={today()} max={today()} required /></label>
    <label>Unique reference<input name="reference" required maxLength={100} placeholder="Statement line or case ID"/></label>
    <label>Reason / notes<input name="description" required maxLength={300}/></label>
    <button className="sa-primary" disabled={busy}>Submit for review</button>
  </form>;
}

function Register({rows,profile,submit,busy}) {
  const [status,setStatus]=useState("");
  const [query,setQuery]=useState("");
  const filtered=rows.filter(r=>(!status||r.status===status)&&
    [r.pnr,r.reference,r.vendor,r.description,r.kind,r.category,r.payment,r.refundId].join(" ").toLowerCase().includes(query.toLowerCase()));
  return <section className="sa-card">
    <div className="sa-line"><h3>Posting history</h3>
      <input type="search" aria-label="Find posting" placeholder="Reference, PNR, vendor" value={query} onChange={e=>setQuery(e.target.value)}/>
      <select aria-label="Review status" value={status} onChange={e=>setStatus(e.target.value)}>
        <option value="">All decisions</option><option>Pending</option><option>Approved</option><option>Rejected</option>
      </select>
    </div>
    {!filtered.length && <p className="sa-line">No matching entries.</p>}
    {filtered.map(r=><div className="fin-entry" key={r.id}>
      <div className="fin-tabs"><strong>{r.kind} / {r.reference}</strong>
        <span>{r.date}</span><b>{money(r.amount)}</b><span className="sa-state">{r.status}</span></div>
      <p>{[r.category,r.vendor,r.pnr,r.payment,r.description].filter(Boolean).join(" / ")}</p>
      <small>Requested by {r.authorName}{r.reviewer && " / Reviewed by "+r.reviewer+" / "+r.decision}</small>
      {r.refundStatus && <p>Gateway refund: {r.refundStatus} {r.refundId}</p>}
      {r.status==="Pending" && (r.author===profile.id ? <p>Waiting for another reviewer.</p> : profile.access!=="View" &&
        <form className="fin-tabs" onSubmit={e=>{
          e.preventDefault();
          const decision=e.nativeEvent.submitter.value;
          if (decision==="Approve" && !window.confirm(r.kind==="Manual refund"
            ? "Issue "+money(r.amount)+" to the original "+r.mode+" payment "+r.payment+"?" : "Post "+money(r.amount)+" for "+r.reference+"?")) return;
          submit("entries/"+r.id+"/review",{decision,note:e.currentTarget.elements.note.value});
        }}>
          <input name="note" aria-label="Review note" placeholder="Required review note" required maxLength={300}/>
          <button value="Approve" disabled={busy}>Approve</button>
          <button value="Reject" disabled={busy}>Reject</button>
        </form>)}
    </div>)}
  </section>;
}

export default function Operations({tab,profile,items,revision,reload,open}) {
  const [mode,setMode]=useState(()=>sessionStorage.getItem("soundbus.financeMode") || "Live");
  const [start,setStart]=useState("");
  const [end,setEnd]=useState("");
  const [data,setData]=useState(null);
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState("");
  const [message,setMessage]=useState("");
  const [kind,setKind]=useState("Commission");
  const [target,setTarget]=useState("");
  const [supplier,setSupplier]=useState("");
  const path=api+"balances?"+new URLSearchParams({mode,from:start,to:end});
  useEffect(()=>{
    let active=true;
    setError("");
    staffRequest(path).then(d=>{if(active)setData(d);}).catch(e=>{if(active){setError(e.message);setData(null);}});
    return ()=>{active=false;};
  },[path,revision]);
  async function submit(url,body,done) {
    setBusy(true);setMessage("");setError("");
    try {
      const r=await staffRequest(api+url,"POST",body);
      done?.();setMessage(r.refund?"Decision saved. Gateway status: "+r.refund:r.status||"Submitted for independent review.");
      reload();
    } catch(e){setError(e.message);}
    finally{setBusy(false);}
  }
  async function download(type){
    setBusy(true);setError("");
    try{
      const blob=await staffRequest(path+"&export="+type,"GET",undefined,type);
      const a=document.createElement("a");
      a.download="SoundBus-"+mode+"."+type;a.href=URL.createObjectURL(blob);a.click();
      setTimeout(()=>URL.revokeObjectURL(a.href),30000);
    }catch(e){setError(e.message);}
    finally{setBusy(false);}
  }
  const ready=data && mode===data.mode && start===data.start && end===data.end;
  const t=data?.totals;
  const canWrite=profile.access!=="View";
  const isSupplier=tab==="Suppliers", isExpense=tab==="Expenses", isRefund=tab==="Approvals";
  const tickets=(data?.rows||[]).filter(b=>!supplier||b.supplier===supplier);
  const choices=isRefund?items.filter(b=>["CANCELLED","EXPIRED","FAILED","REFUNDED"].includes(b.status)
    && tickets.some(row=>row.id===b.id)).flatMap(b=>b.payments.filter(p=>["PAID","PARTIALLY_REFUNDED"].includes(p.status))
      .map(p=>({id:p.id,booking:b.id,title:(b.pnr||b.id)+" / "+p.reference+" / "+money(p.amount)})))
    :tickets.filter(b=>b.gross>0).map(b=>({id:b.id,booking:b.id,title:b.pnr+" / "+b.supplier}));
  const selected=choices.find(c=>c.id===target);
  return <>
    <section className="sa-card fin-panel">
      <div className="fin-tabs">
        <label>Environment <select value={mode} onChange={e=>{sessionStorage.setItem("soundbus.financeMode",e.target.value);setMode(e.target.value);setTarget("");setSupplier("");}}>
          {["Live","Test","Training","Unverified"].map(m=><option key={m}>{m}</option>)}</select></label>
        <label>From <input type="date" value={start} onChange={e=>setStart(e.target.value)}/></label>
        <label>To <input type="date" value={end} onChange={e=>setEnd(e.target.value)}/></label>
        <button disabled={busy||!ready} onClick={()=>download("xlsx")}><Download/> Excel</button>
        <button disabled={busy||!ready} onClick={()=>download("pdf")}><Download/> PDF</button>
      </div>
      <p className="sa-note">Mock and Vaagai training bookings appear under Training, including Razorpay test payments. Reports include all suppliers in this environment. Dates select bookings with lifetime activity and entries by posting date.</p>
    </section>
    {error && <p role="alert">{error}</p>}{message && <p role="status">{message}</p>}
    {ready && <>
      <div className="fin-stats">{(isSupplier?[["gross","Supplier fare"],["credits","Credits"],["settled","Net settled"],["due","Balance due"]]:
        [["commission","Commission"],["fees","Gateway fees"],["expenses","Expenses"],["profit","Est. earnings"]]).map(([key,title])=>
        <div className="sa-card" key={key}><span>{title}</span><strong>{money(t[key])}</strong></div>)}</div>
      {canWrite && (isExpense || isSupplier || isRefund) && <section className="sa-card fin-panel">
        <h3>{isExpense?"Record expense":isRefund?"Request an exceptional refund":"Record supplier statement"}</h3>
        {isRefund && <p>Only closed bookings with a remaining balance. Normal seat cancellations use the automatic refund flow. Approval submits the refund to Razorpay.</p>}
        {isSupplier && <p>Enter the commission amount credited by the supplier, not a percentage. Record credits separately from net payments. No money is sent to the supplier.</p>}
        {!isExpense && <div className="fin-tabs">
          {isSupplier && <select aria-label="Statement type" value={kind} onChange={e=>setKind(e.target.value)}>
            {data.kinds.map(k=><option key={k}>{k}</option>)}</select>}
          <select aria-label="Select booking" value={target} onChange={e=>setTarget(e.target.value)}>
            <option value="">Choose a booking ({choices.length})</option>{choices.map(c=><option key={c.id} value={c.id}>{c.title}</option>)}
          </select>
        </div>}
        {(isExpense || selected) && <EntryForm key={target} kind={isExpense?"Expense":isRefund?"Manual refund":kind} data={data}
          submit={submit} busy={busy} booking={selected?.booking} payment={isRefund?selected?.id:undefined}/>}
      </section>}
      {!isExpense && !isRefund && <section className="sa-card">
        <div className="sa-line"><h3>{isSupplier?"Supplier balances":"Earnings by booking"}</h3>
          <select aria-label="Filter supplier table" value={supplier} onChange={e=>setSupplier(e.target.value)}>
            <option value="">All suppliers</option>{[...new Set(data.rows.map(r=>r.supplier))].map(v=><option key={v}>{v}</option>)}
          </select>
        </div>
        <div className="sa-scroll"><table><thead><tr>{["Booking","Supplier",...(isSupplier?
          ["Fare","Credits","Commission","Cost","Net settled","Due"]:["Paid","Refunded","Supplier cost","Fees","Est. earnings"])].map(k=><th key={k}>{k}</th>)}</tr></thead>
          <tbody>{tickets.map(b=><tr key={b.id}><td><button onClick={()=>open(b.id)}>{b.pnr||b.id.slice(0,8)}</button><small>{b.day}</small></td><td>{b.supplier}</td>
            {(isSupplier?["gross","credits","commission","cost","settled","due"]:["collected","refunded","cost","fees","profit"]).map(k=><td key={k}>{money(b[k])}</td>)}
          </tr>)}</tbody></table></div>
        {!tickets.length && <p className="sa-line">No matching tickets.</p>}
        <p className="sa-line">Net collections minus supplier cost and gateway fees. Approved operating expenses are deducted once from the total. Missing fees require Verify with Razorpay on the transaction.</p>
      </section>}
      <Register rows={data.entries.filter(r=>isExpense?r.kind==="Expense":isSupplier?data.kinds.includes(r.kind):true)}
        profile={profile} submit={submit} busy={busy}/>
    </>}
  </>;
}
