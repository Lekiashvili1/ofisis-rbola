import { buildTrack, locate, locateCut, robotPos } from './track.js';

export const CHARS = [
  { id: 'it',  name: 'IT-შნიკი',   skill: 'ვირუსი',   desc: 'უახლოეს მეტოქეს მართვა უკუღმა უტრიალდება', cd: 20, max: 1.0,  acc: 1.0,  turn: 1.04 },
  { id: 'acc', name: 'ბუღალტერი', skill: 'აუდიტი',   desc: 'წინ მყოფს ნივთს ართმევს', cd: 22, max: .985, acc: 1.12, turn: 1.06 },
  { id: 'int', name: 'სტაჟიორი',  skill: 'გასხლტომა', desc: 'ელვისებური ნახტომი, ვერაფერი მოგხვდება', cd: 17, max: .99,  acc: 1.08, turn: 1.1 },
  { id: 'mgr', name: 'მენეჯერი',  skill: 'თათბირი!', desc: 'ირგვლივ ყველას ხელით აგდებს', cd: 19, max: 1.02, acc: .92,  turn: .96 },
];
export const ITEMS = {
  coffee: 'ესპრესო', ext: 'ცეცხლმაქრი', stap: 'სტეპლერი', ban: 'ბანანი', fold: 'საქაღალდე',
};
export const GLOBALS = {
  boss:  { name: 'შეფი გეძახის',      desc: 'ლიდერი ნელდება' },
  print: { name: 'პრინტერი გაიჭედა', desc: 'ლიდერის წინ ქაღალდი ცვივა' },
  zoom:  { name: 'სასწრაფო Zoom',    desc: 'ლიდერს ეკრანი ეფარება' },
};
export const LAPS = 3;
// What opens the secret way on each track, and the drift turbo steps: [charge, seconds of boost].
export const KEYS = { card: 'საჭიროა საშვი', turbo: 'ტურბოთი გაარღვიე', code: 'საჭიროა 3-ვე ციფრი' };
export const TIERS = [[.45, .7], [1.05, 1.25], [1.8, 2]];
export const tier = ch => ch >= TIERS[2][0] ? 3 : ch >= TIERS[1][0] ? 2 : ch >= TIERS[0][0] ? 1 : 0;
const AIR = .4;                                // above this height the floor cannot hurt you
const MAX = 23, R = Math.random, clamp = (v,a,b) => v<a?a:v>b?b:v;
const wrap = a => Math.atan2(Math.sin(a), Math.cos(a));
let uid = 0;
const newId = c => c + '-' + (uid++).toString(36) + Math.floor(R()*1e6).toString(36);

export function makeCar(p, slot, T) {
  const lat = [-5,-1.7,1.7,5][slot & 3], k = (T.N*2 - 4 - (slot & 3)) % T.N, s = T.S[k];
  return { cid: p.id, name: p.name, char: p.char|0, slot, col: Number.isInteger(p.col) ? p.col & 3 : slot & 3, bot: !!p.bot, mine: false,
    x: s.x+s.nx*lat, z: s.z+s.nz*lat, h: s.h, vx: 0, vz: 0, idx: k, prog: k - T.N, lat,
    y: 0, vy: 0, jumpT: 0, trick: 0, path: 0, ck: 0, pass: false, code: 0, codeLap: 0, lockT: 0, spin: 0, stun: 0, slow: 0, boost: 0, ext: 0, dash: 0, rev: 0, slick: 0, shield: 0, zoom: 0, boss: 0,
    hitImm: 0, gImm: 0, pend: null, drift: 0, charge: 0, item: null, roll: 0, cd: CHARS[p.char|0].cd*.5, gm: 0, gk: null,
    fin: 0, rank: slot+1, steer: 0, bump: 0, wallT: 0, ai: { lane: lat, t: 0, use: 2, skill: .95+R()*.04 }, seen: 0 };
}

export class Sim {
  // send(ev): forward an event to the other phones. fx(name, data): sound and picture effects.
  constructor(track, players, me, isHost, send, fx) {
    this.T = buildTrack(track); this.send = send; this.fx = fx; this.me = me;
    this.cars = players.map((p, i) => makeCar(p, i, this.T));
    this.cars.forEach(c => c.mine = c.cid === me || (c.bot && isHost));
    this.boxT = {}; this.itemT = {}; this.doorT = 0; this.crateT = {}; this.drops = []; this.shots = []; this.t = -4; this.over = false;
  }
  get my() { return this.cars.find(c => c.cid === this.me); }
  car(id) { return this.cars.find(c => c.cid === id); }
  act(ev) { this.apply(ev); this.send(ev); }

  leader() { let b = null; for (const c of this.cars) if (!c.fin && (!b || c.prog > b.prog)) b = c; return b; }
  ranks() {
    const o = [...this.cars].sort((a,b) => (a.fin?0:1)-(b.fin?0:1) || (a.fin ? a.fin-b.fin : b.prog-a.prog));
    o.forEach((c,i) => c.rank = i+1); return o;
  }

  apply(e) {
    const T = this.T, c = e.c != null ? this.car(e.c) : null, g = e.g != null && e.k !== 'glob' ? this.car(e.g) : null;
    switch (e.k) {
      case 'box': this.boxT[e.id] = this.t + 4; this.fx('box', { c }); break;
      case 'crate': this.crateT[e.id] = this.t + 7; this.fx('crate', { c, id: e.id }); break;
      case 'card': this.itemT[e.id] = this.t + 14; this.fx('card', { c }); break;
      case 'door': this.doorT = this.t + 3; this.fx('door', { c }); break;
      case 'drop': if (this.drops.length < 80 && !this.drops.some(d => d.id === e.id))
        this.drops.push({ id: e.id, t: e.t, x: +e.x, z: +e.z, own: e.c, born: this.t, until: this.t + (e.t === 'paper' ? 7 : 45) });
        if (e.t === 'ban') this.fx('drop', { c }); break;
      case 'rm': this.drops = this.drops.filter(d => d.id !== e.id); this.shots = this.shots.filter(d => d.id !== e.id); break;
      case 'shot': this.shots.push({ id: e.id, own: e.c, tgt: e.g, p: +e.p, lat: +e.lat, until: this.t + 4 }); this.fx('shot', { c }); break;
      case 'hit': if (c) this.fx('hit', { c, by: this.car(e.by), how: e.how, saved: e.saved }); break;
      case 'skill':
        if (!c) break; this.fx('skill', { c, g });
        if (c.char === 0 && g && g.mine && !this.guard(g, c.cid, 'virus')) g.rev = 2.6;
        if (c.char === 1 && g && g.mine) {
          const it = g.item; g.item = null; if (!it) g.slow = Math.max(g.slow, 1.2);
          this.act({ k: 'give', c: c.cid, g: g.cid, it: it || 'coffee' });
        }
        if (c.char === 3) for (const o of this.cars) if (o !== c && o.mine && !o.fin) {
          const dx = o.x-c.x, dz = o.z-c.z, d = Math.hypot(dx,dz);
          if (d < 9.5 && !this.guard(o, c.cid, 'shove')) { o.vx += dx/(d||1)*13; o.vz += dz/(d||1)*13; o.stun = Math.max(o.stun, .7); o.spin += .01; }
        }
        break;
      case 'give': if (c && c.mine && ITEMS[e.it]) { c.item = e.it; c.roll = 0; } if (c) this.fx('give', { c, g }); break;
      case 'glob': {
        const v = this.car(e.g); if (!c || !v || !GLOBALS[e.w]) break;
        if (v.mine) {
          if (v.fin || v.gImm > 0 || v.pend) { this.act({ k: 'gblk', c: c.cid, w: e.w }); break; }
          v.pend = { w: e.w, at: this.t + 1.6, by: c.cid }; v.gImm = 10;
        }
        this.fx('glob', { c, g: v, w: e.w }); break;
      }
      case 'gblk': if (c && c.mine) { c.gm = 1; c.gk = GLOBALS[e.w] ? e.w : 'boss'; } if (c) this.fx('gblk', { c }); break;
      case 'gland': if (c) this.fx('gland', { c, w: e.w, saved: e.saved }); break;
      case 'fin': if (c && !c.fin) { c.fin = +e.t || this.t; this.ranks(); this.fx('fin', { c }); } break;
    }
  }

  // Shield or temporary protection. True means that nothing happens to the car.
  guard(c, by, how) {
    if (c.fin || c.dash > 0 || c.hitImm > 0) return true;
    const saved = c.shield > 0;
    if (saved) c.shield = 0;
    c.hitImm = saved ? 1 : 2.6;
    this.act({ k: 'hit', c: c.cid, by, how, saved: saved ? 1 : 0 });
    return saved;
  }

  giveItem(c) {
    const n = this.cars.length, r = n > 1 ? (c.rank-1)/(n-1) : .5;
    const w = { coffee: 3+2*r, ext: 3.4*r, stap: c.rank === 1 ? .3 : 2.6, ban: 3-2*r, fold: 2.8-1.3*r };
    let k = R()*Object.values(w).reduce((a,b) => a+b); for (const i in w) if ((k -= w[i]) <= 0) return i; return 'coffee';
  }
  ahead(c) { let b = null; for (const o of this.cars) if (o !== c && !o.fin && o.prog > c.prog && (!b || o.prog < b.prog)) b = o; return b; }

  useItem(c) {
    if (!c.item || c.stun > 0 || c.fin || this.t < 0) return; const i = c.item; c.item = null;
    if (i === 'coffee') { c.boost = Math.max(c.boost, 1.7); this.fx('boost', { c }); }
    if (i === 'ext') { c.ext = 2.6; this.fx('ext', { c }); }
    if (i === 'fold') { c.shield = 14; this.fx('shield', { c }); }
    if (i === 'ban') this.act({ k: 'drop', t: 'ban', id: newId('b'), c: c.cid, x: c.x-Math.sin(c.h)*2.4, z: c.z-Math.cos(c.h)*2.4 });
    if (i === 'stap') { const g = this.ahead(c); this.act({ k: 'shot', id: newId('s'), c: c.cid, g: g ? g.cid : null, p: c.prog+2, lat: c.lat }); }
  }
  skillTarget(c) {
    if (c.char === 1) return this.ahead(c) || this.cars.filter(o => o !== c && !o.fin).sort((a,b) => b.prog-a.prog)[0] || null;
    if (c.char === 0) { let b = null, m = 45; for (const o of this.cars) if (o !== c && !o.fin) { const d = Math.hypot(o.x-c.x,o.z-c.z) + (o.prog < c.prog ? 8 : 0); if (d < m) { m = d; b = o; } } return b; }
    return null;
  }
  useSkill(c) {
    if (c.cd > 0 || c.fin || this.t < 0 || (c.stun > 0 && c.char !== 2)) return false;
    const g = this.skillTarget(c); if (c.char < 2 && !g) { if (c.cid === this.me) this.fx('notgt', { c }); return false; }
    c.cd = CHARS[c.char].cd;
    if (c.char === 2) { c.dash = .6; c.stun = 0; c.slow = 0; }
    this.act({ k: 'skill', c: c.cid, g: g ? g.cid : null }); return true;
  }
  useGlobal(c) {
    if (c.gm < 1 || c.fin || this.t < 0) return false; const g = this.leader();
    if (!g || g === c || g.gImm > 0) { if (c.cid === this.me) this.fx('gwait', { c, lead: g === c }); return false; }
    const w = c.gk; c.gm = 0; c.gk = null; this.act({ k: 'glob', c: c.cid, g: g.cid, w }); return true;
  }

  jump(c) {
    if (c.y > 0 || c.jumpT > 0 || c.stun > 0 || c.fin || this.t < 0) return false;
    c.vy = 7.6; c.y = .01; c.trick = 0; if (c.cid === this.me) this.fx('jump', { c }); return true;
  }
  unlocked(c) {
    const k = this.T.cut.key; return k === 'card' ? c.pass : k === 'code' ? c.code === 7 : c.boost > 0 || c.ext > 0 || c.dash > 0 || this.doorT > this.t;
  }

  step(dt, t, input) {
    this.t = t; this.ranks();
    for (const c of this.cars) {
      if (c.mine) this.drive(c, c.bot || c.fin ? this.think(c, dt) : input, dt);
      else this.ghost(c, dt);
    }
    // stapler shots follow the corridor towards their target
    for (const s of this.shots) {
      s.p += 40*dt/this.T.ds; const g = s.tgt && this.car(s.tgt);
      if (g && Math.abs(g.prog-s.p) < 16) s.lat += clamp(g.lat-s.lat, -9*dt, 9*dt);
      const a = ((s.p % this.T.N)+this.T.N) % this.T.N, i = Math.floor(a), q = this.T.S[i], f = (a-i)*this.T.ds;
      s.x = q.x+q.tx*f+q.nx*s.lat; s.z = q.z+q.tz*f+q.nz*s.lat; s.h = q.h;
      for (const c of this.cars) if (c.mine && c.cid !== s.own && !s.dead && c.y < .75 && Math.hypot(c.x-s.x,c.z-s.z) < 1.7) {
        s.dead = 1; if (!this.guard(c, s.own, 'stap')) c.stun = 1.05; this.act({ k: 'rm', id: s.id }); break;
      }
    }
    this.shots = this.shots.filter(s => s.until > t && !s.dead);
    this.drops = this.drops.filter(d => d.until > t);
  }

  ghost(c, dt) {                              // another phone's car: glide to where it should be now
    const g = c.net; if (!g) return;
    const age = clamp(this.t-g.t, 0, .45), tx = g.x+g.vx*age, tz = g.z+g.vz*age, k = 1-Math.exp(-dt*11);
    const far = Math.hypot(tx-c.x, tz-c.z) > 14;
    c.x += (tx-c.x)*(far?1:k); c.z += (tz-c.z)*(far?1:k); c.vx = g.vx; c.vz = g.vz;
    c.y += (g.y-c.y)*Math.min(1, dt*20); c.h += wrap(g.h-c.h)*k; c.steer += (g.steer-c.steer)*k; c.prog = g.prog + Math.hypot(g.vx,g.vz)*age/this.T.ds;
    c.idx = ((Math.floor(c.prog)%this.T.N)+this.T.N)%this.T.N; c.lat = locate(this.T, c.x, c.z, c.idx).lat;
    c.spin = c.stun > 0 ? c.spin+dt*11 : c.spin*Math.exp(-dt*8);
    for (const k of ['stun','boost','ext','dash','rev','slick','zoom','boss','slow','gImm']) c[k] = Math.max(0, c[k]-dt);
  }
  pack(c) {
    const r = (v,n=100) => Math.round(v*n)/n, on = k => c[k] > 0 ? 1 : 0;
    const f = on('stun')|on('boost')<<1|on('ext')<<2|on('dash')<<3|on('rev')<<4|on('shield')<<5|on('zoom')<<6|on('boss')<<7|on('gImm')<<8|(c.drift?512:0)|(tier(c.charge)<<10);
    return [c.cid, r(this.t,1000), r(c.x), r(c.z), r(wrap(c.h)), r(c.vx), r(c.vz), r(c.prog), r(c.steer), f, c.item || 0, r(c.fin,1000), r(c.y), c.path];
  }
  unpack(a) {
    const c = Array.isArray(a) && this.car(a[0]); if (!c || c.cid === this.me) return;
    for (let i = 1; i < 10; i++) if (!Number.isFinite(a[i])) return;
    if (c.net && a[1] <= c.net.t) return;
    c.net = { t: Math.min(a[1], this.t+.3), x: a[2], z: a[3], h: a[4], vx: a[5], vz: a[6], prog: a[7], steer: a[8], y: clamp(+a[12] || 0, 0, 3) }; c.path = a[13] ? 1 : 0;
    const f = a[9], s = (k,b,v=.35) => c[k] = f & b ? Math.max(c[k], v) : 0;
    s('stun',1); s('boost',2); s('ext',4); s('dash',8); s('rev',16); s('shield',32,9); s('zoom',64); s('boss',128); s('gImm',256); c.drift = f & 512 ? Math.sign(a[8]) || 1 : 0; c.charge = c.drift ? [0,...TIERS.map(q => q[0])][(f >> 10) & 3] : 0;
    c.item = ITEMS[a[10]] ? a[10] : null; if (a[11] > 0 && !c.fin) this.apply({ k: 'fin', c: c.cid, t: a[11] });
  }

  drive(c, inp, dt) {
    const T = this.T, st = CHARS[c.char], t = this.t;
    for (const k of ['stun','slow','boost','ext','dash','rev','slick','shield','zoom','boss','hitImm','gImm','bump','wallT','jumpT','lockT']) c[k] = Math.max(0, c[k]-dt);
    if (t < 0) { c.steer = inp.steer; return; }
    c.cd = Math.max(0, c.cd-dt);
    if (c.roll > 0 && (c.roll -= dt) <= 0) { c.item = this.giveItem(c); if (c.cid === this.me) this.fx('got', { c }); }
    const n = this.cars.length;
    if (t > 8 && !c.fin && c.rank > 1 && c.gm < 1) {
      c.gm = Math.min(1, c.gm + dt/(40-18*(c.rank-1)/(n-1||1)));
      if (c.gm >= 1) { c.gk = ['boss','print','zoom'][Math.floor(R()*3)]; if (c.cid === this.me) this.fx('gready', { c }); }
    }
    if (c.pend && t >= c.pend.at) {
      const p = c.pend; c.pend = null; const saved = c.shield > 0 || c.dash > 0; if (c.shield > 0) c.shield = 0; c.gImm = 9;
      this.act({ k: 'gland', c: c.cid, w: p.w, saved: saved ? 1 : 0 });
      if (!saved && !c.fin) {
        if (p.w === 'boss') c.boss = 3.2;
        if (p.w === 'zoom') c.zoom = 4.5;
        if (p.w === 'print') for (let i = 0; i < 12; i++) {
          const s = T.S[(c.idx+13+Math.floor(i/4)*5) % T.N], l = ((i%4)-1.5)*4.2+(R()-.5)*1.6+(Math.floor(i/4)%2 ? 1.4 : -1);
          this.act({ k: 'drop', t: 'paper', id: newId('p'), c: c.cid, x: s.x+s.nx*l, z: s.z+s.nz*l });
        }
      }
    }

    let steer = clamp(inp.steer, -1, 1) * (c.rev > 0 ? -1 : 1);
    if (c.ext > 0) steer += Math.sin(t*9+c.slot)*.55;
    if (c.stun > 0) steer = 0;
    c.steer += (steer-c.steer)*Math.min(1, dt*12);
    let fx = Math.sin(c.h), fz = Math.cos(c.h), f = c.vx*fx+c.vz*fz;
    // Drift: hold the button and lean into the corner. Direction locks, steering then only tightens or
    // widens the arc. The longer the slide, the bigger the turbo on release.
    const grd = c.y <= 0;
    if (inp.drift && !c.drift && Math.abs(steer) > .2 && f > 8 && c.stun <= 0 && grd) { c.drift = Math.sign(steer); c.charge = 0; if (c.cid === this.me) this.fx('dstart', { c }); }
    if (c.drift && (!inp.drift || f < 6 || c.stun > 0)) {
      const n = tier(c.charge); if (n && c.stun <= 0 && f >= 6) { c.boost = Math.min(3, Math.max(c.boost, .0)*.5+TIERS[n-1][1]); this.fx('mini', { c, n }); }
      c.drift = 0; c.charge = 0;
    }
    if (c.drift && grd) { const o = tier(c.charge); c.charge += dt*(.8+.5*Math.max(0, c.steer*c.drift)); if (tier(c.charge) > o && c.cid === this.me) this.fx('tier', { c, n: o+1 }); }
    const tr = (c.drift ? c.drift*1.25+c.steer*.95 : c.steer*1.62) * (grd ? 1 : .55);
    c.h -= tr*st.turn*clamp(f/7, -.4, 1)*dt;
    fx = Math.sin(c.h); fz = Math.cos(c.h); f = c.vx*fx+c.vz*fz;
    const rx = -fz, rz = fx; let l = c.vx*rx+c.vz*rz;
    let mult = st.max*(c.bot ? c.ai.sp || 1 : 1);
    if (c.boost > 0) mult *= 1.38; if (c.ext > 0) mult *= 1.55; if (c.dash > 0) mult *= 2.3;
    if (c.slow > 0) mult *= .55; if (c.boss > 0) mult *= .5; if (c.path) mult *= .88; if (!c.drift && grd && c.boost <= 0) mult *= 1-.13*Math.max(0, Math.abs(c.steer)-.45)/.55;   // hard turns without a drift cost speed
    if (c.fin) mult *= .5;
    const top = MAX*mult;
    if (c.stun > 0) f *= Math.exp(-2.3*dt);
    else if (f < top) f = Math.min(top, f + (c.dash > 0 ? 130 : c.boost > 0 || c.ext > 0 ? 34 : 13.5*st.acc*(1.25-.6*Math.max(0,f)/top))*dt);
    else f = Math.max(top, f - (c.slow > 0 || c.boss > 0 ? 26 : 12)*dt);
    if (!grd || c.y > 0) { c.vy -= 23*dt; c.y += c.vy*dt; if (c.y <= 0) { c.y = 0; c.vy = 0; c.jumpT = .25; if (c.trick) { c.trick = 0; c.boost = Math.max(c.boost, .6); this.fx('trick', { c }); } else if (c.cid === this.me) this.fx('land', { c }); } }
    l *= Math.exp(-(c.slick > 0 ? .5 : c.stun > 0 ? 1.8 : c.drift ? 3.6 : 7.5)*dt);
    c.vx = fx*f+rx*l; c.vz = fz*f+rz*l;
    c.x += c.vx*dt; c.z += c.vz*dt;
    c.spin = c.stun > 0 ? c.spin+dt*11 : wrap(c.spin)*Math.exp(-dt*8);

    // chairs bumping into each other
    for (const o of this.cars) if (o !== c) {
      const dx = c.x-o.x, dz = c.z-o.z, d = Math.hypot(dx,dz);
      if (d < 1.75 && d > .01 && Math.abs(c.y-o.y) < .9) {
        const p = (1.75-d)*(o.mine ? .5 : .8), ux = dx/d, uz = dz/d, rv = (c.vx-o.vx)*ux+(c.vz-o.vz)*uz;
        c.x += ux*p; c.z += uz*p; if (rv < 0) { c.vx -= ux*rv*.8; c.vz -= uz*rv*.8; }
        if (c.bump <= 0 && rv < -1.5) { c.bump = .4; this.fx('bump', { c, p: -rv }); }
      }
    }
    // walls and lap progress
    if (c.path) this.inCut(c); else {
      const q = locate(T, c.x, c.z, c.idx); let di = q.idx-c.idx; if (di > T.N/2) di -= T.N; if (di < -T.N/2) di += T.N;
      c.prog = Math.round(c.prog-(c.along||0)) + di + (c.along = clamp(q.along/T.ds, -.49, .49)); c.idx = q.idx; c.lat = q.lat;
      const lap = Math.floor(c.prog/T.N); if (lap !== c.codeLap) { c.codeLap = lap; c.code = 0; }
      if (!this.tryCut(c)) this.wall(c, T.S[c.idx], T.hw-.85, dt);
    }
    // things on the floor
    const near = (o, r) => (c.x-o.x)**2+(c.z-o.z)**2 < r*r, tough = c.dash > 0 || c.ext > 0 || c.boost > 0;
    const air = c.y > AIR, over = (o, d) => { if (near(o, d)) c.trick = 1; };
    if (air) { for (const o of T.robots) over(robotPos(T, o, t), 1.9); for (const o of this.drops) over(o, 1.7); if (this.onCable(c)) c.trick = 1; }
    if (!c.path) for (const o of T.items) if (near(o, 1.7) && !c.fin) {
      if (T.cut.key === 'card') { if (!c.pass && !(this.itemT[o.id] > t)) { c.pass = true; this.act({ k: 'card', id: o.id, c: c.cid }); } }
      else if (!(c.code & (1 << o.id))) { c.code |= 1 << o.id; if (c.cid === this.me) this.fx('code', { c }); }
    }
    if (!air && c.stun <= 0 && c.dash <= 0) for (const o of T.coffee) if (near(o, 2.1)) { if (c.slick <= 0) { this.fx('splash', { c }); c.h += (R()-.5)*.7; } c.slick = .75; }
    if (!air) for (const o of T.pads) if (near(o, 2.3)) { if (c.boost < .4) this.fx('mini', { c }); c.boost = Math.max(c.boost, .95); }
    if (!air && c.dash <= 0 && c.slow <= 0 && !tough && this.onCable(c)) { c.slow = .45; this.fx('cable', { c }); }
    if (c.fin) return;
    for (const o of T.crates) if (!(this.crateT[o.id] > t) && near(o, 1.85)) {
      if (!tough) { c.vx *= .35; c.vz *= .35; } this.act({ k: 'crate', id: o.id, c: c.cid });
    }
    if (!air && c.dash <= 0 && c.hitImm <= 0) for (const o of T.robots) { const p = robotPos(T, o, t); if (near(p, 1.75) && !this.guard(c, null, 'robot')) {
      c.stun = .8; const dx = c.x-p.x, dz = c.z-p.z, d = Math.hypot(dx,dz)||1; c.vx = c.vx*.3+dx/d*6; c.vz = c.vz*.3+dz/d*6; } }
    for (const o of T.boxes) if (!(this.boxT[o.id] > t) && near(o, 1.6)) {
      this.act({ k: 'box', id: o.id, c: c.cid }); if (!c.item && c.roll <= 0) c.roll = .8;
    }
    if (!air) for (const o of [...this.drops]) if (near(o, 1.55) && !(o.own === c.cid && t-o.born < .7 && o.t === 'ban')) {
      if (o.t === 'ban') { if (c.dash > 0) continue; this.act({ k: 'rm', id: o.id }); if (!this.guard(c, o.own, 'ban')) c.stun = 1.15; }
      else { this.act({ k: 'rm', id: o.id }); if (!tough) { c.slow = Math.max(c.slow, .7); c.vx *= .6; c.vz *= .6; } this.fx('paper', { c }); }
    }
    if (c.prog >= LAPS*T.N) this.act({ k: 'fin', c: c.cid, t: Math.round(t*1000)/1000 });
  }

  onCable(c) { const T = this.T; if (c.path) return false; for (const o of T.cables) if (Math.abs(((c.idx-o.idx+T.N*1.5)%T.N)-T.N/2) < 1.5) return true; return false; }
  wall(c, s, lim, dt) {
    if (Math.abs(c.lat) <= lim) return;
    const sg = Math.sign(c.lat), over = Math.abs(c.lat)-lim; c.x -= s.nx*sg*over; c.z -= s.nz*sg*over; c.lat = sg*lim;
    const vn = (c.vx*s.nx+c.vz*s.nz)*sg; if (vn <= 0) return;
    const loss = clamp(1-vn*.022, .6, 1); c.vx = (c.vx-s.nx*sg*vn*1.35)*loss; c.vz = (c.vz-s.nz*sg*vn*1.35)*loss; c.h += wrap(s.h-c.h)*Math.min(1, dt*3);
    if (vn > 4 && c.wallT <= 0) { c.wallT = .35; c.charge *= .5; this.fx('wall', { c, p: vn }); }
  }
  // At the door of the secret way: go in when it is open for this car, otherwise it is a wall.
  tryCut(c) {
    const T = this.T, C = T.cut; if (c.lat*C.side < T.hw-1.6 || Math.abs(c.idx-C.a) > 26 || c.fin) return false;
    const q = locateCut(C, c.x, c.z); if (Math.abs(q.lat) > C.hw-.3 || q.k < C.k0-1 || q.k > C.k0+5) return false;
    const s = C.S[q.k]; if (c.vx*s.tx+c.vz*s.tz < 2) return false;
    if (!this.unlocked(c)) { if (c.lockT <= 0) { c.lockT = 3; if (c.cid === this.me) this.fx('locked', { c, key: C.key }); } return false; }
    c.path = 1; c.ck = q.k; c.pass = false; c.code = 0; this.act({ k: 'door', c: c.cid }); return true;
  }
  inCut(c) {
    const T = this.T, C = T.cut, q = locateCut(C, c.x, c.z); c.ck = q.k; c.lat = q.lat;
    const out = (i, k) => { c.path = 0; const a = locate(T, c.x, c.z, i, 24), lap = Math.floor((Math.round(c.prog)-1)/T.N); c.idx = a.idx; c.along = 0; c.prog = lap*T.N+a.idx; c.lat = a.lat; };
    if (q.k >= C.k1) return out(C.b); if (q.k <= C.k0-3) return out(C.a);
    this.wall(c, C.S[q.k], C.hw-.75, 1/60);
    const lap = Math.floor(Math.round(c.prog)/T.N), f = clamp((q.k-C.k0)/(C.k1-C.k0), 0, 1); c.along = 0; c.prog = lap*T.N+C.a+f*(C.b-C.a-2); c.idx = Math.floor(c.prog)%T.N; if (c.idx < 0) c.idx += T.N;
  }

  think(c, dt) {                               // computer driver
    const T = this.T, a = c.ai, t = this.t;
    if ((a.t -= dt) <= 0) {
      a.t = .18+R()*.12; let best = 1e9;
      const haz = [], look = i => { const d = ((i-c.idx+T.N) % T.N); return d > 0 && d < 17 ? d : 0; };
      for (const o of T.coffee) { const d = look(o.idx); if (d) haz.push([o.lat, 2.6, 3, d]); }
      for (const o of T.crates) if (!(this.crateT[o.id] > t)) { const d = look(o.idx); if (d) haz.push([o.lat, 2.3, 5, d]); }
      for (const o of T.robots) { const d = look(o.idx); if (d) haz.push([Math.sin((t+d*T.ds/20)*o.w+o.ph)*o.amp, 2.6, 6, d]); }
      for (const o of this.drops) { const q = T.S[c.idx], dd = (o.x-q.x)*q.tx+(o.z-q.z)*q.tz; if (dd > 0 && dd < 22) haz.push([locate(T,o.x,o.z,c.idx,18).lat, 2.2, 5, dd/T.ds]); }
      for (const o of T.pads) { const d = look(o.idx); if (d) haz.push([o.lat, 1.6, -3, d]); }
      if (!c.item) for (const o of T.boxes) if (!(this.boxT[o.id] > t)) { const d = look(o.idx); if (d) haz.push([o.lat, .9, -2.5, d]); }
      const curve = T.S[(c.idx+8)%T.N].k;        // positive k bends to the left
      for (let l = -6.6; l <= 6.6; l += 1.1) {
        let cost = Math.abs(l-c.lat)*.1 + Math.abs(l+clamp(curve*80,-5,5))*.2 + R()*.3;
        for (const [hl, w, v] of haz) if (Math.abs(l-hl) < w) cost += v;
        for (const o of this.cars) if (o !== c && o.prog > c.prog && o.prog-c.prog < 4 && Math.abs(o.lat-l) < 1.8) cost += 1.2;
        if (cost < best) { best = cost; a.lane = l; }
      }
      const h = this.cars.filter(o => !o.bot && !o.fin).sort((x,y) => y.prog-x.prog)[0];
      a.sp = a.skill * (h ? 1+clamp((h.prog-c.prog)/T.N*.35, -.07, .05) : 1);
    }
    const C = T.cut, s = c.path ? C.S[Math.min(C.N, c.ck+5)] : T.S[(c.idx+6)%T.N], ln = c.path ? 0 : a.lane;
    const e = wrap(Math.atan2(s.x+s.nx*ln-c.x, s.z+s.nz*ln-c.z)-c.h);
    let steer = clamp(-e*2.6, -1, 1), drift = false;
    // corners: slide when the road ahead keeps bending the same way
    let kk = 0; for (let i = 2; i < 12; i += 2) kk += T.S[(c.idx+i)%T.N].k/5; const dir = -Math.sign(kk);
    if (!c.path && t > 0 && !c.fin && !this.noDrift) { drift = c.drift ? c.drift === dir && Math.abs(kk) > .014 && -e*c.drift > -.25 : Math.abs(kk) > .028 && -e*dir > .03 && steer*dir > .2;
      if (c.drift && drift) steer = clamp((-e*4.2-c.drift*1.25)/.95, -1, 1); }
    if (c.zoom > 0) steer += Math.sin(t*4)*.6; if (c.rev > 0) steer *= -.35;
    const sharp = Math.abs(T.S[(c.idx+4)%T.N].k) > .045;
    if (t > 0 && c.y <= 0 && !c.path) {           // hop over cables, bananas and robots, most of the time
      const v = Math.hypot(c.vx,c.vz), fr = o => { const dx = o.x-c.x, dz = o.z-c.z, d = dx*Math.sin(c.h)+dz*Math.cos(c.h); return d > 0 && d < v*.27+1.6 && Math.abs(dx*Math.cos(c.h)-dz*Math.sin(c.h)) < 1.9; };
      let see = T.cables.some(o => { const d = ((o.idx-c.idx+T.N)%T.N)*T.ds; return d > 1.6 && d < v*.27+1.6; }) || this.drops.some(o => o.t === 'ban' && fr(o)) || T.robots.some(o => fr(robotPos(T, o, t+.2)));
      if (see && !a.saw) a.ok = R() < (c.bot ? .72 : 1); a.saw = see; if (see && a.ok) this.jump(c);
    }
    if (t > 0 && !c.fin && (a.use -= dt) <= 0) {
      a.use = .8+R()*2.2;
      if (c.item) { const i = c.item, g = this.ahead(c), close = this.cars.some(o => o.prog < c.prog && c.prog-o.prog < 14);
        if (i === 'fold' || (i === 'coffee' || i === 'ext') && !sharp || i === 'stap' && g && g.prog-c.prog < 34 || i === 'ban' && (close || R() < .15)) this.useItem(c); }
      if (c.cd <= 0) { const near = this.cars.some(o => o !== c && Math.hypot(o.x-c.x,o.z-c.z) < 7);
        if (c.char === 3 ? near : c.char === 2 ? !sharp : R() < .6) this.useSkill(c); }
      if (c.gm >= 1 && R() < .5) this.useGlobal(c);
    }
    return { steer, drift };
  }
}
