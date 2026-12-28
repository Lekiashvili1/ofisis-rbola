import * as mqttLib from './lib/mqtt.esm.js';
import { Net, Room, Directory } from './net.js';
import { Sim, CHARS, GLOBALS, ITEMS, LAPS, KEYS, TIERS, tier } from './sim.js';
import { TRACKS } from './track.js';
import { View, SLOT, SPARK } from './render.js';
import { ICON } from './icons.js';
import { sound } from './audio.js';

const $ = id => document.getElementById(id), qs = new URLSearchParams(location.search);
const mqtt = mqttLib.default && mqttLib.default.connect ? mqttLib.default : mqttLib;
const store = { get(k, d) { try { return JSON.parse(localStorage.getItem('or.' + k)) ?? d; } catch { return d; } }, set(k, v) { try { localStorage.setItem('or.' + k, JSON.stringify(v)); } catch {} } };
const text = (el, t) => { if (el.textContent !== String(t)) el.textContent = t; };
const el = (tag, t, cls) => { const e = document.createElement(tag); if (t != null) e.textContent = t; if (cls) e.className = cls; return e; };

const me = { id: qs.get('id') || store.get('id') || Math.random().toString(36).slice(2, 12), name: qs.get('name') || store.get('name', ''), char: qs.has('char') ? +qs.get('char') : store.get('char', 0) };
if (!qs.get('id')) store.set('id', me.id);
const opt = qs.get('brokers') ? { brokers: qs.get('brokers').split(','), rtc: qs.get('rtc') !== '0' } : {};

let view, room = null, net = null, sim = null, raceN = 0, raceAt = 0, tSim = 0, screen = 'home', acc = 0, last = performance.now(), sendT = 0, firstFin = 0, doneT = 0, lastBeep = 9, adopt = 0;
const input = { steer: 0, drift: false }, key = {};
window.__game = { get sim() { return sim; }, get room() { return room; }, get net() { return net; }, input, get view() { return view; } };

function show(s) { screen = s; for (const i of ['home','lobby','hud','res']) $(i).hidden = i !== s; $('pause').hidden = true; }

// ---- home ----
function drawChar() { const c = CHARS[me.char]; text($('cname'), c.name); text($('cskill'), c.skill + ': ' + c.desc); view.showChar(me.char, me.char); }
function turn(d) { me.char = (me.char+d+4)%4; store.set('char', me.char); drawChar(); if (room) room.update(); }
function goHome(msg) { if (room) room.leave(); room = net = sim = null; dir.open(); raceN = 0; sound.music(false); sound.speed(0); view.menu(); drawChar(); show('home'); text($('msg'), msg || ''); busy(false); }
let isBusy = false;
function busy(b) { isBusy = b; for (const i of ['create','solo']) $(i).disabled = b; $('rooms').querySelectorAll('button').forEach(e => e.disabled = b || e.dataset.full === '1'); }
let listKey = '';
const dir = new Directory(mqtt, (rooms, online, ms) => {
  const key = JSON.stringify([rooms.map(r => [r.code, r.names, r.race]), online, ms > 9000]); if (key === listKey) return; listKey = key;
  const ul = $('rooms'); ul.replaceChildren(); if (!rooms.length) return ul.append(el('li', online ? 'ჯერ არავინაა. შექმენი ოთახი და მეგობრები აქ დაგინახავენ.' : ms > 9000 ? 'კავშირი ვერ დამყარდა. შეამოწმე ინტერნეტი.' : 'ოთახებს ვეძებ…', 'em'));
  for (const r of rooms) { const li = el('li'), d = el('div'), full = r.names.length >= 4, b = el('button', full ? 'სავსეა' : 'შესვლა'); d.append(el('b', r.names.join(', ')), el('small', r.race ? 'რბოლა მიდის' : 'ელოდება მოთამაშეებს')); b.dataset.full = full ? '1' : '0'; b.disabled = full || isBusy; b.onclick = () => join(r.code); li.append(d, el('strong', r.names.length + '/4'), b); ul.append(li); }
}, opt);
const nameOk = () => { me.name = $('name').value.trim().slice(0,12) || 'მოთამაშე' + Math.floor(Math.random()*90+10); $('name').value = me.name; store.set('name', me.name); };
function mkRoom() {
  net = new Net(mqtt, me.id, opt);
  const r = new Room(net, me, { state: s => { if (room === r) onState(s); }, fast: (f, s) => { if (sim && room === r) onFast(f, s); }, event: (f, e) => { if (sim) sim.apply(e); }, host: () => { if (sim) sim.cars.forEach(c => { if (c.bot) c.mine = true; }); }, gone: () => {} });
  return room = r;
}
const NONET = 'კავშირი ვერ დამყარდა. შეამოწმე ინტერნეტი და სცადე თავიდან.';
async function create() { nameOk(); sound.start(); busy(true); text($('msg'), 'ოთახი იქმნება…'); const r = mkRoom(); const ok = await r.create(); if (room !== r) return; if (!ok) return goHome(NONET); dir.close(); listKey = ''; }
async function join(code) {
  if (isBusy) return;
  nameOk(); sound.start(); busy(true); text($('msg'), 'ვუკავშირდები ოთახს…'); const r = mkRoom(), a = await r.join(code); if (room !== r) return;
  if (a === 'ok') { dir.close(); listKey = ''; } else goHome({ net: NONET, full: 'ოთახი სავსეა, უკვე 4 მოთამაშეა.', none: 'ეს ოთახი უკვე დაიხურა.' }[a] || '');
}
function solo() { dir.close(); listKey = ''; nameOk(); sound.start(); mkRoom().solo(); }

// ---- lobby ----
function onState(s) {
  busy(false); if (sim && !room.isHost) for (const c of sim.cars) if (c.bot && c.mine) { c.mine = false; c.net = null; }
  if (s.phase === 'race' && s.race && s.race.n !== raceN) return startRace(s);
  if (s.phase === 'lobby') { if (screen !== 'lobby') { sim = null; sound.music(false); sound.speed(0); view.menu(); if (view.hero) { view.scene.remove(view.hero); view.hero = null; } show('lobby'); } lobby(s); }
  if (s.phase === 'result' && s.race) { if (sim && raceN === s.race.n) results(s); else if (!sim) { show('lobby'); lobby(s); } }
}
function lobby(s) {
  const h = room.isHost; $('lobby').classList.toggle('ro', !h); const hn = (s.players.find(p => p.id === s.host) || {}).name || ''; text($('lcode'), room.local ? 'ვარჯიში' : 'მასპინძელი: ' + hn); text($('lsub'), room.local ? '' : 'ოთახი სიაში ჩანს, მეგობრები თვითონ შემოვლენ'); text($('lcnt'), room.local ? '' : s.players.length + '/4');
  const ul = $('plist'); ul.replaceChildren(); for (let i = 0; i < 4; i++) { const p = s.players[i], li = el('li'); li.style.setProperty('--c', SLOT[i]);
    if (p) { li.append(el('b', p.name), el('small', CHARS[p.char].name), el('small', p.id === s.host ? 'მასპინძელი' : p.id === me.id ? 'შენ' : 'მზადაა')); } else { li.className = 'e'; li.append(el('b', s.bots ? 'ბოტი' : 'ცარიელი'), el('small', room.local ? '' : 'ელოდება მოთამაშეს')); } ul.append(li); }
  $('mode').querySelectorAll('button').forEach(b => b.classList.toggle('on', b.dataset.v === s.mode)); $('trk').hidden = s.mode === 'cup'; $('trk').querySelectorAll('button').forEach(b => b.classList.toggle('on', +b.dataset.v === s.track)); $('bots').classList.toggle('on', !!s.bots);
  $('start').hidden = !h; text($('wait'), h ? '' : s.phase === 'result' ? 'რბოლა მთავრდება, შემდეგში შენც ხარ.' : 'რბოლას მასპინძელი დაიწყებს.');
}

// ---- race ----
function startRace(s) {
  const r = s.race; raceN = r.n; raceAt = r.at; firstFin = 0; doneT = 0; lastBeep = 9; feed.length = 0; $('feed').replaceChildren();
  sim = new Sim(r.track, r.players, me.id, room.isHost, e => room.event(e), fx);
  tSim = net.now()-raceAt; const my = sim.my; adopt = 0; if (my && tSim > 2) { my.mine = false; adopt = 3; }
  view.race(sim, me.id); show('hud'); $('acts').hidden = $('pad').hidden = !my; if (my) $('bs').querySelector('em').textContent = CHARS[my.char].skill;
  $('bd').querySelector('span').innerHTML = ICON.drift; $('bj').querySelector('span').innerHTML = ICON.jump; icons = {}; sound.music(true); text($('big'), TRACKS[r.track].name); $('big').style.fontSize = '46px';
  const seen = store.get('tips', 0); $('tip').hidden = !my || seen > 2; if (my) store.set('tips', seen+1);
}
function onFast(f, list) {
  if (list.length > 4) return;
  for (const a of list) { if (!Array.isArray(a)) continue; const c = sim.car(a[0]); if (!c) continue;
    if (c.cid === me.id) { if (adopt > 0 && a.slice(1,10).every(Number.isFinite)) { Object.assign(c, { x: a[2], z: a[3], h: a[4], vx: a[5], vz: a[6], prog: a[7], along: 0, path: a[13] ? 1 : 0, y: 0, vy: 0, idx: ((Math.round(a[7])%sim.T.N)+sim.T.N)%sim.T.N, fin: a[11] || 0, mine: true }); c.prog = Math.round(c.prog); adopt = 0; } continue; }
    if (c.away && f === c.cid) { c.away = c.bot = false; c.mine = false; c.net = null; }
    if (!c.mine) { sim.unpack(a); c.seen = Date.now(); } }
}
const feed = [];
function say(t, cls, ms = 2300) { const d = el('div', t, cls); $('feed').append(d); feed.push({ d, at: performance.now()+ms }); while (feed.length > 3) feed.shift().d.remove(); }
function buzz(p) { try { navigator.vibrate && navigator.vibrate(p); } catch {} }
const HOW = { stap: 'სტეპლერი', ban: 'ბანანი', virus: 'ვირუსი', shove: 'თათბირი', robot: 'რობოტი' };
function fx(n, d) {
  const c = d.c, mine = c && c.cid === me.id, m = sim && sim.my, near = c && m ? Math.hypot(c.x-m.x, c.z-m.z) < 32 : true;
  if (!c) return; const B = (cols, k, sp, up, y = 1) => near && view.burst(c.x, y, c.z, cols, k, sp, up);
  switch (n) {
    case 'box': if (mine) sound.play('box'); B(['#ffd93b','#f2b400','#fff'], 10, 5, 6); break;
    case 'crate': B(['#c99a62','#e2bb88','#ffffff'], 16, 7, 7); if (near) sound.play('crate'); if (mine) { view.shake = .5; buzz(40); } break;
    case 'hit': if (d.saved) { B(['#ffd93b','#fff'], 14, 6, 6); if (near) sound.play('saved'); if (mine) say('საქაღალდემ დაგიცვა!'); } else { B(['#ffd93b','#e5372b','#fff'], 14, 6, 7, 2); if (near) sound.play('hit'); if (mine) { view.shake = .8; buzz(120); }
      if (d.by && (mine || d.by.cid === me.id)) say(mine ? `${d.by.name}: ${HOW[d.how] || ''} მოგხვდა` : `${HOW[d.how] || ''} მოხვდა: ${c.name}`); } break;
    case 'boost': case 'mini': if (mine) { sound.play('boost'); buzz(25); } break;
    case 'jump': sound.play('jump'); break; case 'land': sound.play('land'); break;
    case 'trick': B(['#ffd93b','#35c9ff','#fff'], 12, 5, 5, .3); if (mine) { sound.play('trick'); say('გადაახტი! მინი ტურბო', '', 1200); } break;
    case 'tier': sound.play('tier' + d.n); buzz(12+d.n*8); break;
    case 'card': if (mine) { sound.play('gready'); say('საშვი იპოვე! სად გამოგადგება?'); } break;
    case 'code': sound.play('got'); say(c.code === 7 ? 'კოდი აკრიფე! რაღაც გაიღო…' : 'ციფრი ჩაინიშნე'); break;
    case 'door': if (sim.T.cut.key === 'turbo') { B(['#b9824c','#a06d3b','#e2bb88'], 30, 9, 9); if (near) sound.play('crate'); } else if (near) sound.play('door'); if (mine) { say('საიდუმლო გზა!', 'glob'); view.shake = .4; } break;
    case 'locked': sound.play('no'); say(KEYS[d.key]); break;
    case 'ext': if (near) sound.play('ext'); break; case 'shield': if (mine) sound.play('shield'); break; case 'shot': if (near) sound.play('shot'); break; case 'drop': if (near) sound.play('drop'); break;
    case 'wall': case 'bump': if (mine) { sound.play('bump'); view.shake = Math.min(.6, d.p*.05); buzz(20); } break;
    case 'splash': B(['#4a2a17','#6b4125'], 12, 5, 5, .2); if (mine) sound.play('splash'); break; case 'cable': if (mine) { sound.play('cable'); view.shake = .35; } break; case 'paper': B(['#fff','#e8edf2'], 14, 5, 6); if (mine) sound.play('paper'); break;
    case 'skill': if (near) sound.play('skill'); if (c.char === 3) for (let i = 0; i < 28; i++) view.trail(c.x+Math.sin(i)*2, 1, c.z+Math.cos(i)*2, Math.sin(i)*14, Math.cos(i)*14, '#ffd93b', .5, .5);
      if (d.g && d.g.cid === me.id) say(`${c.name}: ${CHARS[c.char].skill}!`); break;
    case 'give': if (mine) say('ნივთი წაართვი!'); break;
    case 'got': sound.play('got'); break;
    case 'glob': sound.play('glob'); say(`${c.name} → ${d.g.name}: ${GLOBALS[d.w].name}`, 'glob', 3000); break;
    case 'gland': if (mine) buzz([80,40,80]); if (d.saved) say(mine ? 'გადარჩი!' : `${c.name} გადარჩა!`); break;
    case 'gblk': if (mine) say('ლიდერი დაცული იყო, სქილი დაგიბრუნდა'); break;
    case 'gwait': sound.play('no'); say(d.lead ? 'შენ ლიდერობ, გლობალური პირველს ვერ იყენებს' : 'ლიდერი ჯერ დაცულია'); break;
    case 'notgt': sound.play('no'); say('ახლოს არავინაა'); break; case 'gready': sound.play('gready'); break;
    case 'fin': if (mine) { sound.play('fin'); sim.ranks(); $('big').style.fontSize = ''; text($('big'), sim.my.rank === 1 ? 'გაიმარჯვე!' : 'მე-' + sim.my.rank + ' ადგილი'); } else say(`${c.name} ფინიშზეა`);
      if (m && !m.fin && sim.cars.length > 1 && sim.cars.filter(o => !o.fin).length <= 1) { sim.ended = true; $('big').style.fontSize = '46px'; text($('big'), 'რბოლა დასრულდა'); } break;
  }
}
let icons = {};
function act(id, ico, name, pct, rdy, off) { const b = $(id), k = ico+name; if (icons[id] !== k) { icons[id] = k; b.querySelector('span').innerHTML = ICON[ico]; text(b.querySelector('em'), name); } b.style.setProperty('--p', Math.round(pct*100)); b.classList.toggle('rdy', rdy); b.classList.toggle('off', !!off); }
function hud(t, dt) {
  const c = sim.my, now = performance.now(); while (feed.length && feed[0].at < now) feed.shift().d.remove();
  if (t < 0) { const n = Math.ceil(-t); if (n <= 3 && n !== lastBeep) { lastBeep = n; $('big').style.fontSize = ''; text($('big'), n); sound.play('beep'); } } else if (lastBeep !== 0) { lastBeep = 0; text($('big'), 'წავედით!'); sound.play('go'); } else if (t > 1.1 && !(c && c.fin) && !sim.ended) text($('big'), '');
  if (t > 7) $('tip').hidden = true;
  if (!c) { text($('place'), ''); text($('lap'), 'უყურებ. შემდეგ რბოლაში შენც ხარ.'); return map(); }
  const pl = $('place'); if (pl.dataset.v !== c.rank + '') { pl.dataset.v = c.rank; pl.replaceChildren(String(c.rank), el('small', ' / ' + sim.cars.length)); }
  text($('lap'), c.fin ? 'ფინიში' : 'წრე ' + Math.min(LAPS, Math.max(1, Math.floor(c.prog/sim.T.N)+1)) + ' / ' + LAPS);
  const n = tier(c.charge), nx = TIERS[Math.min(n, 2)][0], pv = n ? TIERS[n-1][0] : 0, bd = $('bd'); bd.style.setProperty('--p', c.drift ? n > 2 ? 100 : Math.round((c.charge-pv)/(nx-pv)*100) : 0); if (bd.dataset.n !== (c.drift ? n : 0) + '') { bd.dataset.n = c.drift ? n : 0; bd.style.setProperty('--f', c.drift && n ? ['','#1590c4','#d9601a','#d12f98'][n] : ''); if (!(c.drift && n)) bd.style.removeProperty('--f'); }
  const bits = (c.code&1)+(c.code>>1&1)+(c.code>>2&1), sx = c.path ? 'საიდუმლო გზა' : c.pass ? 'საშვი გაქვს' : bits ? 'კოდი ' + bits + '/3' : ''; $('sec').hidden = !sx; text($('sec'), sx);
  $('bi').style.setProperty('--c', { coffee: '#a8602c', ext: '#e5372b', stap: '#5a6b7f', ban: '#e0a800', fold: '#2b6fe5' }[c.item] || '#2fae62');
  act('bi', c.item || 'none', c.roll > 0 ? '…' : c.item ? ITEMS[c.item] : 'ნივთი', c.item ? 1 : 0, !!c.item, !c.item);
  act('bs', 'sk'+c.char, CHARS[c.char].skill, 1-c.cd/CHARS[c.char].cd, c.cd <= 0);
  const L = sim.leader(), prot = L && L !== c && L.gImm > 0; act('bg', c.gm >= 1 ? c.gk : c.rank === 1 ? 'lock' : 'boss', c.gm >= 1 ? GLOBALS[c.gk].name : 'გლობალური', c.gm, c.gm >= 1 && L !== c && !prot, c.gm < 1 || L === c || prot);
  $('zoom').classList.toggle('on', c.zoom > 0); $('call').classList.toggle('on', c.boss > 0); const w = $('warn'); w.classList.toggle('on', !!c.pend); if (c.pend) text(w, GLOBALS[c.pend.w].name + '! ' + (c.item === 'fold' ? 'ჩართე საქაღალდე!' : 'ფარი გჭირდება!'));
  const sp = $('spd'), fast = c.boost > 0 || c.ext > 0 || c.dash > 0; sp.style.opacity = fast ? .55 : 0; if (fast) sp.style.transform = `rotate(${Math.random()*360}deg)`;
  pl.style.color = ['#ffd23f','#eaf1f7','#ffab6b','#ffffff'][c.rank-1] || '#fff';
  const v = $('vig'), col = c.pend ? '#e5372b' : c.rev > 0 ? '#2fd08a' : c.boost > 0 || c.ext > 0 ? '#ffd93b' : ''; if (col) v.style.boxShadow = `inset 0 0 46px 2px ${col}`; v.style.opacity = col ? (c.pend ? .95 : .6) : 0;
  sound.speed(c.stun > 0 ? 4 : Math.hypot(c.vx, c.vz)); map();
}
function map() {
  const cv = $('map'), g = cv.getContext('2d'), T = sim.T; if (!T.mm) { let a=1e9,b=-1e9,c=1e9,d=-1e9; for (const s of T.S) { a=Math.min(a,s.x); b=Math.max(b,s.x); c=Math.min(c,s.z); d=Math.max(d,s.z); } const k = Math.min(196/(b-a),156/(d-c)); T.mm = { k, x: 110-(a+b)/2*k, z: 90-(c+d)/2*k }; }
  const { k, x, z } = T.mm; g.clearRect(0,0,220,180); g.lineJoin = 'round'; g.beginPath(); T.S.forEach((s,i) => i%3 || g[i ? 'lineTo' : 'moveTo'](s.x*k+x, s.z*k+z)); g.closePath(); g.lineWidth = 19; g.strokeStyle = 'rgba(22,26,43,.85)'; g.stroke(); g.lineWidth = 10; g.strokeStyle = '#fff'; g.stroke();
  for (const c of [...sim.cars].sort((a,b) => (a.cid === me.id)-(b.cid === me.id))) { g.beginPath(); g.arc(c.x*k+x, c.z*k+z, c.cid === me.id ? 12 : 9, 0, 7); g.fillStyle = SLOT[c.col]; g.fill(); g.lineWidth = c.cid === me.id ? 5 : 3; g.strokeStyle = c.cid === me.id ? '#161a2b' : '#fff'; g.stroke(); }
}
function hostWatch(t) {                         // host: replace drivers who dropped out, close the race
  for (const c of sim.cars) if (!c.mine && !c.fin && t > 1 && (c.bot || !net.alive(c.cid, 5000))) { c.mine = c.bot = true; if (!String(c.cid).startsWith('bot')) c.away = true; c.along = 0; c.prog = Math.round(c.prog); }
  const hum = sim.cars.filter(c => !c.bot), f = sim.cars.filter(c => c.fin && !c.bot); if (f.length && !firstFin) firstFin = t;
  const left = sim.cars.filter(c => !c.fin).length;   // nobody waits for the last one
  if (!doneT && ((sim.cars.length > 1 && left <= 1) || (hum.length && hum.every(c => c.fin)) || (firstFin && t > firstFin+40) || (!hum.length && sim.cars.some(c => c.fin)))) doneT = t+2.6;
  if (doneT && t > doneT && room.st.phase === 'race') {
    const o = sim.ranks().map(c => ({ id: c.cid, name: c.name, slot: c.col, t: c.fin || (c.bot && !c.away ? Math.round((t+(LAPS*sim.T.N-c.prog)*sim.T.ds/18.5)*10)/10 : 0), bot: c.bot && !c.away ? 1 : 0 })); room.finish(o);
  }
}
const time = t => t ? Math.floor(t/60) + ':' + (t%60).toFixed(2).padStart(5, '0') : 'ვერ ჩაასრულა';
function results(s) {
  if (screen !== 'res') { show('res'); sound.music(false); sound.speed(0); }
  const cup = s.mode === 'cup', fin = s.final, tot = id => (s.totals[id] || { pts: 0 }).pts; let list = s.last; if (cup && fin) list = [...list].sort((a,b) => tot(b.id)-tot(a.id));
  text($('rt'), cup ? (fin ? `თასი მოიგო: ${list[0].name}!` : `ტრასა ${s.cup+1}/3: ${TRACKS[s.race.track].name}`) : `გაიმარჯვა: ${list[0].name}!`);
  const tb = $('rb'); tb.replaceChildren(); list.forEach((r, i) => { const tr = el('tr', null, r.id === me.id ? 'me' : ''), n = el('td'), d = el('i'); d.style.background = SLOT[r.slot|0]; n.append(d, r.name); tr.append(el('td', i+1), n, el('td', time(+r.t))); if (cup) { const p = el('td'); p.append(String(tot(r.id)) + ' ქულა ', el('small', '+' + (r.pts|0))); tr.append(p); } tb.append(tr); });
  $('rnext').hidden = !room.isHost; text($('rnext'), fin ? 'ოთახში დაბრუნება' : 'შემდეგი ტრასა'); text($('rwait'), room.isHost ? '' : 'მასპინძელს ველოდებით…');
}

// ---- loop ----
function frame(now) {
  if (!document.hidden) requestAnimationFrame(frame); const dt = Math.min(.1, (now-last)/1000); last = now;
  if (screen === 'home' || screen === 'lobby') return document.hidden ? 0 : view.drawMenu(dt, now/1000);
  if (!sim) return; const t = net.now()-raceAt; if (t-tSim > .6 || t-tSim < -.6) tSim = t-1/60; let n = 0;
  if (adopt > 0 && (adopt -= dt) <= 0 && sim.my) sim.my.mine = true;
  let st = (key.ArrowRight||key.KeyD ? 1 : 0)-(key.ArrowLeft||key.KeyA ? 1 : 0); const inp = { steer: st || input.steer, drift: input.drift || !!key.ShiftLeft || !!key.ShiftRight };
  if ((qs.get('auto') || document.hidden) && sim.my) Object.assign(inp, sim.think(sim.my, dt));
  while (tSim+1/60 <= t && n++ < 80) { tSim += 1/60; sim.step(1/60, tSim, inp); }
  if (room.isHost) hostWatch(t); if (!sim) return;
  if (!room.local && now-sendT > 48) { sendT = now; const l = sim.cars.filter(c => c.mine).map(c => sim.pack(c)); if (l.length) net.fast(l); }
  if (document.hidden) return;
  view.drawRace(dt, now/1000, sim.my || sim.leader() || sim.cars[0]); if (screen === 'hud') hud(t, dt); view.quality(dt);
}

// While the app is in the background the race still goes on: my chair drives itself.
setInterval(() => { if (document.hidden && screen !== 'home') frame(performance.now()); }, 200);
document.addEventListener('visibilitychange', () => { sound.pause(document.hidden); if (!document.hidden) requestAnimationFrame(frame); });

// ---- controls ----
const pad = $('pad'); let padId = null; const steerAt = e => { const mid = $('pl').getBoundingClientRect().right+6, d = (e.clientX-mid)/46; input.steer = Math.max(-1, Math.min(1, d)); $('pl').classList.toggle('on', d < -.15); $('prr').classList.toggle('on', d > .15); };
pad.addEventListener('pointerdown', e => { padId = e.pointerId; try { pad.setPointerCapture(padId); } catch {} steerAt(e); }); pad.addEventListener('pointermove', e => { if (e.pointerId === padId) steerAt(e); });
for (const n of ['pointerup','pointercancel']) pad.addEventListener(n, e => { if (e.pointerId === padId) { padId = null; input.steer = 0; $('pl').classList.remove('on'); $('prr').classList.remove('on'); } });
const press = (id, dn, up) => { const b = $(id); b.addEventListener('pointerdown', e => { e.preventDefault(); b.classList.add('dn'); dn(); }); for (const n of ['pointerup','pointercancel','pointerleave']) b.addEventListener(n, () => { b.classList.remove('dn'); up && up(); }); };
const my = f => () => { if (sim && sim.my && sim.my.mine) f(sim.my); };
const doJump = my(c => sim.jump(c)), doItem = my(c => sim.useItem(c)), doSkill = my(c => { if (!sim.useSkill(c) && c.cd > 0) sound.play('no'); }), doGlob = my(c => { if (c.gm >= 1) sim.useGlobal(c); else sound.play('no'); });
press('bd', () => input.drift = true, () => input.drift = false); press('bj', () => doJump()); press('bi', doItem); press('bs', doSkill); press('bg', doGlob);
addEventListener('keydown', e => { if (e.target.tagName === 'INPUT') return; if (!key[e.code]) { if (e.code === 'Space') doJump(); if (e.code === 'KeyJ' || e.code === 'KeyZ') doItem(); if (e.code === 'KeyK' || e.code === 'KeyX') doSkill(); if (e.code === 'KeyL' || e.code === 'KeyC') doGlob(); } key[e.code] = true; if (e.code === 'Space' && sim) e.preventDefault(); }); addEventListener('keyup', e => key[e.code] = false);
addEventListener('contextmenu', e => e.preventDefault()); addEventListener('blur', () => { for (const k in key) key[k] = false; input.steer = 0; input.drift = false; });

// iPhone: no zoom, no text magnifier under the buttons, and sound comes back after a call
for (const n of ['gesturestart','dblclick']) document.addEventListener(n, e => e.preventDefault());
for (const i of ['pad','acts']) $(i).addEventListener('touchstart', e => e.preventDefault(), { passive: false });
addEventListener('pointerdown', () => sound.wake());
const ios = /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);

$('prev').onclick = () => turn(-1); $('next').onclick = () => turn(1); $('create').onclick = create; $('solo').onclick = solo;
$('lback').onclick = () => goHome(); $('rexit').onclick = () => goHome(); $('pyes').onclick = () => goHome(); $('pno').onclick = () => $('pause').hidden = true; $('menu').onclick = () => { text($('psnd'), sound.on ? 'ხმის გამორთვა' : 'ხმის ჩართვა'); $('pause').hidden = false; };
$('psnd').onclick = () => { sound.set(!sound.on); store.set('snd', sound.on); text($('psnd'), sound.on ? 'ხმის გამორთვა' : 'ხმის ჩართვა'); };
$('camb').onclick = () => { view.top = !view.top; store.set('top', view.top); };
$('mode').onclick = e => { const v = e.target.dataset.v; if (v) room.set({ mode: v }); }; $('trk').onclick = e => { const v = e.target.dataset.v; if (v) room.set({ track: +v }); }; $('bots').onclick = () => room.set({ bots: !room.st.bots });
$('start').onclick = () => { if (room.isHost) room.startRace(true); }; $('rnext').onclick = () => { if (room.st.final) room.set({ phase: 'lobby' }); else room.startRace(false); };
window.onBack = () => { if (!$('pause').hidden) $('pause').hidden = true; else if (screen === 'hud') $('menu').click(); else if (screen === 'home') return 'exit'; else goHome(); return ''; };
$('zoom').innerHTML = [['#2b6fe5','გიორგი'],['#e5372b','მარკეტინგი'],['#2fae62','უცნობი iPhone'],['#8a3fd1','mute-ზე ხარ!']].map(([c,n]) => `<div style="background:${c}"><svg viewBox="0 0 24 24" preserveAspectRatio="xMidYMax meet"><circle cx="12" cy="9" r="5"/><path d="M2 24c0-7 4-9 10-9s10 2 10 9z"/></svg><span>${n}</span></div>`).join('');

(async () => {
  sound.set(store.get('snd', true)); $('name').value = me.name;
  try { await Promise.all([700,900].map(w => document.fonts.load(`${w} 40px OF`, 'ოფისი A1'))); } catch {}
  view = new View($('gl')); view.top = store.get('top', false); view.menu(); drawChar(); dir.open(); $('load').remove(); requestAnimationFrame(frame);
  try { text($('ver'), 'ვერსია ' + (await (await fetch('version.json')).json()).name); } catch {}
  if (qs.has('apk')) text($('msg'), 'გამოვიდა ახალი APK. სთხოვე მეგობარს და დააყენე.');
  if (ios && !navigator.standalone) text($('msg'), 'აპივით რომ გაიხსნას: გაზიარება → Add to Home Screen.');
  if (window.Android && Android.ready) Android.ready();
  if (qs.get('go') === 'solo') solo();
})();
