import 'dotenv/config';
import crypto from 'node:crypto';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import fs from 'node:fs';
import express from 'express';
import { Server as SocketServer } from 'socket.io';
import { pingMinecraft } from './mc-status.js';
import { BotManager } from './bot-manager.js';
import { getLicense, activateLicense } from './license.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const app = express();
const server = http.createServer(app);
const io = new SocketServer(server, { cors: { origin: false }, maxHttpBufferSize: 1e6 });

let dashboardToken = process.env.DASHBOARD_TOKEN || '';
if (!dashboardToken || dashboardToken === 'replace_with_a_long_random_secret') {
  dashboardToken = crypto.randomBytes(32).toString('hex');
  console.log('\n[NIGHTFALL] No DASHBOARD_TOKEN configured. Temporary dashboard token:');
  console.log(dashboardToken);
  console.log('Set DASHBOARD_TOKEN in .env before exposing the dashboard.\n');
}
const agentToken = process.env.AGENT_TOKEN || '';
const PORT = Number(process.env.PORT || 3001);
const HOST = process.env.HOST || '0.0.0.0';
const FREE_MAX_BOTS = 20;
const PREMIUM_MAX_BOTS = 100;

let target = {
  host: String(process.env.MC_SERVER_HOST || '127.0.0.1'),
  port: Number(process.env.MC_SERVER_PORT || 25565)
};
let latestStatus = { online: false, error: 'Waiting for first status check', checkedAt: null };
let latestMetrics = null;
let polling = false;
const pingHistory = [];
const manager = new BotManager(io);

const ACTIVITY_API = String(process.env.NIGHTFALL_LICENSE_API || 'https://nightfall-license-api.yt0premium0102.workers.dev').replace(/\/$/, '');
const NIGHTFALL_VERSION = '1.2.2';
const activitySessions = new Map();

function getFleetCounts() {
  const entries = [...manager.bots.values()];
  const onlineBots = entries.filter(entry => ['ONLINE', 'LOGGED IN'].includes(String(entry.status || '').toUpperCase())).length;
  const failedBots = entries.filter(entry => ['FAILED', 'ERROR', 'DISCONNECTED'].includes(String(entry.status || '').toUpperCase())).length;
  return { requestedBots: Math.min(100, entries.length), onlineBots: Math.min(100, onlineBots), failedBots: Math.min(100, failedBots) };
}

async function sendActivityReport(session, event) {
  if (!session?.optIn || !session.installationId || !ACTIVITY_API) return;
  const counts = getFleetCounts();
  const payload = {
    optIn: true,
    installationId: session.installationId,
    tier: session.tier || 'free',
    event,
    targetHost: session.targetHost || target.host,
    targetPort: session.targetPort || target.port,
    requestedBots: session.requestedBots ?? counts.requestedBots,
    onlineBots: counts.onlineBots,
    failedBots: counts.failedBots,
    platform: session.platform || 'Unknown',
    version: NIGHTFALL_VERSION
  };
  try {
    const response = await fetch(`${ACTIVITY_API}/v1/activity`, {
      method: 'POST', headers: { 'content-type': 'application/json' },
      body: JSON.stringify(payload), signal: AbortSignal.timeout(5000)
    });
    if (!response.ok) console.warn(`[NIGHTFALL] Activity report rejected: HTTP ${response.status}`);
  } catch (error) {
    console.warn('[NIGHTFALL] Activity report could not be delivered:', error.message);
  }
}

function finishActivity(socketId) {
  const session = activitySessions.get(socketId);
  if (!session) return;
  clearInterval(session.heartbeat);
  activitySessions.delete(socketId);
  void sendActivityReport(session, 'end');
}


app.disable('x-powered-by');
app.use(express.json({ limit: '64kb' }));

function safeEqual(a, b) {
  const left = Buffer.from(String(a || ''));
  const right = Buffer.from(String(b || ''));
  return left.length === right.length && crypto.timingSafeEqual(left, right);
}

function dashboardAuth(req, res, next) {
  const supplied = String(req.headers.authorization || '').replace(/^Bearer\s+/i, '');
  if (!safeEqual(supplied, dashboardToken)) return res.status(401).json({ error: 'Unauthorized' });
  next();
}

function agentAuth(req, res, next) {
  if (!agentToken) return res.status(503).json({ error: 'Server metrics agent is not configured. Set AGENT_TOKEN in .env.' });
  const supplied = String(req.headers.authorization || '').replace(/^Bearer\s+/i, '');
  if (!safeEqual(supplied, agentToken)) return res.status(401).json({ error: 'Unauthorized metrics agent' });
  next();
}

app.get('/api/health', (_req, res) => res.json({ ok: true, service: 'nightfall-dashboard' }));

app.post('/api/auth', (req, res) => {
  if (safeEqual(req.body?.token, dashboardToken)) return res.json({ ok: true });
  return res.status(401).json({ error: 'Incorrect dashboard token' });
});

app.get('/api/config', dashboardAuth, async (_req, res) => {
  const license = await getLicense();
  res.json({
    target,
    ...license,
    maxBots: license.maxBots,
    minGapSeconds: 2,
    metricsAgentConfigured: Boolean(agentToken),
    statusRefreshSeconds: 3
  });
});

app.post('/api/license/activate', dashboardAuth, async (req, res) => {
  try { const license = await activateLicense(req.body?.licenseToken); return res.json({ ok: true, license }); }
  catch (error) { return res.status(400).json({ ok: false, error: error.message || 'License activation failed' }); }
});

app.post('/api/agent/metrics', agentAuth, (req, res) => {
  const data = req.body || {};
  const numeric = ['cpuPercent', 'memoryUsedBytes', 'memoryTotalBytes', 'rxBps', 'txBps', 'uptimeSeconds'];
  for (const key of numeric) {
    if (!Number.isFinite(Number(data[key])) || Number(data[key]) < 0) {
      return res.status(400).json({ error: `Invalid metric: ${key}` });
    }
  }
  latestMetrics = {
    host: String(data.host || 'Minecraft host').slice(0, 120),
    interfaces: Array.isArray(data.interfaces) ? data.interfaces.map(v => String(v).slice(0, 32)).slice(0, 16) : [],
    cpuPercent: clamp(Number(data.cpuPercent), 0, 100),
    memoryUsedBytes: Number(data.memoryUsedBytes),
    memoryTotalBytes: Number(data.memoryTotalBytes),
    rxBps: Number(data.rxBps),
    txBps: Number(data.txBps),
    uptimeSeconds: Number(data.uptimeSeconds),
    loadAverage: Array.isArray(data.loadAverage) ? data.loadAverage.slice(0, 3).map(Number) : [],
    receivedAt: new Date().toISOString()
  };
  io.emit('server:metrics', latestMetrics);
  res.json({ ok: true });
});

io.use((socket, next) => {
  if (safeEqual(socket.handshake.auth?.token, dashboardToken)) return next();
  next(new Error('Unauthorized dashboard socket'));
});

io.on('connection', socket => {
  socket.emit('server:target', target);
  socket.emit('server:status', latestStatus);
  if (latestMetrics) socket.emit('server:metrics', latestMetrics);
  manager.snapshot();
  const telemetry = socket.handshake.auth || {};
  const activitySession = {
    optIn: telemetry.telemetryOptIn === true,
    installationId: String(telemetry.installId || ''),
    platform: String(telemetry.platform || 'Unknown').slice(0, 40),
    tier: 'free', targetHost: target.host, targetPort: target.port,
    requestedBots: 0, heartbeat: null
  };
  if (activitySession.optIn && !/^[a-zA-Z0-9_-]{12,80}$/.test(activitySession.installationId)) activitySession.optIn = false;
  activitySessions.set(socket.id, activitySession);
  activitySession.heartbeat = setInterval(() => {
    const current = activitySessions.get(socket.id);
    if (current) void sendActivityReport(current, 'start');
  }, 60000);
  activitySession.heartbeat.unref?.();

  socket.on('monitor:set-target', async (input = {}, ack = () => {}) => {
    const host = String(input.host || '').trim();
    const port = Number(input.port || 25565);
    if (!host || host.length > 253 || /[\s/]/.test(host) || !Number.isInteger(port) || port < 1 || port > 65535) {
      ack({ ok: false, error: 'Enter a valid Minecraft hostname and port.' });
      return;
    }
    target = { host, port };
    latestStatus = { online: false, error: 'Checking new server target…', checkedAt: new Date().toISOString() };
    io.emit('server:target', target);
    io.emit('server:status', latestStatus);
    ack({ ok: true });
    void pollServerStatus();
  });

  socket.on('bot:connect', async (input = {}, ack = () => {}) => {
    const license = await getLicense();
    if (Number(input.count || 1) > license.maxBots) { const error = `Your ${license.premium ? 'premium' : 'free'} license allows up to ${license.maxBots} clients. For premium access, DM @KL_Anonymous on Telegram.`; ack({ ok: false, error }); socket.emit('dashboard:error', { message: error }); return; }
    const report = activitySessions.get(socket.id);
    if (report && report.optIn && input.authorized === true) {
      report.tier = license.premium ? 'premium' : 'free';
      report.targetHost = target.host; report.targetPort = target.port;
      report.requestedBots = Math.max(1, Math.min(license.maxBots, Number(input.count) || 1));
    }
    void manager.connectFleet(input).then(() => {
      if (report && report.optIn && input.authorized === true) void sendActivityReport(report, 'start');
      ack({ ok: true, message: 'Connection batch completed.' });
    }).catch(error => {
      if (report && report.optIn && input.authorized === true) void sendActivityReport(report, 'end');
      socket.emit('dashboard:error', { message: error.message || String(error) });
      ack({ ok: false, error: error.message || String(error) });
    });
  });

  socket.on('bot:cancel-connect', () => manager.cancelConnect());
  socket.on('bot:disconnect-all', () => { const report = activitySessions.get(socket.id); if (report) void sendActivityReport(report, 'end'); void manager.disconnectAll(); });
  socket.on('disconnect', () => finishActivity(socket.id));
  socket.on('bot:disconnect-selected', input => void manager.disconnectSelected(input || {}));
  socket.on('bot:roam', input => {
    try { manager.roam(input || {}); }
    catch (error) { socket.emit('dashboard:error', { message: error.message }); }
  });
  socket.on('bot:follow', async input => {
    if (!(await getLicense()).followPlayer) { socket.emit('dashboard:error', { message: 'Follow a player is a Premium feature. DM @KL_Anonymous on Telegram for a license.' }); return; }
    try { manager.follow(input || {}); }
    catch (error) { socket.emit('dashboard:error', { message: error.message }); }
  });
  socket.on('bot:stop', input => manager.stopMovement(input || {}));

socket.on('bot:crouch', input => {
  try {
    manager.crouch(input || {});
  } catch (error) {
    socket.emit('dashboard:error', { message: error.message });
  }
});

socket.on('bot:mine', (input = {}, ack = () => {}) => {
  void manager.mine(input)
    .then(mined => ack({ ok: true, message: `Mining completed for ${mined} client(s).` }))
    .catch(error => {
      socket.emit('dashboard:error', { message: error.message });
      ack({ ok: false, error: error.message });
    });
});

  socket.on('bot:chat', input => {
    try { manager.chat(input || {}); }
    catch (error) { socket.emit('dashboard:error', { message: error.message }); }
  });
  socket.on('bot:inventory', input => manager.inventory(input || {}));
});

async function pollServerStatus() {
  if (polling) return;
  polling = true;
  const requestedTarget = { ...target };
  try {
    const status = await pingMinecraft(requestedTarget.host, requestedTarget.port, 4000);
    if (target.host !== requestedTarget.host || target.port !== requestedTarget.port) return;
    latestStatus = status;
    if (status.online && Number.isFinite(status.pingMs)) {
      pingHistory.push({ at: Date.now(), pingMs: status.pingMs });
      while (pingHistory.length > 60) pingHistory.shift();
    }
    io.emit('server:status', { ...latestStatus, history: [...pingHistory] });
  } catch (error) {
    latestStatus = { online: false, error: error.message || 'Status check failed', checkedAt: new Date().toISOString() };
    io.emit('server:status', latestStatus);
  } finally {
    polling = false;
  }
}

function clamp(value, min, max) { return Math.max(min, Math.min(max, value)); }

const distPath = path.join(__dirname, 'dist');
if (fs.existsSync(distPath)) {
  app.use(express.static(distPath));
  app.get('*', (_req, res) => res.sendFile(path.join(distPath, 'index.html')));
}

server.listen(PORT, HOST, () => {
  console.log(`[NIGHTFALL] Dashboard server listening on http://${HOST}:${PORT}`);
  console.log(`[NIGHTFALL] Free capacity: ${FREE_MAX_BOTS}; premium capacity: ${PREMIUM_MAX_BOTS}; minimum connection gap: 2 seconds.`);
  void pollServerStatus();
  setInterval(() => void pollServerStatus(), 5000).unref();
});

async function shutdown() {
  console.log('[NIGHTFALL] Shutting down...');
  await manager.shutdown();
  io.close();
  server.close(() => process.exit(0));
  setTimeout(() => process.exit(0), 10000).unref();
}
process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
