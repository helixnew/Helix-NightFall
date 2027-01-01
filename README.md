# Helix v1.1.3

Helix is a locally hosted dashboard for monitoring a Minecraft Java server and managing a small, paced fleet of Mineflayer test clients on servers you own or are explicitly authorized to test.

## Features

- React + Vite dashboard; Express + Socket.IO backend.
- Minecraft Java status, latency history, version, MOTD and player count.
- Bot fleet controls, movement, chat, inventory and activity log.
- Free tier: up to 20 clients.
- Premium tier: up to 100 clients and Follow a player.
- Premium licenses are signed with Ed25519; the private signing key is owner-only.
- Connection start interval has a hard minimum of **2 seconds** (user-selectable 2–30 seconds).

## Requirements

- Node.js 20 or newer (Node 22 LTS recommended).
- npm.
- A Minecraft Java server you own or have explicit permission to test.
- Bot connections in this build use offline-mode identities. This does not bypass online-mode authentication, whitelist rules, bans, anti-cheat, or server protections.

## Run on your own computer or GitHub Codespaces

1. Download/clone this repository.
2. Open a terminal in the project directory.
3. Install dependencies and create your local environment file:

```bash
npm install
cp .env.example .env
```

4. Edit `.env`. Generate a strong dashboard token:

```bash
openssl rand -hex 32
```

Paste the output as `DASHBOARD_TOKEN`. Set your default Minecraft server address if desired.

5. Start the app:

```bash
npm run dev
```

Open the Vite URL shown by the terminal (usually port 5173). In Codespaces, open the forwarded 5173 port. Keep forwarded ports Private unless you deliberately need to share access.

For production-style local use:

```bash
npm run build
npm start
```

Then open `http://localhost:3001`.

## Connection pacing and safety

- Minimum gap between connection attempts: **2 seconds**, enforced by the backend even if a client changes the browser UI.
- Configurable gap: 2–30 seconds.
- Start with 1–2 clients and increase only with the server administrator's approval.
- Do not use this tool against public servers without explicit authorization. Do not use it to evade bans, authentication, anti-cheat, rate limits, or capacity controls.
- A 100-client Premium entitlement is a product ceiling, not a recommendation to start 100 clients at once. Server capacity and written authorization still apply.

## Free and Premium

| Feature | Free | Premium |
|---|---:|---:|
| Maximum clients | 20 | 100 |
| Follow a player | Locked | Unlocked |
| Other dashboard features | Included | Included |

Premium activation is performed in the dashboard with a signed token. Tokens expire. Contact **@KL_Anonymous** on Telegram to request a license.

## Owner: issue Premium licenses

**Never publish or send your private Ed25519 signing key to customers.** Keep it outside the repository and back it up securely.

Generate a license for 365 days:

```bash
node scripts/issue-license.js /secure/path/helix-owner-private.pem 365
```

The command prints a token. Send only that token privately to the customer. They paste it into the Premium activation area in Helix. The token grants the fixed Premium entitlement (100 clients + Follow a player) until expiry.

The private key must match the public key embedded in `license.js`. If you replace the key pair, update the public key in `license.js` before issuing new licenses. Keep the private key offline/backed up. Do not put it in GitHub Actions secrets unless you have a deliberate secure release workflow.

## Files that belong in the public GitHub repository

Include:
- `src/`
- `server.js`
- `bot-manager.js`
- `mc-status.js`
- `license.js` (contains the public verification key)
- `scripts/issue-license.js` (the issuer script; it still requires your private key)
- `agent.js` only if you intend to document/use the optional host metrics agent
- `package.json`, `package-lock.json`, `vite.config.js`, `index.html`
- `.env.example`, `.gitignore`, `README.md`, `PREMIUM-LICENSES.md`

Never commit:
- `.env`
- `.helix-license.json`
- `helix-owner-private.pem` or any `*.pem` / `*.key` private key
- Customer license tokens
- Minecraft account passwords or server credentials
- `node_modules/` or `dist/`

## Checks

```bash
npm run check
npm run build
```

The `check` script validates backend JavaScript syntax. The `build` script validates and bundles the React frontend.
