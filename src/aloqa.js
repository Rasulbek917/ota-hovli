// Uzoqdagi do'st bilan aloqa: bepul ommaviy MQTT uzatgichi orqali (ro'yxatdan o'tish kerak emas).
// Xona kodidan mavzu nomi va shifr kaliti olinadi: uzatgich faqat shifrlangan baytlarni ko'radi.
const BROKERS = ["wss://broker.emqx.io:8084/mqtt", "wss://broker.hivemq.com:8884/mqtt"];
const LETTERS = "ABCDEFGHJKMNPQRSTUVWXYZ23456789"; // o'xshash belgilarsiz (O/0, I/1/L yo'q)
const enc = new TextEncoder(), dec = new TextDecoder();

export const supported = () => !!(globalThis.WebSocket && globalThis.crypto?.subtle);

/** Kiritilgan kodni tartibga soladi: "XXXXX-XXXXX" yoki null. Birinchi belgi - uzatgich raqami. */
export function normalize(text) {
  const raw = String(text ?? "").toUpperCase().replace(/[^A-Z0-9]/g, "");
  if (raw.length !== 10 || !BROKERS[Number(raw[0]) - 2] || [...raw.slice(1)].some((c) => !LETTERS.includes(c))) return null;
  return `${raw.slice(0, 5)}-${raw.slice(5)}`;
}

/** Yangi xona kodi. Raqamlar 2 dan boshlanadi (1 harflarga o'xshab ketadi). */
export function newCode(broker = 0) {
  const random = crypto.getRandomValues(new Uint8Array(9));
  return normalize(`${broker + 2}${[...random].map((n) => LETTERS[n % LETTERS.length]).join("")}`);
}

// ---------------------------------------------------------------- MQTT 3.1.1 (faqat keragi)
const text = (value) => { const b = enc.encode(value); return [b.length >> 8, b.length & 255, ...b]; };

function packet(type, body = []) {
  const size = [];
  let n = body.length;
  do { size.push((n % 128) | (n > 127 ? 128 : 0)); n = Math.floor(n / 128); } while (n);
  const out = new Uint8Array(1 + size.length + body.length);
  out.set([type, ...size]);
  out.set(body, 1 + size.length);
  return out;
}

/** Oqimdan to'liq paketlarni ajratadi; qolgan bo'lagi qaytariladi. */
function split(buffer, take) {
  let at = 0;
  while (at + 2 <= buffer.length) {
    let size = 0, shift = 1, head = 1;
    for (;;) {
      if (at + head >= buffer.length) return buffer.slice(at);
      const byte = buffer[at + head++];
      size += (byte & 127) * shift;
      shift *= 128;
      if (!(byte & 128)) break;
      if (head > 4) return new Uint8Array(0);
    }
    if (at + head + size > buffer.length) break;
    take(buffer[at] >> 4, buffer.subarray(at + head, at + head + size));
    at += head + size;
  }
  return buffer.slice(at);
}

export class Room {
  /** hooks: message(obyekt) - do'stdan kelgan xabar; status("ulanmoqda" | "ulandi" | "uzildi") */
  constructor(code, hooks) {
    Object.assign(this, { code, hooks, closed: false, ready: false, socket: null, delay: 1000 });
  }

  async open() {
    const hash = async (label) => new Uint8Array(await crypto.subtle.digest("SHA-256", enc.encode(`ota-hovli|${label}|${this.code}`)));
    this.topic = `ota-hovli/v1/${[...(await hash("mavzu")).slice(0, 12)].map((b) => b.toString(16).padStart(2, "0")).join("")}`;
    this.key = await crypto.subtle.importKey("raw", await hash("kalit"), "AES-GCM", false, ["encrypt", "decrypt"]);
    if (!this.closed) this.connect();
  }

  connect() {
    this.hooks.status("ulanmoqda");
    const socket = new WebSocket(BROKERS[Number(this.code[0]) - 2], "mqtt");
    socket.binaryType = "arraybuffer";
    this.socket = socket;
    let rest = new Uint8Array(0), heard = Date.now();
    const limit = setTimeout(() => socket.close(), 10000);
    const ping = setInterval(() => {
      if (Date.now() - heard > 45000) return socket.close();
      if (socket.readyState === 1) socket.send(packet(0xc0));
    }, 15000);
    socket.onopen = () => {
      const client = `oh${Math.random().toString(36).slice(2, 12)}`;
      socket.send(packet(0x10, [...text("MQTT"), 4, 2, 0, 30, ...text(client)]));
    };
    socket.onmessage = (e) => {
      heard = Date.now();
      const next = new Uint8Array(e.data), joined = new Uint8Array(rest.length + next.length);
      joined.set(rest);
      joined.set(next, rest.length);
      rest = split(joined, (type, body) => {
        if (type === 2) {
          if (body[1] !== 0) return socket.close();
          socket.send(packet(0x82, [0, 1, ...text(this.topic), 0]));
        } else if (type === 9) {
          clearTimeout(limit);
          this.ready = true;
          this.delay = 1000;
          this.hooks.status("ulandi");
        } else if (type === 3) this.receive(body.slice(2 + ((body[0] << 8) | body[1])));
      });
    };
    socket.onclose = () => {
      clearTimeout(limit);
      clearInterval(ping);
      this.ready = false;
      if (this.closed) return;
      this.hooks.status("uzildi");
      this.retry = setTimeout(() => this.connect(), this.delay);
      this.delay = Math.min(15000, this.delay * 2);
    };
  }

  async send(data) {
    if (!this.ready) return;
    const iv = crypto.getRandomValues(new Uint8Array(12));
    const sealed = new Uint8Array(await crypto.subtle.encrypt({ name: "AES-GCM", iv }, this.key, enc.encode(JSON.stringify(data))));
    if (this.socket?.readyState !== 1) return;
    this.socket.send(packet(0x30, [...text(this.topic), ...iv, ...sealed]));
  }

  async receive(bytes) {
    if (bytes.length < 29 || bytes.length > 2000) return;
    try {
      const plain = await crypto.subtle.decrypt({ name: "AES-GCM", iv: bytes.slice(0, 12) }, this.key, bytes.slice(12));
      const data = JSON.parse(dec.decode(plain));
      if (data && typeof data === "object" && !this.closed) this.hooks.message(data);
    } catch { /* begona yoki buzilgan xabar */ }
  }

  close() {
    this.closed = true;
    clearTimeout(this.retry);
    this.socket?.close();
  }
}
