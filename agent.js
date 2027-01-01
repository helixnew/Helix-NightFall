import 'dotenv/config';
import os from 'node:os';
import fs from 'node:fs/promises';
import process from 'node:process';

const endpoint = process.env.AGENT_URL;
const token = process.env.AGENT_TOKEN;
const intervalMs = Math.max(2000, Number(process.env.AGENT_INTERVAL_MS || 3000));

if (!endpoint || !token) {
  console.error('Set AGENT_URL and AGENT_TOKEN before running the NIGHTFALL metrics agent.');
  process.exit(1);
}

let previousNetwork = null;
let previousCpu = null;
let busy = false;

async function readNetworkCounters() {
  const text = await fs.readFile('/proc/net/dev', 'utf8');
  const interfaces = {};
  for (const line of text.split('\n').slice(2)) {
    const separator = line.indexOf(':');
    if (separator < 0) continue;
    const name = line.slice(0, separator).trim();
    if (!name || name === 'lo') continue;
    const values = line.slice(separator + 1).trim().split(/\s+/).map(Number);
    if (values.length < 9) continue;
    interfaces[name] = { rx: values[0], tx: values[8] };
  }
  return interfaces;
}

async function readCpuCounters() {
  const text = await fs.readFile('/proc/stat', 'utf8');
  const line = text.split('\n').find(row => row.startsWith('cpu '));
  if (!line) throw new Error('Could not read aggregate CPU counters');
  const values = line.trim().split(/\s+/).slice(1).map(Number);
  const idle = values[3] + (values[4] || 0);
  const total = values.reduce((sum, value) => sum + value, 0);
  return { idle, total };
}

function sumNetwork(interfaces) {
  return Object.values(interfaces).reduce((totals, item) => ({
    rx: totals.rx + item.rx,
    tx: totals.tx + item.tx
  }), { rx: 0, tx: 0 });
}

async function collect() {
  const [interfaces, cpu] = await Promise.all([readNetworkCounters(), readCpuCounters()]);
  const network = sumNetwork(interfaces);
  let rxBps = 0;
  let txBps = 0;
  let cpuPercent = 0;

  if (previousNetwork && previousNetwork.at) {
    const elapsed = Math.max(0.1, (Date.now() - previousNetwork.at) / 1000);
    rxBps = Math.max(0, (network.rx - previousNetwork.rx) / elapsed);
    txBps = Math.max(0, (network.tx - previousNetwork.tx) / elapsed);
  }
  if (previousCpu) {
    const totalDelta = cpu.total - previousCpu.total;
    const idleDelta = cpu.idle - previousCpu.idle;
    if (totalDelta > 0) cpuPercent = Math.max(0, Math.min(100, (1 - idleDelta / totalDelta) * 100));
  }

  previousNetwork = { ...network, at: Date.now() };
  previousCpu = cpu;

  const memoryTotalBytes = os.totalmem();
  const memoryUsedBytes = memoryTotalBytes - os.freemem();
  return {
    host: os.hostname(),
    interfaces: Object.keys(interfaces),
    cpuPercent,
    memoryUsedBytes,
    memoryTotalBytes,
    rxBps,
    txBps,
    uptimeSeconds: os.uptime(),
    loadAverage: os.loadavg()
  };
}

async function sendMetrics() {
  if (busy) return;
  busy = true;
  try {
    const metrics = await collect();
    const response = await fetch(new URL('/api/agent/metrics', endpoint), {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        authorization: `Bearer ${token}`
      },
      body: JSON.stringify(metrics),
      signal: AbortSignal.timeout(5000)
    });
    if (!response.ok) {
      const message = await response.text().catch(() => '');
      throw new Error(`Dashboard returned ${response.status}: ${message.slice(0, 160)}`);
    }
    console.log(`[NIGHTFALL AGENT] sent CPU ${metrics.cpuPercent.toFixed(1)}%, RX ${formatRate(metrics.rxBps)}, TX ${formatRate(metrics.txBps)}`);
  } catch (error) {
    console.error(`[NIGHTFALL AGENT] ${error.message || error}`);
  } finally {
    busy = false;
  }
}

function formatRate(bytesPerSecond) {
  if (bytesPerSecond >= 1024 * 1024) return `${(bytesPerSecond / (1024 * 1024)).toFixed(2)} MiB/s`;
  if (bytesPerSecond >= 1024) return `${(bytesPerSecond / 1024).toFixed(1)} KiB/s`;
  return `${Math.round(bytesPerSecond)} B/s`;
}

console.log(`[NIGHTFALL AGENT] Monitoring ${os.hostname()} -> ${endpoint}`);
await sendMetrics();
setInterval(() => void sendMetrics(), intervalMs);
