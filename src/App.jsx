import { useMemo, useState } from 'react'
import {
  Activity, ArrowDownRight, ArrowUpRight, Bell, Check, ChevronDown,
  Cloud, Cpu, Database, Eye, Gauge, Layers3, Menu, MoreHorizontal,
  Network, Radio, Shield, ShieldAlert, ShieldCheck, Siren, X,
} from 'lucide-react'
import {
  Area, AreaChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis,
} from 'recharts'

const trend = [
  { day: 'Mon', edge: 34, fog: 22, cloud: 18 },
  { day: 'Tue', edge: 43, fog: 28, cloud: 24 },
  { day: 'Wed', edge: 38, fog: 31, cloud: 19 },
  { day: 'Thu', edge: 56, fog: 36, cloud: 29 },
  { day: 'Fri', edge: 48, fog: 33, cloud: 25 },
  { day: 'Sat', edge: 62, fog: 42, cloud: 31 },
  { day: 'Sun', edge: 51, fog: 38, cloud: 27 },
]

const initialAlerts = [
  { id: 'ALT-2481', title: 'Repeated authentication failures', detail: 'edge-gw-07 · Singapore · 2 min ago', layer: 'Edge', level: 'Critical', icon: ShieldAlert },
  { id: 'ALT-2479', title: 'Unpatched service exposed', detail: 'fog-node-12 · Frankfurt · 18 min ago', layer: 'Fog', level: 'High', icon: Radio },
  { id: 'ALT-2474', title: 'Unusual outbound data transfer', detail: 'cloud-api-03 · Virginia · 42 min ago', layer: 'Cloud', level: 'Guarded', icon: Cloud },
]

const nodes = [
  { name: 'edge-gw-07', region: 'Singapore · APAC', layer: 'Edge', risk: 82, status: 'Investigate' },
  { name: 'fog-node-12', region: 'Frankfurt · EU', layer: 'Fog', risk: 64, status: 'Review' },
  { name: 'cloud-api-03', region: 'Virginia · US', layer: 'Cloud', risk: 39, status: 'Monitoring' },
  { name: 'edge-sensor-21', region: 'Osaka · APAC', layer: 'Edge', risk: 18, status: 'Healthy' },
]

const layers = [
  { name: 'Edge', count: '1,284', risk: 34, icon: Cpu, tone: 'mint' },
  { name: 'Fog', count: '86', risk: 27, icon: Radio, tone: 'amber' },
  { name: 'Cloud', count: '12', risk: 18, icon: Cloud, tone: 'blue' },
]

function scoreLocally(form) {
  const score = Math.round(100 * (
    0.23 * Math.min(form.failed_logins, 30) / 30
    + 0.20 * Math.min(form.patch_age_days, 90) / 90
    + 0.18 * Math.min(form.exposed_services, 20) / 20
    + 0.27 * form.anomaly_score
    + 0.12 * form.data_sensitivity / 5
  ))
  return { score, level: score >= 75 ? 'Critical' : score >= 55 ? 'High' : score >= 30 ? 'Guarded' : 'Low' }
}

function App() {
  const [layerFilter, setLayerFilter] = useState('All layers')
  const [alerts, setAlerts] = useState(initialAlerts)
  const [notice, setNotice] = useState('')
  const [mobileNav, setMobileNav] = useState(false)
  const [form, setForm] = useState({ node_id: 'edge-gw-07', layer: 'Edge', failed_logins: 18, patch_age_days: 42, exposed_services: 4, anomaly_score: 0.72, data_sensitivity: 4 })
  const [prediction, setPrediction] = useState(null)
  const [predicting, setPredicting] = useState(false)
  const visibleNodes = useMemo(() => layerFilter === 'All layers' ? nodes : nodes.filter((node) => node.layer === layerFilter), [layerFilter])

  function updateForm(event) {
    const { name, value } = event.target
    setForm((current) => ({ ...current, [name]: ['node_id', 'layer'].includes(name) ? value : Number(value) }))
  }

  async function runPrediction(event) {
    event.preventDefault()
    setPredicting(true)
    let result
    try {
      const response = await fetch('http://localhost:8000/api/predict', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(form),
      })
      if (!response.ok) throw new Error('API unavailable')
      result = await response.json()
    } catch {
      result = { ...scoreLocally(form), drivers: ['Local baseline estimate; API unavailable'], method: 'local_fallback' }
    }
    setPrediction(result)
    setPredicting(false)
  }

  async function closeAlert(alert) {
    setAlerts((current) => current.filter((item) => item.id !== alert.id))
    setNotice(`${alert.id} marked for follow-up`)
    try {
      await fetch('http://localhost:8000/api/feedback', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ prediction_id: alert.id, outcome: 'resolved', note: 'Triaged from dashboard' }),
      })
    } catch { /* Dashboard triage remains available while the API is offline. */ }
    window.setTimeout(() => setNotice(''), 3200)
  }

  return (
    <div className="app-shell">
      <aside className={`sidebar ${mobileNav ? 'sidebar-open' : ''}`}>
        <a className="brand" href="#overview" aria-label="Sentinel home">
          <span className="brand-mark"><Shield size={20} strokeWidth={2.2} /></span>
          <span className="brand-name">sentinel<span>.</span></span>
        </a>
        <div className="workspace-switch">
          <span className="workspace-icon">T</span>
          <span className="workspace-copy"><strong>Tamil Labs</strong><small>Security workspace</small></span>
          <ChevronDown size={15} />
        </div>
        <p className="nav-caption">MONITOR</p>
        <nav className="main-nav" aria-label="Main navigation">
          <a className="nav-link selected" href="#overview"><Gauge size={17} /> Overview <span className="nav-pip" /></a>
          <a className="nav-link" href="#layers"><Layers3 size={17} /> Infrastructure</a>
          <a className="nav-link" href="#alerts"><Siren size={17} /> Alerts <span className="nav-count">3</span></a>
          <a className="nav-link" href="#predictor"><Activity size={17} /> Risk predictor</a>
        </nav>
        <p className="nav-caption nav-caption-spaced">SYSTEM</p>
        <nav className="main-nav" aria-label="System navigation">
          <a className="nav-link" href="#feedback"><Database size={17} /> Feedback loop</a>
          <a className="nav-link" href="#layers"><Network size={17} /> Network map</a>
        </nav>
        <div className="sidebar-bottom">
          <div className="status-block"><span className="live-dot" /><span><strong>All systems operational</strong><small>Last synced 24 sec ago</small></span></div>
          <div className="profile-row"><div className="avatar">T</div><span><strong>Tamilarasan</strong><small>Security analyst</small></span><MoreHorizontal size={18} /></div>
        </div>
      </aside>

      {mobileNav && <button className="nav-scrim" aria-label="Close navigation" onClick={() => setMobileNav(false)} />}
      <main className="main-content" id="overview">
        <header className="topbar">
          <button className="icon-button mobile-menu" onClick={() => setMobileNav(!mobileNav)} aria-label="Toggle navigation"><Menu size={19} /></button>
          <div className="breadcrumb"><span>Workspace</span><span className="crumb-slash">/</span><strong>Overview</strong></div>
          <div className="topbar-actions"><span className="sync-label"><span className="live-dot" />Live monitoring</span><button className="icon-button notification-button" aria-label="Notifications"><Bell size={18} /><i /></button><div className="top-avatar">T</div></div>
        </header>

        <div className="page-wrap">
          <section className="page-heading">
            <div><p className="eyebrow"><span className="eyebrow-line" /> THREAT INTELLIGENCE <span className="eyebrow-dot">·</span> WED, DEC 09</p><h1>Security posture</h1><p className="heading-copy">A clear view across your distributed infrastructure.</p></div>
            <div className="heading-actions"><button className="outline-button" onClick={() => { setLayerFilter('All layers'); setNotice('View refreshed with the latest synthetic telemetry'); window.setTimeout(() => setNotice(''), 3000) }}><Activity size={15} /> Refresh view</button><button className="primary-button" onClick={() => document.getElementById('predictor').scrollIntoView({ behavior: 'smooth' })}><ShieldCheck size={16} /> Run assessment</button></div>
          </section>

          <section className="metric-grid" aria-label="Security metrics">
            <article className="metric-card metric-primary"><div className="metric-top"><span>Overall risk score</span><span className="metric-icon risk-icon"><ShieldAlert size={17} /></span></div><div className="metric-value">42<span className="metric-unit">/100</span><span className="risk-pill guarded-pill">Guarded</span></div><div className="metric-bottom"><span className="trend-down"><ArrowDownRight size={14} /> 8.4%</span><span>vs. last 7 days</span><div className="sparkline"><i /><i /><i /><i /><i /><i /><i /></div></div></article>
            <article className="metric-card"><div className="metric-top"><span>Active endpoints</span><span className="metric-icon"><Network size={17} /></span></div><div className="metric-value">1,382</div><div className="metric-bottom"><span className="trend-up"><ArrowUpRight size={14} /> 12</span><span>connected this week</span><div className="metric-foot-icon"><Cpu size={22} /></div></div></article>
            <article className="metric-card"><div className="metric-top"><span>Open incidents</span><span className="metric-icon alert-metric-icon"><Siren size={17} /></span></div><div className="metric-value">03<span className="metric-unit">needs review</span></div><div className="metric-bottom"><span className="incident-tag"><span /> 1 critical</span><span>across all layers</span><div className="metric-foot-icon coral-foot"><Bell size={20} /></div></div></article>
            <article className="metric-card"><div className="metric-top"><span>Mean response</span><span className="metric-icon"><Activity size={17} /></span></div><div className="metric-value">4.2<span className="metric-unit">min</span></div><div className="metric-bottom"><span className="trend-down"><ArrowDownRight size={14} /> 16%</span><span>faster than target</span><div className="metric-foot-icon green-foot"><ShieldCheck size={21} /></div></div></article>
          </section>

          <section className="analysis-grid">
            <article className="panel trend-panel">
              <div className="panel-heading"><div><p className="section-kicker">RISK ACTIVITY</p><h2>Risk signals over time</h2></div><button className="select-button" onClick={() => setLayerFilter(layerFilter === 'All layers' ? 'Edge' : layerFilter === 'Edge' ? 'Fog' : layerFilter === 'Fog' ? 'Cloud' : 'All layers')}>{layerFilter}<ChevronDown size={14} /></button></div>
              <div className="chart-summary"><strong>1,248</strong><span>signals analyzed</span><span className="chart-period"><span className="trend-down"><ArrowDownRight size={13} /> 6.2%</span> this week</span></div>
              <div className="chart-wrap"><ResponsiveContainer width="100%" height="100%"><AreaChart data={trend} margin={{ top: 8, right: 4, left: -26, bottom: 0 }}><defs><linearGradient id="edgeFill" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor="#2c8266" stopOpacity={0.19} /><stop offset="95%" stopColor="#2c8266" stopOpacity={0} /></linearGradient><linearGradient id="fogFill" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor="#e5a84e" stopOpacity={0.14} /><stop offset="95%" stopColor="#e5a84e" stopOpacity={0} /></linearGradient></defs><CartesianGrid vertical={false} stroke="#e9ede8" strokeDasharray="3 5" /><XAxis dataKey="day" axisLine={false} tickLine={false} tick={{ fill: '#8a958e', fontSize: 11 }} dy={9} /><Tooltip contentStyle={{ border: '1px solid #e8ece8', borderRadius: 8, fontSize: 12, boxShadow: '0 8px 24px #17251d12' }} /><Area type="monotone" dataKey="edge" name="Edge" stroke="#2c8266" fill="url(#edgeFill)" strokeWidth={2.3} /><Area type="monotone" dataKey="fog" name="Fog" stroke="#d69b45" fill="url(#fogFill)" strokeWidth={2} /><Area type="monotone" dataKey="cloud" name="Cloud" stroke="#6895ad" fill="transparent" strokeWidth={2} /></AreaChart></ResponsiveContainer></div>
              <div className="chart-legend"><span><i className="legend-edge" /> Edge</span><span><i className="legend-fog" /> Fog</span><span><i className="legend-cloud" /> Cloud</span><span className="chart-source">Illustrative telemetry</span></div>
            </article>

            <article className="panel distribution-panel" id="layers">
              <div className="panel-heading"><div><p className="section-kicker">YOUR INFRASTRUCTURE</p><h2>Layer distribution</h2></div><button className="more-button" aria-label="Layer options"><MoreHorizontal size={19} /></button></div>
              <div className="layer-total"><strong>1,382</strong><span>monitored assets</span><span className="asset-status"><i /> 99.2% healthy</span></div>
              <div className="layer-stack"><span className="stack-edge" /><span className="stack-fog" /><span className="stack-cloud" /></div>
              <div className="layer-list">{layers.map(({ name, count, risk, icon: Icon, tone }) => <button className={`layer-row ${layerFilter === name ? 'layer-row-active' : ''}`} key={name} onClick={() => setLayerFilter(layerFilter === name ? 'All layers' : name)}><span className={`layer-icon ${tone}`}><Icon size={16} /></span><span className="layer-name">{name}<small>{name === 'Edge' ? 'Devices & gateways' : name === 'Fog' ? 'Regional nodes' : 'Core services'}</small></span><span className="layer-count">{count}</span><span className="layer-risk">{risk}<small>risk</small></span></button>)}</div>
              <p className="layer-note"><span className="live-dot" /> Data updated continuously</p>
            </article>
          </section>

          <section className="lower-grid">
            <article className="panel assets-panel">
              <div className="panel-heading"><div><p className="section-kicker">ASSET WATCHLIST</p><h2>Endpoints to watch</h2></div><a className="text-link" href="#layers">View infrastructure <span>↗</span></a></div>
              <div className="table-scroll"><table><thead><tr><th>ENDPOINT</th><th>LAYER</th><th>RISK SCORE</th><th>STATUS</th><th aria-label="Action" /></tr></thead><tbody>{visibleNodes.map((node) => <tr key={node.name}><td><span className="endpoint-name">{node.name}</span><span className="endpoint-region">{node.region}</span></td><td><span className={`layer-tag tag-${node.layer.toLowerCase()}`}>{node.layer}</span></td><td><div className="risk-cell"><span className="risk-track"><i style={{ width: `${node.risk}%` }} className={node.risk > 70 ? 'risk-high' : node.risk > 45 ? 'risk-mid' : 'risk-low'} /></span><strong>{node.risk}</strong></div></td><td><span className={`endpoint-status status-${node.status.toLowerCase()}`}>{node.status}</span></td><td><button className="row-action" aria-label={`Inspect ${node.name}`} onClick={() => { setForm((current) => ({ ...current, node_id: node.name, layer: node.layer })); document.getElementById('predictor').scrollIntoView({ behavior: 'smooth' }) }}><Eye size={16} /></button></td></tr>)}</tbody></table></div>
              <div className="table-footer"><span>Showing {visibleNodes.length} of 1,382 assets</span><span className="table-foot-right">Risk combines behavior, exposure &amp; patch age</span></div>
            </article>

            <article className="panel alerts-panel" id="alerts">
              <div className="panel-heading"><div><p className="section-kicker">REQUIRES ATTENTION</p><h2>Recent alerts <span className="heading-count">{alerts.length.toString().padStart(2, '0')}</span></h2></div><button className="more-button" aria-label="Alert options"><MoreHorizontal size={19} /></button></div>
              <div className="alert-list">{alerts.length ? alerts.map((alert) => { const Icon = alert.icon; return <div className="alert-row" key={alert.id}><span className={`alert-symbol alert-${alert.level.toLowerCase()}`}><Icon size={16} /></span><div className="alert-copy"><div className="alert-title-line"><strong>{alert.title}</strong><span className={`alert-level level-${alert.level.toLowerCase()}`}>{alert.level}</span></div><span>{alert.detail}</span></div><button className="resolve-button" title="Mark for follow-up" aria-label={`Mark ${alert.id} for follow-up`} onClick={() => closeAlert(alert)}><Check size={15} /></button></div> }) : <div className="empty-alerts"><ShieldCheck size={22} /><span>You're all caught up</span></div>}</div>
              <a className="all-alerts" href="#alerts">Open alert center <span>→</span></a>
            </article>
          </section>

          <section className="panel predictor-panel" id="predictor">
            <div className="predictor-intro"><span className="predictor-icon"><Activity size={18} /></span><p className="section-kicker">CLOSED-LOOP SECURITY</p><h2>Assess endpoint risk</h2><p>Estimate exposure from observed behavior and configuration signals.</p><div className="predictor-caveat"><ShieldCheck size={14} /> Prioritize investigation; not a verdict of compromise.</div></div>
            <form className="predictor-form" onSubmit={runPrediction}>
              <label>Endpoint ID<input name="node_id" value={form.node_id} onChange={updateForm} required maxLength="80" /></label>
              <label>Layer<select name="layer" value={form.layer} onChange={updateForm}><option>Edge</option><option>Fog</option><option>Cloud</option></select></label>
              <label>Failed logins<input name="failed_logins" type="number" min="0" max="10000" value={form.failed_logins} onChange={updateForm} /></label>
              <label>Patch age (days)<input name="patch_age_days" type="number" min="0" max="3650" value={form.patch_age_days} onChange={updateForm} /></label>
              <label>Exposed services<input name="exposed_services" type="number" min="0" max="1000" value={form.exposed_services} onChange={updateForm} /></label>
              <label>Anomaly score <span className="range-value">{Number(form.anomaly_score).toFixed(2)}</span><input className="range-input" name="anomaly_score" type="range" min="0" max="1" step="0.01" value={form.anomaly_score} onChange={updateForm} /></label>
              <label>Data sensitivity<select name="data_sensitivity" value={form.data_sensitivity} onChange={updateForm}><option value="1">1 · Low</option><option value="2">2 · Limited</option><option value="3">3 · Internal</option><option value="4">4 · Sensitive</option><option value="5">5 · Critical</option></select></label>
              <button className="primary-button predict-button" disabled={predicting}><Activity size={15} /> {predicting ? 'Assessing…' : 'Calculate risk'}</button>
              {prediction && <div className="prediction-result" role="status"><span className={`risk-pill ${prediction.level === 'Critical' || prediction.level === 'High' ? 'critical-pill' : 'guarded-pill'}`}>{prediction.level}</span><strong>{prediction.score}<small>/100</small></strong><span className="prediction-method">{prediction.method === 'trained_model' ? 'Random Forest' : prediction.method === 'baseline' ? 'Baseline' : 'Local fallback'}</span><span>{prediction.drivers?.join(' · ')}</span></div>}
            </form>
          </section>

          <footer className="page-footer" id="feedback"><span><span className="live-dot" /> Sentinel monitoring active</span><span>Cloud · Fog · Edge <i /> Security risk intelligence</span></footer>
        </div>
      </main>
      {notice && <div className="toast" role="status"><Check size={16} /> {notice}<button onClick={() => setNotice('')} aria-label="Dismiss"><X size={15} /></button></div>}
    </div>
  )
}

export default App
