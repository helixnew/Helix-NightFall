<div align="center">

# 🌙 NIGHTFALL

### Minecraft Java Server Test Dashboard

**A clean dashboard for monitoring your server and managing authorized test clients.**

[![Version](https://img.shields.io/badge/version-1.1.3-20c979?style=for-the-badge)](https://github.com/)
[![Node](https://img.shields.io/badge/Node.js-20%2B-43853d?style=for-the-badge&logo=node.js&logoColor=white)](https://nodejs.org/)
[![License](https://img.shields.io/badge/license-see_repository-64748b?style=for-the-badge)](LICENSE)

</div>

---

## ✨ Features

- **Server overview** — status, version, player count and connection details.
- **Client fleet** — connect, monitor and disconnect test clients.
- **Player tools** — movement, roaming, crouching, chat and inventory controls.
- **Activity log** — see connection events, kicks and errors.
- **Free / Premium** — Free supports up to 20 clients; Premium supports up to 100 and unlocks Follow a player.
- **Paced connections** — configurable connection interval from **2 to 30 seconds**.

## 🚀 Quick start

Choose your platform below. You only need to follow **one** set of instructions.

<details open>
<summary><strong>☁️ GitHub Codespaces</strong></summary>

1. Open this repository on GitHub.
2. Select **Code → Codespaces → Create codespace on main**.
3. Wait for the Codespace to open, then open **Terminal → New Terminal**.
4. Copy and paste:

```bash
npm install
cp .env.example .env
```

5. Open `.env` in the Explorer. Replace `DASHBOARD_TOKEN` with a long private value. Save the file.
6. Start NIGHTFALL:

```bash
npm run dev
```

7. Open the **Ports** tab, find port **5173**, and click **Open in Browser**. Keep the port private unless you intentionally need to share dashboard access.

</details>

<details>
<summary><strong>🪟 Windows (PowerShell)</strong></summary>

**First install:**
- Install [Git for Windows](https://git-scm.com/download/win).
- Install [Node.js 20 or newer](https://nodejs.org/).

Open **PowerShell** and paste these commands. Replace the repository URL with your GitHub repository URL:

```powershell
git clone https://github.com/YOUR-USERNAME/YOUR-REPOSITORY.git
cd YOUR-REPOSITORY
npm install
Copy-Item .env.example .env
notepad .env
```

In Notepad, replace `DASHBOARD_TOKEN` with a long private value, save, and close Notepad. Then run:

```powershell
npm run dev
```

Open **http://localhost:5173** in your browser.

</details>

<details>
<summary><strong>🐧 Linux</strong></summary>

Install [Node.js 20 or newer](https://nodejs.org/) and Git using your distribution's package manager. Then open a terminal and paste:

```bash
git clone https://github.com/YOUR-USERNAME/YOUR-REPOSITORY.git
cd YOUR-REPOSITORY
npm install
cp .env.example .env
nano .env
```

In `.env`, replace `DASHBOARD_TOKEN` with a long private value. Save and exit (`Ctrl+O`, Enter, `Ctrl+X` in nano). Then run:

```bash
npm run dev
```

Open **http://localhost:5173** in your browser.

</details>

<details>
<summary><strong>🍎 macOS</strong></summary>

Install [Git](https://git-scm.com/downloads) and [Node.js 20 or newer](https://nodejs.org/). Open Terminal and run:

```bash
git clone https://github.com/YOUR-USERNAME/YOUR-REPOSITORY.git
cd YOUR-REPOSITORY
npm install
cp .env.example .env
nano .env
```

Set a private `DASHBOARD_TOKEN`, save the file, then start NIGHTFALL:

```bash
npm run dev
```

Open **http://localhost:5173** in your browser.

</details>

## 🔐 Free & Premium

| Feature | Free | Premium |
|---|:---:|:---:|
| Maximum test clients | 20 | 100 |
| Follow a player | — | ✓ |
| Server overview and activity log | ✓ | ✓ |
| Movement and other available tools | ✓ | ✓ |

To ask about Premium access, message **@KL_Anonymous** on Telegram. Premium activation uses a license token entered inside the dashboard. Never share your token publicly.

## ⚙️ Useful commands

```bash
npm run dev       # Start the dashboard for development
npm run check     # Check backend JavaScript syntax
npm run build     # Build the frontend for production
npm start         # Start the production server after building
```

## 🛡️ Safety, permission & disclaimer

**Use NIGHTFALL only on Minecraft servers that you own or have explicit permission to test.** Get approval from the server owner before connecting test clients, and follow any limits they provide. Do not use NIGHTFALL to disrupt services, evade bans or authentication, bypass anti-cheat, or interfere with other players.

NIGHTFALL is provided **as-is and at your own risk**. You are responsible for how you use it and for obtaining the required permissions. The developers and maintainers are not responsible for misuse, unauthorized activity, service disruption, data loss, or damage resulting from use of this tool. This notice does not remove any rights or responsibilities that cannot legally be excluded.

## 🔒 Keep your files private

- **Never upload `.env`** — it contains your dashboard secrets.
- Never publish private keys, customer license tokens, or `.nightfall-license.json`.
- Do not commit `node_modules/` or `dist/`.
- Keep your dashboard private; do not expose it to the public internet without appropriate access controls.

## 🧰 Requirements

- Node.js **20 or newer**
- npm
- Internet access to install packages
- A Minecraft Java server you own or are authorized to test

## 🤝 Contributing

Issues and pull requests are welcome. Please include clear reproduction steps for bugs and avoid posting passwords, tokens, server credentials, or other private information.

---

<div align="center">

**NIGHTFALL — Test responsibly. Build confidently.**

</div>


## Premium licensing
See [LICENSE-SETUP.md](LICENSE-SETUP.md). Premium keys are checked by the NIGHTFALL license API; never publish owner credentials.
