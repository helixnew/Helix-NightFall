import crypto from 'node:crypto';
import fs from 'node:fs';

if (fs.existsSync('.env')) {
  console.log('A .env file already exists. Leaving it unchanged.');
  process.exit(0);
}

const template = fs.existsSync('.env.example') ? fs.readFileSync('.env.example', 'utf8') : '';
if (!template) {
  console.error('Could not find .env.example. Run this command from the NIGHTFALL project folder.');
  process.exit(1);
}
const token = crypto.randomBytes(32).toString('hex');
const env = template.replace(/^DASHBOARD_TOKEN=.*$/m, `DASHBOARD_TOKEN=${token}`);
fs.writeFileSync('.env', env, { mode: 0o600, flag: 'wx' });
console.log('Created .env and generated a private Dashboard Key.');
console.log('Your Dashboard Key is:');
console.log(token);
console.log('Save this key somewhere private. Paste it into the NIGHTFALL dashboard login screen.');
