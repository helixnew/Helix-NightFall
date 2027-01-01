<div align="center">

#  ☢️ NIGHTFALL

### MINECRAFT SERVER BOT ATTACK 

**Manage Each and Every Bot responsibly.**

A modern Minecraft Bot server attack, authorized Bot-client management, activity monitoring, and premium fleet controls.

![Version](https://img.shields.io/badge/version-1.2.1-7c3aed?style=for-the-badge)
![Node](https://img.shields.io/badge/Node.js-20%2B-339933?style=for-the-badge&logo=node.js&logoColor=white)
![License](https://img.shields.io/badge/license-see_repository-64748b?style=for-the-badge)

</div>

---

## ✦ What is NIGHTFALL?

NIGHTFALL is a free open-source Minecraft Bot server ddos tool and monitoring tools into one web dashboard. Check server Capability, manage authorized Bot clients, view activity, and unlock additional fleet controls with a Premium license.
This Tool can attack a server with 100 bots at a time and make it lag / down the server , also allows you to send spam chats , access bot inventory , make bot move here and there and more...

### Feature overview

| Capability | Free | Premium |
|---|:---:|:---:|
| Server status and player information | ✓ | ✓ |
| Dashboard and activity monitoring | ✓ | ✓ |
| Authorized test-client management | ✓ | ✓ |
| Maximum configured clients | **20** | **100** |
| Follow Player | — | ✓ |
| Minimum connection interval | 2 seconds | 2 seconds |

> Premium access is activated with a license key issued by the NIGHTFALL owner. A Dashboard Key is separate and is created by each installation owner.
> Premium Access key --> [ @KL_Anonymous ] / [ https://t.me/KL_Anonymous?text=Hi%2C%20I%20am%20A%20NightFall%20DDoS%20user.I%20wish%20to%20have%20a%20Conversation%20with%20you%20about%20it%2C%20maybe%20Premium%20Purchase ]  --. in telegram.

## 🚀 Installation — start here

Choose **one** installation method below. All methods require **Node.js 20 or newer** and Git (except when opening a GitHub Codespace).

### Step 1 — Get the project


**Windows PowerShell, macOS Terminal, or Linux terminal:**

```bash
git clone https://github.com/helixnew/Helix-NightFall.git
cd Helix-NightFall
```

If you downloaded the project as a ZIP instead, extract it and open a terminal **inside the extracted project folder**. The folder must contain `package.json` and `.env.example`.

### Step 2 — Install Node.js

Install **Node.js 20 LTS or newer** from [nodejs.org](https://nodejs.org/). Git is available from [git-scm.com](https://git-scm.com/downloads) if it is not already installed.

Check that both are available:

```bash
node --version
npm --version
git --version
```

The Node version should be `v20` or newer.

### Step 3 — Install NIGHTFALL dependencies

From the NIGHTFALL project folder, run:

```bash
npm install
```

Wait for it to finish before continuing.

### Step 4 — Create your `.env` file and Dashboard Key

**Recommended — automatic setup:**

```bash
npm run setup
```
**Important Click to see reference screenshot**
![NIGHTFALL Dashboard](screenshots/dashboardkey.jpg)

-- This key is important always copy this and keep it safe somewhere and you can use again -- 


**If npm run setup shows error use this**

```bash
grep -n '"setup"' package.json
ls -l scripts/setup-env.js
node scripts/setup-env.js
```

This copies `.env.example` to your private `.env`, creates a strong random `DASHBOARD_TOKEN`, and prints the Dashboard Key in the terminal. Copy that key and keep it somewhere safe. You will enter it on the dashboard login screen.

**Manual setup (if you prefer to do it yourself):**

macOS / Linux / Git Bash:

```bash
cp .env.example .env
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
```

Windows PowerShell:

```powershell
Copy-Item .env.example .env
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
```

Copy the generated value. Open `.env` in a text editor and replace the example value on the `DASHBOARD_TOKEN=` line:

```env
DASHBOARD_TOKEN=PASTE_YOUR_GENERATED_VALUE_HERE
```

Save `.env`. Do not include quotes or spaces around the value. If `.env` already exists, do not overwrite it; keep your existing key. The automatic setup also leaves an existing `.env` unchanged.

**If your file picker cannot show `.env.example`:** dotfiles are hidden on some systems. In VS Code/Codespaces use the terminal commands above, or enable “Show Hidden Files” in the file explor er. You can also create `.env` by copying the contents of `.env.example` manually.

### Step 5 — Start NIGHTFALL 
- After first setup , next time onwards you only need to run this cmd

```bash
npm run dev
```

Keep this terminal running while you use the dashboard. The development server starts the backend on port `3001` and the Vite dashboard on port `5173`.

**Important Click to see reference screenshot**
![NIGHTFALL Dashboard](screenshots/dashboardview.jpg)
-- Paste the key that you copied here... --

### Step 6 — Open the dashboard and log in

- **Local computer:** open [http://localhost:5173](http://localhost:5173).
- **GitHub Codespaces:** open the **Ports** tab, find port **5173**, and click **Open in Browser**. If prompted, make the port visibility appropriate for your use; do not expose a private dashboard publicly without securing access.

When the login screen appears, paste the **Dashboard Key** printed by `npm run setup` (or the value you generated manually). This is not your Premium License Key.

---

## ☁️ GitHub Codespaces quick start

1. Open the NIGHTFALL repository on GitHub.
2. Select **Code → Codespaces → Create codespace on main** (the branch name may differ).
3. Wait for the Codespaces environment to load.
4. In its terminal, run these commands one at a time:

```bash
npm install
npm run setup
npm run dev
```

5. Copy the Dashboard Key printed after `npm run setup`.
6. Open the **Ports** tab and click **Open in Browser** beside port `5173`.
7. Paste your Dashboard Key into the login screen.

If the Codespace is stopped and recreated, its local files and `.env` may not persist depending on your Codespaces configuration. Keep a secure backup of your Dashboard Key.

## 🔐 Understand your two keys

| Key | What it does | Who creates it? |
|---|---|---|
| **Dashboard Key** | Protects access to one NIGHTFALL dashboard installation. | Each user creates their own using `npm run setup`. |
| **Premium License Key** | Activates Premium entitlements (100 clients and Follow Player). | Issued by the NIGHTFALL owner [ HELIX ]. |

Never send your Dashboard Key to other. Never publish either key.

## 💎 Premium

Premium adds a higher client limit (up to 100) and Follow Player. To request a Premium license, contact **@KL_Anonymous** on Telegram. The license is activated inside NIGHTFALL using the Premium activation area.

- License keys are personal; do not post or share them publicly.
- Activation and verification require an internet connection to the NIGHTFALL license service.
- Expired or revoked licenses do not grant Premium features.
- A Premium license does not replace the local Dashboard Key.

## ⚙️ Configuration

The `.env.example` file is a template. `npm run setup` creates `.env` locally and generates a Dashboard Key automatically. Most users do not need to change any other setting.

| Variable | Purpose | Default |
|---|---|---|
| `HOST` | Address the dashboard server listens on | `0.0.0.0` |
| `PORT` | Backend port | `3001` |
| `DASHBOARD_TOKEN` | Private dashboard login key | Generated during setup |
| `AGENT_TOKEN` | Optional token for a separately configured metrics agent | Blank |
| `MC_SERVER_HOST` | Initial Minecraft server address | `127.0.0.1` |
| `MC_SERVER_PORT` | Initial Minecraft server port | `25565` |
| `NIGHTFALL_LICENSE_API` | Public license verification API | Set in `.env.example` |

**Never add your real `.env`, owner API secret, private keys, or customer license records to the public repository.** The repository `.gitignore` excludes `.env` and common private key files. The public app does not need `OWNER_API_SECRET`.

## 🧰 Useful commands

```bash
npm install       # Install dependencies
npm run setup     # Create .env and generate your Dashboard Key
npm run dev       # Run the dashboard in development mode
npm run check     # Check backend JavaScript syntax
npm run build     # Build frontend assets
npm start         # Run the backend server (after npm run build)
```

To stop the development server, focus its terminal and press `Ctrl+C`.

## 🛠 Troubleshooting

**`cp: cannot stat '.env.example'`:** You are probably not in the project folder, or the template is missing. Run `pwd` and `ls -la` (PowerShell: `Get-Location` and `Get-ChildItem -Force`). Change into the folder containing `package.json`. If `.env.example` is absent, download it from the repository root or create it from the documented template before running setup.

**`npm run setup` says `.env` already exists:** This is expected. Setup will not overwrite your existing Dashboard Key. To change it, edit `DASHBOARD_TOKEN` in `.env` yourself and restart NIGHTFALL.

**The dashboard says Unauthorized / the key is rejected:** Make sure you pasted the complete Dashboard Key from the setup terminal and that `.env` contains the same value. Restart `npm run dev` after editing `.env`.

**Port 5173 or 3001 is already in use:** Close the other NIGHTFALL process or application using that port, then run `npm run dev` again.

**`npm` or `node` is not recognized:** Install Node.js 20+ and reopen your terminal so PATH changes take effect.

## 🛡️ Responsible use

Use NIGHTFALL only on Minecraft servers you own or have explicit permission to test. Agree on the testing window and limits with the server owner. Keep the configured client count and connection pacing within the approved test plan. Do not use NIGHTFALL to disrupt services, evade bans, bypass authentication or anti-cheat, or interfere with other players.

NIGHTFALL is provided as-is. You are responsible for obtaining permission and using it lawfully and safely.

## 📋 Requirements

- Node.js 20 or newer and npm
- Git (for cloning the repository)
- Internet access to install packages and verify Premium licenses
- A Minecraft Java server you own or are explicitly authorized to test
- A modern browser

---

<div align="center">

**NIGHTFALL**  
*Monitor clearly. Test responsibly. Build confidently.*

</div>
