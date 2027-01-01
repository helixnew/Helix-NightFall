
import mineflayer from 'mineflayer';
import pathfinderPlugin from 'mineflayer-pathfinder';

const { pathfinder, Movements, goals } = pathfinderPlugin;

const HARD_MAX_BOTS = 100;
const HARD_MIN_GAP_MS = 2000;
const MAX_RECONNECT_ATTEMPTS = 10;
const RECONNECT_DELAYS_MS = [
  5000, 10000, 15000, 20000, 30000,
  45000, 60000, 90000, 120000, 180000
];
const NAME_RE = /^[A-Za-z0-9_]{3,16}$/;

// Mining is explicit only. Roaming and following never mine blocks.
const MINE_ALLOWLIST = new Set([
  'stone', 'cobblestone', 'dirt', 'grass_block',
  'sand', 'gravel', 'oak_log', 'birch_log',
  'spruce_log', 'jungle_log', 'acacia_log',
  'dark_oak_log', 'mangrove_log'
]);

export class BotManager {
  constructor(io) {
    this.io = io;
    this.bots = new Map();
    this.connecting = false;
    this.cancelRequested = false;
    this.stopping = false;
    this.roamTimers = new Map();
    this.followTimers = new Map();
    this.lastChatAt = new Map();
    this.playerTimer = null;
  }

  send(event, payload) {
    this.io.emit(event, payload);
  }

  log(message, level = 'info') {
    this.send('activity:log', {
      message: String(message),
      level,
      at: new Date().toISOString()
    });
  }

  snapshot() {
    const bots = [...this.bots.entries()].map(([username, entry]) => {
      const bot = entry.bot;
      const position = bot?.entity?.position;
      return {
        username,
        status: entry.status,
        position: position
          ? `${Math.floor(position.x)}, ${Math.floor(position.y)}, ${Math.floor(position.z)}`
          : '—',
        health: Number.isFinite(bot?.health) ? bot.health : null,
        food: Number.isFinite(bot?.food) ? bot.food : null,
        behaviour: entry.behaviour || 'IDLE',
        crouching: Boolean(entry.crouching)
      };
    });

    this.send('bots:snapshot', {
      bots,
      connecting: this.connecting,
      stopping: this.stopping,
      maxBots: HARD_MAX_BOTS
    });
  }

  getSelected(names) {
    if (!Array.isArray(names) || names.length === 0) {
      return [...this.bots.entries()];
    }

    return names
      .map(name => [String(name), this.bots.get(String(name))])
      .filter(([, entry]) => entry);
  }

  async connectFleet(input = {}) {
    if (this.connecting || this.stopping || this.bots.size > 0) {
      throw new Error('A bot session is already active or shutting down.');
    }

    if (input.authorized !== true) {
      throw new Error('Confirm that you own or have permission to test this server.');
    }

    const host = String(input.host || '').trim();
    const port = Number(input.port || 25565);
    const count = Number(input.count || 1);
    const prefix = String(input.prefix || 'NIGHTFALL')
      .replace(/[^A-Za-z0-9_]/g, '')
      .slice(0, 10) || 'NIGHTFALL';

    const gapSeconds = Math.max(
      2,
      Math.min(30, Number(input.gapSeconds || 5))
    );
    const gapMs = Math.max(HARD_MIN_GAP_MS, gapSeconds * 1000);
    const autoAuth = input.autoAuth === true;
    const authPassword = String(input.authPassword || '');
    const registerCommand = String(input.registerCommand || '/register {password} {password}').trim();
    const loginCommand = String(input.loginCommand || '/login {password}').trim();
    if (autoAuth && (!authPassword || authPassword.length > 64 || /[\r\n]/.test(authPassword))) {
      throw new Error('Enter a valid test-server password (1–64 characters).');
    }
    for (const command of [registerCommand, loginCommand]) {
      if (autoAuth && (!command.startsWith('/') || command.length > 120 || /[\r\n]/.test(command))) {
        throw new Error('Authentication commands must start with / and be 120 characters or fewer.');
      }
    }

    if (!host || host.length > 253 || /[\s/]/.test(host)) {
      throw new Error('Enter a valid Minecraft hostname or IP.');
    }

    if (!Number.isInteger(port) || port < 1 || port > 65535) {
      throw new Error('Port must be between 1 and 65535.');
    }

    if (!Number.isInteger(count) || count < 1 || count > HARD_MAX_BOTS) {
      throw new Error(`Fleet size must be between 1 and ${HARD_MAX_BOTS}.`);
    }

    this.connecting = true;
    this.cancelRequested = false;
    this.snapshot();

    this.log(`Starting ${count} paced test client(s) for ${host}:${port}.`);

    try {
      for (let index = 1; index <= count; index += 1) {
        if (this.cancelRequested || this.stopping) break;

        const username = `${prefix}${String(index).padStart(2, '0')}`.slice(0, 16);

        if (!NAME_RE.test(username)) {
          throw new Error(`Invalid generated username: ${username}`);
        }

        if (this.bots.has(username)) {
          throw new Error(`Bot name ${username} is already in use.`);
        }

        const entry = {
          bot: null,
          host,
          port,
          username,
          status: 'CONNECTING',
          movements: null,
          roaming: false,
          following: false,
          crouching: false,
          behaviour: 'CONNECTING',
          retryAttempts: 0,
          reconnectTimer: null,
          stableTimer: null,
          intentionalDisconnect: false,
          kicked: false,
          autoAuth,
          authPassword,
          registerCommand,
          loginCommand,
          authAttempted: { register: false, login: false }
        };

        this.bots.set(username, entry);
        this.createBotConnection(username, entry);

        this.log(`Connection ${index}/${count} started: ${username}.`);
        this.snapshot();

        if (index < count) {
          await new Promise(resolve => setTimeout(resolve, gapMs));
        }
      }
    } finally {
      this.connecting = false;
      this.snapshot();

      this.send('bots:state', {
        state: this.stopping
          ? 'STOPPING'
          : this.bots.size ? 'ACTIVE' : 'READY'
      });

      if (this.cancelRequested) {
        this.log('Pending connection batch cancelled.', 'warning');
      }

      if (this.stopping && this.bots.size === 0) {
        this.finishStop();
      }
    }
  }

  createBotConnection(username, entry) {
    if (entry.intentionalDisconnect || this.stopping) return;

    try {
      const bot = mineflayer.createBot({
        host: entry.host,
        port: entry.port,
        username,
        auth: 'offline',
        hideErrors: false,
        checkTimeoutInterval: 30000
      });

      entry.bot = bot;
      entry.authAttempted = { register: false, login: false };
      entry.authUi = null;
      entry.status = 'CONNECTING';
      entry.behaviour = 'CONNECTING';
      bot.loadPlugin(pathfinder);
      this.bindEvents(username, entry);
      this.snapshot();
    } catch (error) {
      entry.bot = null;
      this.log(`${username}: connection setup failed: ${error.message}`, 'error');
      this.scheduleReconnect(username, entry, error.message);
    }
  }

  scheduleReconnect(username, entry, reason = '') {
    if (
      entry.intentionalDisconnect ||
      entry.kicked ||
      this.stopping ||
      !this.bots.has(username)
    ) return;

    if (isPermanentDisconnect(reason)) {
      entry.status = 'REJECTED';
      this.log(`${username}: not retrying; server reported a permanent rejection.`, 'warning');
      this.snapshot();
      return;
    }

    if (entry.retryAttempts >= MAX_RECONNECT_ATTEMPTS) {
      entry.status = 'RETRY LIMIT';
      this.log(`${username}: reached the ${MAX_RECONNECT_ATTEMPTS}-retry limit.`, 'warning');
      this.snapshot();
      return;
    }

    if (entry.reconnectTimer) clearTimeout(entry.reconnectTimer);

    const delay = RECONNECT_DELAYS_MS[entry.retryAttempts];
    entry.retryAttempts += 1;
    entry.status = `RETRY ${entry.retryAttempts}/${MAX_RECONNECT_ATTEMPTS}`;

    this.log(
      `${username}: reconnect ${entry.retryAttempts}/${MAX_RECONNECT_ATTEMPTS} scheduled in ${Math.round(delay / 1000)}s.`,
      'warning'
    );
    this.snapshot();

    entry.reconnectTimer = setTimeout(() => {
      entry.reconnectTimer = null;

      if (
        entry.intentionalDisconnect ||
        entry.kicked ||
        this.stopping ||
        !this.bots.has(username)
      ) return;

      this.log(`${username}: attempting reconnection ${entry.retryAttempts}/${MAX_RECONNECT_ATTEMPTS}.`);
      this.createBotConnection(username, entry);
    }, delay);
  }

  bindEvents(username, entry) {
    const bot = entry.bot;

    bot.on('login', () => {
      entry.status = 'LOGGED IN';
      entry.behaviour = 'IDLE';
      this.snapshot();
    });

    // Detect common authentication UI surfaces without guessing field/slot
    // mappings. Plugins can use unrelated layouts; never submit a password
    // into an unknown form or click an arbitrary inventory slot.
    bot.on('windowOpen', window => {
      if (entry.bot !== bot) return;
      const title = String(window?.title || '');
      const isAuthWindow = /register|registration|login|log in|password|authenticate|account/i.test(title);
      if (!isAuthWindow) return;
      entry.authUi = {
        kind: 'inventory-window',
        title: title.slice(0, 100),
        slots: Number.isFinite(window?.slots?.length) ? window.slots.length : null
      };
      entry.status = 'AUTH GUI DETECTED';
      this.log(`${username}: authentication inventory GUI detected; no generic slot mapping is safe. Configure a plugin-specific handler.`, 'warning');
      this.send('auth:detected', { username, kind: 'inventory-window', title: title.slice(0, 100), slots: entry.authUi.slots });
      this.snapshot();
    });

    // Minecraft 1.21+ servers may use protocol dialogs rather than inventory
    // windows. Packet names are inspected only; packet payloads are not logged.
    bot._client?.on('packet', (_data, meta) => {
      if (entry.bot !== bot) return;
      const packetName = String(meta?.name || '').toLowerCase();
      if (!packetName.includes('dialog')) return;
      entry.authUi = { kind: 'protocol-dialog', title: '' };
      entry.status = 'AUTH DIALOG DETECTED';
      this.log(`${username}: server dialog packet detected; this dialog type needs a compatible protocol handler.`, 'warning');
      this.send('auth:detected', { username, kind: 'protocol-dialog' });
      this.snapshot();
    });

    // Auto-auth is opt-in and only responds to explicit register/login prompts.
    // Never log the prompt or the password-bearing command.
    bot.on('messagestr', message => {
      if (!entry.autoAuth || !entry.authPassword || entry.bot !== bot) return;
      const prompt = String(message || '').toLowerCase();
      let kind = null;
      if (/\b(register|registr|create an account|please sign up)\b/.test(prompt)) kind = 'register';
      else if (/\b(login|log in|log-in|please authenticate|enter your password)\b/.test(prompt)) kind = 'login';
      if (!kind || entry.authAttempted[kind]) return;
      const template = kind === 'register' ? entry.registerCommand : entry.loginCommand;
      const command = template
        .replaceAll('{password}', entry.authPassword)
        .replaceAll('{username}', username);
      if (!command.startsWith('/') || /[\r\n]/.test(command)) return;
      entry.authAttempted[kind] = true;
      try {
        bot.chat(command);
        this.log(`${username}: sent configured ${kind} command after server prompt.`);
      } catch {
        this.log(`${username}: could not send ${kind} command.`, 'warning');
      }
    });

    bot.once('spawn', () => {
      entry.status = 'ONLINE';
      entry.behaviour = 'IDLE';

      try {
        entry.movements = new Movements(bot);
        entry.movements.canDig = false;
        entry.movements.allow1by1towers = false;
        entry.movements.allowParkour = true;
        entry.movements.allowSprinting = false;
        bot.pathfinder.setMovements(entry.movements);
      } catch (error) {
        this.log(`${username}: pathfinder setup failed: ${error.message}`, 'warning');
      }

      // Reset the retry counter only after a stable minute online.
      if (entry.stableTimer) clearTimeout(entry.stableTimer);
      entry.stableTimer = setTimeout(() => {
        if (entry.bot === bot && entry.status === 'ONLINE') {
          entry.retryAttempts = 0;
        }
      }, 60000);

      this.log(`${username} spawned in the world.`);
      this.snapshot();
      this.publishPlayers();
    });

    bot.on('kicked', reason => {
      entry.kicked = true;
      entry.status = 'KICKED';
      if (entry.reconnectTimer) clearTimeout(entry.reconnectTimer);
      entry.reconnectTimer = null;
      this.log(`${username} kicked; automatic retry stopped: ${safeReason(reason)}`, 'warning');
      this.snapshot();
    });

    bot.on('error', error => {
      entry.status = 'ERROR';
      this.log(`${username} error: ${error?.message || error}`, 'error');
      this.snapshot();
    });

    bot.once('end', reason => {
      if (entry.stableTimer) clearTimeout(entry.stableTimer);
      entry.stableTimer = null;

      this.clearBehaviour(username);
      entry.bot = null;
      entry.movements = null;
      this.lastChatAt.delete(username);

      const detail = reason ? safeReason(reason) : '';
      this.log(`${username} disconnected${detail ? `: ${detail}` : '.'}`, 'warning');

      if (entry.intentionalDisconnect || this.stopping) {
        if (entry.reconnectTimer) clearTimeout(entry.reconnectTimer);
        entry.reconnectTimer = null;
        this.bots.delete(username);
      } else if (entry.kicked || isPermanentDisconnect(detail)) {
        entry.status = entry.kicked ? 'KICKED' : 'REJECTED';
        this.log(`${username}: automatic retry stopped because the server rejected the connection.`, 'warning');
      } else {
        this.scheduleReconnect(username, entry, detail);
      }

      this.snapshot();
      this.publishPlayers();

      if (this.stopping && this.bots.size === 0 && !this.connecting) {
        this.finishStop();
      }
    });

    bot.on('playerJoined', () => this.publishPlayersThrottled());
    bot.on('playerLeft', () => this.publishPlayersThrottled());
  }

  publishPlayersThrottled() {
    if (this.playerTimer) return;

    this.playerTimer = setTimeout(() => {
      this.playerTimer = null;
      this.publishPlayers();
    }, 1500);
  }

  publishPlayers() {
    const players = new Map();

    for (const [observer, entry] of this.bots.entries()) {
      if (!entry.bot) continue;
      for (const [name, player] of Object.entries(entry.bot.players || {})) {
        if (name === entry.bot.username) continue;

        const position = player?.entity?.position;

        players.set(name, {
          username: name,
          position: position
            ? `${Math.floor(position.x)}, ${Math.floor(position.y)}, ${Math.floor(position.z)}`
            : 'not in view',
          observedBy: observer
        });
      }
    }

    this.send('players:update', [...players.values()]);
  }

  clearBehaviour(username) {
    const roamTimer = this.roamTimers.get(username);
    if (roamTimer) clearTimeout(roamTimer);
    this.roamTimers.delete(username);

    const followTimer = this.followTimers.get(username);
    if (followTimer) clearInterval(followTimer);
    this.followTimers.delete(username);

    const entry = this.bots.get(username);
    if (entry) {
      entry.roaming = false;
      entry.following = false;
      entry.behaviour = 'IDLE';

      try {
        entry.bot?.pathfinder?.setGoal(null);
        entry.bot?.clearControlStates();
      } catch {
        // Bot may already be disconnected.
      }
    }
  }

  roam({ names, radius = 40, minDelaySeconds = 1, maxDelaySeconds = 4 } = {}) {
    const safeRadius = Math.max(8, Math.min(128, Number(radius) || 40));
    const minDelay = Math.max(1, Math.min(120, Number(minDelaySeconds) || 1)) * 1000;
    const maxDelay = Math.max(
      minDelay,
      Math.min(18, Number(maxDelaySeconds) || 40) * 1000
    );

    let started = 0;

    for (const [username, entry] of this.getSelected(names)) {
      const { bot } = entry;

      if (entry.status !== 'ONLINE' || !entry.movements || !bot.entity) {
        continue;
      }

      this.clearBehaviour(username);
      entry.roaming = true;
      entry.behaviour = 'EXPLORING';

      bot.pathfinder.setMovements(entry.movements);

      const chooseDestination = () => {
        if (!this.bots.has(username) || !entry.roaming || !bot.entity) return;

        const current = bot.entity.position;
        const angle = Math.random() * Math.PI * 2;
        const distance = 6 + Math.random() * safeRadius;

        const x = Math.floor(current.x + Math.cos(angle) * distance);
        const z = Math.floor(current.z + Math.sin(angle) * distance);

        try {
          // GoalXZ lets the pathfinder select a reachable Y coordinate.
          bot.pathfinder.setGoal(new goals.GoalXZ(x, z));
        } catch (error) {
          this.log(`${username} navigation error: ${error.message}`, 'warning');
        }

        const wait = minDelay + Math.random() * (maxDelay - minDelay);

        this.roamTimers.set(
          username,
          setTimeout(chooseDestination, wait)
        );
      };

      chooseDestination();
      started += 1;
    }

    this.snapshot();
    this.log(`Random exploration started for ${started} client(s).`);
  }

  follow({ names, target } = {}) {
    const targetName = String(target || '').trim();

    if (!targetName) {
      throw new Error('Enter a player name to follow.');
    }

    let started = 0;

    for (const [username, entry] of this.getSelected(names)) {
      const { bot } = entry;

      if (entry.status !== 'ONLINE' || !entry.movements || !bot.entity) {
        continue;
      }

      const targetEntity = bot.players?.[targetName]?.entity;

      if (!targetEntity) {
        this.log(`${username} cannot currently see ${targetName}.`, 'warning');
        continue;
      }

      this.clearBehaviour(username);
      entry.following = true;
      entry.behaviour = `FOLLOWING ${targetName}`;

      bot.pathfinder.setMovements(entry.movements);

      const updateFollow = () => {
        if (!this.bots.has(username) || !entry.following) return;

        const currentTarget = bot.players?.[targetName]?.entity;

        if (!currentTarget) {
          this.log(`${username} lost sight of ${targetName}.`, 'warning');
          this.clearBehaviour(username);
          this.snapshot();
          return;
        }

        bot.pathfinder.setGoal(
          new goals.GoalFollow(currentTarget, 2),
          true
        );
      };

      updateFollow();

      this.followTimers.set(
        username,
        setInterval(updateFollow, 2000)
      );

      started += 1;
    }

    this.snapshot();
    this.log(`Following ${targetName} with ${started} client(s).`);
  }

  crouch({ names, enabled = true } = {}) {
    const shouldCrouch = Boolean(enabled);
    let changed = 0;

    for (const [username, entry] of this.getSelected(names)) {
      if (entry.status !== 'ONLINE') continue;

      entry.bot.setControlState('sneak', shouldCrouch);
      entry.crouching = shouldCrouch;
      changed += 1;
    }

    this.snapshot();
    this.log(`Crouch ${shouldCrouch ? 'enabled' : 'disabled'} for ${changed} client(s).`);
  }

  async mine({ names, x, y, z } = {}) {
    const coords = [Number(x), Number(y), Number(z)];

    if (!coords.every(Number.isFinite)) {
      throw new Error('Mining requires valid block coordinates x, y and z.');
    }

    let mined = 0;

    for (const [username, entry] of this.getSelected(names)) {
      const { bot } = entry;

      if (entry.status !== 'ONLINE' || !bot.entity) continue;

      const position = bot.entity.position;
      const distance = position.distanceTo({
        x: coords[0] + 0.5,
        y: coords[1] + 0.5,
        z: coords[2] + 0.5
      });

      if (distance > 4.5) {
        this.log(`${username}: target block is too far away (max 4.5 blocks).`, 'warning');
        continue;
      }

      const block = bot.blockAt(coords);

      if (!block || block.name === 'air') {
        this.log(`${username}: no mineable block at those coordinates.`, 'warning');
        continue;
      }

      if (!MINE_ALLOWLIST.has(block.name)) {
        this.log(`${username}: ${block.name} is not on the mining allowlist.`, 'warning');
        continue;
      }

      try {
        this.clearBehaviour(username);
        entry.behaviour = 'MINING';

        await bot.dig(block, true);

        mined += 1;
        this.log(`${username} mined ${block.name} at ${coords.join(', ')}.`);
      } catch (error) {
        this.log(`${username} mining failed: ${error.message}`, 'warning');
      } finally {
        if (this.bots.has(username)) {
          entry.behaviour = 'IDLE';
        }
      }
    }

    this.snapshot();
    return mined;
  }

  stopMovement({ names } = {}) {
    let stopped = 0;

    for (const [username] of this.getSelected(names)) {
      this.clearBehaviour(username);
      stopped += 1;
    }

    this.snapshot();
    this.log(`Movement stopped for ${stopped} client(s).`);
  }

  chat({ names, message } = {}) {
    const text = String(message || '').trim().slice(0, 200);

    if (!text) throw new Error('Chat message cannot be empty.');

    let sent = 0;

    for (const [username, entry] of this.getSelected(names)) {
      if (entry.status !== 'ONLINE') continue;

      const last = this.lastChatAt.get(username) || 0;

      if (Date.now() - last < 2000) {
        this.log(`${username} chat cooldown active; skipped.`, 'warning');
        continue;
      }

      entry.bot.chat(text);
      this.lastChatAt.set(username, Date.now());
      sent += 1;
    }

    this.log(`Message sent by ${sent} selected client(s).`);
  }

  inventory({ names } = {}) {
    for (const [username, entry] of this.getSelected(names)) {
      if (entry.status !== 'ONLINE' || !entry.bot) {
        this.send('bots:inventory', { username, items: [], error: 'Client is not online.' });
        continue;
      }

      const items = (entry.bot.inventory?.items?.() || []).map(item => ({
        name: item.displayName || item.name,
        count: item.count
      }));

      this.send('bots:inventory', { username, items });
    }
  }

  cancelConnect() {
    this.cancelRequested = true;
    this.log('Connection cancellation requested.', 'warning');
  }

  async disconnectSelected({ names } = {}) {
    for (const [username, entry] of this.getSelected(names)) {
      this.clearBehaviour(username);
      entry.intentionalDisconnect = true;
      if (entry.reconnectTimer) clearTimeout(entry.reconnectTimer);
      entry.reconnectTimer = null;
      if (entry.stableTimer) clearTimeout(entry.stableTimer);
      entry.stableTimer = null;
      entry.status = 'DISCONNECTING';

      try {
        if (entry.bot) entry.bot.quit('NIGHTFALL dashboard disconnect');
        else this.bots.delete(username);
      } catch {
        this.bots.delete(username);
      }
    }

    this.snapshot();
  }

  async disconnectAll() {
    if (this.stopping) return;

    this.stopping = true;
    this.cancelRequested = true;

    this.send('bots:state', { state: 'STOPPING' });
    this.log('Disconnecting all test clients...');

    for (const [username, entry] of [...this.bots.entries()]) {
      this.clearBehaviour(username);
      entry.intentionalDisconnect = true;
      if (entry.reconnectTimer) clearTimeout(entry.reconnectTimer);
      entry.reconnectTimer = null;
      if (entry.stableTimer) clearTimeout(entry.stableTimer);
      entry.stableTimer = null;
      entry.status = 'DISCONNECTING';

      try {
        if (entry.bot) entry.bot.quit('NIGHTFALL dashboard shutdown');
        else this.bots.delete(username);
      } catch {
        this.bots.delete(username);
      }
    }

    this.snapshot();

    if (this.bots.size === 0 && !this.connecting) {
      this.finishStop();
    }

    this.stopTimer = setTimeout(() => {
      for (const [username, entry] of [...this.bots.entries()]) {
        try {
          entry.bot?.end();
        } catch {
          // Already disconnected.
        }

        if (entry.reconnectTimer) clearTimeout(entry.reconnectTimer);
        if (entry.stableTimer) clearTimeout(entry.stableTimer);
        this.bots.delete(username);
        this.clearBehaviour(username);
      }

      this.finishStop();
    }, 8000);
  }

  finishStop() {
    if (this.stopTimer) clearTimeout(this.stopTimer);

    this.stopTimer = null;
    this.stopping = false;
    this.cancelRequested = false;

    this.send('bots:state', { state: 'READY' });
    this.log('All clients disconnected. Fleet is ready.');
    this.snapshot();
  }

  async shutdown() {
    if (!this.stopping) await this.disconnectAll();

    const deadline = Date.now() + 9000;

    while (
      (this.bots.size > 0 || this.connecting || this.stopping) &&
      Date.now() < deadline
    ) {
      await new Promise(resolve => setTimeout(resolve, 100));
    }
  }
}

function isPermanentDisconnect(reason) {
  const text = String(reason || '').toLowerCase();
  return /banned|banished|whitelist|not whitelisted|invalid session|failed to verify|authentication failed|unauthenticated|duplicate login|not authenticated/.test(text);
}

function safeReason(reason) {
  if (typeof reason === 'string') return reason.slice(0, 180);

  try {
    return JSON.stringify(reason).slice(0, 180);
  } catch {
    return 'unknown reason';
  }
}
