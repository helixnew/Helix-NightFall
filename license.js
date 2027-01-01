import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const LICENSE_FILE = path.join(__dirname, '.nightfall-license.json');
const API_URL = (process.env.NIGHTFALL_LICENSE_API || 'https://nightfall-license-api.yt0premium0102.workers.dev').replace(/\/$/, '');
const FREE = Object.freeze({ premium: false, tier: 'free', maxBots: 20, followPlayer: false, expiresAt: null });
let cached = { value: FREE, checkedAt: 0 };
const CACHE_MS = 30_000;
const OFFLINE_GRACE_MS = 5 * 60_000;

function loadToken() {
  try { return String(JSON.parse(fs.readFileSync(LICENSE_FILE, 'utf8')).token || '').trim(); }
  catch { return ''; }
}
async function requestLicense(route, token) {
  const response = await fetch(`${API_URL}${route}`, {
    method: 'POST', headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ token }), signal: AbortSignal.timeout(8000)
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok || !data.ok) throw new Error(data.error || 'License could not be verified.');
  if (data.product !== 'nightfall' || data.tier !== 'premium' || data.maxBots !== 100 || data.followPlayer !== true) throw new Error('The license service returned invalid NIGHTFALL entitlements.');
  return { premium: true, tier: 'premium', maxBots: 100, followPlayer: true, expiresAt: data.expiresAt || null };
}
export async function getLicense({ force = false } = {}) {
  const token = loadToken();
  if (!token) { cached = { value: FREE, checkedAt: Date.now() }; return FREE; }
  if (!force && Date.now() - cached.checkedAt < CACHE_MS) return cached.value;
  try {
    const value = await requestLicense('/v1/verify', token);
    cached = { value, checkedAt: Date.now() };
    return value;
  } catch (error) {
    if (Date.now() - cached.checkedAt <= OFFLINE_GRACE_MS && cached.value.premium) return cached.value;
    cached = { value: FREE, checkedAt: Date.now() };
    return FREE;
  }
}
export async function activateLicense(token) {
  const clean = String(token || '').trim();
  if (!clean) throw new Error('Paste your NIGHTFALL license key first.');
  const license = await requestLicense('/v1/activate', clean);
  fs.writeFileSync(LICENSE_FILE, JSON.stringify({ token: clean }, null, 2), { mode: 0o600 });
  cached = { value: license, checkedAt: Date.now() };
  return license;
}
