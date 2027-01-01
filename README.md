<div align="center">

# 🌙 NIGHTFALL

### Minecraft Java Server Test Dashboard

A dashboard for monitoring your Minecraft server and managing authorized test clients.

**Version 1.2.1 · Node.js 20+**

</div>

---

## Features

- Server status, version and player count.
- Manage and monitor authorized test clients.
- Player movement and available in-game controls.
- Activity log for connection events and errors.
- Free tier: up to 20 clients.
- Premium tier: up to 100 clients and Follow Player.
- Minimum connection interval: 2 seconds.

## Quick start

Choose the instructions for your computer. You only need to follow one section.

### GitHub Codespaces

1. Open this repository on GitHub.
2. Select **Code → Codespaces → Create codespace**.
3. In the Codespaces terminal, run:

```bash
npm install
npm run setup
```

4. The setup command creates your private `.env` file and prints your personal **Dashboard Key**. Copy and save that key somewhere private.
5. Start NIGHTFALL:

```bash
npm run dev
```

6. Open the **Ports** tab, find port **5173**, and choose **Open in Browser**.
7. On the NIGHTFALL login screen, paste the Dashboard Key printed in step 4.

### Windows (PowerShell)

Install [Git for Windows](https://git-scm.com/download/win) and [Node.js 20 or newer](https://nodejs.org/). Then open PowerShell:

```powershell
git clone https://github.com/YOUR-USERNAME/YOUR-REPOSITORY.git
cd YOUR-REPOSITORY
npm install
npm run setup
npm run dev
```

The setup command prints your Dashboard Key. Copy it, open **http://localhost:5173**, and paste it into the login screen.

### Linux

Install Git and [Node.js 20 or newer](https://nodejs.org/) using your distribution's package manager. Then run:

```bash
git clone https://github.com/YOUR-USERNAME/YOUR-REPOSITORY.git
cd YOUR-REPOSITORY
npm install
npm run setup
npm run dev
```

Copy the Dashboard Key printed by setup. Open **http://localhost:5173** and paste it into the login screen.

### macOS

Install [Git](https://git-scm.com/downloads) and [Node.js 20 or newer](https://nodejs.org/). Then open Terminal:

```bash
git clone https://github.com/YOUR-USERNAME/YOUR-REPOSITORY.git
cd YOUR-REPOSITORY
npm install
npm run setup
npm run dev
```

Copy the Dashboard Key printed by setup. Open **http://localhost:5173** and paste it into the login screen.

## Dashboard Key vs Premium License Key

These are two different keys:

- **Dashboard Key:** Each installation owner generates their own key by running `npm run setup`. It protects access to their dashboard. You do not issue this key to customers.
- **Premium License Key:** A separate key issued by the NIGHTFALL owner. Users paste it into the Premium activation section to unlock Premium features.

If `.env` already exists, `npm run setup` will not overwrite it or change its Dashboard Key. To create a fresh key, back up your existing `.env`, remove it, and run `npm run setup` again.

## Premium access

Premium supports up to 100 clients and Follow Player. To ask about a Premium license, contact **@KL_Anonymous** on Telegram. Never post a license token publicly. License activation requires an internet connection to the NIGHTFALL license API.

## Useful commands

```bash
npm run setup   # Create .env and generate a Dashboard Key (first run)
npm run dev     # Start development dashboard
npm run check   # Check backend JavaScript syntax
npm run build   # Build frontend assets
npm start       # Start production server after building
```

## Environment file (.env)

The repository includes `.env.example` as a template. `npm run setup` copies its settings into a new local `.env` and automatically generates a Dashboard Key. You normally do not need to edit `.env` manually.

Never add your real `.env` to GitHub. The `.gitignore` file excludes it. The public license API URL is already configured in `.env.example`; do not put `OWNER_API_SECRET` in the public app.

## Safety and permission

Use NIGHTFALL only on Minecraft servers you own or have explicit permission to test. Get approval from the server owner and respect their limits. Do not use it to disrupt services, evade bans or authentication, bypass anti-cheat, or interfere with other players.

NIGHTFALL is provided as-is. You are responsible for obtaining permission and using it lawfully and safely.

## Requirements

- Node.js 20 or newer
- npm
- Internet access to install packages and verify Premium licenses
- A Minecraft Java server you own or are authorized to test

---

**NIGHTFALL — Test responsibly. Build confidently.**
