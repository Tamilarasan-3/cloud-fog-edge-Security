import React, { useEffect, useMemo, useState } from 'react';
import { api } from './api';
import { LineChart, Line, XAxis, YAxis, Tooltip, ResponsiveContainer, CartesianGrid, BarChart, Bar, PieChart, Pie, Cell, Legend } from 'recharts';
import { Shield, LayoutDashboard, Cpu, Radio, Cloud, List, Activity, GitBranch, MessageSquare, Brain, Settings, LogOut, RefreshCw, Play, AlertTriangle, CheckCircle2 } from 'lucide-react';

const PAGES = [
  { id:'overview', label:'Overview', icon:LayoutDashboard, section:'MONITOR' },
  { id:'devices', label:'Edge Devices', icon:Cpu, section:'MONITOR' },
  { id:'fog', label:'Fog Monitoring', icon:Radio, section:'MONITOR' },
  { id:'cloud', label:'Cloud Analytics', icon:Cloud, section:'MONITOR' },
  { id:'events', label:'Security Events', icon:List, section:'MONITOR' },
  { id:'prediction', label:'Threat Prediction', icon:Activity, section:'ANALYSIS' },
  { id:'markov', label:'Markov Transitions', icon:GitBranch, section:'ANALYSIS' },
  { id:'feedback', label:'Closed-Loop Feedback', icon:MessageSquare, section:'ANALYSIS' },
  { id:'ml', label:'ML Performance', icon:Brain, section:'ANALYSIS' },
  { id:'settings', label:'Settings / Info', icon:Settings, section:'SYSTEM' },
];

const STATE_NAMES = {L0:'Normal',L1:'Scanning',L2:'Possible Exploit',L3:'Attack In Progress',L4:'Compromised'};
const STATE_COLORS = {L0:'#39d98a',L1:'#5aa7ff',L2:'#f7c948',L3:'#ff9f5a',L4:'#ff6b7a'};
const ACTIONS = {L0:'NO_ACTION',L1:'MONITOR',L2:'ALERT',L3:'RATE_LIMIT',L4:'ISOLATE'};

function Badge({state, text}){
  const map={L0:'b-good',L1:'b-info',L2:'b-warn',L3:'b-bad',L4:'b-bad',good:'b-good',open:'b-bad',acknowledged:'b-warn',resolved:'b-good',critical:'b-bad',high:'b-warn',medium:'b-warn',normal:'b-good',suspicious:'b-bad',online:'b-good',offline:'b-bad',healthy:'b-good',degraded:'b-warn'};
  const cls = map[state] || map[text] || 'b-muted';
  return <span className={`badge ${cls}`}>{text || state}</span>;
}
function StateBadge({s}){ return <span className={`badge ${s==='L0'?'b-good':s==='L1'?'b-info':s==='L2'?'b-warn':'b-bad'}`}>{s} {STATE_NAMES[s]||''}</span>; }
function fmt(t){ if(!t) return '-'; try{ return new Date(t).toLocaleString(); }catch{ return t; } }
function short(t){ if(!t) return '-'; try{ return new Date(t).toLocaleTimeString(); }catch{ return t; } }

function Login({onLogin}){
  const [username,setUsername]=useState('admin');
  const [password,setPassword]=useState('admin123');
  const [err,setErr]=useState(''); const [loading,setLoading]=useState(false);
  async function submit(e){ e.preventDefault(); setErr(''); setLoading(true);
    try{ const r=await api.login({username,password}); localStorage.setItem('token',r.token); localStorage.setItem('user',r.username); onLogin(r); }
    catch(e){ setErr(e.message||'Login failed'); } finally{ setLoading(false); }
  }
  return <div className="login-wrap"><div className="login-card">
    <div style={{display:'flex',alignItems:'center',gap:12,marginBottom:14}}>
      <div className="brand-badge"><Shield size={20}/></div>
      <div><h1 style={{margin:0,fontSize:24}}>Sentinel SOC</h1><p style={{margin:0,color:'#93a4c3'}}>Cloud-Fog-Edge Security Platform</p></div>
    </div>
    <p style={{color:'#9bb0d4',marginBottom:16}}>Sign in to access the closed-loop security risk prediction dashboard.</p>
    {err && <div className="error" style={{marginBottom:12}}>{err}</div>}
    <form className="login-form" onSubmit={submit}>
      <label>Username<input value={username} onChange={e=>setUsername(e.target.value)} required /></label>
      <label>Password<input type="password" value={password} onChange={e=>setPassword(e.target.value)} required /></label>
      <button className="btn primary" disabled={loading} type="submit">{loading?'Signing in...':'Sign in to Dashboard'}</button>
    </form>
    <div className="login-note"><strong>Demo credentials:</strong> admin / admin123<br/>Demo mode only. Configure real auth & secrets via environment variables for production.</div>
  </div></div>;
}

export default function App(){
  const [user,setUser]=useState(localStorage.getItem('user'));
  const [page,setPage]=useState('overview');
  const [stats,setStats]=useState(null);
  const [loading,setLoading]=useState(false);
  const [notice,setNotice]=useState('');
  const [error,setError]=useState('');

  async function refreshStats(){ try{ setStats(await api.stats()); }catch(e){ /* backend may be starting */ } }
  useEffect(()=>{ if(user){ refreshStats(); const t=setInterval(refreshStats, 15000); return ()=>clearInterval(t);} },[user]);

  if(!user) return <Login onLogin={(r)=>setUser(r.username)} />;
  const logout=()=>{ localStorage.clear(); setUser(null); };

  const navSections = ['MONITOR','ANALYSIS','SYSTEM'];
  return <div className="app">
    <aside className="sidebar">
      <div className="brand"><div className="brand-badge"><Shield size={20}/></div><div><h1>Sentinel</h1><p>Cloud · Fog · Edge</p></div></div>
      <nav className="nav">
        {navSections.map(sec=><div key={sec}>
          <div className="nav-section">{sec}</div>
          {PAGES.filter(p=>p.section===sec).map(p=>{ const Icon=p.icon; return <button key={p.id} className={page===p.id?'active':''} onClick={()=>setPage(p.id)}><Icon size={16}/>{p.label}</button>; })}
        </div>)}
      </nav>
      <div className="side-footer">
        <strong>Closed-Loop Active</strong>
        <div>Edge → Fog → Cloud → Feedback</div>
        <div style={{marginTop:8,display:'flex',gap:6,alignItems:'center'}}><span style={{width:8,height:8,borderRadius:99,background:'#39d98a',display:'inline-block'}}></span> Demo environment</div>
      </div>
    </aside>
    <main className="main">
      <div className="topbar">
        <div>
          <h2>{PAGES.find(p=>p.id===page)?.label}</h2>
          <p>Cloud-Fog-Edge closed-loop security risk prediction</p>
        </div>
        <div className="top-actions">
          <span className="pill">Risk: <strong style={{marginLeft:6,color:STATE_COLORS[stats?.current_risk_level]||'#fff'}}>{stats?.current_risk_level||'—'}</strong></span>
          <span className="pill">Next: <strong style={{marginLeft:6,color:STATE_COLORS[stats?.predicted_next_state]||'#fff'}}>{stats?.predicted_next_state||'—'}</strong></span>
          <button className="btn ghost sm" onClick={refreshStats}><RefreshCw size={14}/> Refresh</button>
          <button className="btn ghost sm" onClick={logout}><LogOut size={14}/> {user}</button>
        </div>
      </div>
      <div className="content">
        {notice && <div className="success">{notice}</div>}
        {error && <div className="error">{error}</div>}
        {page==='overview' && <Overview stats={stats} setPage={setPage} setNotice={setNotice} setError={setError} refreshStats={refreshStats} />}
        {page==='devices' && <DevicesPage setNotice={setNotice} setError={setError} />}
        {page==='fog' && <FogPage setNotice={setNotice} setError={setError} />}
        {page==='cloud' && <CloudPage />}
        {page==='events' && <EventsPage setNotice={setNotice} setError={setError} />}
        {page==='prediction' && <PredictionPage setNotice={setNotice} setError={setError} refreshStats={refreshStats} />}
        {page==='markov' && <MarkovPage />}
        {page==='feedback' && <FeedbackPage setNotice={setNotice} setError={setError} refreshStats={refreshStats} />}
        {page==='ml' && <MLPage setNotice={setNotice} setError={setError} />}
        {page==='settings' && <SettingsPage />}
        <div className="footer-note">Sentinel MVP — simulated responses only. L0-L4 are prototype risk categories mapped for demo; not native CICIDS2017 labels.</div>
      </div>
    </main>
  </div>;
}
function Overview({stats,setPage,setNotice,setError,refreshStats}){
  const [events,setEvents]=useState([]); const [alerts,setAlerts]=useState([]); const [analytics,setAnalytics]=useState(null);
  const [busy,setBusy]=useState('');
  async function load(){ try{ const [e,a,an]=await Promise.all([api.events(12), api.alerts(), api.analytics()]); setEvents(e); setAlerts(a.slice(0,6)); setAnalytics(an);}catch(e){ } }
  useEffect(()=>{ load(); },[]);
  async function quickSim(scenario){
    setBusy(scenario); setError('');
    try{ const r=await api.simulate(scenario==='normal'?5:5, scenario); const ids=r.events.map(e=>e.event_uid);
      // analyze and predict first few
      for(const id of ids.slice(0,5)){ await api.fogAnalyze(id); await api.predict({event_uid:id}); }
      setNotice(`Simulated ${r.generated} ${scenario} events and ran Fog+Cloud prediction.`); await load(); await refreshStats();
    }catch(e){ setError(e.message); } finally{ setBusy(''); }
  }
  const riskDist = analytics ? Object.entries(analytics.risk_distribution||{}).map(([k,v])=>({name:`${k} ${STATE_NAMES[k]||''}`, value:v, state:k})) : [];
  const timeline = (analytics?.timeline||[]).slice(-20);
  return <>
    <div className="grid cards">
      <div className="card"><div className="label">Total Devices</div><div className="value">{stats?.total_devices ?? '—'}</div><div className="sub">{stats?.online_devices ?? 0} online / {stats?.offline_devices ?? 0} offline</div></div>
      <div className="card"><div className="label">Events (Normal / Suspicious)</div><div className="value" style={{color:'#7ef0b7'}}>{stats?.normal_events ?? '—'} <span style={{color:'#93a4c3',fontSize:18}}>/</span> <span style={{color:'#ffb0ba'}}>{stats?.suspicious_events ?? '—'}</span></div><div className="sub">Total: {stats?.total_events ?? 0}</div></div>
      <div className="card"><div className="label">Critical / Open Alerts</div><div className="value" style={{color:'#ff9fb0'}}>{stats?.critical_alerts ?? '—'}</div><div className="sub">{stats?.open_alerts ?? 0} open alerts total</div></div>
      <div className="card"><div className="label">Current / Predicted Next Risk</div><div className="value"><span style={{color:STATE_COLORS[stats?.current_risk_level]}}>{stats?.current_risk_level||'—'}</span> <span style={{color:'#667a9a',fontSize:18}}>→</span> <span style={{color:STATE_COLORS[stats?.predicted_next_state]}}>{stats?.predicted_next_state||'—'}</span></div><div className="sub">Next-state probability: {((stats?.predicted_next_probability||0)*100).toFixed(1)}%</div></div>
    </div>

    <div className="grid" style={{gridTemplateColumns:'2fr 1fr'}}>
      <div className="panel">
        <div className="panel-header"><div><h3>Event Risk Timeline</h3><p>Fog risk score for recent events (simulated/observed)</p></div>
          <div style={{display:'flex',gap:8}}>
            <button className="btn sm" disabled={!!busy} onClick={()=>quickSim('normal')}>{busy==='normal'?'Running...':'Simulate Normal'}</button>
            <button className="btn sm danger" disabled={!!busy} onClick={()=>quickSim('suspicious')}>{busy==='suspicious'?'Running...':'Simulate Suspicious'}</button>
          </div>
        </div>
        <div style={{height:260}}>
          {timeline.length? <ResponsiveContainer width="100%" height="100%">
            <LineChart data={timeline}><CartesianGrid stroke="#22304d" strokeDasharray="3 3"/><XAxis dataKey="time" stroke="#7f93b8" fontSize={11}/><YAxis stroke="#7f93b8" fontSize={11} domain={[0,100]}/><Tooltip contentStyle={{background:'#121b2f',border:'1px solid #2a3c61',color:'#fff'}}/>
              <Line type="monotone" dataKey="risk" stroke="#5aa7ff" strokeWidth={2} dot={{r:3}} name="Fog risk score"/></LineChart>
          </ResponsiveContainer> : <div className="empty">No events yet. Click "Simulate Normal" or "Simulate Suspicious" to generate Edge traffic.</div>}
        </div>
      </div>
      <div className="panel">
        <div className="panel-header"><div><h3>Risk Distribution</h3><p>Predicted states (all time)</p></div></div>
        <div style={{height:260}}>
          {riskDist.some(d=>d.value>0)? <ResponsiveContainer width="100%" height="100%">
            <PieChart><Pie data={riskDist} dataKey="value" nameKey="name" innerRadius={55} outerRadius={85} paddingAngle={3}>
              {riskDist.map((e,i)=><Cell key={i} fill={STATE_COLORS[e.state]||'#5aa7ff'}/>)}
            </Pie><Tooltip contentStyle={{background:'#121b2f',border:'1px solid #2a3c61'}}/><Legend/></PieChart>
          </ResponsiveContainer> : <div className="empty">No predictions yet. Run a simulation to populate analytics.</div>}
        </div>
      </div>
    </div>

    <div className="grid" style={{gridTemplateColumns:'1.2fr 1fr'}}>
      <div className="panel">
        <div className="panel-header"><div><h3>Recent Security Events</h3><p>Latest Edge/Fog events</p></div><button className="btn ghost sm" onClick={()=>setPage('events')}>View all</button></div>
        <div className="table-wrap"><table><thead><tr><th>Time</th><th>Device</th><th>Dst Port</th><th>Proto</th><th>Packets</th><th>Fog Risk</th><th>Hint</th></tr></thead><tbody>
          {events.map(e=><tr key={e.event_uid}><td>{short(e.timestamp)}</td><td>{e.device_id}</td><td>{e.dst_port}</td><td>{e.protocol}</td><td>{e.packet_count}</td><td>{e.fog_risk_score?.toFixed?.(1) ?? e.fog_risk_score}</td><td><Badge state={e.label_hint} text={e.label_hint}/></td></tr>)}
          {!events.length && <tr><td colSpan="7" className="muted">No events yet.</td></tr>}
        </tbody></table></div>
      </div>
      <div className="panel">
        <div className="panel-header"><div><h3>Recent Alerts</h3><p>Fog/Cloud alerts requiring attention</p></div><button className="btn ghost sm" onClick={()=>setPage('prediction')}>Predictions</button></div>
        <div style={{display:'flex',flexDirection:'column',gap:10}}>
          {alerts.map(a=><div key={a.id} style={{padding:12,border:'1px solid #243454',borderRadius:10,background:'#0f1830'}}>
            <div style={{display:'flex',justifyContent:'space-between',gap:8}}><strong style={{fontSize:13}}>{a.title}</strong><Badge state={a.severity} text={a.severity}/></div>
            <div className="muted small" style={{marginTop:4}}>{a.device_id} · {short(a.created_at)} · <StateBadge s={a.state}/></div>
            <div className="small" style={{marginTop:6,color:'#b9cae6'}}>{a.message}</div>
          </div>)}
          {!alerts.length && <div className="empty">No alerts. Simulate suspicious activity to generate alerts.</div>}
        </div>
      </div>
    </div>
  </>;
}
function DevicesPage({setNotice,setError}){
  const [devices,setDevices]=useState([]); const [loading,setLoading]=useState(true);
  const load=async()=>{ setLoading(true); try{ setDevices(await api.devices()); }catch(e){ setError(e.message);} finally{ setLoading(false);} };
  useEffect(()=>{ load(); },[]);
  async function simulateFor(device_id){
    try{ const r=await api.simulate(3,'mixed'); setNotice(`Generated ${r.generated} events (mixed). Use Fog Monitoring to analyze.`); load(); }catch(e){ setError(e.message); }
  }
  return <div className="panel">
    <div className="panel-header"><div><h3>Edge IoT Devices</h3><p>Simulated edge devices registered in the Cloud registry. Events are generated per device.</p></div>
      <button className="btn sm" onClick={load}><RefreshCw size={14}/> Refresh</button></div>
    {loading? <div className="empty">Loading devices...</div> :
    <div className="table-wrap"><table><thead><tr><th>Device ID</th><th>Name</th><th>Type</th><th>Location</th><th>IP</th><th>Status</th><th>Events</th><th>Last Seen</th><th>Action</th></tr></thead><tbody>
      {devices.map(d=><tr key={d.device_id}><td><strong>{d.device_id}</strong></td><td>{d.name}</td><td>{d.device_type}</td><td>{d.location}</td><td><code>{d.ip_address}</code></td><td><Badge state={d.status} text={d.status}/></td><td>{d.event_count}</td><td>{short(d.last_seen)}</td><td><button className="btn sm ghost" onClick={()=>simulateFor(d.device_id)}>Simulate</button></td></tr>)}
    </tbody></table></div>}
  </div>;
}

function FogPage({setNotice,setError}){
  const [summary,setSummary]=useState(null); const [busy,setBusy]=useState(false);
  const load=async()=>{ try{ setSummary(await api.fogSummary()); }catch(e){ setError(e.message);} };
  useEffect(()=>{ load(); },[]);
  async function analyzePending(){ setBusy(true); setError(''); try{ const r=await api.fogAnalyzePending(50); setNotice(`Fog analyzed ${r.analyzed} pending edge events.`); await load(); }catch(e){ setError(e.message);} finally{ setBusy(false);} }
  const s=summary||{};
  return <>
    <div className="grid cards">
      <div className="card"><div className="label">Total Events</div><div className="value">{s.total_events??'—'}</div><div className="sub">Received from Edge</div></div>
      <div className="card"><div className="label">Analyzed by Fog</div><div className="value" style={{color:'#8fd3ff'}}>{s.analyzed_events??'—'}</div><div className="sub">{s.pending_events??0} pending</div></div>
      <div className="card"><div className="label">Suspicious Events</div><div className="value" style={{color:'#ffbf8a'}}>{s.suspicious_events??'—'}</div><div className="sub">Fog risk score &gt;= 40</div></div>
      <div className="card"><div className="label">Avg Fog Risk</div><div className="value">{s.average_fog_risk??'—'}</div><div className="sub">Scale 0-100</div></div>
    </div>
    <div className="panel">
      <div className="panel-header"><div><h3>Fog Preprocessing & Local Risk Detection</h3><p>Fog validates incoming Edge events, extracts features, computes local risk, and generates alerts for suspicious activity.</p></div>
        <button className="btn primary sm" disabled={busy} onClick={analyzePending}>{busy?'Analyzing...':'Analyze Pending Events'}</button></div>
      <div className="table-wrap"><table><thead><tr><th>Time</th><th>Device</th><th>Proto</th><th>Dst Port</th><th>Pkts</th><th>Failed Logins</th><th>Fog Risk</th><th>Reason</th></tr></thead><tbody>
        {(s.recent||[]).map(e=><tr key={e.event_uid}><td>{short(e.timestamp)}</td><td>{e.device_id}</td><td>{e.protocol}</td><td>{e.dst_port}</td><td>{e.packet_count}</td><td>{e.failed_logins}</td><td><strong style={{color:e.fog_risk_score>=60?'#ffb0ba':e.fog_risk_score>=35?'#ffe08a':'#7ef0b7'}}>{e.fog_risk_score}</strong></td><td className="small">{e.fog_reason}</td></tr>)}
        {!s.recent?.length && <tr><td colSpan="8" className="muted">No analyzed events yet. Simulate events then click "Analyze Pending Events".</td></tr>}
      </tbody></table></div>
    </div>
  </>;
}

function CloudPage(){
  const [stats,setStats]=useState(null); const [analytics,setAnalytics]=useState(null); const [alerts,setAlerts]=useState([]);
  useEffect(()=>{ (async()=>{ try{ const [s,a,al]=await Promise.all([api.stats(),api.analytics(),api.alerts()]); setStats(s); setAnalytics(a); setAlerts(al.slice(0,8)); }catch(e){} })(); },[]);
  const dist = analytics ? Object.entries(analytics.risk_distribution||{}).map(([state,value])=>({state,value,name:`${state} ${STATE_NAMES[state]}`})) : [];
  return <>
    <div className="grid cards">
      <div className="card"><div className="label">Cloud Service</div><div className="value" style={{color:'#7ef0b7'}}>{stats?.cloud_status||'—'}</div><div className="sub">Central API & storage</div></div>
      <div className="card"><div className="label">Fog Layer</div><div className="value" style={{color:stats?.fog_status==='healthy'?'#7ef0b7':'#ffe08a'}}>{stats?.fog_status||'—'}</div><div className="sub">Preprocessing & local detection</div></div>
      <div className="card"><div className="label">Edge Layer</div><div className="value" style={{color:stats?.edge_status==='healthy'?'#7ef0b7':'#ffe08a'}}>{stats?.edge_status||'—'}</div><div className="sub">{stats?.online_devices??0} devices online</div></div>
      <div className="card"><div className="label">Total Predictions</div><div className="value">{analytics?.total_predictions ?? '—'}</div><div className="sub">Stored in cloud DB</div></div>
    </div>
    <div className="grid" style={{gridTemplateColumns:'1fr 1fr'}}>
      <div className="panel">
        <div className="panel-header"><div><h3>Cloud Risk Analytics</h3><p>Aggregated prediction distribution across L0-L4</p></div></div>
        <div style={{height:280}}>{dist.some(d=>d.value>0)? <ResponsiveContainer width="100%" height="100%"><BarChart data={dist}><CartesianGrid stroke="#22304d" strokeDasharray="3 3"/><XAxis dataKey="state" stroke="#7f93b8"/><YAxis stroke="#7f93b8"/><Tooltip contentStyle={{background:'#121b2f',border:'1px solid #2a3c61'}}/><Bar dataKey="value" name="Predictions">{dist.map((d,i)=><Cell key={i} fill={STATE_COLORS[d.state]}/>)}</Bar></BarChart></ResponsiveContainer> : <div className="empty">No prediction data yet.</div>}</div>
      </div>
      <div className="panel">
        <div className="panel-header"><div><h3>Centralized Alert Feed</h3><p>Alerts collected from Fog/Cloud</p></div></div>
        <div style={{display:'flex',flexDirection:'column',gap:8,maxHeight:300,overflow:'auto'}}>
          {alerts.map(a=><div key={a.id} style={{display:'flex',justifyContent:'space-between',gap:10,padding:'10px 0',borderBottom:'1px solid #1f2b42'}}>
            <div><div style={{fontSize:13}}><strong>{a.device_id}</strong> <span className="muted">— {a.title}</span></div><div className="small muted">{fmt(a.created_at)}</div></div>
            <div style={{display:'flex',gap:8,alignItems:'center'}}><StateBadge s={a.state}/><Badge state={a.status} text={a.status}/></div>
          </div>)}
          {!alerts.length && <div className="empty">No alerts.</div>}
        </div>
      </div>
    </div>
  </>;
}
function EventsPage({setNotice,setError}){
  const [events,setEvents]=useState([]); const [loading,setLoading]=useState(true); const [busy,setBusy]=useState('');
  const load=async()=>{ setLoading(true); try{ setEvents(await api.events(150)); }catch(e){ setError(e.message);} finally{ setLoading(false);} };
  useEffect(()=>{ load(); },[]);
  async function gen(scenario){ setBusy(scenario); try{ const r=await api.simulate(10,scenario); setNotice(`Generated ${r.generated} ${scenario} events.`); await load(); }catch(e){ setError(e.message);} finally{ setBusy(''); } }
  async function analyzeAndPredict(uid){ try{ await api.fogAnalyze(uid); const p=await api.predict({event_uid:uid}); setNotice(`Predicted ${p.predicted_state} (${p.predicted_label}) for event. Next: ${p.next_state}. Action: ${p.recommended_action}.`); await load(); }catch(e){ setError(e.message);} }
  return <div className="panel">
    <div className="panel-header"><div><h3>Security Events</h3><p>Edge-generated network events. Analyze with Fog, then predict with Cloud ML + Markov.</p></div>
      <div style={{display:'flex',gap:8}}>
        <button className="btn sm" disabled={!!busy} onClick={()=>gen('normal')}>+ Normal</button>
        <button className="btn sm danger" disabled={!!busy} onClick={()=>gen('suspicious')}>+ Suspicious</button>
        <button className="btn sm ghost" onClick={load}>Refresh</button>
      </div>
    </div>
    {loading? <div className="empty">Loading events...</div> :
    <div className="table-wrap"><table><thead><tr><th>Time</th><th>Device</th><th>Src → Dst</th><th>Port</th><th>Proto</th><th>Pkts</th><th>Bytes</th><th>Fails</th><th>Fog</th><th>Hint</th><th>Action</th></tr></thead><tbody>
      {events.map(e=><tr key={e.event_uid}><td>{short(e.timestamp)}</td><td>{e.device_id}</td><td className="small"><code>{e.src_ip}</code>→<code>{e.dst_ip}</code></td><td>{e.dst_port}</td><td>{e.protocol}</td><td>{e.packet_count}</td><td>{e.byte_count}</td><td>{e.failed_logins}</td><td>{e.layer!=='edge'?<span style={{color:e.fog_risk_score>=50?'#ffb0ba':'#7ef0b7'}}>{e.fog_risk_score}</span>:<span className="muted">pending</span>}</td><td><Badge state={e.label_hint} text={e.label_hint}/></td><td><button className="btn sm ghost" onClick={()=>analyzeAndPredict(e.event_uid)}>Analyze+Predict</button></td></tr>)}
      {!events.length && <tr><td colSpan="11" className="muted">No events. Generate some above.</td></tr>}
    </tbody></table></div>}
  </div>;
}

function PredictionPage({setNotice,setError,refreshStats}){
  const [preds,setPreds]=useState([]); const [form,setForm]=useState({device_id:'edge-cam-01',failed_logins:0,packet_count:120,byte_count:50000,duration:2.5,dst_port:443,src_port:49152,protocol:'TCP',exposed_services:1,anomaly_score:0.2,patch_age_days:30,data_sensitivity:2,current_state:'L0'});
  const [result,setResult]=useState(null); const [busy,setBusy]=useState(false);
  const load=async()=>{ try{ setPreds(await api.predictions(30)); }catch(e){} };
  useEffect(()=>{ load(); },[]);
  const set=(k)=>(e)=>setForm({...form,[k]:e.target.type==='number'?Number(e.target.value):e.target.value});
  async function runPredict(e){ e.preventDefault(); setBusy(true); setError(''); try{ const r=await api.predict(form); setResult(r); setNotice(`Prediction: ${r.predicted_state} ${r.predicted_label}. Next: ${r.next_state} (${(r.next_state_probability*100).toFixed(1)}%).`); await load(); await refreshStats(); }catch(err){ setError(err.message);} finally{ setBusy(false);} }
  async function simulateResponse(action){ setNotice(`Simulated response executed: ${action}. ${actionEffect(action)}`); }
  return <>
    <div className="split">
      <div className="panel">
        <div className="panel-header"><div><h3>Manual Threat Prediction</h3><p>Run ML classifier + Markov next-state prediction on event features.</p></div></div>
        <form onSubmit={runPredict}>
          <div className="form-grid">
            <label>Device ID<input value={form.device_id} onChange={set('device_id')}/></label>
            <label>Current State<select value={form.current_state} onChange={set('current_state')}>{Object.keys(STATE_NAMES).map(s=><option key={s} value={s}>{s} - {STATE_NAMES[s]}</option>)}</select></label>
            <label>Failed Logins<input type="number" min="0" value={form.failed_logins} onChange={set('failed_logins')}/></label>
            <label>Packet Count<input type="number" min="0" value={form.packet_count} onChange={set('packet_count')}/></label>
            <label>Byte Count<input type="number" min="0" value={form.byte_count} onChange={set('byte_count')}/></label>
            <label>Duration (s)<input type="number" min="0" step="0.1" value={form.duration} onChange={set('duration')}/></label>
            <label>Dst Port<input type="number" min="0" max="65535" value={form.dst_port} onChange={set('dst_port')}/></label>
            <label>Src Port<input type="number" min="0" max="65535" value={form.src_port} onChange={set('src_port')}/></label>
            <label>Protocol<select value={form.protocol} onChange={set('protocol')}><option>TCP</option><option>UDP</option><option>ICMP</option></select></label>
            <label>Exposed Services<input type="number" min="0" max="100" value={form.exposed_services} onChange={set('exposed_services')}/></label>
            <label>Anomaly Score (0-1)<input type="number" min="0" max="1" step="0.01" value={form.anomaly_score} onChange={set('anomaly_score')}/></label>
            <label>Patch Age (days)<input type="number" min="0" value={form.patch_age_days} onChange={set('patch_age_days')}/></label>
            <label>Data Sensitivity (1-5)<input type="number" min="1" max="5" value={form.data_sensitivity} onChange={set('data_sensitivity')}/></label>
            <div className="form-actions"><button className="btn primary" disabled={busy} type="submit">{busy?'Predicting...':'Run Prediction'}</button></div>
          </div>
        </form>
      </div>
      <div className="panel">
        <div className="panel-header"><div><h3>Prediction Result</h3><p>ML output + Markov next-state + recommended action</p></div></div>
        {result? <div style={{display:'flex',flexDirection:'column',gap:12}}>
          <div className="kpi-row">
            <div className="kpi"><div className="k">Predicted State</div><div className="v" style={{color:STATE_COLORS[result.predicted_state]}}>{result.predicted_state}</div><div className="small muted">{result.predicted_label}</div></div>
            <div className="kpi"><div className="k">Confidence</div><div className="v">{(result.confidence*100).toFixed(1)}%</div></div>
            <div className="kpi"><div className="k">Next State (Markov)</div><div className="v" style={{color:STATE_COLORS[result.next_state]}}>{result.next_state}</div><div className="small muted">{(result.next_state_probability*100).toFixed(1)}%</div></div>
          </div>
          <div><div className="label" style={{marginBottom:6}}>Recommended Action</div>
            <div style={{display:'flex',gap:8,alignItems:'center',flexWrap:'wrap'}}><Badge state={result.predicted_state==='L0'?'good':'bad'} text={result.recommended_action}/><span className="small muted">{result.action_effect}</span>
            <button className="btn sm ghost" onClick={()=>simulateResponse(result.recommended_action)}>Simulate Action</button></div></div>
          <div><div className="label" style={{marginBottom:6}}>State Probabilities</div>
            <div className="bars">{Object.entries(result.probabilities||{}).map(([k,v])=><div className="bar-row" key={k}><span>{k}</span><div className="bar-track"><div className="bar-fill" style={{width:`${v*100}%`,background:STATE_COLORS[k]}}></div></div><span>{(v*100).toFixed(1)}%</span></div>)}</div>
          </div>
          <div className="small muted">Model: {result.model_name}. Markov limitation: first-order assumption, smoothing applied.</div>
        </div> : <div className="empty">Run a prediction to see ML + Markov results.</div>}
      </div>
    </div>

    <div className="panel">
      <div className="panel-header"><div><h3>Prediction History</h3><p>Stored in Cloud database</p></div><button className="btn sm ghost" onClick={load}>Refresh</button></div>
      <div className="table-wrap"><table><thead><tr><th>ID</th><th>Time</th><th>Device</th><th>Current</th><th>Predicted</th><th>Confidence</th><th>Next (Markov)</th><th>P(next)</th><th>Action</th><th>Status</th></tr></thead><tbody>
        {preds.map(p=><tr key={p.id}><td>#{p.id}</td><td>{short(p.created_at)}</td><td>{p.device_id}</td><td><StateBadge s={p.current_state}/></td><td><StateBadge s={p.predicted_state}/></td><td>{(p.confidence*100).toFixed(1)}%</td><td><StateBadge s={p.next_state}/></td><td>{(p.next_state_probability*100).toFixed(1)}%</td><td><span className="badge b-muted">{p.recommended_action}</span></td><td><Badge state={p.status} text={p.status}/></td></tr>)}
        {!preds.length && <tr><td colSpan="10" className="muted">No predictions yet.</td></tr>}
      </tbody></table></div>
    </div>
  </>;
}

function actionEffect(action){ return ({NO_ACTION:'No action taken.',MONITOR:'Monitoring increased (simulated).',ALERT:'SOC alert raised (simulated).',RATE_LIMIT:'Rate limiting applied (simulated).',ISOLATE:'Device isolated (SIMULATED ONLY, no real network change).'})[action]||'Simulated.'; }
function MarkovPage(){
  const [data,setData]=useState(null); const [current,setCurrent]=useState('L1'); const [pred,setPred]=useState(null);
  const load=async()=>{ try{ const m=await api.markov(); setData(m); }catch(e){} };
  useEffect(()=>{ load(); },[]);
  async function run(){ try{ setPred(await api.markovPredict(current)); }catch(e){} }
  useEffect(()=>{ if(data) run(); },[data,current]);
  const states = data?.states || ['L0','L1','L2','L3','L4'];
  const matrix = data?.matrix || {};
  const maxV = 1;
  function cellColor(v){ if(v>=0.6) return '#3a1f28'; if(v>=0.35) return '#3a2a1a'; if(v>=0.15) return '#2a3a1a'; return 'transparent'; }
  return <>
    <div className="grid" style={{gridTemplateColumns:'1.2fr 1fr'}}>
      <div className="panel">
        <div className="panel-header"><div><h3>Markov Transition Matrix (5 states)</h3><p>Rows = current state, columns = next state. Probabilities include Laplace smoothing and update from verified feedback.</p></div><button className="btn sm ghost" onClick={load}>Refresh</button></div>
        {data? <div className="table-wrap"><table className="matrix"><thead><tr><th>From \ To</th>{states.map(s=><th key={s}>{s}</th>)}</tr></thead><tbody>
          {states.map(r=><tr key={r}><th>{r} {STATE_NAMES[r]}</th>{states.map(c=>{ const v=(matrix[r]&&matrix[r][c])||0; return <td key={c} style={{background:cellColor(v),fontWeight:v>0.3?700:400}}>{v.toFixed(3)}</td>; })}</tr>)}
        </tbody></table></div> : <div className="empty">Loading matrix...</div>}
        <div className="small muted" style={{marginTop:10}}>Smoothing: {data?.smoothing ?? 1}. Counts are persisted in DB and updated by verified feedback.</div>
      </div>
      <div className="panel">
        <div className="panel-header"><div><h3>Next-State Prediction</h3><p>Select current state to see predicted next state distribution.</p></div></div>
        <label>Current State<select value={current} onChange={e=>setCurrent(e.target.value)}>{states.map(s=><option key={s} value={s}>{s} - {STATE_NAMES[s]}</option>)}</select></label>
        <div style={{marginTop:14}}>
          {pred && <div style={{marginBottom:12}}><div className="kpi-row"><div className="kpi"><div className="k">Most likely next</div><div className="v" style={{color:STATE_COLORS[pred.next_state]}}>{pred.next_state}</div><div className="small muted">{STATE_NAMES[pred.next_state]}</div></div><div className="kpi"><div className="k">Probability</div><div className="v">{(pred.next_state_probability*100).toFixed(1)}%</div></div></div></div>}
          <div className="bars">{pred && Object.entries(pred.distribution||{}).map(([k,v])=><div className="bar-row" key={k}><span>{k}</span><div className="bar-track"><div className="bar-fill" style={{width:`${v*100}%`,background:STATE_COLORS[k]}}></div></div><span>{(v*100).toFixed(1)}%</span></div>)}</div>
        </div>
        <div style={{marginTop:14}} className="small muted"><strong>Limitations:</strong>
          <ul style={{margin:'6px 0 0 18px'}}>{(data?.limitations||[]).map((l,i)=><li key={i}>{l}</li>)}</ul>
        </div>
      </div>
    </div>
    <div className="panel">
      <div className="panel-header"><div><h3>Transition Counts (Audit / Feedback-updated)</h3><p>Raw counts stored in DB (seeded priors + verified feedback increments).</p></div></div>
      <div className="table-wrap"><table><thead><tr><th>From</th><th>To</th><th>Count</th></tr></thead><tbody>
        {(data?.counts||[]).map((c,i)=><tr key={i}><td><StateBadge s={c.from_state}/></td><td><StateBadge s={c.to_state}/></td><td>{c.count}</td></tr>)}
      </tbody></table></div>
    </div>
  </>;
}

function FeedbackPage({setNotice,setError,refreshStats}){
  const [preds,setPreds]=useState([]); const [feedback,setFeedback]=useState([]);
  const [predId,setPredId]=useState(''); const [verdict,setVerdict]=useState('confirmed'); const [observed,setObserved]=useState('L1');
  const [notes,setNotes]=useState(''); const [result,setResult]=useState(null); const [busy,setBusy]=useState(false);
  const load=async()=>{ try{ const [p,f]=await Promise.all([api.predictions(50), api.feedbackList()]); setPreds(p); setFeedback(f); if(!predId && p.length) setPredId(String(p[0].id)); }catch(e){} };
  useEffect(()=>{ load(); },[]);
  async function submit(e){ e.preventDefault(); setBusy(true); setError(''); try{
      const r=await api.feedback({prediction_id:Number(predId), verdict, observed_state:observed, analyst:'admin', notes});
      setResult(r); setNotice(r.message); await load(); await refreshStats();
    }catch(err){ setError(err.message);} finally{ setBusy(false);} }
  const selected = preds.find(p=>String(p.id)===String(predId));
  return <>
    <div className="split">
      <div className="panel">
        <div className="panel-header"><div><h3>Submit Analyst Feedback (Closed Loop)</h3><p>Record outcome for a prediction. Verified outcomes update Markov transition statistics (not classifier weights).</p></div></div>
        <form onSubmit={submit} style={{display:'flex',flexDirection:'column',gap:12}}>
          <label>Prediction<select value={predId} onChange={e=>setPredId(e.target.value)}>
            <option value="">Select prediction...</option>
            {preds.map(p=><option key={p.id} value={p.id}>#{p.id} - {p.device_id} - {p.predicted_state} ({short(p.created_at)})</option>)}
          </select></label>
          {selected && <div className="small muted" style={{padding:10,background:'#0f1830',borderRadius:8,border:'1px solid #243454'}}>Current: <strong>{selected.current_state}</strong> | Predicted: <strong>{selected.predicted_state}</strong> | Next (Markov): <strong>{selected.next_state}</strong> ({(selected.next_state_probability*100).toFixed(1)}%) | Action: {selected.recommended_action}</div>}
          <label>Verdict<select value={verdict} onChange={e=>setVerdict(e.target.value)}><option value="confirmed">confirmed (prediction correct)</option><option value="corrected">corrected (provide observed state)</option><option value="false_positive">false_positive (no Markov update)</option></select></label>
          <label>Observed State<select value={observed} onChange={e=>setObserved(e.target.value)}>{Object.keys(STATE_NAMES).map(s=><option key={s} value={s}>{s} - {STATE_NAMES[s]}</option>)}</select></label>
          <label>Notes<textarea rows="3" value={notes} onChange={e=>setNotes(e.target.value)} placeholder="Analyst observation / evidence..." /></label>
          <div><button className="btn primary" disabled={busy || !predId} type="submit">{busy?'Submitting...':'Submit Feedback'}</button></div>
        </form>
      </div>
      <div className="panel">
        <div className="panel-header"><div><h3>Feedback Effect</h3><p>Before/after next-state prediction for the selected transition.</p></div></div>
        {result? <div style={{display:'flex',flexDirection:'column',gap:12}}>
          <div className={result.applied_to_markov?'success':'error'}>{result.message}</div>
          <div className="kpi-row">
            <div className="kpi"><div className="k">Before next</div><div className="v" style={{color:STATE_COLORS[result.before_next_state]}}>{result.before_next_state}</div><div className="small muted">{(result.before_next_probability*100).toFixed(2)}%</div></div>
            <div className="kpi"><div className="k">After next</div><div className="v" style={{color:STATE_COLORS[result.after_next_state]}}>{result.after_next_state}</div><div className="small muted">{(result.after_next_probability*100).toFixed(2)}%</div></div>
            <div className="kpi"><div className="k">Markov updated</div><div className="v">{result.applied_to_markov?'Yes':'No'}</div></div>
          </div>
          <div className="label">After distribution (from same current state)</div>
          <div className="bars">{Object.entries(result.after_distribution||{}).map(([k,v])=><div className="bar-row" key={k}><span>{k}</span><div className="bar-track"><div className="bar-fill" style={{width:`${v*100}%`,background:STATE_COLORS[k]}}></div></div><span>{(v*100).toFixed(2)}%</span></div>)}</div>
        </div> : <div className="empty">Submit feedback to see before/after Markov effect.</div>}
      </div>
    </div>
    <div className="panel">
      <div className="panel-header"><div><h3>Feedback History</h3><p>Audit trail of analyst feedback and Markov updates</p></div></div>
      <div className="table-wrap"><table><thead><tr><th>ID</th><th>Time</th><th>Prediction</th><th>Verdict</th><th>Observed</th><th>Applied to Markov</th><th>Analyst</th><th>Notes</th></tr></thead><tbody>
        {feedback.map(f=><tr key={f.id}><td>#{f.id}</td><td>{short(f.created_at)}</td><td>#{f.prediction_id}</td><td><Badge state={f.verdict==='confirmed'?'good':f.verdict==='false_positive'?'warn':'bad'} text={f.verdict}/></td><td><StateBadge s={f.observed_state}/></td><td>{f.applied_to_markov?'Yes':'No'}</td><td>{f.analyst}</td><td className="small">{f.notes}</td></tr>)}
        {!feedback.length && <tr><td colSpan="8" className="muted">No feedback yet.</td></tr>}
      </tbody></table></div>
    </div>
  </>;
}
function MLPage({setNotice,setError}){
  const [m,setM]=useState(null); const [busy,setBusy]=useState(false);
  const load=async()=>{ try{ setM(await api.metrics()); }catch(e){ setError(e.message);} };
  useEffect(()=>{ load(); },[]);
  async function retrain(){ setBusy(true); setError(''); try{ const r=await api.train(); setNotice(`Model retrained on synthetic/demo data. Accuracy: ${(r.metrics.accuracy*100).toFixed(2)}%`); await load(); }catch(e){ setError(e.message);} finally{ setBusy(false);} }
  const cm = m?.confusion_matrix;
  const labels = cm?.labels || [];
  const matrix = cm?.matrix || [];
  return <>
    <div className="grid cards">
      <div className="card"><div className="label">Accuracy</div><div className="value" style={{color:'#7ef0b7'}}>{m? (m.accuracy*100).toFixed(2)+'%':'—'}</div><div className="sub">Held-out test split</div></div>
      <div className="card"><div className="label">Precision (weighted)</div><div className="value">{m? (m.precision_weighted*100).toFixed(2)+'%':'—'}</div><div className="sub">Weighted across L0-L4</div></div>
      <div className="card"><div className="label">Recall (weighted)</div><div className="value">{m? (m.recall_weighted*100).toFixed(2)+'%':'—'}</div><div className="sub">Weighted across L0-L4</div></div>
      <div className="card"><div className="label">F1 (weighted)</div><div className="value">{m? (m.f1_weighted*100).toFixed(2)+'%':'—'}</div><div className="sub">Rows: {m?.rows_total??'—'} (train {m?.rows_train??'—'} / test {m?.rows_test??'—'})</div></div>
    </div>
    <div className="grid" style={{gridTemplateColumns:'1fr 1fr'}}>
      <div className="panel">
        <div className="panel-header"><div><h3>Confusion Matrix</h3><p>Actual (rows) vs predicted (cols) on held-out test data.</p></div><button className="btn sm" disabled={busy} onClick={retrain}>{busy?'Training...':'Retrain (synthetic)'}</button></div>
        {m? <div className="table-wrap"><table className="matrix"><thead><tr><th>Actual \ Pred</th>{labels.map(l=><th key={l}>{l}</th>)}</tr></thead><tbody>
          {matrix.map((row,i)=><tr key={i}><th>{labels[i]}</th>{row.map((v,j)=>{ const max=Math.max(...row,1); return <td key={j} style={{background:i===j?'#163a2a':(v>0?'#3a1f28':'transparent')}}>{v}</td>; })}</tr>)}
        </tbody></table></div> : <div className="empty">Loading metrics...</div>}
        <div className="small muted" style={{marginTop:10}}>Source: {m?.data_source}. Trained: {fmt(m?.trained_at)}. {m?.notes}</div>
      </div>
      <div className="panel">
        <div className="panel-header"><div><h3>Per-Class Metrics</h3><p>Precision / Recall / F1 per risk state</p></div></div>
        <div className="table-wrap"><table><thead><tr><th>State</th><th>Name</th><th>Precision</th><th>Recall</th><th>F1</th><th>Support</th></tr></thead><tbody>
          {m && Object.entries(m.per_class||{}).map(([k,v])=><tr key={k}><td><StateBadge s={k}/></td><td>{STATE_NAMES[k]}</td><td>{(v.precision*100).toFixed(1)}%</td><td>{(v.recall*100).toFixed(1)}%</td><td>{(v.f1*100).toFixed(1)}%</td><td>{v.support}</td></tr>)}
        </tbody></table></div>
        <div style={{marginTop:14}}>
          <div className="label">Features used</div>
          <div className="small muted" style={{marginTop:6,lineHeight:1.8}}>{(m?.features||[]).join(', ')}</div>
        </div>
      </div>
    </div>
    <div className="panel">
      <div className="panel-header"><div><h3>Model & Label Mapping Transparency</h3><p>Important research/prototype notes</p></div></div>
      <div className="small" style={{lineHeight:1.8,color:'#c9d8f2'}}>
        <p><strong>Model:</strong> {m?.model || 'RandomForestClassifier (scikit-learn baseline)'} — selected for reliable one-day MVP delivery and interpretability.</p>
        <p><strong>ClassRBM note:</strong> The uploaded methodology references ClassRBM as the research method. This MVP implements a working sklearn baseline and documents a ClassRBM-inspired extension as future work; it does <em>not</em> claim an exact reproduction of the published ClassRBM results.</p>
        <p><strong>Label mapping (prototype, not native CICIDS2017):</strong> L0 Normal (BENIGN); L1 Scanning/Recon (PortScan/Patator); L2 Possible exploitation (Web attacks brute force/XSS); L3 Attack in progress (DoS/DDoS/Bot/SQLi); L4 Compromised/critical impact (Infiltration/Heartbleed). Mapping is transparent and documented in <code>backend/train_model.py</code>.</p>
        <p><strong>Data leakage prevention:</strong> train/test split is stratified and performed before evaluation; metrics reported on held-out test set only. No test rows used for training.</p>
      </div>
    </div>
  </>;
}

function SettingsPage(){
  const [health,setHealth]=useState(null); const [audit,setAudit]=useState([]);
  useEffect(()=>{ (async()=>{ try{ setHealth(await api.health()); }catch(e){ setHealth({status:'unreachable'});} try{ setAudit(await api.audit()); }catch(e){} })(); },[]);
  return <>
    <div className="grid" style={{gridTemplateColumns:'1fr 1fr'}}>
      <div className="panel">
        <div className="panel-header"><div><h3>System & Project Information</h3><p>Environment and architecture summary</p></div></div>
        <table><tbody>
          <tr><td className="muted">Project</td><td>Cloud-Fog-Edge Closed-Loop Feedback Security Risk Prediction (MVP)</td></tr>
          <tr><td className="muted">Backend</td><td>FastAPI + SQLAlchemy + SQLite</td></tr>
          <tr><td className="muted">Frontend</td><td>React + Vite + Recharts</td></tr>
          <tr><td className="muted">ML</td><td>RandomForestClassifier (sklearn baseline) + Markov Chain (L0-L4)</td></tr>
          <tr><td className="muted">API Health</td><td><Badge state={health?.status==='ok'?'good':'bad'} text={health?.status||'...'}/></td></tr>
          <tr><td className="muted">Database</td><td>{String(health?.database ?? '—')}</td></tr>
          <tr><td className="muted">Server time</td><td>{fmt(health?.time)}</td></tr>
          <tr><td className="muted">Docs</td><td><a href="/docs" target="_blank" rel="noreferrer">/docs (Swagger)</a></td></tr>
          <tr><td className="muted">Demo login</td><td>admin / admin123 (local demo only)</td></tr>
        </tbody></table>
        <div className="small muted" style={{marginTop:12}}>Security: simulated responses only; no real firewall/device blocking. Do not expose demo credentials in production. Configure secrets via environment variables.</div>
      </div>
      <div className="panel">
        <div className="panel-header"><div><h3>Risk State Legend</h3><p>Prototype L0-L4 categories</p></div></div>
        {Object.entries(STATE_NAMES).map(([k,v])=><div key={k} style={{display:'flex',gap:10,alignItems:'center',padding:'8px 0',borderBottom:'1px solid #1f2b42'}}>
          <span style={{width:10,height:10,borderRadius:99,background:STATE_COLORS[k],display:'inline-block'}}></span>
          <strong style={{width:40}}>{k}</strong><span style={{flex:1}}>{v}</span><span className="badge b-muted">{ACTIONS[k]}</span>
        </div>)}
      </div>
    </div>
    <div className="panel">
      <div className="panel-header"><div><h3>Audit Log</h3><p>System actions (simulation, analysis, prediction, feedback, alerts)</p></div></div>
      <div className="table-wrap"><table><thead><tr><th>Time</th><th>Actor</th><th>Action</th><th>Entity</th><th>ID</th><th>Details</th></tr></thead><tbody>
        {audit.map(a=><tr key={a.id}><td>{short(a.created_at)}</td><td>{a.actor}</td><td>{a.action}</td><td>{a.entity_type}</td><td>{a.entity_id}</td><td className="small muted" style={{maxWidth:420,overflow:'hidden',textOverflow:'ellipsis'}}>{JSON.stringify(a.details)}</td></tr>)}
        {!audit.length && <tr><td colSpan="6" className="muted">No audit entries yet.</td></tr>}
      </tbody></table></div>
    </div>
  </>;
}
