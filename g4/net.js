// Multiplayer. Phones find each other through a public MQTT relay using the room code,
// then try a direct WebRTC link. Any pair that cannot connect directly keeps using the relay.
const BROKERS = ['wss://broker.emqx.io:8084/mqtt', 'wss://broker.hivemq.com:8884/mqtt', 'wss://test.mosquitto.org:8081/mqtt', 'wss://mqtt.eclipseprojects.io:443/mqtt'];
const ICE = [{ urls: ['stun:stun.l.google.com:19302', 'stun:stun.cloudflare.com:3478'] }];
const PREFIX = 'ofisis-rbola/v2/';
const LOBBY = PREFIX + 'lobby';
const enc = new TextEncoder(), dec = new TextDecoder();

export class Net {
  constructor(mqtt, me, opt = {}) {
    this.mqtt = mqtt; this.me = me; this.urls = opt.brokers || BROKERS; this.rtc = opt.rtc !== false && typeof RTCPeerConnection !== 'undefined';
    this.peers = new Map(); this.n = Date.now(); this.seen = new Set(); this.off = 0; this.samples = [];
    this.onmsg = () => {}; this.onfast = () => {}; this.clients = []; this.lastRelay = 0;
  }
  now() { return Date.now()/1000 + this.off; }
  open(code) {
    this.code = code; this.topic = PREFIX + code;
    this.clients = this.urls.map((u, i) => {
      const c = this.mqtt.connect(u, { clientId: 'or_' + this.me + '_' + Math.random().toString(36).slice(2, 8), keepalive: 20, reconnectPeriod: 4000, connectTimeout: 7000, clean: true });
      c.on('connect', () => c.subscribe(this.topic, { qos: 0 }, () => { c.ready = true; }));
      c.on('close', () => { c.ready = false; }); c.on('error', () => {});
      c.on('message', (_, b) => { if (b.length < 16000) this.recv(dec.decode(b)); });
      return c;
    });
    this.timer = setInterval(() => this.tick(), 1000);
    return new Promise(res => { const t0 = Date.now(), iv = setInterval(() => {
      if (this.clients.every(c => c.ready) || (this.online() && Date.now()-t0 > 2500)) { clearInterval(iv); res(true); }
      else if (Date.now()-t0 > 12000 || this.dead) { clearInterval(iv); res(false); } }, 100); });
  }
  online() { return this.clients.some(c => c.ready); }
  mask() { return this.clients.reduce((m, c, i) => m | (c.ready ? 1 << i : 0), 0); }
  close() {
    this.dead = true; clearInterval(this.timer);
    for (const p of this.peers.values()) try { p.pc && p.pc.close(); } catch {}
    const cl = this.clients; setTimeout(() => cl.forEach(c => c.end(true)), 250); this.peers.clear();
  }
  relay(str, all = true) {
    const b = enc.encode(str), up = this.clients.filter(c => c.ready); if (!up.length) return;
    let use = up;
    if (!all) { const need = [...this.peers.values()].filter(p => !p.ok); const one = this.clients.findIndex((c, i) => c.ready && need.every(p => p.mask & (1 << i))); if (one >= 0) use = [this.clients[one]]; }
    for (const c of use) c.publish(this.topic, b, { qos: 0 });
  }
  send(m, forceRelay) {
    const s = JSON.stringify({ f: this.me, n: ++this.n, m }); let miss = forceRelay || !this.peers.size;
    for (const p of this.peers.values()) if (p.ok) { try { p.dc.send(s); } catch { miss = true; } } else miss = true;
    if (miss) this.relay(s);
  }
  fast(cars) {                                // positions: may be lost, the next one replaces it
    const s = JSON.stringify({ f: this.me, s: cars }); let miss = false;
    for (const p of this.peers.values()) if (p.ok && p.fc && p.fc.readyState === 'open') { try { if (p.fc.bufferedAmount < 20000) p.fc.send(s); } catch {} } else miss = true;
    const t = Date.now(); if (miss && t-this.lastRelay > 95) { this.lastRelay = t; this.relay(s, false); }
  }
  recv(str) {
    let d; try { d = JSON.parse(str); } catch { return; }
    if (!d || typeof d.f !== 'string' || d.f === this.me || d.f.length > 24 || this.dead) return;
    let p = this.peers.get(d.f);
    if (!p) { if (this.peers.size > 11) return; p = { id: d.f, last: 0, mask: 0, tries: 0, born: Date.now() }; this.peers.set(d.f, p); }
    p.last = Date.now();
    if (d.s) { if (Array.isArray(d.s)) this.onfast(d.f, d.s); return; }
    const key = d.f + d.n; if (this.seen.has(key)) return; this.seen.add(key);
    if (this.seen.size > 900) this.seen = new Set([...this.seen].slice(-400));
    const m = d.m; if (!m || typeof m !== 'object') return;
    if (m.k === 'hb') { p.mask = m.b|0; return; }
    if (m.k === 'pi') { if (m.to === this.me) this.send({ k: 'po', to: d.f, t: m.t, h: this.now() }); return; }
    if (m.k === 'po') { if (m.to === this.me && d.f === this.host) this.clock(m); return; }
    if (m.k === 'rtc') { if (m.to === this.me) this.signal(p, m).catch(() => {}); return; }
    if (m.k === 'bye') { try { p.pc && p.pc.close(); } catch {} this.peers.delete(d.f); }
    this.onmsg(d.f, m);
  }
  clock(m) {
    const t1 = Date.now()/1000, rtt = t1-m.t; if (!(rtt >= 0 && rtt < 3) || !Number.isFinite(m.h)) return;
    this.samples.push({ rtt, off: m.h-(m.t+t1)/2 }); if (this.samples.length > 12) this.samples.shift();
    this.off = this.samples.reduce((a, b) => b.rtt < a.rtt ? b : a).off; this.rtt = rtt;
  }
  setHost(id) { if (id !== this.host) { this.host = id; this.samples = []; } }
  tick() {
    const t = Date.now(); this.send({ k: 'hb', b: this.mask() }, true);
    if (this.host && this.host !== this.me) this.send({ k: 'pi', to: this.host, t: t/1000 });
    for (const p of [...this.peers.values()]) {
      if (t-p.last > 20000) { try { p.pc && p.pc.close(); } catch {} this.peers.delete(p.id); continue; }
      if (this.rtc && this.me < p.id && !p.ok && p.tries < 4 && t-(p.tried||0) > 9000 && t-p.last < 4000) this.offer(p).catch(() => {});
    }
  }
  alive(id, ms = 6000) { const p = this.peers.get(id); return !!p && Date.now()-p.last < ms; }

  mk(p) {
    try { p.pc && p.pc.close(); } catch {}
    const pc = p.pc = new RTCPeerConnection({ iceServers: ICE }); p.ok = false;
    pc.onconnectionstatechange = () => { if (p.pc === pc && /failed|closed|disconnected/.test(pc.connectionState)) p.ok = false; else if (p.pc === pc && pc.connectionState === 'connected' && p.dc && p.dc.readyState === 'open') p.ok = true; };
    return pc;
  }
  wire(p, ch) {
    ch.onmessage = e => { if (typeof e.data === 'string' && e.data.length < 16000) this.recv(e.data); };
    if (ch.label === 'r') { p.dc = ch; ch.onopen = () => { p.ok = true; }; if (ch.readyState === 'open') p.ok = true; ch.onclose = () => { if (p.dc === ch) p.ok = false; }; } else p.fc = ch;
  }
  async gathered(pc) { if (pc.iceGatheringState !== 'complete') await new Promise(r => { const t = setTimeout(r, 2500); pc.addEventListener('icegatheringstatechange', () => { if (pc.iceGatheringState === 'complete') { clearTimeout(t); r(); } }); }); return pc.localDescription.sdp; }
  async offer(p) {
    p.tried = Date.now(); p.tries++; const pc = this.mk(p);
    this.wire(p, pc.createDataChannel('r')); this.wire(p, pc.createDataChannel('f', { ordered: false, maxRetransmits: 0 }));
    await pc.setLocalDescription(await pc.createOffer());
    this.send({ k: 'rtc', to: p.id, o: await this.gathered(pc) }, true);
  }
  async signal(p, m) {
    if (!this.rtc) return;
    if (m.o) { const pc = this.mk(p); pc.ondatachannel = e => this.wire(p, e.channel);
      await pc.setRemoteDescription({ type: 'offer', sdp: m.o }); await pc.setLocalDescription(await pc.createAnswer());
      this.send({ k: 'rtc', to: p.id, a: await this.gathered(pc) }, true); }
    else if (m.a && p.pc && p.pc.signalingState === 'have-local-offer') await p.pc.setRemoteDescription({ type: 'answer', sdp: m.a });
  }
}

const cleanName = s => String(s || '').replace(/[\u0000-\u001f<>&"'`]/g, '').trim().slice(0, 12) || 'სტუმარი';
// The public list of open rooms. Every host announces its room here every 2 seconds.
export class Directory {
  constructor(mqtt, onlist, opt = {}) { this.mqtt = mqtt; this.urls = opt.brokers || BROKERS; this.onlist = onlist; this.rooms = new Map(); }
  open() {
    if (this.clients) return; this.born = Date.now();
    this.clients = this.urls.map(u => { const c = this.mqtt.connect(u, { clientId: 'ol_' + Math.random().toString(36).slice(2, 12), keepalive: 20, reconnectPeriod: 4000, connectTimeout: 7000, clean: true });
      c.on('connect', () => c.subscribe(LOBBY, { qos: 0 }, () => { c.ready = true; this.emit(); })); c.on('close', () => { c.ready = false; }); c.on('error', () => {});
      c.on('message', (_, b) => { if (b.length < 1500) this.hear(dec.decode(b)); }); return c; });
    this.iv = setInterval(() => { for (const [k, r] of this.rooms) if (Date.now()-r.at > 7000) this.rooms.delete(k); this.emit(); }, 1000); this.emit();
  }
  hear(s) {
    let m; try { m = JSON.parse(s); } catch { return; } if (!m || !/^\d{5}$/.test(m.c) || !Array.isArray(m.p)) return;
    if (!m.p.length) this.rooms.delete(m.c); else if (this.rooms.has(m.c) || this.rooms.size < 40) this.rooms.set(m.c, { code: m.c, names: m.p.slice(0, 4).map(cleanName), race: !!m.r, at: Date.now() });
    this.emit();
  }
  emit() { if (this.clients) this.onlist([...this.rooms.values()].sort((a, b) => a.code < b.code ? -1 : 1), this.clients.some(c => c.ready), Date.now()-this.born); }
  close() { if (!this.clients) return; clearInterval(this.iv); this.clients.forEach(c => c.end(true)); this.clients = null; this.rooms.clear(); }
}

export const POINTS = [10, 7, 5, 3];
const BOTN = ['სკამიკო', 'ბატონი ბორბალი', 'ყავის გოგო', 'ზარმაცი'];

// The room: one phone is the host and owns the player list, the track order and the points.
export class Room {
  constructor(net, me, hooks) {
    this.net = net; this.me = me; this.h = hooks; this.st = null; this.max = 4;
    net.onmsg = (f, m) => this.msg(f, m); net.onfast = (f, s) => hooks.fast(f, s);
  }
  get isHost() { return !!this.st && this.st.host === this.me.id; }
  solo() { this.local = true; this.st = this.fresh(); this.changed(); }
  fresh() { return { e: 1, host: this.me.id, phase: 'lobby', mode: 'cup', track: 0, bots: true, players: [this.card()], race: null, totals: {}, last: null }; }
  card() { return { id: this.me.id, name: cleanName(this.me.name), char: this.me.char|0 }; }
  async create() {
    for (let i = 0; i < 4; i++) {
      this.code = String(10000+Math.floor(Math.random()*90000)); this.taken = false; this.probing = true;
      if (!await this.net.open(this.code)) return false;
      this.net.send({ k: 'hi', probe: 1 }, true); await new Promise(r => setTimeout(r, 900)); this.probing = false;
      if (!this.taken) break; this.net.clients.forEach(c => c.end(true)); clearInterval(this.net.timer);
    }
    this.st = this.fresh(); this.net.setHost(this.me.id); this.run(); this.changed(); return true;
  }
  async join(code) {
    this.code = code; if (!await this.net.open(code)) return 'net';
    this.run(); this.hello();
    for (let i = 0; i < 90; i++) { await new Promise(r => setTimeout(r, 100)); if (this.full) return 'full'; if (this.st && this.st.players.some(p => p.id === this.me.id)) return 'ok'; if (this.net.dead) return 'left'; }
    return 'none';
  }
  hello() { this.net.send({ k: 'hi', p: this.card() }, true); }
  run() { this.iv = setInterval(() => this.tick(), 1000); }
  tick() {
    if (this.isHost) {
      const n = this.st.players.length;
      if (this.st.phase === 'lobby') { this.st.players = this.st.players.filter(p => p.id === this.me.id || this.net.alive(p.id, 9000)); if (n !== this.st.players.length) this.changed(); }
      this.cast();
    } else {
      if (!this.st || !this.st.players.some(p => p.id === this.me.id)) this.hello();
      else if (!this.net.alive(this.st.host, 7000) && this.net.online()) {       // the host vanished: the next phone in the list takes over
        const next = this.st.players.find(p => p.id !== this.st.host && (p.id === this.me.id || this.net.alive(p.id)));
        if (next && next.id === this.me.id) this.takeHost();
      }
    }
    this.h.tick && this.h.tick();
  }
  takeHost() {
    const old = this.st.host; this.st = { ...this.st, e: this.st.e+1, host: this.me.id, players: this.st.players.filter(p => p.id !== old) };
    this.net.setHost(this.me.id); this.changed(); this.h.host && this.h.host();
  }
  cast() { if (!this.local) { this.net.send({ k: 'st', s: this.st }, true); this.announce(); } }
  announce(gone) {
    const t = Date.now(); if (!gone && t-(this.adT||0) < 900) return; this.adT = t;
    const b = enc.encode(JSON.stringify({ c: this.code, p: gone ? [] : this.st.players.map(p => p.name), r: this.st.phase === 'lobby' ? 0 : 1 }));
    for (const c of this.net.clients) if (c.ready) c.publish(LOBBY, b, { qos: 0 });
  }
  changed() { if (this.isHost) this.cast(); this.h.state(this.st); }
  set(patch) { if (this.isHost) { Object.assign(this.st, patch); this.changed(); } }
  update() {                                   // my name or character changed
    if (this.isHost) { this.st.players = this.st.players.map(p => p.id === this.me.id ? this.card() : p); this.changed(); } else if (!this.local) this.hello();
  }
  msg(f, m) {
    if (this.probing) { if (m.k === 'st') this.taken = true; return; }
    if (m.k === 'st') return this.gotState(f, m.s);
    if (m.k === 'hi') {
      if (!this.isHost) return; if (!m.p) return this.cast();
      const c = { id: f, name: cleanName(m.p.name), char: Math.min(3, Math.max(0, m.p.char|0)) }, i = this.st.players.findIndex(p => p.id === f);
      if (i >= 0) this.st.players[i] = c; else if (this.st.players.length >= this.max) return this.net.send({ k: 'full', to: f }, true); else this.st.players.push(c);
      return this.changed();
    }
    if (m.k === 'full') { if (m.to === this.me.id && !this.st) this.full = true; return; }
    if (m.k === 'bye') {
      if (this.isHost) { this.st.players = this.st.players.filter(p => p.id !== f); this.changed(); }
      else if (this.st && f === this.st.host) { const next = this.st.players.find(p => p.id !== f); if (next && next.id === this.me.id) this.takeHost(); }
      return this.h.gone && this.h.gone(f);
    }
    if (m.k === 'ev' && this.st && m.e && typeof m.e === 'object' && m.r === (this.st.race && this.st.race.n)) this.h.event(f, m.e);
  }
  gotState(f, s) {
    if (!s || s.host !== f || !Array.isArray(s.players) || s.players.length > 8) return;
    const c = this.st; if (c && !(s.e > c.e || (s.e === c.e && (s.host === c.host || s.host < c.host)))) return;
    s.players.forEach(p => { p.name = cleanName(p.name); p.char = Math.min(3, Math.max(0, p.char|0)); });
    if (s.race) s.race.players.forEach(p => { p.name = cleanName(p.name); p.char = Math.min(3, Math.max(0, p.char|0)); });
    const wasHost = this.isHost; this.st = s; this.net.setHost(f); if (wasHost) this.hello(); this.h.state(s);
  }
  event(e) { if (!this.local) this.net.send({ k: 'ev', r: this.st.race.n, e }); }
  startRace(first) {                            // host only
    const s = this.st; if (first) { s.totals = {}; s.cup = 0; } else s.cup = (s.cup||0)+1;
    const track = s.mode === 'cup' ? s.cup % 3 : s.track, pl = s.players.map(p => ({ ...p })), used = pl.map(p => p.char);
    if (s.bots) for (let i = 0; pl.length < 4; i++) { const free = [0,1,2,3].filter(c => !used.includes(c)), ch = free.length ? free[0] : i % 4; used.push(ch); pl.push({ id: 'bot' + i, name: BOTN[i], char: ch, bot: 1 }); }
    pl.forEach((p, i) => { p.col = i; });
    // last race's order decides the grid: the winner starts from the back
    if (s.last && !first) { const pos = id => { const k = s.last.findIndex(r => r.id === id); return k < 0 ? 9 : k; }; pl.sort((a, b) => pos(b.id)-pos(a.id)); }
    s.race = { n: ((s.race && s.race.n)||0)+1, track, at: this.net.now()+5.2, players: pl }; s.phase = 'race'; this.changed();
  }
  finish(order) {                               // host only; order: [{id,name,t,bot}]
    const s = this.st; if (s.phase !== 'race') return;
    order.forEach((o, i) => { o.pts = POINTS[i]||1; s.totals[o.id] = { name: o.name, pts: ((s.totals[o.id]||{}).pts||0)+o.pts }; });
    s.last = order; s.phase = 'result'; s.final = s.mode === 'single' || (s.cup||0) >= 2; this.changed();
  }
  leave() { clearInterval(this.iv); if (!this.local) { if (this.isHost && this.st.players.length < 2) this.announce(true); this.net.send({ k: 'bye' }, true); this.net.close(); } }
}
