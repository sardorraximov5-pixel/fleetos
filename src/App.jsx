import { useState, useEffect } from "react";
import { BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer } from "recharts";

import { createClient } from "@supabase/supabase-js"

// ─── Supabase ─────────────────────────────────────────────────────────
const SUPABASE_URL = import.meta.env.VITE_SUPABASE_URL
const SUPABASE_KEY = import.meta.env.VITE_SUPABASE_KEY
const sb = createClient(SUPABASE_URL, SUPABASE_KEY)

async function loadVehicles()  { const {data} = await sb.from("vehicles").select("*").order("name"); return data||[] }
async function loadEntries()   { const {data} = await sb.from("entries").select("*").order("date",{ascending:false}); return (data||[]).map(e=>({...e, vehicleId:e.vehicle_id, data:{euros:e.euros,liters:e.liters,mileage:e.mileage,description:e.description,workshop:e.workshop}, note:e.note||"", category:e.category})) }
async function loadReminders() { const {data} = await sb.from("reminders").select("*"); return (data||[]).map(r=>({...r, vehicleId:r.vehicle_id, intervalKm:r.interval_km, lastServiceKm:r.last_service_km, dueDate:r.due_date})) }

async function saveVehicle(v) {
  if (v.id && typeof v.id === "number" && v.id < 1e12) {
    await sb.from("vehicles").upsert({id:v.id, name:v.name, plate:v.plate, km:v.km, status:v.status})
  } else {
    await sb.from("vehicles").insert({name:v.name, plate:v.plate, km:v.km, status:v.status})
  }
}
async function deleteVehicle(id) { await sb.from("vehicles").delete().eq("id", id) }

async function saveEntry(e) {
  await sb.from("entries").insert({vehicle_id:e.vehicleId, category:e.category, date:e.date, euros:e.data?.euros||null, liters:e.data?.liters||null, mileage:e.data?.mileage||null, description:e.data?.description||null, workshop:e.data?.workshop||null, note:e.note||null, source:"manual"})
}
async function deleteEntry(id) { await sb.from("entries").delete().eq("id", id) }

async function saveReminder(r) {
  await sb.from("reminders").insert({vehicle_id:r.vehicleId, type:r.type, interval_km:r.intervalKm||null, last_service_km:r.lastServiceKm||null, due_date:r.dueDate||null, done:false})
}
async function updateReminder(r) {
  await sb.from("reminders").update({done:r.done, last_service_km:r.lastServiceKm||null}).eq("id", r.id)
}
async function deleteReminder(id) { await sb.from("reminders").delete().eq("id", id) }
async function updateVehicleKm(id, km) { await sb.from("vehicles").update({km}).eq("id", id) }

// ─── Categories ──────────────────────────────────────────────────────
const CATEGORIES = {
  fuel:         { icon:"⛽", label:"Kraftstoff",        color:"#f59e0b", group:"kosten" },
  repair_brake: { icon:"🔧", label:"Bremsen",            color:"#ef4444", group:"reparatur" },
  repair_tire:  { icon:"🔧", label:"Reifen",              color:"#f97316", group:"reparatur" },
  repair_oil:   { icon:"🔧", label:"Ölwechsel",           color:"#fb923c", group:"reparatur" },
  repair_engine:{ icon:"🔧", label:"Motor",               color:"#dc2626", group:"reparatur" },
  repair_body:  { icon:"🔧", label:"Karosserie",          color:"#b91c1c", group:"reparatur" },
  repair_other: { icon:"🔧", label:"Reparatur Sonstiges", color:"#ef4444", group:"reparatur" },
  insurance:    { icon:"🛡️", label:"Versicherung",       color:"#8b5cf6", group:"fix" },
  tax:          { icon:"📄", label:"KFZ-Steuer",          color:"#6366f1", group:"fix" },
  mileage:      { icon:"📍", label:"Kilometerstand",      color:"#3b82f6", group:"info" },
};

const REPAIR_CATS = Object.entries(CATEGORIES)
  .filter(([k]) => k.startsWith("repair"))
  .map(([k, v]) => ({ key: k, ...v }));

const COST_CATS = Object.entries(CATEGORIES)
  .filter(([, v]) => v.group !== "info")
  .map(([k, v]) => ({ key: k, ...v }));

// ─── Date / month helpers ─────────────────────────────────────────────
const MONTHS_DE = ["Januar","Februar","März","April","Mai","Juni","Juli","August","September","Oktober","November","Dezember"];

function getMonthStr(offset) {
  const d = new Date(); d.setDate(1); d.setMonth(d.getMonth() + offset);
  return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,"0")}`;
}
function monthLabel(ym) {
  const [y, m] = ym.split("-");
  return `${MONTHS_DE[parseInt(m)-1]} ${y}`;
}

// ─── Default data ─────────────────────────────────────────────────────
const DEFAULT_VEHICLES = [
  { id:1, name:"Mercedes Sprinter", plate:"HH-KD 101", km:87420,  status:"ok" },
  { id:2, name:"VW Transporter",    plate:"HH-KD 102", km:64200,  status:"warning" },
  { id:3, name:"Ford Transit",      plate:"HH-KD 103", km:112300, status:"critical" },
];

const m0 = getMonthStr(0);
const m1 = getMonthStr(-1);
const m2 = getMonthStr(-2);

const DEFAULT_ENTRIES = [
  { id:1,  vehicleId:1, category:"fuel",          date:`${m0}-05`, data:{ euros:92.5,  liters:54.2, mileage:87100 }, note:"" },
  { id:2,  vehicleId:3, category:"repair_brake",   date:`${m0}-10`, data:{ euros:320,   description:"Bremsbeläge vorne", workshop:"AutoFix GmbH" }, note:"" },
  { id:3,  vehicleId:2, category:"mileage",        date:`${m0}-12`, data:{ mileage:64200 }, note:"" },
  { id:4,  vehicleId:1, category:"insurance",      date:`${m0}-01`, data:{ euros:180,   description:"Monatliche Versicherung" }, note:"" },
  { id:5,  vehicleId:2, category:"insurance",      date:`${m0}-01`, data:{ euros:150,   description:"Monatliche Versicherung" }, note:"" },
  { id:6,  vehicleId:3, category:"insurance",      date:`${m0}-01`, data:{ euros:210,   description:"Monatliche Versicherung" }, note:"" },
  { id:7,  vehicleId:1, category:"tax",            date:`${m1}-01`, data:{ euros:95,    description:"KFZ-Steuer Q1" }, note:"" },
  { id:8,  vehicleId:3, category:"repair_oil",     date:`${m1}-15`, data:{ euros:89,    description:"Ölwechsel + Filter", workshop:"AutoFix GmbH" }, note:"" },
  { id:9,  vehicleId:2, category:"fuel",           date:`${m1}-20`, data:{ euros:78.4,  liters:46.1, mileage:63800 }, note:"" },
  { id:10, vehicleId:1, category:"repair_tire",    date:`${m2}-08`, data:{ euros:480,   description:"4x Winterreifen", workshop:"Reifen Müller" }, note:"" },
];

// Reminder schema:
//   intervalKm    – repeat interval in km (e.g. 10000)
//   lastServiceKm – km at which last service was done (e.g. 80000)
//   → next due km = lastServiceKm + intervalKm (auto-calculated)
//   dueDate       – optional fixed calendar date (can be combined)
const DEFAULT_REMINDERS = [
  { id:1, vehicleId:1, type:"Ölwechsel",     intervalKm:10000, lastServiceKm:80000, dueDate:null,         done:false },
  { id:2, vehicleId:2, type:"TÜV",           intervalKm:null,  lastServiceKm:null,  dueDate:`${m0}-28`,   done:false },
  { id:3, vehicleId:3, type:"Reifenwechsel", intervalKm:30000, lastServiceKm:90000, dueDate:null,         done:false },
  { id:4, vehicleId:2, type:"Inspektion",    intervalKm:20000, lastServiceKm:50000, dueDate:`${getMonthStr(3)}-01`, done:false },
  { id:5, vehicleId:1, type:"Luftfilter",    intervalKm:15000, lastServiceKm:75000, dueDate:null,         done:false },
];

// ─── Utils ────────────────────────────────────────────────────────────
const getDays  = (d) => d ? Math.ceil((new Date(d) - new Date()) / 86400000) : null;
const uid      = () => Date.now() + Math.random();
const fmtEuro  = (n) => `€${Number(n||0).toLocaleString("de-DE", { minimumFractionDigits:0, maximumFractionDigits:0 })}`;

// Calculate km-interval status for a reminder + vehicle
function getKmStatus(r, vehicle) {
  if (!r.intervalKm || r.lastServiceKm == null || !vehicle) return null;
  const nextDueKm = r.lastServiceKm + r.intervalKm;
  const kmDriven  = vehicle.km - r.lastServiceKm;       // km since last service
  const kmLeft    = nextDueKm - vehicle.km;              // km until next service
  const pct       = Math.min(100, Math.round((kmDriven / r.intervalKm) * 100));
  return { nextDueKm, kmLeft, kmDriven, pct };
}

function isUrgent(r, vehicle) {
  if (r.done) return false;
  const days  = getDays(r.dueDate);
  const kms   = getKmStatus(r, vehicle);
  return (days !== null && days <= 14) || (kms !== null && kms.kmLeft <= 2000);
}

function isOverdue(r, vehicle) {
  if (r.done) return false;
  const days  = getDays(r.dueDate);
  const kms   = getKmStatus(r, vehicle);
  return (days !== null && days < 0) || (kms !== null && kms.kmLeft < 0);
}

const statusCfg = {
  ok:      { label:"OK",       color:"#22c55e", bg:"rgba(34,197,94,0.12)" },
  warning: { label:"Achtung",  color:"#f59e0b", bg:"rgba(245,158,11,0.12)" },
  critical:{ label:"Kritisch", color:"#ef4444", bg:"rgba(239,68,68,0.12)" },
};

// ─── Shared styles ────────────────────────────────────────────────────
const inp  = { background:"rgba(255,255,255,0.06)", border:"1px solid rgba(255,255,255,0.12)", borderRadius:8, padding:"9px 12px", color:"#e2e8f0", fontSize:13, width:"100%", outline:"none" };
const sel  = { ...inp, cursor:"pointer" };
const lbl  = { fontSize:12, color:"#64748b", marginBottom:4, display:"block", fontWeight:600, textTransform:"uppercase", letterSpacing:0.5 };
const card = { background:"rgba(255,255,255,0.03)", border:"1px solid rgba(255,255,255,0.07)", borderRadius:14, padding:"20px 22px" };


// ─── Excel Export ─────────────────────────────────────────────────────
function exportToExcel(entries, vehicles) {
  const doExport = (XLSX) => {
    const wb = XLSX.utils.book_new();
    const catLabel = (cat) => CATEGORIES[cat]?.label || cat;
    const vName    = (id)  => { const v = vehicles.find(v => v.id === id); return v ? v.name + " (" + v.plate + ")" : "?"; };

    // Sheet 1: Alle Einträge
    const allRows = [["Datum","Fahrzeug","Kategorie","Beschreibung","Kosten (€)","Liter","Km-Stand","Werkstatt","Notiz"]];
    [...entries].sort((a,b)=>(b.date||"").localeCompare(a.date||"")).forEach(e => {
      allRows.push([e.date, vName(e.vehicleId), catLabel(e.category), e.data?.description||"", e.data?.euros||"", e.data?.liters||"", e.data?.mileage||"", e.data?.workshop||"", e.note||""]);
    });
    const wsAll = XLSX.utils.aoa_to_sheet(allRows);
    wsAll["!cols"] = [12,28,18,30,12,8,12,20,20].map(w=>({wch:w}));
    XLSX.utils.book_append_sheet(wb, wsAll, "Alle Eintraege");

    // Sheet 2: Kraftstoff
    const fuelEntries = entries.filter(e=>e.category==="fuel").sort((a,b)=>(b.date||"").localeCompare(a.date||""));
    const fuelRows = [["Datum","Fahrzeug","Kosten (€)","Liter","Km-Stand","€ pro Liter"]];
    fuelEntries.forEach(e => fuelRows.push([e.date, vName(e.vehicleId), e.data?.euros||"", e.data?.liters||"", e.data?.mileage||"", e.data?.liters ? Math.round((e.data.euros/e.data.liters)*100)/100 : ""]));
    const wsFuel = XLSX.utils.aoa_to_sheet(fuelRows);
    wsFuel["!cols"] = [12,28,12,8,12,10].map(w=>({wch:w}));
    XLSX.utils.book_append_sheet(wb, wsFuel, "Kraftstoff");

    // Sheet 3: Reparaturen
    const repRows = [["Datum","Fahrzeug","Kategorie","Beschreibung","Kosten (€)","Km-Stand","Werkstatt"]];
    entries.filter(e=>e.category?.startsWith("repair")).sort((a,b)=>(b.date||"").localeCompare(a.date||"")).forEach(e => {
      repRows.push([e.date, vName(e.vehicleId), catLabel(e.category), e.data?.description||"", e.data?.euros||"", e.data?.mileage||"", e.data?.workshop||""]);
    });
    const wsRep = XLSX.utils.aoa_to_sheet(repRows);
    wsRep["!cols"] = [12,28,16,30,12,12,20].map(w=>({wch:w}));
    XLSX.utils.book_append_sheet(wb, wsRep, "Reparaturen");

    // Sheet 4: Versicherung & Steuer
    const fixRows = [["Datum","Fahrzeug","Kategorie","Beschreibung","Kosten (€)"]];
    entries.filter(e=>e.category==="insurance"||e.category==="tax").sort((a,b)=>(b.date||"").localeCompare(a.date||"")).forEach(e => {
      fixRows.push([e.date, vName(e.vehicleId), catLabel(e.category), e.data?.description||"", e.data?.euros||""]);
    });
    const wsFix = XLSX.utils.aoa_to_sheet(fixRows);
    wsFix["!cols"] = [12,28,16,30,12].map(w=>({wch:w}));
    XLSX.utils.book_append_sheet(wb, wsFix, "Versicherung und Steuer");

    // Sheet 5: Monatsübersicht
    const months = [...new Set(entries.map(e=>e.date?.slice(0,7)).filter(Boolean))].sort().reverse();
    const sumRows = [["Monat","Kraftstoff (€)","Reparatur (€)","Versicherung (€)","Steuer (€)","Gesamt (€)"]];
    months.forEach(m => {
      const me = entries.filter(e=>e.date?.startsWith(m));
      const fuel = me.filter(e=>e.category==="fuel").reduce((s,e)=>s+(e.data?.euros||0),0);
      const rep  = me.filter(e=>e.category?.startsWith("repair")).reduce((s,e)=>s+(e.data?.euros||0),0);
      const ins  = me.filter(e=>e.category==="insurance").reduce((s,e)=>s+(e.data?.euros||0),0);
      const tax  = me.filter(e=>e.category==="tax").reduce((s,e)=>s+(e.data?.euros||0),0);
      sumRows.push([m, fuel||0, rep||0, ins||0, tax||0, fuel+rep+ins+tax]);
    });
    const wsSum = XLSX.utils.aoa_to_sheet(sumRows);
    wsSum["!cols"] = [12,16,16,18,14,14].map(w=>({wch:w}));
    XLSX.utils.book_append_sheet(wb, wsSum, "Monatsuebersicht");

    // Sheet 6: Fahrzeuge
    const vRows = [["Fahrzeug","Kennzeichen","Km-Stand","Status","Gesamtkosten (€)","Eintraege"]];
    vehicles.forEach(v => {
      const ve = entries.filter(e=>e.vehicleId===v.id);
      vRows.push([v.name, v.plate, v.km, v.status, ve.reduce((s,e)=>s+(e.data?.euros||0),0), ve.length]);
    });
    const wsVeh = XLSX.utils.aoa_to_sheet(vRows);
    wsVeh["!cols"] = [24,14,12,10,18,10].map(w=>({wch:w}));
    XLSX.utils.book_append_sheet(wb, wsVeh, "Fahrzeuge");

    const date = new Date().toISOString().slice(0,10);
    XLSX.writeFile(wb, "FleetOS_Export_" + date + ".xlsx");
  };

  if (window.XLSX) { doExport(window.XLSX); return; }
  const script = document.createElement("script");
  script.src = "https://cdnjs.cloudflare.com/ajax/libs/xlsx/0.18.5/xlsx.full.min.js";
  script.onload = () => doExport(window.XLSX);
  document.head.appendChild(script);
}

// ════════════════════════════════════════════════════════════════════
export default function App() {
  const [tab,       setTab]       = useState("dashboard");
  const [vehicles,  setVehicles]  = useState([]);
  const [entries,   setEntries]   = useState([]);
  const [reminders, setReminders] = useState([]);
  const [loaded,    setLoaded]    = useState(false);
  const [selMonth,  setSelMonth]  = useState(getMonthStr(0));
  const [showEntry,    setShowEntry]    = useState(false);
  const [showVehicle,  setShowVehicle]  = useState(false);
  const [showReminder, setShowReminder] = useState(false);
  const [editVehicle,  setEditVehicle]  = useState(null);
  const [toast, setToast] = useState(null);

  useEffect(() => {
    (async () => {
      const [v, e, r] = await Promise.all([loadVehicles(), loadEntries(), loadReminders()])
      setVehicles(v); setEntries(e); setReminders(r); setLoaded(true)
    })()
  }, [])

  // Supabase Realtime — neue Einträge vom Telegram Bot sofort anzeigen
  useEffect(() => {
    if (!loaded) return
    const channel = sb.channel("fleetos-changes")
      .on("postgres_changes", {event:"*", schema:"public", table:"entries"},   () => loadEntries().then(setEntries))
      .on("postgres_changes", {event:"*", schema:"public", table:"vehicles"},  () => loadVehicles().then(setVehicles))
      .on("postgres_changes", {event:"*", schema:"public", table:"reminders"}, () => loadReminders().then(setReminders))
      .subscribe()
    return () => sb.removeChannel(channel)
  }, [loaded])

  const showToast = (msg, color="#22c55e") => { setToast({msg,color}); setTimeout(()=>setToast(null), 3000); };

  const availMonths = Array.from({ length:12 }, (_, i) => getMonthStr(i - 11));
  const selIdx      = availMonths.indexOf(selMonth);
  const monthEntries = entries.filter(e => e.date?.startsWith(selMonth));

  const gt = {
    kraftstoff:   monthEntries.filter(e => e.category==="fuel").reduce((s,e)=>s+(e.data?.euros||0),0),
    reparatur:    monthEntries.filter(e => e.category?.startsWith("repair")).reduce((s,e)=>s+(e.data?.euros||0),0),
    versicherung: monthEntries.filter(e => e.category==="insurance").reduce((s,e)=>s+(e.data?.euros||0),0),
    steuer:       monthEntries.filter(e => e.category==="tax").reduce((s,e)=>s+(e.data?.euros||0),0),
  };
  const totalMonth = gt.kraftstoff + gt.reparatur + gt.versicherung + gt.steuer;

  const chartData = Array.from({ length:6 }, (_, i) => {
    const m  = getMonthStr(i - 5);
    const me = entries.filter(e => e.date?.startsWith(m));
    return {
      month:       MONTHS_DE[parseInt(m.split("-")[1])-1].slice(0,3),
      kraftstoff:  me.filter(e=>e.category==="fuel").reduce((s,e)=>s+(e.data?.euros||0),0),
      reparatur:   me.filter(e=>e.category?.startsWith("repair")).reduce((s,e)=>s+(e.data?.euros||0),0),
      versicherung:me.filter(e=>e.category==="insurance").reduce((s,e)=>s+(e.data?.euros||0),0),
      steuer:      me.filter(e=>e.category==="tax").reduce((s,e)=>s+(e.data?.euros||0),0),
    };
  });

  const urgentReminders = reminders.filter(r => {
    const v = vehicles.find(v => v.id === r.vehicleId);
    return isUrgent(r, v) || isOverdue(r, v);
  });

  // When a reminder is marked done via checkbox → save current km as lastServiceKm
  const completeReminder = async (r) => {
    const vehicle = vehicles.find(v => v.id === r.vehicleId);
    const updated = r.intervalKm
      ? { ...r, lastServiceKm: vehicle?.km || r.lastServiceKm, done: false }
      : { ...r, done: !r.done };
    await updateReminder(updated);
    setReminders(await loadReminders());
    if (r.intervalKm) showToast(`✅ ${r.type} erledigt! Intervall zurückgesetzt.`);
  };

  if (!loaded) return (
    <div style={{ minHeight:"100vh", background:"#07090f", display:"flex", alignItems:"center", justifyContent:"center", color:"#f59e0b", fontFamily:"sans-serif" }}>
      ⏳ Lade Daten...
    </div>
  );

  const MonthSelector = () => (
    <div style={{ display:"flex", alignItems:"center", gap:10, background:"rgba(255,255,255,0.03)", border:"1px solid rgba(255,255,255,0.07)", borderRadius:12, padding:"10px 16px", marginBottom:20 }}>
      <span style={{ fontSize:13, color:"#64748b", fontWeight:600 }}>📅 Monat:</span>
      <button onClick={() => selIdx > 0 && setSelMonth(availMonths[selIdx-1])} disabled={selIdx===0} style={{ background:"rgba(255,255,255,0.06)", border:"1px solid rgba(255,255,255,0.1)", color:"#94a3b8", borderRadius:7, width:28, height:28, cursor:"pointer", fontSize:16, opacity:selIdx===0?0.3:1 }}>‹</button>
      <select value={selMonth} onChange={e => setSelMonth(e.target.value)} style={{ ...sel, width:"auto", padding:"6px 12px" }}>
        {availMonths.map(m => <option key={m} value={m}>{monthLabel(m)}</option>)}
      </select>
      <button onClick={() => selIdx < availMonths.length-1 && setSelMonth(availMonths[selIdx+1])} disabled={selIdx===availMonths.length-1} style={{ background:"rgba(255,255,255,0.06)", border:"1px solid rgba(255,255,255,0.1)", color:"#94a3b8", borderRadius:7, width:28, height:28, cursor:"pointer", fontSize:16, opacity:selIdx===availMonths.length-1?0.3:1 }}>›</button>
      <span style={{ fontSize:14, fontWeight:700, color:"#e2e8f0", marginLeft:4 }}>{monthLabel(selMonth)}</span>
      {selMonth === getMonthStr(0) && <span style={{ fontSize:11, background:"rgba(245,158,11,0.15)", color:"#f59e0b", borderRadius:8, padding:"2px 8px", fontWeight:700 }}>Aktuell</span>}
    </div>
  );

  return (
    <div style={{ minHeight:"100vh", background:"#07090f", fontFamily:"'DM Sans','Segoe UI',sans-serif", color:"#e2e8f0" }}>
      <style>{`
        * { box-sizing: border-box; }
        @keyframes slideDown { from { opacity:0; transform:translateY(-10px); } to { opacity:1; transform:translateY(0); } }
        @keyframes fadeIn    { from { opacity:0; } to { opacity:1; } }
        input::placeholder { color: #475569; }
        select option { background: #1a1f2e; }
        ::-webkit-scrollbar { width: 4px; }
        ::-webkit-scrollbar-thumb { background: #334155; border-radius: 4px; }
        button:hover { filter: brightness(1.1); }
      `}</style>

      {toast && <div style={{ position:"fixed", top:20, right:20, zIndex:9999, background:toast.color, color:"#000", fontWeight:700, borderRadius:10, padding:"12px 20px", fontSize:14, animation:"slideDown 0.3s ease", boxShadow:"0 8px 32px rgba(0,0,0,0.5)" }}>{toast.msg}</div>}
      <div style={{ position:"fixed", inset:0, pointerEvents:"none", zIndex:0, background:"radial-gradient(ellipse 70% 40% at 50% 0%, rgba(245,158,11,0.05) 0%, transparent 70%)" }} />

      {/* ── Sidebar ── */}
      <div style={{ position:"fixed", left:0, top:0, bottom:0, width:215, background:"rgba(255,255,255,0.025)", borderRight:"1px solid rgba(255,255,255,0.06)", display:"flex", flexDirection:"column", padding:"24px 0", zIndex:10 }}>
        <div style={{ padding:"0 20px 28px" }}>
          <div style={{ fontSize:14, fontWeight:800, letterSpacing:2, color:"#f59e0b", textTransform:"uppercase" }}>⚡ FleetOS</div>
          <div style={{ fontSize:11, color:"#334155", marginTop:5 }}>Kurierdienst Manager</div>
        </div>
        {[
          { id:"dashboard", icon:"▦",  label:"Dashboard" },
          { id:"entries",   icon:"📋", label:"Einträge",  badge:entries.length },
          { id:"vehicles",  icon:"🚐", label:"Fahrzeuge", badge:vehicles.length },
          { id:"reminders", icon:"🔔", label:"Wartungen", badge:urgentReminders.length, red:true },
          { id:"costs",     icon:"📊", label:"Kosten" },
        ].map(t => (
          <button key={t.id} onClick={() => setTab(t.id)} style={{ display:"flex", alignItems:"center", gap:10, padding:"11px 20px", background:tab===t.id?"rgba(245,158,11,0.08)":"transparent", borderLeft:`2px solid ${tab===t.id?"#f59e0b":"transparent"}`, border:"none", color:tab===t.id?"#f59e0b":"#64748b", fontSize:13, cursor:"pointer", width:"100%", textAlign:"left", transition:"all 0.15s" }}>
            <span style={{ fontSize:15 }}>{t.icon}</span>
            <span style={{ flex:1 }}>{t.label}</span>
            {t.badge > 0 && <span style={{ background:t.red?"#ef4444":"#f59e0b", color:"#000", borderRadius:10, padding:"1px 7px", fontSize:10, fontWeight:800 }}>{t.badge}</span>}
          </button>
        ))}
        <div style={{ marginTop:"auto", padding:"0 14px", display:"flex", flexDirection:"column", gap:8 }}>
          <button onClick={() => setShowEntry(true)} style={{ width:"100%", padding:"10px", borderRadius:10, background:"rgba(245,158,11,0.15)", border:"1px solid rgba(245,158,11,0.3)", color:"#f59e0b", fontSize:12, cursor:"pointer", fontWeight:700 }}>+ Neuer Eintrag</button>
          <button onClick={() => { setEditVehicle(null); setShowVehicle(true); }} style={{ width:"100%", padding:"10px", borderRadius:10, background:"rgba(255,255,255,0.04)", border:"1px solid rgba(255,255,255,0.08)", color:"#94a3b8", fontSize:12, cursor:"pointer", fontWeight:600 }}>+ Fahrzeug</button>
          <button onClick={() => { exportToExcel(entries, vehicles); showToast("📊 Excel wird erstellt...","#22c55e"); }} style={{ width:"100%", padding:"10px", borderRadius:10, background:"rgba(34,197,94,0.1)", border:"1px solid rgba(34,197,94,0.25)", color:"#22c55e", fontSize:12, cursor:"pointer", fontWeight:700 }}>📥 Excel exportieren</button>
        </div>
      </div>

      {/* ── Main ── */}
      <div style={{ marginLeft:215, padding:"28px 36px", position:"relative", zIndex:1 }}>
        <div style={{ marginBottom:28, display:"flex", justifyContent:"space-between", alignItems:"center" }}>
          <div>
            <h1 style={{ margin:0, fontSize:24, fontWeight:800, letterSpacing:-0.5 }}>
              {tab==="dashboard"?"Dashboard":tab==="entries"?"Einträge":tab==="vehicles"?"Fahrzeuge":tab==="reminders"?"Wartungen":"Kostenanalyse"}
            </h1>
            <p style={{ margin:"3px 0 0", color:"#475569", fontSize:13 }}>Montag, 23. Februar 2026</p>
          </div>
          <button onClick={() => setShowEntry(true)} style={{ padding:"10px 20px", borderRadius:10, background:"#f59e0b", border:"none", color:"#000", fontSize:13, fontWeight:800, cursor:"pointer" }}>+ Eintrag hinzufügen</button>
        </div>

        {/* ══ DASHBOARD ══ */}
        {tab === "dashboard" && (
          <div style={{ animation:"fadeIn 0.3s ease" }}>
            <MonthSelector />
            <div style={{ display:"grid", gridTemplateColumns:"repeat(4,1fr)", gap:14, marginBottom:20 }}>
              {[
                { label:"Kraftstoff",   value:gt.kraftstoff,   icon:"⛽", color:"#f59e0b", sub:`${monthEntries.filter(e=>e.category==="fuel").length} Tankungen` },
                { label:"Reparaturen",  value:gt.reparatur,    icon:"🔧", color:"#ef4444", sub:`${monthEntries.filter(e=>e.category?.startsWith("repair")).length} Einträge` },
                { label:"Versicherung", value:gt.versicherung, icon:"🛡️",color:"#8b5cf6", sub:`${monthEntries.filter(e=>e.category==="insurance").length} Fahrzeuge` },
                { label:"KFZ-Steuer",   value:gt.steuer,       icon:"📄", color:"#6366f1", sub:`${monthEntries.filter(e=>e.category==="tax").length} Einträge` },
              ].map((k,i) => (
                <div key={i} style={{ ...card }}>
                  <div style={{ fontSize:22, marginBottom:8 }}>{k.icon}</div>
                  <div style={{ fontSize:26, fontWeight:800, color:k.color }}>{fmtEuro(k.value)}</div>
                  <div style={{ fontSize:12, color:"#475569", marginTop:3 }}>{k.label}</div>
                  <div style={{ fontSize:11, color:"#334155", marginTop:2 }}>{k.sub}</div>
                </div>
              ))}
            </div>

            <div style={{ ...card, marginBottom:20 }}>
              <div style={{ display:"flex", justifyContent:"space-between", alignItems:"center", marginBottom:14 }}>
                <div>
                  <div style={{ fontSize:12, color:"#64748b", fontWeight:600, textTransform:"uppercase", letterSpacing:1 }}>Gesamtkosten {monthLabel(selMonth)}</div>
                  <div style={{ fontSize:42, fontWeight:900, color:"#f59e0b", letterSpacing:-2, marginTop:4, lineHeight:1 }}>{fmtEuro(totalMonth)}</div>
                </div>
                <div style={{ display:"flex", flexDirection:"column", gap:5 }}>
                  {[["Kraftstoff",gt.kraftstoff,"#f59e0b"],["Reparatur",gt.reparatur,"#ef4444"],["Versicherung",gt.versicherung,"#8b5cf6"],["KFZ-Steuer",gt.steuer,"#6366f1"]].map(([l,v,c]) =>
                    v > 0 ? <div key={l} style={{ display:"flex", justifyContent:"space-between", gap:20, fontSize:13 }}><span style={{ color:"#64748b" }}>{l}</span><span style={{ color:c, fontWeight:700 }}>{fmtEuro(v)}</span></div> : null
                  )}
                </div>
              </div>
              {totalMonth > 0 && (
                <div style={{ height:10, borderRadius:5, overflow:"hidden", display:"flex", gap:2 }}>
                  {[[gt.kraftstoff,"#f59e0b"],[gt.reparatur,"#ef4444"],[gt.versicherung,"#8b5cf6"],[gt.steuer,"#6366f1"]].map(([v,c],i) =>
                    v > 0 ? <div key={i} style={{ width:`${(v/totalMonth)*100}%`, background:c, transition:"width 0.5s ease" }} /> : null
                  )}
                </div>
              )}
            </div>

            <div style={{ ...card, marginBottom:20 }}>
              <div style={{ fontSize:13, color:"#64748b", fontWeight:600, textTransform:"uppercase", letterSpacing:1, marginBottom:16 }}>Verlauf 6 Monate</div>
              <ResponsiveContainer width="100%" height={200}>
                <BarChart data={chartData} barSize={14}>
                  <XAxis dataKey="month" tick={{ fill:"#475569", fontSize:11 }} axisLine={false} tickLine={false} />
                  <YAxis tick={{ fill:"#475569", fontSize:11 }} axisLine={false} tickLine={false} tickFormatter={v=>`€${v}`} />
                  <Tooltip contentStyle={{ background:"#111827", border:"1px solid rgba(255,255,255,0.1)", borderRadius:8, fontSize:12 }} formatter={(v,n)=>[fmtEuro(v),n]} />
                  <Bar dataKey="kraftstoff"   name="Kraftstoff"   fill="#f59e0b" stackId="a" />
                  <Bar dataKey="reparatur"    name="Reparatur"    fill="#ef4444" stackId="a" />
                  <Bar dataKey="versicherung" name="Versicherung" fill="#8b5cf6" stackId="a" />
                  <Bar dataKey="steuer"       name="KFZ-Steuer"   fill="#6366f1" stackId="a" radius={[4,4,0,0]} />
                </BarChart>
              </ResponsiveContainer>
              <div style={{ display:"flex", gap:16, marginTop:10 }}>
                {[["Kraftstoff","#f59e0b"],["Reparatur","#ef4444"],["Versicherung","#8b5cf6"],["KFZ-Steuer","#6366f1"]].map(([l,c]) => (
                  <div key={l} style={{ display:"flex", alignItems:"center", gap:6, fontSize:12, color:"#64748b" }}>
                    <div style={{ width:10, height:10, borderRadius:2, background:c }} />{l}
                  </div>
                ))}
              </div>
            </div>

            {urgentReminders.length > 0 && (
              <div style={{ background:"rgba(239,68,68,0.05)", border:"1px solid rgba(239,68,68,0.2)", borderRadius:14, padding:20 }}>
                <div style={{ fontSize:13, fontWeight:700, color:"#ef4444", marginBottom:12 }}>⚠️ Dringende Wartungen ({urgentReminders.length})</div>
                {urgentReminders.map(r => {
                  const v   = vehicles.find(v => v.id === r.vehicleId);
                  const kms = getKmStatus(r, v);
                  const days = getDays(r.dueDate);
                  return (
                    <div key={r.id} style={{ display:"flex", justifyContent:"space-between", padding:"10px 14px", background:"rgba(239,68,68,0.07)", borderRadius:10, marginBottom:6 }}>
                      <span style={{ fontSize:13 }}><b>{r.type}</b> — {v?.name}</span>
                      <div style={{ display:"flex", gap:12 }}>
                        {kms && <span style={{ fontSize:13, fontWeight:700, color: kms.kmLeft <= 0 ? "#ef4444" : "#f97316" }}>📍 {kms.kmLeft <= 0 ? `${Math.abs(kms.kmLeft).toLocaleString()} km überfällig!` : `noch ${kms.kmLeft.toLocaleString()} km`}</span>}
                        {days !== null && <span style={{ fontSize:13, fontWeight:700, color: days <= 0 ? "#ef4444" : "#f59e0b" }}>📅 {days <= 0 ? "Überfällig!" : `${days} Tage`}</span>}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {/* ══ ENTRIES ══ */}
        {tab === "entries" && (
          <div style={{ animation:"fadeIn 0.3s ease" }}>
            <div style={{ display:"flex", justifyContent:"flex-end", marginBottom:16 }}>
              <button onClick={() => setShowEntry(true)} style={{ padding:"9px 18px", borderRadius:9, background:"#f59e0b", border:"none", color:"#000", fontSize:13, fontWeight:700, cursor:"pointer" }}>+ Neuer Eintrag</button>
            </div>
            <div style={{ display:"flex", flexDirection:"column", gap:10 }}>
              {[...entries].sort((a,b) => (b.date||"").localeCompare(a.date||"")).map(e => {
                const cat = CATEGORIES[e.category] || { icon:"📋", label:e.category, color:"#94a3b8" };
                const v   = vehicles.find(v => v.id === e.vehicleId);
                return (
                  <div key={e.id} style={{ display:"flex", alignItems:"center", gap:16, padding:"14px 18px", background:"rgba(255,255,255,0.03)", border:"1px solid rgba(255,255,255,0.07)", borderRadius:12 }}>
                    <div style={{ width:40, height:40, borderRadius:10, background:`${cat.color}18`, display:"flex", alignItems:"center", justifyContent:"center", fontSize:18, flexShrink:0 }}>{cat.icon}</div>
                    <div style={{ flex:1 }}>
                      <div style={{ fontSize:14, fontWeight:700, color:cat.color }}>{cat.label}</div>
                      <div style={{ fontSize:12, color:"#475569" }}>{v?.name||"?"} · {v?.plate} · {e.date}</div>
                      {e.data?.description && <div style={{ fontSize:12, color:"#64748b", marginTop:2 }}>{e.data.description}{e.data.workshop?` · ${e.data.workshop}`:""}</div>}
                    </div>
                    <div style={{ textAlign:"right", flexShrink:0 }}>
                      {e.data?.euros ? <div style={{ fontSize:16, fontWeight:800, color:cat.color }}>{fmtEuro(e.data.euros)}</div> : null}
                      {e.data?.liters ? <div style={{ fontSize:12, color:"#475569" }}>{e.data.liters} L</div> : null}
                      {e.category==="mileage" && e.data?.mileage ? <div style={{ fontSize:14, fontWeight:700, color:"#3b82f6" }}>{e.data.mileage.toLocaleString()} km</div> : null}
                    </div>
                    <button onClick={() => { deleteEntry(e.id).then(()=>loadEntries().then(setEntries)); showToast("🗑 Gelöscht","#ef4444"); }} style={{ background:"rgba(239,68,68,0.1)", border:"1px solid rgba(239,68,68,0.2)", color:"#ef4444", borderRadius:8, padding:"6px 10px", cursor:"pointer", fontSize:12 }}>✕</button>
                  </div>
                );
              })}
              {entries.length === 0 && <div style={{ textAlign:"center", padding:"60px 0", color:"#334155" }}><div style={{ fontSize:40, marginBottom:12 }}>📋</div><div style={{ fontSize:15, fontWeight:600 }}>Noch keine Einträge</div></div>}
            </div>
          </div>
        )}

        {/* ══ VEHICLES ══ */}
        {tab === "vehicles" && (
          <div style={{ animation:"fadeIn 0.3s ease" }}>
            <div style={{ display:"flex", justifyContent:"flex-end", marginBottom:16 }}>
              <button onClick={() => { setEditVehicle(null); setShowVehicle(true); }} style={{ padding:"9px 18px", borderRadius:9, background:"#f59e0b", border:"none", color:"#000", fontSize:13, fontWeight:700, cursor:"pointer" }}>+ Fahrzeug hinzufügen</button>
            </div>
            <div style={{ display:"grid", gridTemplateColumns:"repeat(2,1fr)", gap:16 }}>
              {vehicles.map(v => {
                const sc = statusCfg[v.status] || statusCfg.ok;
                const vEntries = entries.filter(e => e.vehicleId === v.id);
                const vCost = vEntries.reduce((s,e) => s+(e.data?.euros||0), 0);
                const vReminders = reminders.filter(r => r.vehicleId === v.id && !r.done);
                return (
                  <div key={v.id} style={{ ...card }}>
                    <div style={{ display:"flex", justifyContent:"space-between", marginBottom:16 }}>
                      <div><div style={{ fontSize:17, fontWeight:700 }}>{v.name}</div><div style={{ fontSize:12, color:"#475569", marginTop:2 }}>{v.plate}</div></div>
                      <span style={{ background:sc.bg, color:sc.color, border:`1px solid ${sc.color}30`, borderRadius:20, padding:"4px 12px", fontSize:12, fontWeight:700 }}>{sc.label}</span>
                    </div>
                    <div style={{ display:"grid", gridTemplateColumns:"1fr 1fr 1fr", gap:10, marginBottom:14 }}>
                      {[{l:"Km-Stand",v:`${v.km.toLocaleString()} km`,i:"📍"},{l:"Gesamtkosten",v:fmtEuro(vCost),i:"💶"},{l:"Einträge",v:vEntries.length,i:"📋"}].map((s,i) => (
                        <div key={i} style={{ background:"rgba(255,255,255,0.04)", borderRadius:10, padding:"10px 12px" }}>
                          <div style={{ fontSize:16 }}>{s.i}</div>
                          <div style={{ fontSize:14, fontWeight:700, marginTop:4 }}>{s.v}</div>
                          <div style={{ fontSize:11, color:"#475569" }}>{s.l}</div>
                        </div>
                      ))}
                    </div>
                    {vReminders.length > 0 && (
                      <div style={{ marginBottom:12, padding:"8px 12px", background:"rgba(245,158,11,0.06)", borderRadius:8, fontSize:12, color:"#64748b" }}>
                        🔔 {vReminders.length} aktive Wartung{vReminders.length > 1?"en":""}
                      </div>
                    )}
                    <div style={{ display:"flex", gap:8 }}>
                      <button onClick={() => { setEditVehicle(v); setShowVehicle(true); }} style={{ flex:1, padding:"8px", borderRadius:8, background:"rgba(255,255,255,0.06)", border:"1px solid rgba(255,255,255,0.1)", color:"#94a3b8", fontSize:12, cursor:"pointer" }}>✏️ Bearbeiten</button>
                      <button onClick={() => { deleteVehicle(v.id).then(()=>loadVehicles().then(setVehicles)); showToast("🗑 Gelöscht","#ef4444"); }} style={{ padding:"8px 14px", borderRadius:8, background:"rgba(239,68,68,0.08)", border:"1px solid rgba(239,68,68,0.2)", color:"#ef4444", fontSize:12, cursor:"pointer" }}>✕</button>
                    </div>
                  </div>
                );
              })}
              {vehicles.length === 0 && <div style={{ gridColumn:"span 2", textAlign:"center", padding:"60px 0", color:"#334155" }}><div style={{ fontSize:40 }}>🚐</div><div style={{ marginTop:12, fontSize:15 }}>Keine Fahrzeuge</div></div>}
            </div>
          </div>
        )}

        {/* ══ REMINDERS ══ */}
        {tab === "reminders" && (
          <div style={{ animation:"fadeIn 0.3s ease" }}>
            <div style={{ display:"flex", justifyContent:"space-between", alignItems:"center", marginBottom:16 }}>
              <div style={{ fontSize:13, color:"#64748b" }}>
                Km-Erinnerungen zählen automatisch mit dem aktuellen Km-Stand des Fahrzeugs.
                Wenn erledigt → Intervall startet neu ab aktuellem Km-Stand.
              </div>
              <button onClick={() => setShowReminder(true)} style={{ padding:"9px 18px", borderRadius:9, background:"#f59e0b", border:"none", color:"#000", fontSize:13, fontWeight:700, cursor:"pointer", flexShrink:0, marginLeft:16 }}>+ Wartung hinzufügen</button>
            </div>

            <div style={{ display:"flex", flexDirection:"column", gap:12 }}>
              {reminders.map(r => {
                const v   = vehicles.find(v => v.id === r.vehicleId);
                const kms = getKmStatus(r, v);
                const days = getDays(r.dueDate);
                const urgent  = isUrgent(r, v);
                const overdue = isOverdue(r, v);
                const alert   = !r.done && (overdue || urgent);

                return (
                  <div key={r.id} style={{ background: r.done?"rgba(255,255,255,0.02)":overdue?"rgba(239,68,68,0.06)":urgent?"rgba(245,158,11,0.05)":"rgba(255,255,255,0.03)", border:`1px solid ${r.done?"rgba(255,255,255,0.05)":overdue?"rgba(239,68,68,0.25)":urgent?"rgba(245,158,11,0.2)":"rgba(255,255,255,0.07)"}`, borderRadius:14, padding:"16px 20px", opacity:r.done?0.5:1 }}>

                    <div style={{ display:"flex", alignItems:"flex-start", gap:14, marginBottom: kms ? 14 : 0 }}>
                      {/* Checkbox — for interval reminders: resets counter instead of checking off */}
                      <button onClick={() => completeReminder(r)} style={{ marginTop:2, width:22, height:22, borderRadius:6, border:`2px solid ${r.done?"#22c55e":alert?"#ef4444":"#475569"}`, background:r.done?"#22c55e20":"transparent", cursor:"pointer", display:"flex", alignItems:"center", justifyContent:"center", flexShrink:0, fontSize:13 }}>
                        {r.done ? "✓" : ""}
                      </button>

                      <div style={{ flex:1 }}>
                        <div style={{ display:"flex", alignItems:"center", gap:8, marginBottom:4 }}>
                          <span style={{ fontSize:15, fontWeight:700, textDecoration:r.done?"line-through":"none" }}>{r.type}</span>
                          {r.intervalKm && <span style={{ fontSize:11, background:"rgba(59,130,246,0.12)", color:"#3b82f6", borderRadius:6, padding:"2px 8px", fontWeight:700 }}>🔄 alle {r.intervalKm.toLocaleString()} km</span>}
                          {overdue && !r.done && <span style={{ fontSize:11, background:"rgba(239,68,68,0.15)", color:"#ef4444", borderRadius:6, padding:"2px 8px", fontWeight:700 }}>🔴 ÜBERFÄLLIG</span>}
                          {urgent && !overdue && !r.done && <span style={{ fontSize:11, background:"rgba(245,158,11,0.15)", color:"#f59e0b", borderRadius:6, padding:"2px 8px", fontWeight:700 }}>⚠️ Bald fällig</span>}
                        </div>
                        <div style={{ fontSize:12, color:"#475569" }}>{v?.name || "?"} · {v?.plate}</div>
                      </div>

                      {/* Date badge */}
                      {r.dueDate && (
                        <div style={{ textAlign:"center", padding:"6px 14px", background: days !== null && days <= 14 && !r.done ? "rgba(239,68,68,0.1)" : "rgba(255,255,255,0.04)", border:`1px solid ${days !== null && days <= 14 && !r.done ? "rgba(239,68,68,0.2)" : "rgba(255,255,255,0.07)"}`, borderRadius:10, flexShrink:0 }}>
                          <div style={{ fontSize:10, color:"#475569", textTransform:"uppercase", letterSpacing:0.5, marginBottom:3 }}>📅 Datum</div>
                          <div style={{ fontSize:13, fontWeight:800, color: r.done?"#475569": days !== null && days <= 0 ? "#ef4444" : days !== null && days <= 14 ? "#f59e0b" : "#e2e8f0" }}>
                            {r.done ? "✓" : days === null ? "—" : days <= 0 ? "Überfällig!" : `${days} Tage`}
                          </div>
                          <div style={{ fontSize:11, color:"#334155" }}>{r.dueDate}</div>
                        </div>
                      )}

                      <button onClick={() => deleteReminder(r.id).then(()=>loadReminders().then(setReminders))} style={{ background:"rgba(239,68,68,0.1)", border:"1px solid rgba(239,68,68,0.2)", color:"#ef4444", borderRadius:8, padding:"6px 10px", cursor:"pointer", fontSize:12, flexShrink:0 }}>✕</button>
                    </div>

                    {/* Km interval progress bar */}
                    {kms && !r.done && (
                      <div style={{ marginLeft:36 }}>
                        <div style={{ display:"flex", justifyContent:"space-between", fontSize:12, marginBottom:6 }}>
                          <span style={{ color:"#64748b" }}>
                            Letzte Wartung: <b style={{ color:"#e2e8f0" }}>{r.lastServiceKm.toLocaleString()} km</b>
                            &nbsp;→&nbsp;
                            Nächste: <b style={{ color:"#e2e8f0" }}>{kms.nextDueKm.toLocaleString()} km</b>
                          </span>
                          <span style={{ fontWeight:800, color: kms.kmLeft <= 0 ? "#ef4444" : kms.kmLeft <= 2000 ? "#f59e0b" : "#3b82f6" }}>
                            {kms.kmLeft <= 0
                              ? `🔴 ${Math.abs(kms.kmLeft).toLocaleString()} km überfällig`
                              : `📍 noch ${kms.kmLeft.toLocaleString()} km`}
                          </span>
                        </div>
                        {/* Progress bar */}
                        <div style={{ height:8, background:"rgba(255,255,255,0.06)", borderRadius:4, overflow:"hidden" }}>
                          <div style={{
                            height:"100%", borderRadius:4, transition:"width 0.6s ease",
                            width:`${Math.min(100, kms.pct)}%`,
                            background: kms.pct >= 100 ? "#ef4444" : kms.pct >= 80 ? "linear-gradient(90deg,#f59e0b,#ef4444)" : "linear-gradient(90deg,#3b82f6,#f59e0b)",
                          }} />
                        </div>
                        <div style={{ display:"flex", justifyContent:"space-between", fontSize:11, color:"#334155", marginTop:4 }}>
                          <span>0 km</span>
                          <span style={{ color: kms.pct >= 80 ? "#f59e0b" : "#475569" }}>{kms.pct}% des Intervalls gefahren</span>
                          <span>{r.intervalKm.toLocaleString()} km</span>
                        </div>

                        {/* "Als erledigt markieren" hint */}
                        <div style={{ marginTop:10, fontSize:12, color:"#475569" }}>
                          ✅ Wenn Wartung erledigt: Klick auf den Button links → Intervall startet neu ab <b style={{ color:"#e2e8f0" }}>{v?.km.toLocaleString()} km</b>
                        </div>
                      </div>
                    )}
                    {/* Done message for interval reminders */}
                    {kms && r.done && (
                      <div style={{ marginLeft:36, fontSize:12, color:"#22c55e" }}>
                        ✓ Erledigt bei {r.lastServiceKm.toLocaleString()} km · Nächste Wartung in {r.intervalKm.toLocaleString()} km
                      </div>
                    )}
                  </div>
                );
              })}
              {reminders.length === 0 && (
                <div style={{ textAlign:"center", padding:"60px 0", color:"#334155" }}>
                  <div style={{ fontSize:40, marginBottom:12 }}>🔔</div>
                  <div style={{ fontSize:15 }}>Keine Wartungen eingetragen</div>
                </div>
              )}
            </div>
          </div>
        )}

        {/* ══ COSTS ══ */}
        {tab === "costs" && (
          <div style={{ animation:"fadeIn 0.3s ease" }}>
            <MonthSelector />
            <div style={{ ...card, marginBottom:20, display:"flex", justifyContent:"space-between", alignItems:"center" }}>
              <div>
                <div style={{ fontSize:12, color:"#64748b", fontWeight:600, textTransform:"uppercase", letterSpacing:1 }}>Gesamtkosten {monthLabel(selMonth)}</div>
                <div style={{ fontSize:42, fontWeight:900, color:"#f59e0b", letterSpacing:-2, marginTop:4, lineHeight:1 }}>{fmtEuro(totalMonth)}</div>
              </div>
              {totalMonth > 0 && (
                <div style={{ width:200 }}>
                  <div style={{ height:10, borderRadius:5, overflow:"hidden", display:"flex", gap:2, marginBottom:10 }}>
                    {[[gt.kraftstoff,"#f59e0b"],[gt.reparatur,"#ef4444"],[gt.versicherung,"#8b5cf6"],[gt.steuer,"#6366f1"]].map(([v,c],i) =>
                      v > 0 ? <div key={i} style={{ width:`${(v/totalMonth)*100}%`, background:c }} /> : null
                    )}
                  </div>
                  {[["Kraftstoff",gt.kraftstoff,"#f59e0b"],["Reparatur",gt.reparatur,"#ef4444"],["Versicherung",gt.versicherung,"#8b5cf6"],["KFZ-Steuer",gt.steuer,"#6366f1"]].map(([l,v,c]) =>
                    v > 0 ? <div key={l} style={{ display:"flex", justifyContent:"space-between", fontSize:12, marginBottom:3 }}><span style={{ color:"#64748b" }}>{l}</span><span style={{ color:c, fontWeight:700 }}>{fmtEuro(v)}</span></div> : null
                  )}
                </div>
              )}
            </div>
            <div style={{ display:"grid", gridTemplateColumns:"repeat(2,1fr)", gap:12, marginBottom:20 }}>
              {COST_CATS.map(cat => {
                const catEntries = monthEntries.filter(e => e.category === cat.key);
                const total = catEntries.reduce((s,e) => s+(e.data?.euros||0), 0);
                const pct   = totalMonth > 0 ? Math.round((total/totalMonth)*100) : 0;
                return (
                  <div key={cat.key} style={{ background:"rgba(255,255,255,0.03)", border:`1px solid ${total>0?`${cat.color}25`:"rgba(255,255,255,0.06)"}`, borderRadius:12, padding:"14px 16px" }}>
                    <div style={{ display:"flex", justifyContent:"space-between", alignItems:"center", marginBottom:10 }}>
                      <div style={{ display:"flex", alignItems:"center", gap:8 }}>
                        <span style={{ fontSize:18 }}>{cat.icon}</span>
                        <div>
                          <div style={{ fontSize:13, fontWeight:700, color:total>0?cat.color:"#475569" }}>{cat.label}</div>
                          <div style={{ fontSize:11, color:"#334155" }}>{catEntries.length} Einträge</div>
                        </div>
                      </div>
                      <div style={{ textAlign:"right" }}>
                        <div style={{ fontSize:18, fontWeight:800, color:total>0?cat.color:"#334155" }}>{fmtEuro(total)}</div>
                        <div style={{ fontSize:11, color:"#475569" }}>{pct}%</div>
                      </div>
                    </div>
                    <div style={{ height:4, background:"rgba(255,255,255,0.05)", borderRadius:2 }}>
                      <div style={{ width:`${pct}%`, height:"100%", background:cat.color, borderRadius:2, transition:"width 0.5s ease" }} />
                    </div>
                  </div>
                );
              })}
            </div>
            <div style={{ ...card, marginBottom:20 }}>
              <div style={{ fontSize:13, color:"#64748b", fontWeight:600, textTransform:"uppercase", letterSpacing:1, marginBottom:16 }}>Verlauf 6 Monate</div>
              <ResponsiveContainer width="100%" height={220}>
                <BarChart data={chartData} barSize={16}>
                  <XAxis dataKey="month" tick={{ fill:"#475569", fontSize:11 }} axisLine={false} tickLine={false} />
                  <YAxis tick={{ fill:"#475569", fontSize:11 }} axisLine={false} tickLine={false} tickFormatter={v=>`€${v}`} />
                  <Tooltip contentStyle={{ background:"#111827", border:"1px solid rgba(255,255,255,0.1)", borderRadius:8, fontSize:12 }} formatter={(v,n)=>[fmtEuro(v),n]} />
                  <Bar dataKey="kraftstoff"   name="Kraftstoff"   fill="#f59e0b" stackId="a" />
                  <Bar dataKey="reparatur"    name="Reparatur"    fill="#ef4444" stackId="a" />
                  <Bar dataKey="versicherung" name="Versicherung" fill="#8b5cf6" stackId="a" />
                  <Bar dataKey="steuer"       name="KFZ-Steuer"   fill="#6366f1" stackId="a" radius={[4,4,0,0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
            <div style={{ ...card }}>
              <div style={{ fontSize:13, color:"#64748b", fontWeight:600, textTransform:"uppercase", letterSpacing:1, marginBottom:16 }}>Kosten je Fahrzeug — {monthLabel(selMonth)}</div>
              {vehicles.map(v => {
                const vCost = monthEntries.filter(e => e.vehicleId===v.id).reduce((s,e) => s+(e.data?.euros||0), 0);
                const pct   = totalMonth > 0 ? (vCost/totalMonth)*100 : 0;
                return (
                  <div key={v.id} style={{ marginBottom:14 }}>
                    <div style={{ display:"flex", justifyContent:"space-between", fontSize:13, marginBottom:6 }}>
                      <span>{v.name} <span style={{ color:"#475569" }}>({v.plate})</span></span>
                      <span style={{ fontWeight:700, color:"#f59e0b" }}>{fmtEuro(vCost)}</span>
                    </div>
                    <div style={{ height:6, background:"rgba(255,255,255,0.05)", borderRadius:3 }}>
                      <div style={{ width:`${pct}%`, height:"100%", background:"linear-gradient(90deg,#f59e0b,#ef4444)", borderRadius:3, transition:"width 0.6s ease" }} />
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </div>

      {/* ══ MODALS ══ */}
      {showEntry && <EntryModal vehicles={vehicles} onClose={()=>setShowEntry(false)} onSave={async e => {
        await saveEntry(e); if (e.newKm) await updateVehicleKm(e.vehicleId, e.newKm)
        const [ne,nv] = await Promise.all([loadEntries(),loadVehicles()]); setEntries(ne); setVehicles(nv)
        setShowEntry(false); showToast("✅ Gespeichert!" + (e.newKm?" · Km aktualisiert":""))
      }} />}
      {showVehicle && <VehicleModal vehicle={editVehicle} onClose={()=>setShowVehicle(false)} onSave={async v => {
        await saveVehicle(v); setVehicles(await loadVehicles())
        setShowVehicle(false); showToast(editVehicle?"✅ Aktualisiert!":"✅ Fahrzeug hinzugefügt!")
      }} />}
      {showReminder && <ReminderModal vehicles={vehicles} onClose={()=>setShowReminder(false)} onSave={async r => {
        await saveReminder(r); setReminders(await loadReminders())
        setShowReminder(false); showToast("✅ Wartung gespeichert!")
      }} />}
    </div>
  );
}

// ── Modal wrapper ─────────────────────────────────────────────────
function Modal({ title, onClose, children }) {
  return (
    <div style={{ position:"fixed", inset:0, background:"rgba(0,0,0,0.8)", zIndex:1000, display:"flex", alignItems:"center", justifyContent:"center", animation:"fadeIn 0.2s ease" }} onClick={onClose}>
      <div style={{ background:"#111827", border:"1px solid rgba(255,255,255,0.1)", borderRadius:18, padding:28, width:520, maxWidth:"95vw", maxHeight:"90vh", overflowY:"auto", animation:"slideDown 0.25s ease" }} onClick={e => e.stopPropagation()}>
        <div style={{ display:"flex", justifyContent:"space-between", alignItems:"center", marginBottom:22 }}>
          <h2 style={{ margin:0, fontSize:18, fontWeight:800 }}>{title}</h2>
          <button onClick={onClose} style={{ background:"rgba(255,255,255,0.08)", border:"none", color:"#94a3b8", borderRadius:8, width:32, height:32, cursor:"pointer", fontSize:16 }}>✕</button>
        </div>
        {children}
      </div>
    </div>
  );
}

// ── Entry Modal ───────────────────────────────────────────────────
function EntryModal({ vehicles, onClose, onSave }) {
  const [category,  setCategory]  = useState("fuel");
  const [vehicleId, setVehicleId] = useState(vehicles[0]?.id || "");
  const [date,      setDate]      = useState(new Date().toISOString().split("T")[0]);
  const [note,      setNote]      = useState("");
  const [euros,     setEuros]     = useState("");
  const [liters,    setLiters]    = useState("");
  const [mileage,   setMileage]   = useState("");
  const [desc,      setDesc]      = useState("");
  const [workshop,  setWorkshop]  = useState("");

  const isRepair  = category.startsWith("repair");
  const isFuel    = category === "fuel";
  const isMileage = category === "mileage";
  const isFixed   = category === "insurance" || category === "tax";

  const currentVehicle = vehicles.find(v => v.id === parseInt(vehicleId));
  const kmParsed = mileage ? parseInt(mileage) : null;
  // Show update hint when entered km differs from vehicle's current km
  const kmChanged = kmParsed && currentVehicle && kmParsed !== currentVehicle.km;

  const handleSave = () => {
    if (!vehicleId) return;
    let data = {};
    if (isFuel)    data = { euros:parseFloat(euros)||0, liters:parseFloat(liters)||0, mileage:kmParsed };
    if (isMileage) data = { mileage:kmParsed||0 };
    if (isRepair)  data = { euros:parseFloat(euros)||0, description:desc, workshop, mileage:kmParsed };
    if (isFixed)   data = { euros:parseFloat(euros)||0, description:desc, mileage:kmParsed };
    onSave({ category, vehicleId:parseInt(vehicleId), date, data, note, newKm: kmParsed });
  };

  const groups = [
    { label:"Kosten",    cats:[{k:"fuel",l:"⛽ Kraftstoff"},{k:"insurance",l:"🛡️ Versicherung"},{k:"tax",l:"📄 KFZ-Steuer"}] },
    { label:"Reparatur", cats:REPAIR_CATS.map(c=>({k:c.key,l:`🔧 ${c.label}`})) },
    { label:"Info",      cats:[{k:"mileage",l:"📍 Km-Stand"}] },
  ];

  return (
    <Modal title="📋 Neuer Eintrag" onClose={onClose}>
      <div style={{ display:"flex", flexDirection:"column", gap:16 }}>
        {groups.map(g => (
          <div key={g.label}>
            <span style={lbl}>{g.label}</span>
            <div style={{ display:"flex", flexWrap:"wrap", gap:6 }}>
              {g.cats.map(({k,l}) => (
                <button key={k} onClick={() => setCategory(k)} style={{ padding:"8px 14px", borderRadius:9, fontSize:12, fontWeight:600, cursor:"pointer", background:category===k?"rgba(245,158,11,0.2)":"rgba(255,255,255,0.05)", border:`1px solid ${category===k?"#f59e0b60":"rgba(255,255,255,0.08)"}`, color:category===k?"#f59e0b":"#64748b" }}>{l}</button>
              ))}
            </div>
          </div>
        ))}
        <div style={{ height:1, background:"rgba(255,255,255,0.07)" }} />
        <div style={{ display:"grid", gridTemplateColumns:"1fr 1fr", gap:12 }}>
          <div>
            <span style={lbl}>Fahrzeug</span>
            <select value={vehicleId} onChange={e=>setVehicleId(e.target.value)} style={sel}>
              {vehicles.map(v=><option key={v.id} value={v.id}>{v.plate} — {v.name}</option>)}
            </select>
            {currentVehicle && <div style={{ fontSize:11, color:"#475569", marginTop:4 }}>Aktueller Km-Stand: <b style={{ color:"#3b82f6" }}>{currentVehicle.km.toLocaleString()} km</b></div>}
          </div>
          <div><span style={lbl}>Datum</span><input type="date" value={date} onChange={e=>setDate(e.target.value)} style={inp}/></div>
        </div>

        {/* Km-Stand — shown for ALL types */}
        <div>
          <span style={lbl}>📍 Km-Stand bei Eintrag</span>
          <input type="number" placeholder={currentVehicle ? String(currentVehicle.km) : "87420"} value={mileage} onChange={e=>setMileage(e.target.value)} style={{ ...inp, borderColor: kmChanged ? "rgba(59,130,246,0.4)" : "rgba(255,255,255,0.12)" }}/>
          {kmChanged && (
            <div style={{ marginTop:5, fontSize:12, color:"#3b82f6", padding:"6px 10px", background:"rgba(59,130,246,0.08)", borderRadius:7 }}>
              ✅ Fahrzeug-Km wird auf <b>{kmParsed.toLocaleString()} km</b> aktualisiert
              {kmParsed < currentVehicle.km && <span style={{ color:"#f59e0b" }}> ⚠️ Kleiner als aktueller Stand!</span>}
            </div>
          )}
        </div>

        {isFuel && <div style={{ display:"grid", gridTemplateColumns:"1fr 1fr", gap:12 }}>
          <div><span style={lbl}>Liter</span><input type="number" placeholder="54.2" value={liters} onChange={e=>setLiters(e.target.value)} style={inp}/></div>
          <div><span style={lbl}>Euro (€)</span><input type="number" placeholder="92.50" value={euros} onChange={e=>setEuros(e.target.value)} style={inp}/></div>
        </div>}
        {isMileage && null /* km field already shown above */}
        {isRepair && <div style={{ display:"flex", flexDirection:"column", gap:12 }}>
          <div><span style={lbl}>Beschreibung</span><input type="text" placeholder="z.B. Bremsbeläge vorne" value={desc} onChange={e=>setDesc(e.target.value)} style={inp}/></div>
          <div style={{ display:"grid", gridTemplateColumns:"1fr 1fr", gap:12 }}>
            <div><span style={lbl}>Betrag (€)</span><input type="number" placeholder="320" value={euros} onChange={e=>setEuros(e.target.value)} style={inp}/></div>
            <div><span style={lbl}>Werkstatt</span><input type="text" placeholder="AutoFix GmbH" value={workshop} onChange={e=>setWorkshop(e.target.value)} style={inp}/></div>
          </div>
        </div>}
        {isFixed && <div style={{ display:"grid", gridTemplateColumns:"1fr 1fr", gap:12 }}>
          <div><span style={lbl}>Betrag (€)</span><input type="number" placeholder="180" value={euros} onChange={e=>setEuros(e.target.value)} style={inp}/></div>
          <div><span style={lbl}>Beschreibung</span><input type="text" placeholder={category==="insurance"?"Monatliche Versicherung":"KFZ-Steuer Q1"} value={desc} onChange={e=>setDesc(e.target.value)} style={inp}/></div>
        </div>}
        <div><span style={lbl}>Notiz (optional)</span><input type="text" placeholder="Zusätzliche Infos..." value={note} onChange={e=>setNote(e.target.value)} style={inp}/></div>
        <button onClick={handleSave} style={{ padding:"12px", borderRadius:10, background:"#f59e0b", border:"none", color:"#000", fontSize:14, fontWeight:800, cursor:"pointer", marginTop:4 }}>✅ Eintrag speichern</button>
      </div>
    </Modal>
  );
}

// ── Vehicle Modal ─────────────────────────────────────────────────
function VehicleModal({ vehicle, onClose, onSave }) {
  const [name,   setName]   = useState(vehicle?.name   || "");
  const [plate,  setPlate]  = useState(vehicle?.plate  || "");
  const [km,     setKm]     = useState(vehicle?.km     || "");
  const [status, setStatus] = useState(vehicle?.status || "ok");
  return (
    <Modal title={vehicle?"✏️ Fahrzeug bearbeiten":"🚐 Fahrzeug hinzufügen"} onClose={onClose}>
      <div style={{ display:"flex", flexDirection:"column", gap:14 }}>
        <div style={{ display:"grid", gridTemplateColumns:"1fr 1fr", gap:12 }}>
          <div><span style={lbl}>Fahrzeugname</span><input type="text" placeholder="Mercedes Sprinter" value={name} onChange={e=>setName(e.target.value)} style={inp}/></div>
          <div><span style={lbl}>Kennzeichen</span><input type="text" placeholder="HH-KD 101" value={plate} onChange={e=>setPlate(e.target.value)} style={inp}/></div>
        </div>
        <div style={{ display:"grid", gridTemplateColumns:"1fr 1fr", gap:12 }}>
          <div><span style={lbl}>Km-Stand</span><input type="number" placeholder="87420" value={km} onChange={e=>setKm(e.target.value)} style={inp}/></div>
          <div><span style={lbl}>Status</span><select value={status} onChange={e=>setStatus(e.target.value)} style={sel}><option value="ok">✅ OK</option><option value="warning">⚠️ Achtung</option><option value="critical">🔴 Kritisch</option></select></div>
        </div>
        <button onClick={() => { if (!name||!plate) return; onSave({...(vehicle||{}),name,plate,km:parseInt(km)||0,status}); }} style={{ padding:"12px", borderRadius:10, background:"#f59e0b", border:"none", color:"#000", fontSize:14, fontWeight:800, cursor:"pointer" }}>
          ✅ {vehicle?"Änderungen speichern":"Fahrzeug hinzufügen"}
        </button>
      </div>
    </Modal>
  );
}

// ── Reminder Modal ────────────────────────────────────────────────
function ReminderModal({ vehicles, onClose, onSave }) {
  const [vehicleId,    setVehicleId]    = useState(vehicles[0]?.id || "");
  const [type,         setType]         = useState("");
  const [intervalKm,   setIntervalKm]   = useState("");
  const [lastServiceKm,setLastServiceKm]= useState("");
  const [dueDate,      setDueDate]      = useState("");
  const presets = [
    {l:"Ölwechsel",       km:10000},
    {l:"Inspektion",      km:20000},
    {l:"Luftfilter",      km:15000},
    {l:"Zahnriemen",      km:60000},
    {l:"Reifenwechsel",   km:30000},
    {l:"Bremsen prüfen",  km:25000},
    {l:"Kupplung",        km:80000},
    {l:"TÜV",             km:null},
  ];

  const vehicle = vehicles.find(v => v.id === parseInt(vehicleId));

  // When vehicle changes, prefill lastServiceKm with current km
  const handleVehicleChange = (id) => {
    setVehicleId(id);
    const v = vehicles.find(v => v.id === parseInt(id));
    if (v && !lastServiceKm) setLastServiceKm(String(v.km));
  };

  const handlePreset = (p) => {
    setType(p.l);
    if (p.km) setIntervalKm(String(p.km));
  };

  const handleSave = () => {
    if (!type.trim() || !vehicleId) return;
    const hasKm   = intervalKm && parseInt(intervalKm) > 0;
    const hasDate = dueDate && dueDate.length > 0;
    if (!hasKm && !hasDate) return;
    onSave({
      vehicleId:     parseInt(vehicleId),
      type:          type.trim(),
      intervalKm:    hasKm ? parseInt(intervalKm) : null,
      lastServiceKm: hasKm && lastServiceKm ? parseInt(lastServiceKm) : null,
      dueDate:       hasDate ? dueDate : null,
    });
  };

  const nextDueKm = intervalKm && lastServiceKm
    ? parseInt(lastServiceKm) + parseInt(intervalKm)
    : null;
  const kmLeft = nextDueKm && vehicle ? nextDueKm - vehicle.km : null;

  return (
    <Modal title="🔔 Wartung hinzufügen" onClose={onClose}>
      <div style={{ display:"flex", flexDirection:"column", gap:16 }}>

        {/* Vehicle */}
        <div>
          <span style={lbl}>Fahrzeug</span>
          <select value={vehicleId} onChange={e => handleVehicleChange(e.target.value)} style={sel}>
            {vehicles.map(v => <option key={v.id} value={v.id}>{v.plate} — {v.name} ({v.km.toLocaleString()} km)</option>)}
          </select>
        </div>

        {/* Type presets */}
        <div>
          <span style={lbl}>Wartungstyp</span>
          <input type="text" placeholder="z.B. Ölwechsel..." value={type} onChange={e=>setType(e.target.value)} style={inp}/>
          <div style={{ display:"flex", flexWrap:"wrap", gap:6, marginTop:8 }}>
            {presets.map(p => (
              <button key={p.l} onClick={() => handlePreset(p)} style={{ padding:"5px 12px", borderRadius:20, fontSize:12, cursor:"pointer", background:type===p.l?"rgba(245,158,11,0.2)":"rgba(255,255,255,0.05)", border:`1px solid ${type===p.l?"#f59e0b40":"rgba(255,255,255,0.08)"}`, color:type===p.l?"#f59e0b":"#64748b" }}>
                {p.l}{p.km?` · ${(p.km/1000).toFixed(0)}Tkm`:""}
              </button>
            ))}
          </div>
        </div>

        {/* Km interval */}
        <div style={{ background:"rgba(59,130,246,0.06)", border:"1px solid rgba(59,130,246,0.15)", borderRadius:12, padding:16 }}>
          <div style={{ fontSize:12, color:"#3b82f6", fontWeight:700, marginBottom:12 }}>🔄 Km-Intervall (automatische Wiederholung)</div>
          <div style={{ display:"grid", gridTemplateColumns:"1fr 1fr", gap:12 }}>
            <div>
              <span style={lbl}>Intervall (km)</span>
              <input type="number" placeholder="10000" value={intervalKm} onChange={e=>setIntervalKm(e.target.value)} style={inp}/>
              <div style={{ fontSize:11, color:"#334155", marginTop:3 }}>z.B. alle 10.000 km</div>
            </div>
            <div>
              <span style={lbl}>Letzte Wartung bei (km)</span>
              <input type="number" placeholder={vehicle?vehicle.km:"80000"} value={lastServiceKm} onChange={e=>setLastServiceKm(e.target.value)} style={inp}/>
              <div style={{ fontSize:11, color:"#334155", marginTop:3 }}>Aktuell: {vehicle?.km.toLocaleString()} km</div>
            </div>
          </div>

          {nextDueKm && vehicle && (
            <div style={{ marginTop:12, padding:"10px 14px", background:"rgba(59,130,246,0.1)", borderRadius:8 }}>
              <div style={{ fontSize:13, fontWeight:700, color:"#3b82f6" }}>
                Nächste Fälligkeit: <b>{nextDueKm.toLocaleString()} km</b>
              </div>
              <div style={{ fontSize:12, color: kmLeft !== null && kmLeft <= 2000 ? "#f59e0b" : "#64748b", marginTop:3 }}>
                {kmLeft !== null
                  ? kmLeft <= 0
                    ? `🔴 Bereits ${Math.abs(kmLeft).toLocaleString()} km überfällig!`
                    : kmLeft <= 2000
                      ? `⚠️ Nur noch ${kmLeft.toLocaleString()} km — bald fällig!`
                      : `📍 Noch ${kmLeft.toLocaleString()} km bis zur Fälligkeit`
                  : ""}
              </div>
            </div>
          )}
        </div>

        {/* Optional date */}
        <div>
          <span style={lbl}>📅 Zusätzlich: Datum-Erinnerung (optional)</span>
          <input type="date" value={dueDate} onChange={e=>setDueDate(e.target.value)} style={inp}/>
        </div>

        {!intervalKm && !dueDate && (
          <div style={{ fontSize:12, color:"#ef4444", padding:"8px 12px", background:"rgba(239,68,68,0.08)", borderRadius:8 }}>
            ⚠️ Bitte Km-Intervall oder Datum angeben (oder beides)
          </div>
        )}

        <button onClick={handleSave} style={{ padding:"12px", borderRadius:10, background:"#f59e0b", border:"none", color:"#000", fontSize:14, fontWeight:800, cursor:"pointer" }}>
          ✅ Wartung speichern
        </button>
      </div>
    </Modal>
  );
}
