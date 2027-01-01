// Owner-only: node scripts/issue-license.js <private-key.pem> <days>
// Premium entitlements are fixed at 100 clients plus Follow a player.
import crypto from 'node:crypto';
import fs from 'node:fs';

const [keyPath, daysArg] = process.argv.slice(2);
const days = Number(daysArg);
if (!keyPath || !Number.isInteger(days) || days < 1 || days > 3650) {
  console.error('Usage: node scripts/issue-license.js <private-key.pem> <days:1-3650>');
  process.exit(1);
}
const privateKey = fs.readFileSync(keyPath);
const payload = Buffer.from(JSON.stringify({
  product: 'nightfall', tier: 'premium', maxBots: 100,
  exp: Math.floor(Date.now() / 1000) + days * 86400,
  licenseId: crypto.randomUUID(), nonce: crypto.randomUUID()
}));
const signature = crypto.sign(null, payload, privateKey);
console.log(`${payload.toString('base64url')}.${signature.toString('base64url')}`);
