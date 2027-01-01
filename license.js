import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const LICENSE_FILE = path.join(__dirname, '.nightfall-license.json');
const PUBLIC_KEY = `-----BEGIN PUBLIC KEY-----\nMCowBQYDK2VwAyEAGgiJe1yRTLgiglmrjUKVSn3S+DyueUo+BTMoRdOLOfk=\n-----END PUBLIC KEY-----\n`;

export function readLicense() {
  try {
    const saved = JSON.parse(fs.readFileSync(LICENSE_FILE, 'utf8'));
    return verifyLicense(saved.token);
  } catch { return { premium: false, tier: 'free', maxBots: 20, followPlayer: false }; }
}

export function verifyLicense(token) {
  try {
    const [payloadPart, signaturePart, extra] = String(token || '').trim().split('.');
    if (!payloadPart || !signaturePart || extra) throw new Error('Malformed license');
    const payloadBytes = Buffer.from(payloadPart, 'base64url');
    const signature = Buffer.from(signaturePart, 'base64url');
    if (!crypto.verify(null, payloadBytes, PUBLIC_KEY, signature)) throw new Error('Invalid signature');
    const payload = JSON.parse(payloadBytes.toString('utf8'));
    if (payload.product !== 'nightfall' || payload.tier !== 'premium') throw new Error('Wrong product or tier');
    if (!Number.isFinite(payload.exp) || payload.exp * 1000 <= Date.now()) throw new Error('License expired');
    if (!Number.isInteger(payload.maxBots) || payload.maxBots < 21 || payload.maxBots !== 100) throw new Error('Invalid licensed capacity');
    return { premium: true, tier: 'premium', maxBots: payload.maxBots, followPlayer: true, expiresAt: new Date(payload.exp * 1000).toISOString() };
  } catch { return { premium: false, tier: 'free', maxBots: 20, followPlayer: false }; }
}

export function activateLicense(token) {
  const license = verifyLicense(token);
  if (!license.premium) throw new Error('Invalid or expired NIGHTFALL premium token. Contact @KL_Anonymous on Telegram.');
  fs.writeFileSync(LICENSE_FILE, JSON.stringify({ token: String(token).trim() }, null, 2), { mode: 0o600 });
  return license;
}
