// Sunucusuz çok kullanıcılı oda — PeerJS üzerinde "full mesh" WebRTC.
//
// KEŞİF (discovery) NASIL ÇALIŞIR?
//  • Her katılımcının rastgele bir PeerJS kimliği vardır: geams-<oda>-<rastgele>
//  • Odaya ilk giren kişi ayrıca "hub" kimliğini alır: geams-<oda>
//    PeerJS sinyal sunucusu aynı kimliğin iki kez alınmasına izin vermez,
//    bu yüzden hub'ı her zaman tek bir kişi tutar (dağıtık kilit gibi).
//  • Sonra gelenler hub'a bağlanıp "kayıt" olur; hub güncel katılımcı listesini
//    (roster) herkese yayınlar.
//  • Katılımcılar listeyi görünce birbirlerine DOĞRUDAN bağlanır (ses/video
//    MediaConnection + sohbet/sinyal DataConnection). Çift bağlantıyı önlemek
//    için her çiftte kimliği alfabetik olarak büyük olan taraf arar.
//  • Hub ayrılırsa kalanlardan biri hub kimliğini otomatik devralır; mevcut
//    görüşmeler kesilmez çünkü medya hub'dan geçmez.

import Peer from 'peerjs';

const PREFIX = 'geams-mt-';
const HEARTBEAT_MS = 3000;
const PEER_TIMEOUT_MS = 15000;
const HUB_CONNECT_TIMEOUT_MS = 8000;
export const MAX_FILE = 50 * 1024 * 1024; // 50 MB

function buildIceServers() {
  const servers = [
    { urls: ['stun:stun.l.google.com:19302', 'stun:stun1.l.google.com:19302'] },
    { urls: 'stun:global.stun.twilio.com:3478' },
  ];
  // Farklı ağlardaki (ör. mobil veri ↔ kurumsal ağ) kullanıcılar için TURN
  // sunucusu gerekebilir. .env dosyasından verilebilir:
  //   VITE_TURN_URLS=turn:turn.ornek.com:3478,turns:turn.ornek.com:5349
  //   VITE_TURN_USERNAME=...   VITE_TURN_CREDENTIAL=...
  const urls = import.meta.env.VITE_TURN_URLS;
  if (urls) {
    servers.push({
      urls: urls.split(',').map((u) => u.trim()).filter(Boolean),
      username: import.meta.env.VITE_TURN_USERNAME,
      credential: import.meta.env.VITE_TURN_CREDENTIAL,
    });
  }
  return servers;
}

function peerOptions() {
  const opts = { debug: 0, config: { iceServers: buildIceServers() } };
  // Kendi PeerJS sunucunuzu kullanmak isterseniz (opsiyonel):
  const env = import.meta.env;
  if (env.VITE_PEER_HOST) {
    opts.host = env.VITE_PEER_HOST;
    opts.port = Number(env.VITE_PEER_PORT || 443);
    opts.path = env.VITE_PEER_PATH || '/';
    opts.secure = env.VITE_PEER_SECURE !== 'false';
    if (env.VITE_PEER_KEY) opts.key = env.VITE_PEER_KEY;
  }
  return opts;
}

export function sanitizeRoomId(raw) {
  return String(raw || '')
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9-]/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 40);
}

/** Google Meet tarzı oda kodu: abc-defg-hij */
export function generateRoomId() {
  const letters = 'abcdefghijkmnopqrstuvwxyz';
  const pick = (n) => Array.from({ length: n }, () => letters[Math.floor(Math.random() * letters.length)]).join('');
  return `${pick(3)}-${pick(4)}-${pick(3)}`;
}

function randomId(n = 10) {
  const chars = 'abcdefghijklmnopqrstuvwxyz0123456789';
  const buf = new Uint32Array(n);
  crypto.getRandomValues(buf);
  return Array.from(buf, (v) => chars[v % chars.length]).join('');
}

/** Küçük bir olay yayıcı. */
class Emitter {
  constructor() {
    this._l = {};
  }
  on(evt, fn) {
    (this._l[evt] ||= new Set()).add(fn);
    return () => this._l[evt]?.delete(fn);
  }
  emit(evt, ...args) {
    this._l[evt]?.forEach((fn) => {
      try {
        fn(...args);
      } catch (e) {
        console.error(e);
      }
    });
  }
}

/**
 * Olaylar:
 *  'status'   (status: 'connecting'|'connected'|'reconnecting'|'error', detail?)
 *  'peers'    (participants[])  — uzak katılımcıların anlık listesi
 *  'chat'     (msg)
 *  'reaction' ({ from, name, emoji })
 *  'notice'   ({ type, name, ... })  — katıldı/ayrıldı/el kaldırdı
 */
export class RoomClient extends Emitter {
  constructor({ roomId, name, localState, getOutboundStream }) {
    super();
    this.roomId = sanitizeRoomId(roomId);
    this.name = name;
    this.localState = { ...localState };
    this.getOutboundStream = getOutboundStream;
    this.myId = `${PREFIX}${this.roomId}-${randomId()}`;
    this.hubId = `${PREFIX}${this.roomId}`;

    this.peer = null; // kendi kimliğimiz
    this.hubPeer = null; // hub kimliğini tutuyorsak
    this.hubConn = null; // hub'a giden bağlantımız (hub değilsek)
    this.hubMembers = new Map(); // (hub isek) conn.peer → { id, name, conn }

    this.peers = new Map(); // uzak kimlik → katılımcı kaydı
    this.destroyed = false;
    this._timers = new Set();
    this._hubRetry = null;
  }

  // ───────────────────────── Yaşam döngüsü ─────────────────────────

  async join() {
    this.emit('status', 'connecting');
    this.startedAt = Date.now();
    this.peer = await this._openPeer(this.myId);
    this.peer.on('connection', (conn) => this._acceptData(conn));
    this.peer.on('call', (call) => this._acceptCall(call));
    this.peer.on('disconnected', () => this._reconnectSignalling(this.peer));
    this.peer.on('error', (err) => this._onPeerError(err));

    this._heartbeat = setInterval(() => this._tick(), HEARTBEAT_MS);
    window.addEventListener('beforeunload', this._onUnload);
    this._claimHub();
  }

  _onUnload = () => this.leave();

  leave() {
    if (this.destroyed) return;
    this.destroyed = true;
    for (const p of this.peers.values()) {
      this._send(p, { type: 'bye' });
    }
    clearInterval(this._heartbeat);
    clearTimeout(this._hubRetry);
    this._timers.forEach(clearTimeout);
    window.removeEventListener('beforeunload', this._onUnload);
    for (const p of this.peers.values()) this._closePeer(p);
    this.peers.clear();
    try {
      this.hubPeer?.destroy();
    } catch {
      /* yoksay */
    }
    try {
      this.peer?.destroy();
    } catch {
      /* yoksay */
    }
  }

  _openPeer(id) {
    return new Promise((resolve, reject) => {
      const p = new Peer(id, peerOptions());
      const onOpen = () => {
        p.off('error', onErr);
        resolve(p);
      };
      const onErr = (err) => {
        p.off('open', onOpen);
        try {
          p.destroy();
        } catch {
          /* yoksay */
        }
        reject(err);
      };
      p.once('open', onOpen);
      p.once('error', onErr);
    });
  }

  _reconnectSignalling(p) {
    if (this.destroyed || !p || p.destroyed) return;
    const t = setTimeout(() => {
      this._timers.delete(t);
      if (!this.destroyed && p.disconnected && !p.destroyed) {
        try {
          p.reconnect();
        } catch {
          /* yoksay */
        }
      }
    }, 1500);
    this._timers.add(t);
  }

  _onPeerError(err) {
    if (this.destroyed) return;
    if (err.type === 'peer-unavailable') {
      // Hub'a ulaşılamıyorsa hub'ı devralmayı dene.
      const m = String(err.message || '');
      const target = m.slice(m.lastIndexOf(' ') + 1);
      if (target === this.hubId) this._scheduleHubRetry(400);
      else if (this.peers.has(target)) this._dropPeer(target);
      return;
    }
    if (['network', 'server-error', 'socket-error', 'socket-closed'].includes(err.type)) {
      this.emit('status', 'reconnecting');
      this._reconnectSignalling(this.peer);
      return;
    }
    console.warn('[peer]', err.type, err);
  }

  // ───────────────────────── Hub (keşif) ─────────────────────────

  _scheduleHubRetry(delay) {
    if (this.destroyed) return;
    clearTimeout(this._hubRetry);
    this._hubRetry = setTimeout(() => {
      this._hubRetry = null;
      this._claimHub();
    }, delay);
  }

  async _claimHub() {
    if (this.destroyed || this.hubPeer) return;
    try {
      const hub = await this._openPeer(this.hubId);
      if (this.destroyed) {
        hub.destroy();
        return;
      }
      this.hubPeer = hub;
      this.hubConn?.close();
      this.hubConn = null;
      hub.on('connection', (conn) => this._hubAccept(conn));
      hub.on('disconnected', () => this._reconnectSignalling(hub));
      hub.on('error', (err) => console.warn('[hub]', err.type));
      hub.on('close', () => {
        if (this.hubPeer === hub) {
          this.hubPeer = null;
          this.hubMembers.clear();
          this._scheduleHubRetry(1000 + Math.random() * 1500);
        }
      });
      this.emit('status', 'connected');
      this._hubBroadcastRoster();
    } catch (err) {
      if (this.destroyed) return;
      if (err?.type === 'unavailable-id') {
        this._connectToHub();
      } else {
        this.emit('status', 'reconnecting', err?.type);
        this._scheduleHubRetry(2500 + Math.random() * 2000);
      }
    }
  }

  _connectToHub() {
    if (this.destroyed || this.hubPeer) return;
    const conn = this.peer.connect(this.hubId, { reliable: true, metadata: { role: 'member' } });
    this.hubConn = conn;
    const timeout = setTimeout(() => {
      if (!conn.open && this.hubConn === conn) {
        conn.close();
        this.hubConn = null;
        this._scheduleHubRetry(500 + Math.random() * 1500);
      }
    }, HUB_CONNECT_TIMEOUT_MS);

    conn.on('open', () => {
      clearTimeout(timeout);
      conn.send({ type: 'register', id: this.myId, name: this.name });
      this.emit('status', 'connected');
    });
    conn.on('data', (msg) => {
      if (msg?.type === 'roster') this._handleRoster(msg.members);
    });
    const lost = () => {
      clearTimeout(timeout);
      if (this.hubConn !== conn) return;
      this.hubConn = null;
      // Hub gitti → birimiz devralacak. Rastgele gecikme çakışmayı azaltır.
      this._scheduleHubRetry(300 + Math.random() * 1700);
    };
    conn.on('close', lost);
    conn.on('error', lost);
  }

  _hubAccept(conn) {
    conn.on('data', (msg) => {
      if (msg?.type === 'register' && typeof msg.id === 'string' && msg.id.startsWith(PREFIX + this.roomId + '-')) {
        this.hubMembers.set(conn.peer, { id: msg.id, name: String(msg.name || '').slice(0, 60), conn });
        this._hubBroadcastRoster();
      }
    });
    const gone = () => {
      if (this.hubMembers.delete(conn.peer)) this._hubBroadcastRoster();
    };
    conn.on('close', gone);
    conn.on('error', gone);
  }

  _hubRoster() {
    const members = [{ id: this.myId, name: this.name }];
    for (const m of this.hubMembers.values()) members.push({ id: m.id, name: m.name });
    return members;
  }

  _hubBroadcastRoster() {
    if (!this.hubPeer) return;
    const members = this._hubRoster();
    for (const m of this.hubMembers.values()) {
      if (m.conn.open) m.conn.send({ type: 'roster', members });
    }
    this._handleRoster(members);
  }

  _handleRoster(members) {
    if (!Array.isArray(members)) return;
    for (const m of members) {
      if (!m?.id || m.id === this.myId || this.peers.has(m.id)) continue;
      // Çift bağlantı olmasın: büyük kimlik arar, küçük olan bekler.
      if (this.myId > m.id) this._connectTo(m.id, m.name);
      else this._ensurePeer(m.id, m.name); // "bağlanıyor" olarak göster
    }
  }

  // ───────────────────────── Katılımcılar (mesh) ─────────────────────────

  _ensurePeer(id, name) {
    let p = this.peers.get(id);
    if (!p) {
      p = {
        id,
        name: name || 'Katılımcı',
        state: { mic: false, cam: false, screen: false, hand: false, screenTs: 0, handTs: 0 },
        stream: null,
        dataConn: null,
        mediaConn: null,
        lastSeen: Date.now(),
        joinedAt: Date.now(),
        connected: false,
        greeted: false,
      };
      this.peers.set(id, p);
      this._emitPeers();
    } else if (name && p.name === 'Katılımcı') {
      p.name = name;
    }
    return p;
  }

  _connectTo(id, name) {
    const p = this._ensurePeer(id, name);
    if (!p.dataConn) {
      const conn = this.peer.connect(id, { reliable: true, metadata: { name: this.name } });
      this._wireData(p, conn);
    }
    if (!p.mediaConn) {
      const call = this.peer.call(id, this.getOutboundStream(), { metadata: { name: this.name }, sdpTransform: boostOpus });
      if (call) this._wireCall(p, call);
    }
  }

  _acceptData(conn) {
    if (!conn.peer.startsWith(PREFIX + this.roomId + '-')) return conn.close();
    const p = this._ensurePeer(conn.peer, conn.metadata?.name);
    const old = p.dataConn;
    this._wireData(p, conn);
    if (old && old !== conn) old.close();
  }

  _acceptCall(call) {
    if (!call.peer.startsWith(PREFIX + this.roomId + '-')) return call.close();
    const p = this._ensurePeer(call.peer, call.metadata?.name);
    const old = p.mediaConn;
    call.answer(this.getOutboundStream(), { sdpTransform: boostOpus });
    this._wireCall(p, call);
    if (old && old !== call) old.close();
  }

  _wireData(p, conn) {
    p.dataConn = conn;
    conn.on('open', () => {
      p.lastSeen = Date.now();
      conn.send({ type: 'hello', name: this.name, state: this.localState });
    });
    conn.on('data', (msg) => this._onData(p, msg));
    const closed = () => {
      if (p.dataConn === conn) this._dropPeer(p.id);
    };
    conn.on('close', closed);
    conn.on('error', closed);
  }

  _wireCall(p, call) {
    p.mediaConn = call;
    call.on('stream', (stream) => {
      p.stream = stream;
      p.connected = true;
      p.lastSeen = Date.now();
      this._emitPeers();
    });
    const closed = () => {
      if (p.mediaConn === call) this._dropPeer(p.id);
    };
    call.on('close', closed);
    call.on('error', closed);
    // ICE kalıcı olarak koparsa temizle.
    const pc = call.peerConnection;
    if (pc) {
      pc.addEventListener('connectionstatechange', () => {
        if (pc.connectionState === 'failed') closed();
      });
    }
  }

  _onData(p, msg) {
    if (!msg || typeof msg !== 'object') return;
    p.lastSeen = Date.now();
    switch (msg.type) {
      case 'hello': {
        p.name = String(msg.name || p.name).slice(0, 60);
        p.state = { ...p.state, ...sanitizeState(msg.state) };
        if (!p.greeted) {
          p.greeted = true;
          this.emit('peer-ready', p.id);
          // Odaya ilk girdiğimizde zaten orada olanlar için bildirim gösterme.
          if (Date.now() - this.startedAt > 4000) this.emit('notice', { type: 'join', name: p.name, id: p.id });
        }
        this._emitPeers();
        break;
      }
      case 'state': {
        const prev = p.state;
        p.state = { ...p.state, ...sanitizeState(msg.state) };
        if (!prev.hand && p.state.hand) this.emit('notice', { type: 'hand', name: p.name, id: p.id });
        if (!prev.screen && p.state.screen) this.emit('notice', { type: 'screen', name: p.name, id: p.id });
        if (!prev.rec && p.state.rec) this.emit('notice', { type: 'rec', name: p.name, id: p.id });
        this._emitPeers();
        break;
      }
      case 'chat': {
        const text = String(msg.text || '').slice(0, 2000);
        if (!text) return;
        this.emit('chat', { id: String(msg.id || randomId()), from: p.id, name: p.name, text, ts: Number(msg.ts) || Date.now(), mine: false });
        break;
      }
      case 'reaction': {
        const emoji = String(msg.emoji || '').slice(0, 8);
        if (emoji) this.emit('reaction', { from: p.id, name: p.name, emoji });
        break;
      }
      case 'lower-hand': {
        // Başka biri elimizi indirdi (Teams'teki "eli indir" özelliği)
        this.emit('lower-hand', { by: p.name });
        break;
      }
      case 'bye':
        this._dropPeer(p.id);
        break;
      case 'file-start':
      case 'file-chunk':
      case 'file-end':
        this._onFile(p, msg);
        break;
      default:
        // Beyaz tahta vb. uygulama mesajları
        this.emit('data', { from: p.id, name: p.name, msg });
        break;
    }
  }

  _dropPeer(id) {
    const p = this.peers.get(id);
    if (!p) return;
    this.peers.delete(id);
    this._closePeer(p);
    if (p.greeted) this.emit('notice', { type: 'leave', name: p.name, id });
    this._emitPeers();
  }

  _closePeer(p) {
    try {
      p.dataConn?.close();
    } catch {
      /* yoksay */
    }
    try {
      p.mediaConn?.close();
    } catch {
      /* yoksay */
    }
  }

  _tick() {
    const now = Date.now();
    for (const p of [...this.peers.values()]) {
      if (p.dataConn?.open) this._send(p, { type: 'ping' });
      // Hiç bağlanamayan veya sessizce kaybolan katılımcıları temizle.
      if (now - p.lastSeen > PEER_TIMEOUT_MS) this._dropPeer(p.id);
    }
    // Hub, listeyi periyodik olarak yeniden yayınlar (kaçırılan güncellemeler için).
    if (this.hubPeer && (this._tickCount = (this._tickCount || 0) + 1) % 4 === 0) this._hubBroadcastRoster();
    // Hub bağlantısı kurulmamışsa ve hub değilsek tekrar dene.
    if (!this.hubPeer && !this.hubConn && !this._hubRetry) this._scheduleHubRetry(500);
  }

  _emitPeers() {
    this.emit('peers', this.getParticipants());
  }

  getParticipants() {
    return [...this.peers.values()].map((p) => ({
      id: p.id,
      name: p.name,
      state: p.state,
      stream: p.stream,
      connected: p.connected,
      joinedAt: p.joinedAt,
    }));
  }

  // ───────────────────────── Genel API ─────────────────────────

  _send(p, msg) {
    try {
      if (p.dataConn?.open) p.dataConn.send(msg);
    } catch {
      /* yoksay */
    }
  }

  sendTo(id, msg) {
    const p = this.peers.get(id);
    if (p) this._send(p, msg);
  }

  /** Bağlantı kalitesi ölçümü için ham RTCPeerConnection. */
  getPeerConnection(id) {
    return this.peers.get(id)?.mediaConn?.peerConnection || null;
  }

  // ───────────── P2P dosya aktarımı ─────────────
  // Dosya 15 KB'lık parçalara bölünür ve her katılımcıya veri kanalından
  // gönderilir. Kanal tamponu dolarsa beklenir (akış kontrolü).
  async sendFile(file, onProgress) {
    const id = randomId(12);
    const targets = [...this.peers.values()].filter((p) => p.dataConn?.open);
    const meta = { name: String(file.name).slice(0, 200), size: file.size, mime: file.type || 'application/octet-stream' };
    targets.forEach((p) => this._send(p, { type: 'file-start', id, ...meta, ts: Date.now() }));
    const CHUNK = 15000;
    let idx = 0;
    for (let off = 0; off < file.size; off += CHUNK, idx++) {
      const data = await file.slice(off, off + CHUNK).arrayBuffer();
      for (const p of targets) {
        if (!p.dataConn?.open) continue;
        await this._drain(p);
        this._send(p, { type: 'file-chunk', id, idx, data });
      }
      onProgress?.(Math.min(1, (off + CHUNK) / file.size));
      if (this.destroyed) return null;
    }
    targets.forEach((p) => this._send(p, { type: 'file-end', id }));
    onProgress?.(1);
    return { id, ...meta };
  }

  async _drain(p) {
    const dc = p.dataConn?.dataChannel;
    while (dc && dc.readyState === 'open' && (dc.bufferedAmount > 1 << 20 || p.dataConn._buffer?.length > 32)) {
      await new Promise((r) => setTimeout(r, 15));
    }
  }

  _onFile(p, msg) {
    this.incoming ||= new Map();
    const key = `${p.id}:${msg.id}`;
    if (msg.type === 'file-start') {
      if (!(msg.size >= 0) || msg.size > MAX_FILE) return;
      const f = { id: String(msg.id), name: String(msg.name || 'dosya').slice(0, 200), size: msg.size, mime: String(msg.mime || 'application/octet-stream'), parts: [], received: 0 };
      this.incoming.set(key, f);
      this.emit('file', { phase: 'start', id: f.id, from: p.id, fromName: p.name, name: f.name, size: f.size, mime: f.mime, ts: Number(msg.ts) || Date.now() });
    } else if (msg.type === 'file-chunk') {
      const f = this.incoming.get(key);
      if (!f || !msg.data) return;
      const bytes = msg.data instanceof ArrayBuffer ? msg.data : msg.data.buffer ? new Uint8Array(msg.data.buffer, msg.data.byteOffset, msg.data.byteLength) : null;
      if (!bytes) return;
      f.parts[msg.idx] = bytes;
      f.received += bytes.byteLength;
      if (f.received > f.size + 1024) return this.incoming.delete(key);
      this.emit('file', { phase: 'progress', id: f.id, from: p.id, progress: f.size ? f.received / f.size : 1 });
    } else if (msg.type === 'file-end') {
      const f = this.incoming.get(key);
      if (!f) return;
      this.incoming.delete(key);
      const blob = new Blob(f.parts.filter(Boolean), { type: f.mime });
      this.emit('file', { phase: 'done', id: f.id, from: p.id, blob, complete: blob.size === f.size });
    }
  }

  broadcast(msg) {
    for (const p of this.peers.values()) this._send(p, msg);
  }

  updateState(partial) {
    this.localState = { ...this.localState, ...partial };
    this.broadcast({ type: 'state', state: this.localState });
  }

  sendChat(text) {
    const msg = { type: 'chat', id: randomId(12), text, ts: Date.now() };
    this.broadcast(msg);
    return { id: msg.id, from: this.myId, name: this.name, text, ts: msg.ts, mine: true };
  }

  sendReaction(emoji) {
    this.broadcast({ type: 'reaction', emoji });
  }

  lowerHandOf(id) {
    const p = this.peers.get(id);
    if (p) this._send(p, { type: 'lower-hand' });
  }

  /** Tüm bağlantılardaki giden video track'ini değiştir (ekran paylaşımı). */
  async replaceTrack(kind, track) {
    const jobs = [];
    for (const p of this.peers.values()) {
      const pc = p.mediaConn?.peerConnection;
      if (!pc) continue;
      for (const tr of pc.getTransceivers()) {
        const senderKind = tr.sender.track?.kind || tr.receiver.track?.kind;
        if (senderKind === kind && tr.currentDirection !== 'stopped') {
          jobs.push(tr.sender.replaceTrack(track).catch((e) => console.warn('replaceTrack', e)));
        }
      }
    }
    await Promise.all(jobs);
  }
}

function sanitizeState(s) {
  if (!s || typeof s !== 'object') return {};
  const out = {};
  for (const k of ['mic', 'cam', 'screen', 'hand', 'rec']) if (k in s) out[k] = !!s[k];
  for (const k of ['screenTs', 'handTs']) if (k in s) out[k] = Number(s[k]) || 0;
  return out;
}

/**
 * Opus ses kodeğini yüksek kaliteye ayarla (128 kbps, FEC). Yerel SDP'de
 * "bunu almak istiyorum" bildirimi olduğu için karşı taraf bu kaliteyle gönderir.
 */
export function boostOpus(sdp) {
  const m = sdp.match(/a=rtpmap:(\d+) opus\/48000[^\r\n]*/i);
  if (!m) return sdp;
  const pt = m[1];
  const re = new RegExp(`a=fmtp:${pt} ([^\r\n]*)`);
  const extra = { maxaveragebitrate: '128000', useinbandfec: '1', usedtx: '0' };
  if (re.test(sdp)) {
    return sdp.replace(re, (_, params) => {
      const map = new Map(params.split(';').map((kv) => kv.trim().split('=')).filter((x) => x[0]));
      Object.entries(extra).forEach(([k, v]) => map.set(k, v));
      return `a=fmtp:${pt} ${[...map].map(([k, v]) => `${k}=${v}`).join(';')}`;
    });
  }
  return sdp.replace(m[0], `${m[0]}\r\na=fmtp:${pt} ${Object.entries(extra).map(([k, v]) => `${k}=${v}`).join(';')}`);
}
