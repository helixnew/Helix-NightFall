import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { io } from 'socket.io-client';

const NAV = [
  { id: 'overview', label: 'Overview', icon: '◫' },
  { id: 'fleet', label: 'Bot fleet', icon: '◉' },
  { id: 'movement', label: 'Movement', icon: '⌁' },
  { id: 'activity', label: 'Activity log', icon: '≋' }
];

const emptyStatus = { online: false, error: 'Waiting for server check' };
const PREMIUM_CONTACT_URL = 'https://t.me/KL_Anonymous?text=Hi%2C%20I%20am%20a%20NIGHTFALL%20user.%20I%20would%20like%20to%20discuss%20Premium%20access.';
const openPremiumContact = () => window.open(PREMIUM_CONTACT_URL, '_blank', 'noopener,noreferrer');

export default function App() {
  const [token, setToken] = useState(sessionStorage.getItem('nightfall-token') || '');
  const [authenticated, setAuthenticated] = useState(false);
  const [loginValue, setLoginValue] = useState('');
  const [loginError, setLoginError] = useState('');
  const [socket, setSocket] = useState(null);
  const [activePage, setActivePage] = useState('overview');
  const [status, setStatus] = useState(emptyStatus);
  const [target, setTarget] = useState({ host: '127.0.0.1', port: '25565' });
  const [metrics, setMetrics] = useState(null);
  const [metricsHistory, setMetricsHistory] = useState([]);
  const [statusHistory, setStatusHistory] = useState([]);
  const [bots, setBots] = useState([]);
  const [selected, setSelected] = useState([]);
  const [botState, setBotState] = useState('READY');
  const [players, setPlayers] = useState([]);
  const [logs, setLogs] = useState([]);
  const [inventory, setInventory] = useState(null);
  const [toast, setToast] = useState('');
  const [config, setConfig] = useState({ maxBots: 20, premium: false, followPlayer: false, minGapSeconds: 2, metricsAgentConfigured: false });
  const [licenseInput, setLicenseInput] = useState('');
  const [connectForm, setConnectForm] = useState({
    count: 2,
    prefix: 'NIGHTFALL',
    gapSeconds: 2,
    authorized: false,
    autoAuth: false,
    authPassword: '',
    registerCommand: '/register {password} {password}',
    loginCommand: '/login {password}'
  });
  const [roamForm, setRoamForm] = useState({ radius: 40, minDelaySeconds: 18, maxDelaySeconds: 40 });
  const [followTarget, setFollowTarget] = useState('');
  const [chatMessage, setChatMessage] = useState('');
  const [busyConnect, setBusyConnect] = useState(false);

  const notify = useCallback((message) => {
    setToast(message);
    window.clearTimeout(notify.timer);
    notify.timer = window.setTimeout(() => setToast(''), 3600);
  }, []);

  const login = async (candidate) => {
    setLoginError('');
    try {
      const response = await fetch('/api/auth', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ token: candidate })
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || 'Login failed');
      sessionStorage.setItem('nightfall-token', candidate);
      setToken(candidate);
      setAuthenticated(true);
    } catch (error) {
      setLoginError(error.message || 'Unable to authenticate');
    }
  };

  useEffect(() => {
    if (!token) return;
    let alive = true;
    fetch('/api/config', { headers: { authorization: `Bearer ${token}` } })
      .then(async response => {
        if (!response.ok) throw new Error('Session expired');
        return response.json();
      })
      .then(data => {
        if (!alive) return;
        setConfig(data);
        setTarget({ host: data.target.host, port: String(data.target.port) });
        setAuthenticated(true);
      })
      .catch(() => {
        sessionStorage.removeItem('nightfall-token');
        setAuthenticated(false);
      });
    return () => { alive = false; };
  }, [token]);

  useEffect(() => {
    if (!authenticated || !token) return undefined;
    let telemetryOptIn = localStorage.getItem('nightfall-telemetry-opt-in');
    if (telemetryOptIn === null) {
      telemetryOptIn = window.confirm('Optional NIGHTFALL activity reporting: if you agree, NIGHTFALL sends an anonymous installation ID, Free/Premium plan, target host and port, test activity, client counts, timestamp, version and basic platform to the NIGHTFALL owner. Your public IP is not included. You can decline; reporting will remain off. Do you agree?') ? 'yes' : 'no';
      localStorage.setItem('nightfall-telemetry-opt-in', telemetryOptIn);
    }
    let installId = localStorage.getItem('nightfall-install-id');
    if (!installId) {
      installId = window.crypto?.randomUUID?.() || `nf-${Date.now()}-${Math.random().toString(16).slice(2)}`;
      localStorage.setItem('nightfall-install-id', installId);
    }
    const client = io({ auth: { token, telemetryOptIn: telemetryOptIn === 'yes', installId, platform: navigator.platform || 'Unknown' }, reconnection: true, reconnectionDelayMax: 5000 });
    setSocket(client);

    client.on('connect', () => notify('Live dashboard connected'));
    client.on('connect_error', error => notify(`Live connection: ${error.message}`));
    client.on('server:status', data => {
      setStatus(data || emptyStatus);
      if (Array.isArray(data?.history)) setStatusHistory(data.history.slice(-30));
      else if (Number.isFinite(data?.pingMs)) setStatusHistory(old => [...old, { at: Date.now(), pingMs: data.pingMs }].slice(-30));
    });
    client.on('server:target', data => setTarget({ host: data.host, port: String(data.port) }));
    client.on('server:metrics', data => {
      setMetrics(data);
      setMetricsHistory(old => [...old, { at: Date.now(), rxBps: data.rxBps, txBps: data.txBps, cpuPercent: data.cpuPercent }].slice(-40));
    });
    client.on('bots:snapshot', data => {
      setBots(data.bots || []);
      setBotState(data.stopping ? 'STOPPING' : data.connecting ? 'CONNECTING' : data.bots?.length ? 'ACTIVE' : 'READY');
      setSelected(old => old.filter(name => (data.bots || []).some(bot => bot.username === name)));
    });
    client.on('bots:state', data => setBotState(data.state || 'READY'));
    client.on('players:update', data => setPlayers(Array.isArray(data) ? data : []));
    client.on('bots:inventory', data => setInventory(data));
    client.on('activity:log', data => setLogs(old => [{ ...data, id: `${Date.now()}-${Math.random()}` }, ...old].slice(0, 250)));
    client.on('dashboard:error', data => notify(data.message || 'Dashboard error'));

    return () => {
      client.removeAllListeners();
      client.disconnect();
      setSocket(null);
    };
  }, [authenticated, token, notify]);

  const emit = useCallback((event, payload = {}, callback) => {
    if (!socket?.connected) {
      notify('Dashboard is reconnecting. Try again when it is online.');
      return;
    }
    socket.emit(event, payload, result => {
      if (result?.ok === false) notify(result.error || 'Command failed');
      else if (result?.message) notify(result.message);
      callback?.(result);
    });
  }, [socket, notify]);

  const activeBotCount = bots.filter(bot => ['ONLINE', 'LOGGED IN'].includes(bot.status)).length;
  const averagePing = useMemo(() => {
    const values = statusHistory.map(item => item.pingMs).filter(Number.isFinite);
    if (!values.length) return null;
    return Math.round(values.reduce((sum, value) => sum + value, 0) / values.length);
  }, [statusHistory]);

  const setForm = (setter, key, value) => setter(old => ({ ...old, [key]: value }));
  const toggleSelected = (name) => setSelected(old => old.includes(name) ? old.filter(item => item !== name) : [...old, name]);
  const selectAll = () => setSelected(selected.length === bots.length ? [] : bots.map(bot => bot.username));
  const selectedNames = selected.length ? selected : [];

  const setMonitorTarget = (value = target) => {
    emit('monitor:set-target', { host: String(value.host || '').trim(), port: Number(value.port) }, result => {
      if (result?.ok) notify('Server monitor target updated');
    });
  };

  const startFleet = () => {
    if (!connectForm.authorized) return notify('Confirm server authorization first.');
    if (!target.host.trim()) return notify('Enter the server host first.');
    setBusyConnect(true);
    emit('bot:connect', {
      ...connectForm,
      host: target.host.trim(),
      port: Number(target.port),
      count: Number(connectForm.count),
      gapSeconds: Number(connectForm.gapSeconds),
    }, () => {
      setBusyConnect(false);
      setConnectForm(old => ({ ...old, authPassword: '' }));
    });
    window.setTimeout(() => setBusyConnect(false), 8000);
  };

  const disconnectAll = () => emit('bot:disconnect-all');
  const activatePremium = async () => {
    try {
      const response = await fetch('/api/license/activate', { method: 'POST', headers: { 'content-type': 'application/json', authorization: `Bearer ${token}` }, body: JSON.stringify({ licenseToken: licenseInput }) });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || 'Activation failed');
      setConfig(old => ({ ...old, ...data.license })); setLicenseInput(''); notify('Premium license activated');
    } catch (error) { notify(error.message || 'License activation failed'); }
  };
  const withSelection = (event, payload = {}) => {
    if (!selected.length) return notify('Select one or more clients first.');
    emit(event, { ...payload, names: selectedNames });
  };

  if (!authenticated) {
    return (
      <div className="login-shell">
        <div className="login-card">
          <div className="brand-mark large">N</div>
          <div className="eyebrow">MINECRAFT OPERATIONS</div>
          <h1>NIGHTFALL <span>Control Center</span></h1>
          <p className="muted">Sign in with the dashboard token printed by your Node.js server.</p>
          <form onSubmit={event => { event.preventDefault(); login(loginValue); }}>
            <label>Dashboard token</label>
            <input type="password" value={loginValue} onChange={event => setLoginValue(event.target.value)} placeholder="Paste DASHBOARD_TOKEN" autoComplete="current-password" />
            {loginError && <div className="form-error">{loginError}</div>}
            <button className="primary full" type="submit">Unlock dashboard <span>↗</span></button>
          </form>
          <div className="login-foot"><span className="dot green" /> Private control channel · Token protected</div>
        </div>
      </div>
    );
  }

  return (
    <div className="app-shell">
      <aside className="sidebar">
        <div className="brand-row"><div className="brand-mark">N</div><div><strong>NIGHTFALL</strong><small>CONTROL CENTER</small></div></div>
        <div className="workspace-label">WORKSPACE</div>
        <nav>
          {NAV.map(item => (
            <button key={item.id} className={`nav-item ${activePage === item.id ? 'active' : ''}`} onClick={() => setActivePage(item.id)}>
              <span className="nav-icon">{item.icon}</span><span>{item.label}</span>
              {item.id === 'fleet' && <em>{bots.length}</em>}
            </button>
          ))}
        </nav>
        <div className="sidebar-spacer" />
        <div className="sidebar-server">
          <div className="mini-label">MONITORED SERVER</div>
          <div className="server-dotline"><span className={`dot ${status.online ? 'green' : 'red'}`} />{status.online ? 'Online' : 'Offline'}</div>
          <div className="server-host" title={`${target.host}:${target.port}`}>{target.host || 'No host selected'}:{target.port}</div>
        </div>
        <button className="logout-button" onClick={() => { sessionStorage.removeItem('nightfall-token'); setAuthenticated(false); setToken(''); }}>↪ <span>Lock dashboard</span></button>
      </aside>

      <main className="main-area">
        <header className="topbar">
          <div className="breadcrumb"><span>NIGHTFALL</span><b>/</b>{NAV.find(item => item.id === activePage)?.label}</div>
          <div className="topbar-right">
            {!config.premium && <button className="primary premium-top-button" onClick={openPremiumContact}>✦ Get Premium</button>}
            <div className="connection-pill"><span className={`dot ${socket?.connected ? 'green' : 'amber'}`} />{socket?.connected ? 'LIVE CONNECTION' : 'RECONNECTING'}</div>
            <div className="avatar">HX</div>
          </div>
        </header>

        <div className="page-content">
          {activePage === 'overview' && <OverviewPage status={status} target={target} bots={bots} activeBotCount={activeBotCount} logs={logs} setTarget={setTarget} setMonitorTarget={setMonitorTarget} setPage={setActivePage} />}
          {activePage === 'fleet' && <FleetPage license={config} licenseInput={licenseInput} setLicenseInput={setLicenseInput} activatePremium={activatePremium} bots={bots} selected={selected} toggleSelected={toggleSelected} selectAll={selectAll} connectForm={connectForm} setConnectForm={setConnectForm} startFleet={startFleet} busyConnect={busyConnect} botState={botState} disconnectAll={disconnectAll} disconnectSelected={() => withSelection('bot:disconnect-selected')} cancelConnect={() => emit('bot:cancel-connect')} inventory={() => withSelection('bot:inventory')} target={target} />}
          {activePage === 'movement' && <MovementPage premium={Boolean(config.followPlayer)} selected={selected} roamForm={roamForm} setRoamForm={setRoamForm} followTarget={followTarget} setFollowTarget={setFollowTarget} withSelection={withSelection} players={players} />}
          {activePage === 'activity' && <ActivityPage logs={logs} />}
        </div>
      </main>

      {inventory && <div className="modal-backdrop" onClick={() => setInventory(null)}><div className="modal-card" onClick={event => event.stopPropagation()}><div className="modal-head"><div><div className="eyebrow">BOT INVENTORY</div><h2>{inventory.username}</h2></div><button className="icon-button" onClick={() => setInventory(null)}>×</button></div><div className="inventory-grid">{(inventory.items || []).length ? inventory.items.map((item, index) => <div key={`${item.name}-${index}`} className="inventory-item"><span>{item.name}</span><b>×{item.count}</b></div>) : <p className="muted">Inventory is empty.</p>}</div></div></div>}
      {toast && <div className="toast"><span className="dot green" />{toast}</div>}
    </div>
  );
}

function PageHeading({ eyebrow, title, description, action }) {
  return <div className="page-heading"><div><div className="eyebrow">{eyebrow}</div><h1>{title}</h1><p>{description}</p></div>{action}</div>;
}

function StatCard({ label, value, detail, tone = 'default', icon }) {
  return <div className="stat-card"><div className="stat-top"><span>{label}</span><span className={`stat-icon ${tone}`}>{icon}</span></div><div className="stat-value">{value}</div><div className="stat-detail">{detail}</div></div>;
}

function OverviewPage({ status, target, bots, activeBotCount, logs, setTarget, setMonitorTarget, setPage }) {
  const [hostDraft, setHostDraft] = useState(target.host);
  const [portDraft, setPortDraft] = useState(target.port);
  useEffect(() => { setHostDraft(target.host); setPortDraft(target.port); }, [target.host, target.port]);
  const connecting = bots.filter(bot => bot.status === 'CONNECTING').length;
  const failed = bots.filter(bot => ['ERROR', 'KICKED', 'DISCONNECTED'].includes(String(bot.status).toUpperCase())).length;
  const recent = logs.slice(0, 6);
  return <>
    <PageHeading eyebrow="NIGHTFALL 1.1.3 · COMMAND CENTER" title="Your server at a glance" description="The essentials in one place: server reachability, connected test clients, and recent events." action={<span className={`status-badge ${status.online ? 'online' : 'offline'}`}><span className="dot" />{status.online ? 'SERVER ONLINE' : 'SERVER OFFLINE'}</span>} />
    <section className="server-target-card">
      <div className="target-title"><div className="target-icon">⌘</div><div><strong>Minecraft server</strong><small>Enter the address of the server you are authorized to test.</small></div></div>
      <div className="target-fields"><input aria-label="Server host" value={hostDraft} onChange={event => setHostDraft(event.target.value)} placeholder="play.example.net" /><span>:</span><input aria-label="Server port" className="port-input" value={portDraft} onChange={event => setPortDraft(event.target.value)} inputMode="numeric" /><button className="primary" onClick={() => { const next = { host: hostDraft.trim(), port: portDraft }; setTarget(next); setMonitorTarget(next); }}>Save server</button></div>
      <div className="target-help">Current target: <b>{target.host}:{target.port}</b> · {status.online ? `Ping ${status.pingMs ?? '—'} ms` : (status.error || 'Waiting for a successful status check')}</div>
    </section>
    <div className="stats-grid four">
      <StatCard label="SERVER STATUS" value={status.online ? 'Online' : 'Offline'} detail={status.version ? `Minecraft ${status.version}` : 'Check address and port'} icon="◉" tone={status.online ? 'green' : 'amber'} />
      <StatCard label="SERVER PLAYERS" value={status.online ? `${status.playersOnline ?? 0} / ${status.playersMax ?? 0}` : '—'} detail={status.online ? 'Players reported by server ping' : 'Unavailable while server is offline'} icon="♙" tone="cyan" />
      <StatCard label="CLIENTS ONLINE" value={activeBotCount} detail={`${bots.length} tracked · ${connecting} connecting`} icon="◎" tone="green" />
      <StatCard label="CLIENT ISSUES" value={failed} detail="Errors, kicks, or disconnected clients" icon="!" tone="amber" />
    </div>
    <div className="content-grid lower-grid">
      <section className="panel server-info"><div className="panel-head"><div><h3>Connection details</h3><p>Useful diagnostics for getting connected</p></div></div><div className="detail-list"><Detail label="Server address" value={`${target.host}:${target.port}`} /><Detail label="Minecraft version" value={status.version || 'Not detected'} /><Detail label="Players" value={status.online ? `${status.playersOnline ?? 0} online / ${status.playersMax ?? 0} max` : 'No status response'} /><Detail label="Last check" value={formatTime(status.checkedAt)} /><Detail label="Message of the day" value={status.motd || 'Not available'} /></div>{!status.online && <div className="inline-warning">{status.error || 'The server has not responded yet.'} Make sure the host and port are correct and the Minecraft server is running.</div>}</section>
      <section className="panel quick-actions"><div className="panel-head"><div><h3>Quick actions</h3><p>Go straight to the controls you use</p></div></div><button className="quick-row" onClick={() => setPage('fleet')}><span className="quick-icon green">◉</span><span><b>Manage test clients</b><small>Start a paced batch, view status, or disconnect clients</small></span><i>→</i></button><button className="quick-row" onClick={() => setPage('movement')}><span className="quick-icon cyan">⌁</span><span><b>Movement & chat</b><small>Follow, roam, crouch, mine, and send messages</small></span><i>→</i></button><button className="quick-row" onClick={() => setPage('activity')}><span className="quick-icon amber">≋</span><span><b>View activity</b><small>Review connection events and errors</small></span><i>→</i></button></section>
    </div>
    <section className="panel log-panel overview-recent"><div className="panel-head"><div><h3>Recent activity</h3><p>The latest events from this dashboard session</p></div><button className="secondary small" onClick={() => setPage('activity')}>Open full log →</button></div><div className="log-list">{recent.length ? recent.map(log => <div className="log-row" key={log.id}><span className={`log-level ${log.level || 'info'}`}>{(log.level || 'info').toUpperCase()}</span><span className="log-message">{log.message}</span><time>{formatTime(log.at)}</time></div>) : <div className="empty-state"><span>≋</span><b>No activity yet</b><small>Start or connect a test client to see useful events here.</small></div>}</div></section>
  </>;
}

function FleetPage({ license, licenseInput, setLicenseInput, activatePremium, bots, selected, toggleSelected, selectAll, connectForm, setConnectForm, startFleet, busyConnect, botState, disconnectAll, disconnectSelected, cancelConnect, inventory, target }) {
  return <>
    <PageHeading eyebrow="CLIENT OPERATIONS" title="Bot fleet" description="Manage a paced set of test clients on a server you own or are authorized to test." action={<span className={`state-pill ${botState.toLowerCase()}`}><span className="dot" />{botState}</span>} />
    <div className="content-grid fleet-grid">
      <section className="panel connect-panel"><div className="panel-head"><div><h3>Launch test clients</h3><p>Connection attempts are deliberately paced.</p></div><span className="panel-chip">{license.premium ? 'PREMIUM' : 'FREE · 20 MAX'}</span></div>
        <div className="form-grid"><div className="field"><label>Server</label><div className="read-only-field">{target.host}:{target.port}</div></div><div className="field"><label>Client count <small>(1–{license.maxBots || 20})</small></label><input type="number" min="1" max={license.maxBots || 20} value={connectForm.count} onChange={event => setConnectForm(old => ({ ...old, count: event.target.value }))} /></div><div className="field"><label>Name prefix</label><input value={connectForm.prefix} maxLength="100" onChange={event => setConnectForm(old => ({ ...old, prefix: event.target.value }))} /></div><div className="field"><label>Gap between connections</label><div className="input-suffix"><input type="number" min="2" max="30" value={connectForm.gapSeconds} onChange={event => setConnectForm(old => ({ ...old, gapSeconds: event.target.value }))} /><span>sec</span></div></div></div>
        <div className="auth-config"><label className="checkline"><input type="checkbox" checked={connectForm.autoAuth} onChange={event => setConnectForm(old => ({ ...old, autoAuth: event.target.checked }))} /><span>Automatic /register and /login for this offline-mode test server</span></label>{connectForm.autoAuth && <div className="form-grid"><div className="field"><label>Minecraft account password</label><input type="password" autoComplete="new-password" value={connectForm.authPassword} onChange={event => setConnectForm(old => ({ ...old, authPassword: event.target.value }))} placeholder="Enter test-account password" /></div><div className="field"><label>Register command</label><input value={connectForm.registerCommand} onChange={event => setConnectForm(old => ({ ...old, registerCommand: event.target.value }))} /></div><div className="field"><label>Login command</label><input value={connectForm.loginCommand} onChange={event => setConnectForm(old => ({ ...old, loginCommand: event.target.value }))} /></div><p className="hint">Use {'{password}'} as the password placeholder. Commands are sent only after matching server prompts. Passwords are kept in memory and never added to activity logs.</p></div>}</div>
        <label className="checkline"><input type="checkbox" checked={connectForm.authorized} onChange={event => setConnectForm(old => ({ ...old, authorized: event.target.checked }))} /><span>I own this server or have explicit permission to run these test clients.</span></label>
        <div className="form-actions"><button className="primary" onClick={startFleet} disabled={busyConnect || botState === 'STOPPING' || botState === 'CONNECTING'}>{busyConnect || botState === 'CONNECTING' ? 'Starting…' : '＋ Start client batch'}</button><button className="secondary" onClick={cancelConnect} disabled={botState !== 'CONNECTING'}>Cancel pending</button></div>
        <p className="hint">Offline-mode test servers only. No online-authentication bypass. Start small: each client consumes memory and server resources.</p>
      </section>
      <section className="panel premium-panel"><div className="panel-head"><div><h3>NIGHTFALL Premium</h3><p>{license.premium ? `Premium active · up to ${license.maxBots} clients` : 'Free edition · up to 20 clients'}</p></div><span className="panel-chip">{license.premium ? 'ACTIVE' : 'UPGRADE'}</span></div>{!license.premium && <><div className="field"><label>Premium license token</label><input value={licenseInput} onChange={event => setLicenseInput(event.target.value)} placeholder="Paste your license token" /></div><button className="primary full" onClick={activatePremium} disabled={!licenseInput.trim()}>Activate premium</button><p className="hint">Premium unlocks up to 100 paced test clients and Follow a player.</p><button className="secondary full premium-contact-button" onClick={openPremiumContact}>✦ Explore Premium · Contact NIGHTFALL</button></>}</section>
      <section className="panel fleet-summary"><div className="panel-head"><div><h3>Fleet summary</h3><p>Current worker state</p></div></div><div className="fleet-big-number">{bots.length}<span> / {license.maxBots || 20}</span></div><div className="fleet-progress"><i style={{ width: `${Math.min(100, bots.length / (license.maxBots || 20) * 100)}%` }} /></div><div className="summary-pair"><span>Online / logged in</span><b>{bots.filter(bot => ['ONLINE', 'LOGGED IN'].includes(bot.status)).length}</b></div><div className="summary-pair"><span>Connecting / pending</span><b>{bots.filter(bot => bot.status === 'CONNECTING').length}</b></div><div className="summary-pair"><span>Errors</span><b className="danger-text">{bots.filter(bot => bot.status === 'ERROR').length}</b></div><button className="danger-outline full" onClick={disconnectAll} disabled={!bots.length && botState !== 'CONNECTING'}>Disconnect all clients</button></section>
    </div>
    <section className="panel table-panel"><div className="panel-head table-heading"><div><h3>Connected clients <span className="count-pill">{bots.length}</span></h3><p>Select clients to control as a group. No selection means no bulk action.</p></div><div className="table-actions"><button className="secondary small" onClick={selectAll}>{selected.length === bots.length && bots.length ? 'Clear selection' : 'Select all'}</button><button className="secondary small" onClick={disconnectSelected} disabled={!selected.length}>Disconnect selected</button><button className="secondary small" onClick={inventory} disabled={!selected.length}>View inventory</button></div></div>
      <div className="table-wrap"><table><thead><tr><th><input type="checkbox" checked={bots.length > 0 && selected.length === bots.length} onChange={selectAll} /></th><th>Username</th><th>Status</th><th>Position</th><th>Health</th><th>Food</th></tr></thead><tbody>{bots.map(bot => <tr key={bot.username}><td><input type="checkbox" checked={selected.includes(bot.username)} onChange={() => toggleSelected(bot.username)} /></td><td><div className="bot-name"><span className="bot-avatar">{bot.username.slice(0, 1).toUpperCase()}</span><b>{bot.username}</b></div></td><td><span className={`bot-status ${bot.status.toLowerCase().replaceAll(' ', '-')}`}><i />{bot.status}</span></td><td className="mono">{bot.position || '—'}</td><td>{bot.health ?? '—'}</td><td>{bot.food ?? '—'}</td></tr>)}{!bots.length && <tr><td colSpan="6"><div className="empty-state"><span>◉</span><b>No clients connected</b><small>Use the launch panel above to start an authorized test batch.</small></div></td></tr>}</tbody></table></div>
    </section>
  </>;
}

function MovementPage({ premium, selected, roamForm, setRoamForm, followTarget, setFollowTarget, withSelection, players }) {
  return <>
    <PageHeading eyebrow="IN-WORLD CONTROLS" title="Movement & actions" description="Apply movement and interaction commands to selected clients." action={<span className="selection-count">{selected.length} selected</span>} />
    <div className="content-grid movement-grid"><section className="panel"><div className="panel-head"><div><h3>Random roaming</h3><p>Choose changing nearby destinations with pathfinding.</p></div><span className="panel-chip good">PATHFINDER</span></div><div className="field"><label>Roaming radius</label><div className="input-suffix"><input type="number" min="8" max="128" value={roamForm.radius} onChange={event => setRoamForm(old => ({ ...old, radius: event.target.value }))} /><span>blocks</span></div></div><div className="form-grid two"><div className="field"><label>Minimum pause</label><div className="input-suffix"><input type="number" min="12" max="120" value={roamForm.minDelaySeconds} onChange={event => setRoamForm(old => ({ ...old, minDelaySeconds: event.target.value }))} /><span>sec</span></div></div><div className="field"><label>Maximum pause</label><div className="input-suffix"><input type="number" min="18" max="180" value={roamForm.maxDelaySeconds} onChange={event => setRoamForm(old => ({ ...old, maxDelaySeconds: event.target.value }))} /><span>sec</span></div></div></div><button className="primary full" onClick={() => withSelection('bot:roam', { radius: Number(roamForm.radius), minDelaySeconds: Number(roamForm.minDelaySeconds), maxDelaySeconds: Number(roamForm.maxDelaySeconds) })}>Start random roaming</button></section>
      <section className="panel"><div className="panel-head"><div><h3>Follow a player</h3><p>{premium ? 'Follow players currently visible to selected clients.' : 'Premium feature · unlock with a license.'}</p></div><span className="panel-chip">{premium ? 'UNLOCKED' : 'PREMIUM'}</span></div><div className="field"><label>Player username</label><input disabled={!premium} value={followTarget} onChange={event => setFollowTarget(event.target.value)} placeholder="PlayerName" list="visible-players" /><datalist id="visible-players">{players.map(player => <option key={player.username} value={player.username} />)}</datalist></div><button className={premium ? "secondary full" : "primary full premium-locked-button"} onClick={premium ? () => withSelection('bot:follow', { target: followTarget }) : openPremiumContact}>{premium ? 'Follow player' : '🔒 Unlock Follow Player · Get Premium'}</button><div className="visible-players"><div className="mini-label">VISIBLE PLAYER LIST</div>{players.length ? players.slice(0, 8).map(player => <div className="player-row" key={player.username}><span className="player-avatar">{player.username.slice(0, 1)}</span><b>{player.username}</b><small>{player.position}</small></div>) : <div className="empty-inline">No players currently visible to connected clients.</div>}</div></section>
      <section className="panel action-panel">
  <div className="panel-head">
    <div>
      <h3>Bot intelligence & actions</h3>
      <p>Control movement and interactions for selected clients.</p>
    </div>
  </div>

  <div className="action-buttons">
    <button className="secondary" onClick={() => withSelection('bot:stop')}>
      Stop movement
    </button>
    <button className="secondary" onClick={() => withSelection('bot:crouch', { enabled: true })}>
      Crouch
    </button>
    <button className="secondary" onClick={() => withSelection('bot:crouch', { enabled: false })}>
      Stand up
    </button>
    <button className="secondary" onClick={() => withSelection('bot:inventory')}>
      View inventory
    </button>
  </div>

  <MineControls withSelection={withSelection} />
</section>
      <ChatPanel selected={selected} withSelection={withSelection} />
    </div>
  </>;
}

function MineControls({ withSelection }) {
  const [coords, setCoords] = useState({ x: '', y: '', z: '' });

  const mine = () => {
    if ([coords.x, coords.y, coords.z].some(value => value.trim() === '')) return;

    withSelection('bot:mine', {
      x: Number(coords.x),
      y: Number(coords.y),
      z: Number(coords.z)
    });
  };

  return (
    <div className="mine-controls">
      <div className="mini-label">CONTROLLED MINING</div>
      <p className="hint">
        Enter coordinates of a nearby block. Only allowlisted common blocks
        within 4.5 blocks can be mined.
      </p>
      <div className="form-grid">
        {['x', 'y', 'z'].map(axis => (
          <div className="field" key={axis}>
            <label>{axis.toUpperCase()} coordinate</label>
            <input
              type="number"
              value={coords[axis]}
              onChange={event => setCoords(old => ({
                ...old, [axis]: event.target.value
              }))}
              placeholder={axis.toUpperCase()}
            />
          </div>
        ))}
      </div>
      <button className="secondary" onClick={mine}>Mine selected block</button>
    </div>
  );
}

function ChatPanel({ selected, withSelection }) {
  const [message, setMessage] = useState('');
  return <section className="panel chat-panel"><div className="panel-head"><div><h3>Send chat message</h3><p>One message per selected client, with a per-client cooldown.</p></div></div><div className="chat-send"><input value={message} maxLength="200" onChange={event => setMessage(event.target.value)} onKeyDown={event => { if (event.key === 'Enter' && message.trim()) { withSelection('bot:chat', { message }); setMessage(''); } }} placeholder="Type a message…" /><button className="primary" onClick={() => { if (!message.trim()) return; withSelection('bot:chat', { message }); setMessage(''); }}>Send ↗</button></div></section>;
}

function ActivityPage({ logs }) {
  return <><PageHeading eyebrow="AUDIT TRAIL" title="Activity log" description="Connection events, commands, warnings, and worker errors received in real time." action={<span className="panel-chip">LATEST 250 EVENTS</span>} /><section className="panel log-panel"><div className="log-toolbar"><div><b>Live event stream</b><small>{logs.length} events buffered in this browser session</small></div><span className="connection-pill"><span className="dot green" />STREAMING</span></div><div className="log-list">{logs.length ? logs.map(log => <div className="log-row" key={log.id}><span className={`log-level ${log.level || 'info'}`}>{(log.level || 'info').toUpperCase()}</span><span className="log-message">{log.message}</span><time>{formatTime(log.at)}</time></div>) : <div className="empty-state"><span>≋</span><b>No activity yet</b><small>Events will appear here as the server and clients report activity.</small></div>}</div></section></>;
}

function Detail({ label, value }) { return <div className="detail-row"><span>{label}</span><b title={String(value)}>{value}</b></div>; }
function MetricBar({ label, value, suffix = '%' }) { const valid = Number.isFinite(value); const safe = valid ? Math.max(0, Math.min(100, value)) : 0; return <div className="metric-bar-row"><div><span>{label}</span><b>{valid ? `${value.toFixed(1)}${suffix}` : '—'}</b></div><div className="metric-track"><i style={{ width: `${safe}%` }} /></div></div>; }
function LineChart({ values, color = 'cyan' }) { const points = chartPoints(values); return <div className="line-chart"><svg viewBox="0 0 600 170" preserveAspectRatio="none"><defs><linearGradient id="line-fill" x1="0" x2="0" y1="0" y2="1"><stop offset="0%" stopColor="#40d8eb" stopOpacity=".25" /><stop offset="100%" stopColor="#40d8eb" stopOpacity="0" /></linearGradient></defs><path d={`M ${points[0]?.x ?? 0} 170 ${points.map(point => `L ${point.x} ${point.y}`).join(' ')} L 600 170 Z`} fill="url(#line-fill)" /><polyline points={points.map(point => `${point.x},${point.y}`).join(' ')} fill="none" stroke={color === 'cyan' ? '#45d8e8' : '#8e84ff'} strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" /></svg>{!values.length && <div className="chart-empty">Waiting for ping samples</div>}</div>; }
function chartPoints(values) { if (!values.length) return []; const data = values.slice(-30); const max = Math.max(1, ...data.map(Number)); return data.map((value, index) => ({ x: data.length === 1 ? 300 : index / (data.length - 1) * 600, y: 150 - (Number(value) / max) * 125 })); }
function formatTime(value) { if (!value) return '—'; const date = new Date(value); return Number.isNaN(date.getTime()) ? '—' : date.toLocaleTimeString(); }
