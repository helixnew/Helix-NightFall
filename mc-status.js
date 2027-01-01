import net from 'node:net';

function encodeVarInt(value) {
  let n = value >>> 0;
  const bytes = [];
  do {
    let byte = n & 0x7f;
    n >>>= 7;
    if (n !== 0) byte |= 0x80;
    bytes.push(byte);
  } while (n !== 0);
  return Buffer.from(bytes);
}

function encodeString(value) {
  const data = Buffer.from(String(value), 'utf8');
  return Buffer.concat([encodeVarInt(data.length), data]);
}

function packet(payload) {
  return Buffer.concat([encodeVarInt(payload.length), payload]);
}

class SocketReader {
  constructor(socket) {
    this.socket = socket;
    this.buffer = Buffer.alloc(0);
    this.waiters = [];
    this.ended = false;
    this.error = null;

    socket.on('data', chunk => {
      this.buffer = Buffer.concat([this.buffer, chunk]);
      this.flush();
    });
    socket.on('end', () => {
      this.ended = true;
      this.flush();
    });
    socket.on('error', error => {
      this.error = error;
      this.flush();
    });
  }

  flush() {
    while (this.waiters.length) {
      const waiter = this.waiters[0];
      if (this.error) {
        this.waiters.shift();
        waiter.reject(this.error);
      } else if (this.buffer.length >= waiter.size) {
        this.waiters.shift();
        const value = this.buffer.subarray(0, waiter.size);
        this.buffer = this.buffer.subarray(waiter.size);
        waiter.resolve(value);
      } else if (this.ended) {
        this.waiters.shift();
        waiter.reject(new Error('Server closed the connection early'));
      } else {
        break;
      }
    }
  }

  read(size, timeoutMs = 3500) {
    if (this.error) return Promise.reject(this.error);
    if (this.buffer.length >= size) {
      const value = this.buffer.subarray(0, size);
      this.buffer = this.buffer.subarray(size);
      return Promise.resolve(value);
    }
    if (this.ended) return Promise.reject(new Error('Server closed the connection early'));

    return new Promise((resolve, reject) => {
      const waiter = { size, resolve, reject };
      const timer = setTimeout(() => {
        const index = this.waiters.indexOf(waiter);
        if (index >= 0) this.waiters.splice(index, 1);
        reject(new Error('Minecraft status request timed out'));
      }, timeoutMs);
      waiter.resolve = value => { clearTimeout(timer); resolve(value); };
      waiter.reject = error => { clearTimeout(timer); reject(error); };
      this.waiters.push(waiter);
      this.flush();
    });
  }

  async readVarInt() {
    let result = 0;
    let position = 0;
    while (position < 35) {
      const byte = (await this.read(1))[0];
      result |= (byte & 0x7f) << position;
      if ((byte & 0x80) === 0) return result >>> 0;
      position += 7;
    }
    throw new Error('Invalid VarInt from Minecraft server');
  }

  async readFrame() {
    const length = await this.readVarInt();
    if (length < 1 || length > 2 * 1024 * 1024) {
      throw new Error(`Invalid Minecraft packet length: ${length}`);
    }
    return this.read(length);
  }
}

function readVarIntFromBuffer(buffer, offset = 0) {
  let value = 0;
  let position = 0;
  let cursor = offset;
  while (cursor < buffer.length && position < 35) {
    const byte = buffer[cursor++];
    value |= (byte & 0x7f) << position;
    if ((byte & 0x80) === 0) return { value: value >>> 0, offset: cursor };
    position += 7;
  }
  return null;
}

function decodeString(buffer, offset) {
  const length = readVarIntFromBuffer(buffer, offset);
  if (!length) throw new Error('Malformed status response string length');
  const end = length.offset + length.value;
  if (end > buffer.length) throw new Error('Incomplete status response string');
  return buffer.subarray(length.offset, end).toString('utf8');
}

export async function pingMinecraft(host, port = 25565, timeoutMs = 3500) {
  const startedAt = Date.now();
  const socket = net.createConnection({ host, port });
  socket.setNoDelay(true);

  const hardTimeout = setTimeout(() => socket.destroy(new Error('Connection timed out')), timeoutMs);
  const reader = new SocketReader(socket);

  try {
    await new Promise((resolve, reject) => {
      socket.once('connect', resolve);
      socket.once('error', reject);
    });

    // Status handshake. Protocol -1 asks the server to report its own version.
    const handshake = Buffer.concat([
      encodeVarInt(0),
      encodeVarInt(0x7fffffff),
      encodeString(host),
      Buffer.from([(port >> 8) & 0xff, port & 0xff]),
      encodeVarInt(1)
    ]);
    socket.write(packet(handshake));
    socket.write(packet(encodeVarInt(0)));

    const statusFrame = await reader.readFrame();
    const statusPacketId = readVarIntFromBuffer(statusFrame, 0);
    if (!statusPacketId || statusPacketId.value !== 0) {
      throw new Error('Unexpected packet while reading Minecraft status');
    }
    const jsonText = decodeString(statusFrame, statusPacketId.offset);
    const status = JSON.parse(jsonText);

    const pingPayload = Buffer.alloc(9);
    encodeVarInt(1).copy(pingPayload, 0);
    pingPayload.writeBigInt64BE(BigInt(Date.now()), 1);
    socket.write(packet(pingPayload));

    let pingMs = Date.now() - startedAt;
    try {
      const pongFrame = await reader.readFrame();
      const pongId = readVarIntFromBuffer(pongFrame, 0);
      if (pongId?.value === 1) pingMs = Date.now() - startedAt;
    } catch {
      // Status data is still useful on servers that omit the optional pong.
    }

    const players = status.players || {};
    return {
      online: true,
      pingMs,
      checkedAt: new Date().toISOString(),
      version: status.version?.name || 'Unknown',
      protocol: status.version?.protocol ?? null,
      playersOnline: Number(players.online || 0),
      playersMax: Number(players.max || 0),
      sample: Array.isArray(players.sample) ? players.sample.slice(0, 20).map(p => p.name) : [],
      motd: flattenMotd(status.description),
      faviconPresent: Boolean(status.favicon)
    };
  } catch (error) {
    return {
      online: false,
      pingMs: null,
      checkedAt: new Date().toISOString(),
      error: error?.message || 'Unable to query Minecraft server'
    };
  } finally {
    clearTimeout(hardTimeout);
    socket.destroy();
  }
}

function flattenMotd(value) {
  if (typeof value === 'string') return value.replace(/§[0-9A-FK-OR]/gi, '').slice(0, 240);
  if (Array.isArray(value)) return value.map(flattenMotd).join('').slice(0, 240);
  if (value && typeof value === 'object') {
    return `${value.text || ''}${Array.isArray(value.extra) ? value.extra.map(flattenMotd).join('') : ''}`
      .replace(/§[0-9A-FK-OR]/gi, '').slice(0, 240);
  }
  return '';
}
