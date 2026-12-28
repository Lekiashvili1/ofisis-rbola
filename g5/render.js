import * as THREE from 'three';
import { mergeGeometries } from './lib/BufferGeometryUtils.js';
import { robotPos, CW } from './track.js';
import { tier } from './sim.js';
export const SPARK = ['#ffffff', '#35c9ff', '#ff8a3c', '#ff5cc8'];

export const SLOT = ['#e5372b', '#2b6fe5', '#f2b400', '#8a3fd1'];
const V = THREE.Vector3, rnd = (() => { let s = 7; return () => (s = (s*16807)%2147483647)/2147483647; })();

// Collects simple shapes with colours and returns one mesh, so a whole desk or person is one draw.
class Kit {
  constructor() { this.g = []; }
  add(geo, col, x=0, y=0, z=0, rx=0, ry=0, rz=0, sx=1, sy=1, sz=1) {
    const g = geo.index ? geo.toNonIndexed() : geo.clone(); g.deleteAttribute('uv');
    g.applyMatrix4(new THREE.Matrix4().compose(new V(x,y,z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx,ry,rz)), new V(sx,sy,sz)));
    const c = new THREE.Color(col), n = g.attributes.position.count, a = new Float32Array(n*3);
    for (let i = 0; i < n; i++) { a[i*3] = c.r; a[i*3+1] = c.g; a[i*3+2] = c.b; }
    g.setAttribute('color', new THREE.BufferAttribute(a, 3)); this.g.push(g); return this;
  }
  box(col, w, h, d, x, y, z, ry=0, rx=0, rz=0) { return this.add(BOX, col, x, y, z, rx, ry, rz, w, h, d); }
  cyl(col, r, h, x, y, z, rx=0, rz=0) { return this.add(CYL, col, x, y, z, rx, 0, rz, r, h, r); }
  ball(col, r, x, y, z, sx=1, sy=1, sz=1) { return this.add(BALL, col, x, y, z, 0, 0, 0, r*sx, r*sy, r*sz); }
  put(kit, x, z, ry=0, s=1) { const m = new THREE.Matrix4().compose(new V(x,0,z), new THREE.Quaternion().setFromEuler(new THREE.Euler(0,ry,0)), new V(s,s,s)); for (const g of kit.g) this.g.push(g.clone().applyMatrix4(m)); return this; }
  mesh(mat = LAMB) { return new THREE.Mesh(mergeGeometries(this.g), mat); }
}
const BOX = new THREE.BoxGeometry(1,1,1), CYL = new THREE.CylinderGeometry(1,1,1,12), BALL = new THREE.SphereGeometry(1,14,10);
const LAMB = new THREE.MeshLambertMaterial({ vertexColors: true }), GLOW = new THREE.MeshBasicMaterial({ vertexColors: true });

function canvasTex(w, h, draw, rep) {
  const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  if (rep) t.wrapS = t.wrapT = THREE.RepeatWrapping; return t;
}
const FONT = '"OF", "Noto Sans Georgian", sans-serif';

// ---- people on chairs ----
const LOOK = [
  { skin: '#f0bf98', top: '#3a4256', leg: '#2b2f3a', hair: '#3b2417' },
  { skin: '#f3c9a6', top: '#f4f1ea', leg: '#6b4a7a', hair: '#8c3b1f' },
  { skin: '#d99a6c', top: '#35b27a', leg: '#3e5c9a', hair: '#1d1a1a' },
  { skin: '#eab890', top: '#23293a', leg: '#23293a', hair: '#a9adb3' },
];
export function buildRider(ch, slot) {
  const L = LOOK[ch], col = SLOT[slot], root = new THREE.Group(), body = new THREE.Group();
  const b = new Kit();
  for (let i = 0; i < 5; i++) { const a = i/5*Math.PI*2, x = Math.sin(a), z = Math.cos(a);
    b.box('#4a4f5a', .13, .1, .78, x*.38, .27, z*.38, a); b.cyl('#1b1d22', .13, .11, x*.75, .13, z*.75, 0, Math.PI/2); }
  b.cyl('#9aa0ab', .09, .5, 0, .5, 0); root.add(b.mesh());
  const k = new Kit();
  k.box(col, 1.08, .17, 1.02, 0, .82, 0); k.box('#1f2229', .9, .06, .85, 0, .71, 0);
  k.box(col, 1.04, 1.0, .15, 0, 1.42, -.56, 0, -.1); k.box('#1f2229', .16, .5, .1, 0, 1.0, -.6);
  k.box('#ffffff', .5, .16, .02, 0, 1.55, -.655, 0, -.1);
  for (const s of [-1,1]) { k.box('#1f2229', .09, .34, .09, s*.58, 1.0, -.05); k.box('#1f2229', .14, .08, .62, s*.58, 1.19, .02); }
  // torso, arms, head
  k.add(new THREE.CapsuleGeometry(.33, .42, 4, 12), L.top, 0, 1.34, -.14, .08, 0, 0, 1, 1, .85);
  for (const s of [-1,1]) {
    k.add(new THREE.CapsuleGeometry(.105, .34, 3, 8), L.top, s*.43, 1.42, -.02, -.5, 0, s*.25);
    k.add(new THREE.CapsuleGeometry(.09, .3, 3, 8), ch === 2 ? L.skin : L.top, s*.52, 1.27, .22, 1.45, 0, 0); k.ball(L.skin, .12, s*.54, 1.27, .46);
  }
  const hy = 2.14, hz = -.08; k.ball(L.skin, .39, 0, hy, hz, 1, 1.05, 1);
  for (const s of [-1,1]) { k.ball('#ffffff', .1, s*.145, hy+.03, hz+.33); k.ball('#17191e', .055, s*.145, hy+.03, hz+.415); k.ball(L.skin, .09, s*.39, hy, hz); }
  k.ball(L.skin, .07, 0, hy-.06, hz+.41); k.box('#8a3a30', .17, .035, .03, 0, hy-.19, hz+.365);
  const HALF = new THREE.SphereGeometry(1, 14, 8, 0, Math.PI*2, 0, Math.PI*.52);
  if (ch === 0) {                              // hoodie, headphones, glasses, messy hair
    k.add(HALF, L.hair, 0, hy+.06, hz-.04, -.25, 0, 0, .43, .43, .43);
    for (let i = 0; i < 9; i++) k.ball(L.hair, .13, Math.sin(i*2.1)*.27, hy+.33+(i%3)*.05, hz+Math.cos(i*2.1)*.25);
    k.add(new THREE.TorusGeometry(.46, .05, 6, 18, Math.PI), '#22c3d6', 0, hy+.05, hz); for (const s of [-1,1]) k.cyl('#22c3d6', .17, .12, s*.46, hy, hz, 0, Math.PI/2);
    for (const s of [-1,1]) k.add(new THREE.TorusGeometry(.125, .022, 5, 14), '#111', s*.15, hy+.03, hz+.4);
    k.add(new THREE.TorusGeometry(.28, .1, 6, 14), '#2c3345', 0, 1.78, -.2, 1.3);
  } else if (ch === 1) {                       // bun, red glasses, vest, pencil
    k.add(HALF, L.hair, 0, hy+.05, hz-.05, -.35, 0, 0, .44, .45, .45); k.ball(L.hair, .23, 0, hy+.48, hz-.14); k.ball(L.hair, .33, 0, hy-.05, hz-.16, 1.15, 1, .7);
    k.cyl('#f2b400', .03, .6, 0, hy+.5, hz-.14, 0, 1.3);
    for (const s of [-1,1]) k.add(new THREE.TorusGeometry(.125, .026, 5, 14), '#d6322e', s*.15, hy+.03, hz+.4);
    k.add(new THREE.CapsuleGeometry(.345, .3, 4, 12), '#7a4a8c', 0, 1.3, -.15, .08, 0, 0, 1, 1, .86);
  } else if (ch === 2) {                       // cap backwards, lanyard
    k.add(HALF, '#ff7a1a', 0, hy+.08, hz, -.1, 0, 0, .43, .43, .43); k.box('#ff7a1a', .42, .05, .3, 0, hy+.12, hz-.5, 0, .2);
    k.ball(L.hair, .2, 0, hy+.12, hz+.24, 1.3, .7, .8); k.ball('#ffffff', .05, 0, hy+.52, hz);
    k.box('#ffffff', .2, .26, .03, 0, 1.25, .17); k.box('#e5372b', .2, .07, .035, 0, 1.33, .175);
  } else {                                     // suit, tie, moustache, slick hair
    k.add(HALF, L.hair, 0, hy+.05, hz-.07, -.45, 0, 0, .425, .42, .44);
    k.box(L.hair, .27, .07, .06, 0, hy-.13, hz+.4); for (const s of [-1,1]) k.box('#70757d', .15, .04, .03, s*.15, hy+.17, hz+.37, 0, 0, s*-.25);
    k.box('#ffffff', .2, .4, .05, 0, 1.5, .14, 0, -.12); k.box('#e5372b', .1, .42, .05, 0, 1.44, .175, 0, -.1);
  }
  k.box(L.leg, .56, .22, .5, 0, .99, .1);
  body.add(k.mesh()); root.add(body);
  const legs = [-1,1].map(s => {
    const l = new Kit(); l.add(new THREE.CapsuleGeometry(.13, .42, 3, 8), L.leg, 0, 0, .28, Math.PI/2); l.add(new THREE.CapsuleGeometry(.105, .42, 3, 8), L.leg, 0, -.32, .56);
    l.box(ch === 2 ? '#ffffff' : '#17191e', .2, .14, .4, 0, -.63, .64);
    const g = new THREE.Group(); g.add(l.mesh()); g.position.set(s*.19, .98, .12); body.add(g); return g;
  });
  root.userData = { body, legs, ph: slot*1.7 }; return root;
}

// ---- furniture ----
function furniture() {
  const K = () => new Kit(), o = {};
  o.desk = K().box('#c98f57', 3.4, .14, 1.7, 0, 1.5, 0).box('#e9ecef', .12, 1.45, 1.5, -1.55, .73, 0).box('#e9ecef', .12, 1.45, 1.5, 1.55, .73, 0)
    .box('#20242c', 1.35, .82, .08, -.4, 2.2, -.35).box('#5fb7e8', 1.22, .68, .02, -.4, 2.2, -.3).box('#20242c', .12, .35, .12, -.4, 1.7, -.38)
    .box('#f7f7f7', .95, .05, .32, -.4, 1.6, .3).cyl('#e5372b', .13, .26, .75, 1.7, .25).box('#ffffff', .5, .09, .66, 1.15, 1.62, -.2, .2).box('#ffd93b', .28, .02, .28, .4, 1.58, .5, .3);
  o.plant = K().cyl('#e8e2d6', .5, .8, 0, .4, 0).cyl('#4b3423', .42, .06, 0, .8, 0);
  for (let i = 0; i < 9; i++) { const a = i*2.4; o.plant.add(BALL, i%2 ? '#2f8f4e' : '#46a95f', Math.sin(a)*.42, 1.6+(i%4)*.3, Math.cos(a)*.42, .5*Math.cos(a), a, .5*Math.sin(a), .16, .66, .3); }
  o.cab = K().box('#8b98a5', 1.3, 2.4, 1.1, 0, 1.2, 0); for (let i = 0; i < 3; i++) o.cab.box('#a6b3bf', 1.16, .68, .04, 0, .5+i*.76, .56).box('#2b3038', .36, .07, .06, 0, .68+i*.76, .6);
  o.cool = K().box('#f2f5f7', .9, 1.9, .9, 0, .95, 0).cyl('#6cc3ef', .38, .9, 0, 2.35, 0).cyl('#4aa7da', .2, .15, 0, 1.92, 0).box('#e5372b', .1, .12, .08, -.18, 1.45, .48).box('#2b6fe5', .1, .12, .08, .18, 1.45, .48);
  o.table = K().cyl('#c98f57', 1.7, .14, 0, 1.45, 0).cyl('#5a616c', .13, 1.4, 0, .72, 0).cyl('#5a616c', .8, .08, 0, .05, 0).cyl('#ffffff', .4, .06, .5, 1.56, .3).ball('#e5372b', .2, .5, 1.72, .3).cyl('#2b6fe5', .14, .28, -.6, 1.66, -.3);
  for (let i = 0; i < 3; i++) { const a = i*2.09; o.table.box('#f2b400', .8, .1, .8, Math.sin(a)*2.4, .85, Math.cos(a)*2.4, a).box('#f2b400', .8, .85, .1, Math.sin(a)*2.78, 1.3, Math.cos(a)*2.78, a).cyl('#5a616c', .06, .85, Math.sin(a)*2.4, .42, Math.cos(a)*2.4); }
  o.fridge = K().box('#dfe6ea', 1.9, 3.7, 1.6, 0, 1.85, 0).box('#c3ccd2', 1.92, .06, 1.62, 0, 2.5, 0).box('#7c8891', .08, .9, .12, .7, 1.75, .85).box('#7c8891', .08, .6, .12, .7, 3.0, .85).box('#ffd93b', .34, .34, .02, -.3, 2.9, .82, 0, 0, .15).box('#ff8fa8', .34, .34, .02, -.2, 1.9, .82, 0, 0, -.1);
  o.counter = K().box('#f4f4f1', 4, 1.6, 1.4, 0, .8, 0).box('#6b4a35', 4.1, .14, 1.5, 0, 1.67, 0).box('#2b2f36', .95, 1.1, .8, -1.1, 2.28, 0).box('#e5372b', .7, .2, .05, -1.1, 2.6, .42).box('#d8dee2', 1.2, .75, .75, .7, 2.1, 0).box('#1b1e24', .75, .5, .04, .6, 2.1, .39);
  for (let i = -1; i < 3; i++) o.counter.box('#d9ddd8', .92, 1.3, .03, -.5+i, .8, .71);
  o.rack = K().box('#1c212b', 1.8, 4, 1.5, 0, 2, 0); for (let i = 0; i < 7; i++) o.rack.box('#39424f', 1.6, .4, .05, 0, .5+i*.52, .76);
  o.meet = K().box('#7a4f33', 5, .16, 2, 0, 1.5, 0).box('#4b3423', .5, 1.4, 1.2, -1.5, .7, 0).box('#4b3423', .5, 1.4, 1.2, 1.5, .7, 0).box('#1f232b', .7, .06, .5, .4, 1.62, .2).box('#1f232b', .7, .45, .04, .4, 1.85, -.05, 0, -.2);
  for (const x of [-1.6,0,1.6]) for (const s of [-1,1]) o.meet.box('#2b6fe5', .85, .12, .85, x, .9, s*1.8).box('#2b6fe5', .85, 1, .12, x, 1.5, s*2.25).cyl('#3a404a', .08, .85, x, .45, s*1.8);
  return o;
}
const THEME = {
  open:    { bg: '#dbe7ea', floor: '#b9c7c6', road: ['#1f7d83','#237f86','#1b757b'], wall: ['#ff8a3c','#fff4e2'], fog: [60,190], set: ['desk','desk','desk','plant','cab','cool','meet'], amb: 2.1,
    posters: ['დედლაინი: გუშინ','ყავა დამთავრდა','KPI: ⟶ მარცხნივ','შაბათსაც ვმუშაობთ?'] },
  kitchen: { bg: '#ffe9d2', floor: '#d98f63', road: ['#f3f1ea','#cfe6da','#f3f1ea'], wall: ['#e5372b','#ffffff'], fog: [60,190], set: ['table','table','counter','fridge','plant','counter'], amb: 2.1,
    posters: ['ჩემს იოგურტს ხელი არ ახლო','ჭურჭელი გარეცხე!','მიკროტალღა დაკავებულია','თევზს ნუ აცხელებ'] },
  server:  { bg: '#10151f', floor: '#1b2230', road: ['#3a4557','#414d61','#354052'], wall: ['#2fd08a','#223040'], fog: [40,150], set: ['rack','rack','rack','cab','desk'], amb: 1.5,
    posters: ['რესტარტი სცადე?','404: გზა ვერ მოიძებნა','პაროლი: 12345','პარასკევს არ ვდებთ'] },
};

export class View {
  constructor(canvas) {
    const r = this.r = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
    this.ratio = Math.min(devicePixelRatio || 1, 1.75); r.setPixelRatio(this.ratio);
    this.scene = new THREE.Scene(); this.cam = new THREE.PerspectiveCamera(62, 2, .1, 320);
    this.hemi = new THREE.HemisphereLight('#ffffff', '#a99c8c', 2.1); this.sun = new THREE.DirectionalLight('#fff3dc', 1.7); this.sun.position.set(30, 60, 20);
    this.scene.add(this.hemi, this.sun); this.furn = furniture(); this.riders = new Map(); this.world = null; this.top = false; this.shake = 0; this.cx = new V();
    const n = this.PN = 260; this.pm = new THREE.InstancedMesh(new THREE.BoxGeometry(1,1,1), new THREE.MeshBasicMaterial(), n); this.pm.frustumCulled = false;
    this.pp = Array.from({ length: n }, () => ({ l: 0 })); this.pi = 0; const m = new THREE.Matrix4().makeScale(0,0,0); for (let i = 0; i < n; i++) { this.pm.setMatrixAt(i, m); this.pm.setColorAt(i, new THREE.Color('#fff')); }
    this.scene.add(this.pm); this.shadowG = new THREE.CircleGeometry(1, 20).rotateX(-Math.PI/2); this.shadowM = new THREE.MeshBasicMaterial({ color: '#000', transparent: true, opacity: .28, depthWrite: false });
    addEventListener('resize', () => this.size()); this.size(); this.slowT = 0;
  }
  size() { const w = innerWidth, h = innerHeight; this.r.setSize(w, h, false); this.cam.aspect = w/h; this.cam.updateProjectionMatrix(); }
  quality(dt) { if (dt > .038) this.slowT += dt; else this.slowT = Math.max(0, this.slowT-dt*.5); if (this.slowT > 2.5 && this.ratio > .8) { this.ratio *= .82; this.r.setPixelRatio(this.ratio); this.size(); this.slowT = 0; } }
  clear() {
    for (const g of [this.world, ...[...this.riders.values()].map(r => r.g)]) if (g) { this.scene.remove(g); g.traverse(o => { if (o.geometry && o.geometry !== this.shadowG) o.geometry.dispose(); if (o.material && o.material.map) o.material.map.dispose(); }); }
    this.riders.clear(); this.world = null; this.dyn = null;
  }
  theme(id) { const t = THEME[id]; this.scene.background = new THREE.Color(t.bg); this.scene.fog = new THREE.Fog(t.bg, ...t.fog); this.hemi.intensity = t.amb; return t; }

  // ---- menu stage ----
  menu() {
    this.clear(); this.mode = 'menu'; const t = this.theme('open'); this.scene.background = new THREE.Color('#1f7d83'); this.scene.fog = new THREE.Fog('#1f7d83', 22, 60); const w = this.world = new THREE.Group();
    const f = new THREE.Mesh(new THREE.PlaneGeometry(200,200).rotateX(-Math.PI/2), new THREE.MeshLambertMaterial({ color: '#2a8a90' })); w.add(f);
    const k = new Kit(); k.put(this.furn.desk, -5.5, -5, .3).put(this.furn.plant, -2.4, -5.5).put(this.furn.cab, 1.2, -6).put(this.furn.cool, 3.4, -6).put(this.furn.desk, 7.5, -6, -.3).put(this.furn.meet, 0, -13).put(this.furn.desk, -9, -11, .2).put(this.furn.desk, 9, -12, -.2).put(this.furn.plant, 5, -9);
    w.add(k.mesh()); const pad = new THREE.Mesh(new THREE.CylinderGeometry(1.7,1.8,.12,36), new THREE.MeshLambertMaterial({ color: '#ffd93b' })); pad.position.y = .0; w.add(pad); this.scene.add(w);
    this.cam.fov = 40; this.cam.updateProjectionMatrix();
  }
  showChar(ch, slot = 0) { if (this.hero) this.scene.remove(this.hero); this.hero = buildRider(ch, slot); this.hero.position.y = .07; this.hero.rotation.y = this.heroR || 0; this.scene.add(this.hero); this.heroS = .85; }
  drawMenu(dt, t) {
    if (this.hero) { this.heroR = (this.heroR||0)+dt*.7; this.hero.rotation.y = this.heroR; this.heroS = Math.min(1, (this.heroS||1)+dt*1.2); this.hero.scale.setScalar(this.heroS); this.kick(this.hero, t, .5, 0); }
    // keep the hero in the left third
    const a = this.cam.aspect, d = 7.2; this.cam.position.set(d*Math.tan(.349)*a*.46, 2.5, d); this.cam.lookAt(d*Math.tan(.349)*a*.46, 1.35, 0); this.r.render(this.scene, this.cam);
  }
  kick(g, t, amt, steer) { const u = g.userData; u.legs[0].rotation.x = Math.sin(t*9+u.ph)*.32*amt; u.legs[1].rotation.x = -Math.sin(t*9+u.ph)*.32*amt; u.body.rotation.z = steer*.16; }

  // ---- race world ----
  race(sim, meId) {
    this.clear(); if (this.hero) { this.scene.remove(this.hero); this.hero = null; } this.mode = 'race'; this.sim = sim; const T = sim.T, th = this.theme(T.def.theme), w = this.world = new THREE.Group();
    this.scene.add(w); this.cam.fov = 64; this.cam.updateProjectionMatrix(); this.first = true;
    let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9; for (const s of T.S) { x0 = Math.min(x0,s.x); x1 = Math.max(x1,s.x); z0 = Math.min(z0,s.z); z1 = Math.max(z1,s.z); }
    const fl = new THREE.Mesh(new THREE.PlaneGeometry(x1-x0+90, z1-z0+90).rotateX(-Math.PI/2), new THREE.MeshLambertMaterial({ map: canvasTex(128,128,(c,W) => { c.fillStyle = th.floor; c.fillRect(0,0,W,W); c.strokeStyle = 'rgba(0,0,0,.09)'; c.lineWidth = 3; c.strokeRect(0,0,W,W); }, 1) }));
    fl.material.map.repeat.set(30,30); fl.position.set((x0+x1)/2, -.03, (z0+z1)/2); w.add(fl);
    // outer walls with windows
    const wall = (W, x, z, ry) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(W, 16), new THREE.MeshBasicMaterial({ fog: true, map: canvasTex(256,256,(c) => { const s = T.def.theme === 'server'; c.fillStyle = s ? '#182030' : '#f1ede4'; c.fillRect(0,0,256,256); c.fillStyle = s ? '#0c1119' : '#8fd0ee'; c.fillRect(24,50,208,130); c.fillStyle = s ? '#2fd08a' : '#fff'; c.fillRect(24,s?186:112,208,s?5:7); if (!s) c.fillRect(124,50,8,130); }, 1) })); m.material.map.repeat.set(Math.round(W/16),1); m.position.set(x, 8, z); m.rotation.y = ry; w.add(m); };
    const X = x1-x0+80, Z = z1-z0+80, mx = (x0+x1)/2, mz = (z0+z1)/2; wall(X, mx, z0-40, 0); wall(X, mx, z1+40, Math.PI); wall(Z, x0-40, mz, Math.PI/2); wall(Z, x1+40, mz, -Math.PI/2);
    // road ribbon
    const N = T.N, pos = [], uv = [], ix = []; for (let i = 0; i <= N; i++) { const s = T.S[i%N]; for (const e of [-1,1]) { pos.push(s.x+s.nx*e*T.hw, 0, s.z+s.nz*e*T.hw); uv.push(e > 0 ? 1 : 0, i*T.ds/(T.hw*2)); } if (i < N) { const a = i*2; ix.push(a, a+2, a+1, a+1, a+2, a+3); } }
    const rg = new THREE.BufferGeometry(); rg.setAttribute('position', new THREE.Float32BufferAttribute(pos,3)); rg.setAttribute('uv', new THREE.Float32BufferAttribute(uv,2)); rg.setIndex(ix); rg.computeVertexNormals();
    const road = new THREE.Mesh(rg, new THREE.MeshLambertMaterial({ side: THREE.DoubleSide, map: canvasTex(512,512,(c,W) => { for (let i = 0; i < 12; i++) for (let j = 0; j < 12; j++) { c.fillStyle = th.road[(i+j)%2 ? 0 : 1]; if ((i*3+j*5)%11 === 0) c.fillStyle = th.road[2]; c.fillRect(i*W/12,j*W/12,W/12+1,W/12+1); } c.strokeStyle = 'rgba(0,0,0,.10)'; for (let i = 0; i <= 12; i++) { c.strokeRect(i*W/12,-2,0,W+4); c.strokeRect(-2,i*W/12,W+4,0); } c.fillStyle = 'rgba(255,255,255,.55)'; c.fillRect(4,0,4,W); c.fillRect(W-8,0,4,W); c.fillStyle = 'rgba(255,255,255,.28)'; for (const x of [W/3,W*2/3]) for (const y of [10,W/2+10]) c.fillRect(x-1.5,y,3,W/4); }, 1) })); w.add(road);
    // partition walls
    const wp = [], wc = [], H = .95, TH = .35, c1 = new THREE.Color(th.wall[0]), c2 = new THREE.Color(th.wall[1]);
    for (const e of [-1,1]) for (let i = 0; i < N; i++) { const s = T.S[i], q = T.S[(i+1)%N], c = Math.floor(i/3)%2 ? c1 : c2, gx = (s.x+q.x)/2+s.nx*e*T.hw, gz = (s.z+q.z)/2+s.nz*e*T.hw; if (T.cut.S.some(o => (o.x-gx)**2+(o.z-gz)**2 < CW*CW)) continue; const P = (o, r, y) => [o.x+o.nx*e*r, y, o.z+o.nz*e*r];
      const quad = (a,b,d,f,m) => { for (const v of [a,b,d,d,b,f]) { wp.push(...v); wc.push(c.r*m,c.g*m,c.b*m); } }, r1 = T.hw, r2 = T.hw+TH;
      quad(P(s,r1,0),P(q,r1,0),P(s,r1,H),P(q,r1,H),.82); quad(P(s,r1,H),P(q,r1,H),P(s,r2,H),P(q,r2,H),1); quad(P(s,r2,0),P(q,r2,0),P(s,r2,H),P(q,r2,H),.62); }
    const wg = new THREE.BufferGeometry(); wg.setAttribute('position', new THREE.Float32BufferAttribute(wp,3)); wg.setAttribute('color', new THREE.Float32BufferAttribute(wc,3));
    w.add(new THREE.Mesh(wg, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide })));
    // furniture around the road, in chunks so that what is out of sight costs nothing
    const chunks = {}, glow = new Kit(), taken = []; const free = (x,z,r) => T.S.every(s => (s.x-x)**2+(s.z-z)**2 > (T.hw+r)**2) && T.cut.S.every(s => (s.x-x)**2+(s.z-z)**2 > (CW+.5+r)**2) && taken.every(o => (o[0]-x)**2+(o[1]-z)**2 > (o[2]+r)**2);
    for (let i = 0; i < N; i += 2) for (const e of [-1,1]) for (const far of [0, 6, 13]) { if (rnd() < (far ? .5 : .12)) continue;
      const s = T.S[i], k = th.set[Math.floor(rnd()*th.set.length)], r = { desk: 2, table: 3.3, counter: 2.4, meet: 3.4, fridge: 1.4, rack: 1.2 }[k] || .9, d = T.hw+r+.7+far+rnd()*1.5, x = s.x+s.nx*e*d, z = s.z+s.nz*e*d;
      if (!free(x,z,r+.3)) continue; taken.push([x,z,r]); const ry = Math.atan2(-s.nx*e,-s.nz*e)+(k === 'rack' || k === 'fridge' ? 0 : (rnd()-.5)*.5), key = Math.floor(x/45)+','+Math.floor(z/45);
      (chunks[key] ||= new Kit()).put(this.furn[k], x, z, ry);
      if (k === 'rack') { const g = new Kit(); for (let j = 0; j < 7; j++) for (let m = 0; m < 4; m++) if (rnd() < .7) g.box(['#2fd08a','#2fd08a','#ffd93b','#ff4d4d','#4db8ff'][Math.floor(rnd()*5)], .1, .1, .04, -.6+m*.18, .5+j*.52, .8); glow.put(g, x, z, ry); } }
    for (const k in chunks) w.add(chunks[k].mesh()); if (glow.g.length) w.add(glow.mesh(GLOW));
    // posters
    th.posters.forEach((txt, i) => { for (let tr = 0; tr < 40; tr++) { const s = T.S[Math.floor(N*(.07+i*.24)+tr*2)%N], e = tr%2 ? 1 : -1, d = T.hw+1.2, x = s.x+s.nx*e*d, z = s.z+s.nz*e*d; if (!T.S.every(o => (o.x-x)**2+(o.z-z)**2 > (T.hw+.9)**2) || T.cut.S.some(o => (o.x-x)**2+(o.z-z)**2 < 90)) continue;
      const m = new THREE.Mesh(new THREE.PlaneGeometry(7, 2.1), new THREE.MeshBasicMaterial({ map: canvasTex(560,168,(c,W,Hh) => { c.fillStyle = ['#ffd93b','#ffffff','#e5372b','#2b6fe5'][i]; c.fillRect(0,0,W,Hh); c.fillStyle = i > 1 ? '#fff' : '#1d2430'; let f = 60; do c.font = `900 ${f}px ${FONT}`; while (c.measureText(txt).width > W-40 && (f -= 3)); c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(txt, W/2, Hh/2+4); }) }));
      m.position.set(x, 3.1, z); m.rotation.y = s.h+Math.PI+(e > 0 ? .55 : -.55); w.add(m); const m2 = m.clone(); m2.rotation.y += Math.PI; w.add(m2); w.add(new Kit().cyl('#4a4f5a', .08, 2.2, x, 1.1, z).mesh()); break; } });
    // start line and gate
    const s0 = T.S[0], st = new THREE.Mesh(new THREE.PlaneGeometry(T.hw*2, 2).rotateX(-Math.PI/2), new THREE.MeshBasicMaterial({ map: canvasTex(224,40,(c) => { for (let i = 0; i < 12; i++) for (let j = 0; j < 2; j++) { c.fillStyle = (i+j)%2 ? '#111' : '#fff'; c.fillRect(i*19,j*20,19,20); } }) })); st.position.set(s0.x,.02,s0.z); st.rotation.y = s0.h; w.add(st);
    const gate = new THREE.Group(), gk = new Kit(); gk.box('#4a4f5a',.4,8,.4,-T.hw-.4,4,0).box('#4a4f5a',.4,8,.4,T.hw+.4,4,0); gate.add(gk.mesh());
    const ban = new THREE.Mesh(new THREE.PlaneGeometry(T.hw*2+1, 1.7), new THREE.MeshBasicMaterial({ map: canvasTex(1024,144,(c,W,Hh) => { c.fillStyle = '#e5372b'; c.fillRect(0,0,W,Hh); c.fillStyle = '#fff'; c.font = `900 84px ${FONT}`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('ოფისის რბოლა', W/2, Hh/2+6); }) })); ban.position.set(0,7.2,0); ban.rotation.y = Math.PI; gate.add(ban); const ban2 = ban.clone(); ban2.rotation.y = 0; gate.add(ban2); gate.position.set(s0.x,0,s0.z); gate.rotation.y = s0.h; w.add(gate);
    // things on the floor
    const flat = new Kit(); for (const o of T.coffee) { for (let i = 0; i < 6; i++) flat.add(CYL, i%2 ? '#4a2a17' : '#5b351d', o.x+Math.sin(i*1.05)*.95, .03+i*.002, o.z+Math.cos(i*1.05)*.95, 0,0,0, .95+(i%3)*.2, .02, .95+(i%2)*.2); flat.add(CYL, '#6b4125', o.x, .045, o.z, 0,0,0, 1.1,.02,1.1); flat.cyl('#ffffff', .32, .7, o.x+.9, .34, o.z+.5, Math.PI/2, .6).cyl('#3a1f10', .27, .72, o.x+.9, .34, o.z+.5, Math.PI/2, .6); }
    for (const o of T.cables) { for (let i = 0; i < 3; i++) flat.box(['#17191e','#e5372b','#2b6fe5'][i], T.hw*2, .14, .16, o.x+Math.sin(o.h)*(i-1)*.45, .07, o.z+Math.cos(o.h)*(i-1)*.45, o.h+(i-1)*.03); for (const l of [-6,-2,2,6]) { const s = T.S[o.idx]; flat.box('#ffd93b', .7, .05, 1.7, o.x+s.nx*l, .16, o.z+s.nz*l, o.h); } }
    w.add(flat.mesh());
    const pt = canvasTex(128,128,(c) => { c.fillStyle = '#ffd93b'; c.fillRect(0,0,128,128); c.fillStyle = '#e5372b'; for (let i = 0; i < 2; i++) { c.beginPath(); c.moveTo(16,62+i*56); c.lineTo(64,16+i*56); c.lineTo(112,62+i*56); c.lineTo(112,86+i*56); c.lineTo(64,40+i*56); c.lineTo(16,86+i*56); c.fill(); } });
    for (const o of T.pads) { const m = new THREE.Mesh(new THREE.PlaneGeometry(4.4,4.2).rotateX(-Math.PI/2), new THREE.MeshBasicMaterial({ map: pt })); m.position.set(o.x,.03,o.z); m.rotation.y = o.h+Math.PI; w.add(m); }
    const ck = new Kit().box('#c99a62',1.5,1.1,1.5,0,.55,0,.15).box('#d8ad78',1.1,.9,1.1,.1,1.55,0,.6).box('#efe0c0',.28,1.12,1.52,0,.55,0,.15).box('#efe0c0',.22,.92,1.12,.1,1.55,0,.6);
    this.crates = T.crates.map(o => { const m = ck.mesh(); m.position.set(o.x,0,o.z); m.rotation.y = o.h; w.add(m); return m; });
    const rk = new Kit().cyl('#e9edf0',1.05,.36,0,.3,0).cyl('#22262e',1.12,.14,0,.18,0).cyl('#22262e',.3,.12,0,.53,0).box('#e5372b',.5,.12,.1,0,.36,1.0).ball('#2fd08a',.1,0,.62,0);
    this.robots = T.robots.map(() => { const m = rk.mesh(); w.add(m); return m; });
    const qt = canvasTex(128,128,(c) => { c.fillStyle = '#ffd93b'; c.fillRect(0,0,128,128); c.fillStyle = '#f2b400'; c.fillRect(0,0,128,14); c.fillStyle = '#1d2430'; c.font = `900 96px ${FONT}`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('?',64,74); });
    this.boxes = new THREE.InstancedMesh(new THREE.BoxGeometry(1.15,1.15,1.15), new THREE.MeshLambertMaterial({ map: qt, emissive: '#5c4700' }), T.boxes.length); this.boxes.frustumCulled = false; w.add(this.boxes);
    this.secret(T, w, th);
    // reusable banana, paper and staple meshes
    const bk = new Kit(); for (let i = 0; i < 4; i++) { const a = i*1.57; bk.add(BALL, '#ffd93b', Math.sin(a)*.38, .14, Math.cos(a)*.38, 0, a, 0, .2, .1, .46); } bk.ball('#ffe680', .22, 0, .3, 0).cyl('#6b4a1e', .06, .25, 0, .5, 0);
    const pk = new Kit(); for (let i = 0; i < 6; i++) pk.box(i%2 ? '#ffffff' : '#e8edf2', 1.1, .09, .85, (rnd()-.5)*.5, .06+i*.1, (rnd()-.5)*.5, i*.7);
    const sk = new Kit().box('#d9dee3',.7,.12,.12,0,.9,0).box('#d9dee3',.12,.12,.7,-.3,.9,.3).box('#d9dee3',.12,.12,.7,.3,.9,.3);
    this.proto = { ban: bk.mesh(), paper: pk.mesh(), shot: sk.mesh() }; this.dyn = new Map();
    for (const c of sim.cars) this.addRider(c, c.cid === meId);
  }
  // The hidden corridor: floor, walls, a door that opens for whoever has earned it, and what opens it.
  secret(T, w, th) {
    const C = T.cut, pos = [], ix = [], col = [], wp = [], wc = [], cf = new THREE.Color(th.wall[0]).multiplyScalar(.35), cf2 = new THREE.Color(th.wall[0]).multiplyScalar(.5), cw = new THREE.Color(th.wall[0]);
    C.S.forEach((s, i) => { for (const e of [-1,1]) { pos.push(s.x+s.nx*e*C.hw, .012, s.z+s.nz*e*C.hw); const q = Math.floor(i/3)%2 ? cf : cf2; col.push(q.r,q.g,q.b); } if (i < C.N && s.d > T.hw-1) { const a = i*2; ix.push(a,a+2,a+1,a+1,a+2,a+3); } });
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos,3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col,3)); g.setIndex(ix); w.add(new THREE.Mesh(g, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide })));
    for (const e of [-1,1]) for (let i = 0; i < C.N; i++) { const s = C.S[i], q = C.S[i+1], x = s.x+s.nx*e*C.hw, z = s.z+s.nz*e*C.hw; if (T.S.some(o => (o.x-x)**2+(o.z-z)**2 < T.hw*T.hw)) continue;
      const P = (o,r,y) => [o.x+o.nx*e*r, y, o.z+o.nz*e*r], quad = (a,b,d,f,m) => { for (const v of [a,b,d,d,b,f]) { wp.push(...v); wc.push(cw.r*m,cw.g*m,cw.b*m); } }, r1 = C.hw, r2 = C.hw+.3;
      quad(P(s,r1,0),P(q,r1,0),P(s,r1,1.5),P(q,r1,1.5),.6); quad(P(s,r1,1.5),P(q,r1,1.5),P(s,r2,1.5),P(q,r2,1.5),.9); quad(P(s,r2,0),P(q,r2,0),P(s,r2,1.5),P(q,r2,1.5),.45); }
    const wg = new THREE.BufferGeometry(); wg.setAttribute('position', new THREE.Float32BufferAttribute(wp,3)); wg.setAttribute('color', new THREE.Float32BufferAttribute(wc,3)); w.add(new THREE.Mesh(wg, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide })));
    const D = C.S[C.k0+1], X = C.S[C.k1-1], W = C.hw*2+.5, frame = new Kit(); for (const s of [D,X]) for (const e of [-1,1]) frame.box('#4a4f5a', .4, s === D ? 7 : 3.2, .4, s.x+s.nx*e*(C.hw+.1), s === D ? 3.5 : 1.6, s.z+s.nz*e*(C.hw+.1), s.h); w.add(frame.mesh());
    const sign = (s, txt, bg, fg) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(W, 1.15), new THREE.MeshBasicMaterial({ map: canvasTex(560,96,(c,a,b) => { c.fillStyle = bg; c.fillRect(0,0,a,b); c.fillStyle = fg; let f = 54; do c.font = `900 ${f}px ${FONT}`; while (c.measureText(txt).width > a-30 && (f -= 3)); c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(txt,a/2,b/2+3); }) })); m.position.set(s.x, 6.5, s.z); m.rotation.y = s.h+Math.PI; w.add(m); };
    sign(D, { card: 'მხოლოდ თანამშრომლებს', turbo: 'ძველი საწყობი', code: 'ოთახი 404' }[C.key], '#1d2430', '#ffd93b');
    const k = new Kit(); if (C.key === 'card') k.box('#c9302a', W, 2.9, .22, 0, 1.45, 0).box('#9c211c', .08, 2.9, .26, 0, 1.45, 0).box('#20242c', .6, .8, .12, -1.1, 1.6, -.15).box('#ff5a4d', .3, .14, .06, -1.1, 1.8, -.22);
    if (C.key === 'turbo') for (let i = 0; i < 5; i++) k.box(i%2 ? '#b9824c' : '#a06d3b', W, .5, .16, 0, .32+i*.57, 0, 0, 0, (i%2 ? 1 : -1)*.03);
    if (C.key === 'code') k.box('#39424f', W, 2.9, .25, 0, 1.45, 0).box('#2b3340', W, .12, .3, 0, .9, 0).box('#2b3340', W, .12, .3, 0, 2.0, 0);
    const door = this.door = k.mesh(); door.position.set(D.x, 0, D.z); door.rotation.y = D.h; w.add(door); this.lamps = [];
    if (C.key === 'code') for (let i = 0; i < 3; i++) { const m = new THREE.Mesh(BALL, new THREE.MeshBasicMaterial({ color: '#ff4d4d' })); m.scale.setScalar(.26); m.position.set((1-i)*1.3, 2.45, -.2); door.add(m); this.lamps.push(m); }
    const cur = new Kit(); for (let i = 0; i < 9; i++) cur.box(i%2 ? '#ff8a3c' : '#ffb27a', W/9-.06, 2.9, .06, -W/2+(i+.5)*W/9, 1.5, 0); const cm = this.curtain = cur.mesh(new THREE.MeshLambertMaterial({ vertexColors: true, transparent: true, opacity: .75 })); cm.position.set(X.x,0,X.z); cm.rotation.y = X.h; w.add(cm);
    this.items = T.items.map(o => { let m; if (C.key === 'card') { m = new THREE.Group(); const q = new Kit().box('#ffffff', 1.5, 1, .1, 0, 0, 0).box('#2b6fe5', 1.52, .3, .12, 0, .36, 0).box('#f0bf98', .42, .46, .13, -.42, -.12, 0).box('#1d2430', .6, .09, .13, .3, -.05, 0).box('#1d2430', .45, .09, .13, .23, -.25, 0).box('#e5372b', .3, .5, .06, 0, .72, 0); m.add(q.mesh(GLOW)); }
      else { m = new THREE.Mesh(new THREE.PlaneGeometry(3,3).rotateX(-Math.PI/2), new THREE.MeshBasicMaterial({ map: canvasTex(128,128,(c) => { c.fillStyle = '#ffffff'; c.fillRect(0,0,128,128); c.fillStyle = '#1d2430'; c.fillRect(6,6,116,116); c.fillStyle = '#fff'; c.font = `900 92px ${FONT}`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(o.id+1,64,70); }) })); m.rotation.y = o.h+Math.PI; }
      m.position.set(o.x, .05, o.z); w.add(m); return m; });
  }
  drawSecret(dt, t, S, c) {
    const T = S.T, C = T.cut, y = S.doorT > S.t || (c && !c.path && c.lat*C.side > 0 && Math.abs(c.idx-C.a) < 30 && S.unlocked(c)) ? -3.1 : 0;
    this.door.position.y += (y-this.door.position.y)*Math.min(1, dt*12); this.door.visible = this.door.position.y > -3;
    this.lamps.forEach((l,i) => l.material.color.set(c && c.code & (1<<i) ? '#2fd08a' : '#ff4d4d'));
    this.items.forEach((m,i) => { if (C.key === 'card') { m.visible = !(S.itemT[i] > S.t); m.position.y = 1.5+Math.sin(t*2.6)*.18; m.rotation.y = t*2; } else m.material.color.set(c && c.code & (1<<i) ? '#2fd08a' : '#ffd93b'); });
    let near = false; for (const o of S.cars) if (o.path && (o.x-C.S[C.k1].x)**2+(o.z-C.S[C.k1].z)**2 < 90) near = true; this.curtain.position.y += ((near ? 2.6 : 0)-this.curtain.position.y)*Math.min(1, dt*10);
  }
  addRider(c, me) {
    const g = new THREE.Group(), m = buildRider(c.char, c.col); g.add(m); const sh = new THREE.Mesh(this.shadowG, this.shadowM); sh.position.y = .05; sh.scale.setScalar(1.05); g.add(sh);
    const bub = new THREE.Mesh(new THREE.SphereGeometry(1.75,18,12), new THREE.MeshBasicMaterial({ color: '#ffd93b', transparent: true, opacity: .3, depthWrite: false })); bub.position.y = 1.3; bub.visible = false; g.add(bub);
    if (!me) { const t = new THREE.Sprite(new THREE.SpriteMaterial({ depthTest: false, map: canvasTex(320,72,(x,W,H) => { x.font = `700 38px ${FONT}`; const w = Math.min(W, x.measureText(c.name).width+36); x.fillStyle = SLOT[c.col]; x.beginPath(); x.roundRect((W-w)/2,4,w,H-8,14); x.fill(); x.fillStyle = c.col === 2 ? '#1d2430' : '#fff'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(c.name, W/2, H/2+3, W-24); }) })); t.scale.set(3.6,.81,1); t.position.y = 3.35; g.add(t); }
    this.scene.add(g); this.riders.set(c.cid, { g, m, bub, tag: me ? null : g.children[g.children.length-1] });
  }
  burst(x, y, z, cols, n, sp = 5, up = 5, size = .22, life = .7) { for (let i = 0; i < n; i++) { const p = this.pp[this.pi = (this.pi+1)%this.PN], a = Math.random()*6.28, v = sp*(.4+Math.random()*.6); Object.assign(p, { x, y, z, vx: Math.sin(a)*v, vz: Math.cos(a)*v, vy: up*(.4+Math.random()*.8), l: life*(.6+Math.random()*.5), L: life, s: size*(.6+Math.random()*.8), g: 14 }); this.pm.setColorAt(this.pi, new THREE.Color(cols[i%cols.length])); } this.pm.instanceColor.needsUpdate = true; }
  trail(x, y, z, vx, vz, col, size, life) { const p = this.pp[this.pi = (this.pi+1)%this.PN]; Object.assign(p, { x, y, z, vx: vx+(Math.random()-.5)*2, vz: vz+(Math.random()-.5)*2, vy: Math.random()*1.4, l: life, L: life, s: size, g: 0 }); this.pm.setColorAt(this.pi, new THREE.Color(col)); this.pm.instanceColor.needsUpdate = true; }

  drawRace(dt, t, follow) {
    const c0 = follow;
    const S = this.sim, T = S.T, m4 = this.m4 ||= new THREE.Matrix4(), q = this.q ||= new THREE.Quaternion(), p = new V(), sc = new V(), Y = new V(0,1,0);
    for (const c of S.cars) { const r = this.riders.get(c.cid); if (!r) continue; const sp = Math.hypot(c.vx,c.vz);
      r.g.position.set(c.x, 0, c.z); r.m.position.y = c.y+(c.dash > 0 ? .5 : 0); r.bub.position.y = 1.3+c.y; r.dy = (r.dy||0)+((c.drift ? c.drift*.42+c.steer*.12 : 0)-(r.dy||0))*Math.min(1, dt*9); r.m.rotation.y = c.h+c.spin-r.dy; r.m.rotation.x = c.y > 0 ? -.12 : 0; this.kick(r.m, t, c.fin ? .3 : Math.min(1, sp/14), c.steer);
      if (c.fin) r.m.userData.body.rotation.y = t*3; r.bub.visible = c.shield > 0; if (c.shield > 0) r.bub.material.opacity = c.shield < 2.5 && Math.sin(t*16) > 0 ? .1 : .3;
      const bx = c.x-Math.sin(c.h)*.9, bz = c.z-Math.cos(c.h)*.9, on = Math.random() < dt*60;
      if (on && c.ext > 0) for (let i = 0; i < 2; i++) this.trail(bx, .9, bz, -Math.sin(c.h)*9, -Math.cos(c.h)*9, '#ffffff', .5, .55);
      if (on && c.boost > 0) this.trail(bx, .4, bz, -Math.sin(c.h)*6, -Math.cos(c.h)*6, Math.random() < .5 ? '#ff8a3c' : '#ffd93b', .32, .35);
      if (on && c.dash > 0) this.trail(c.x, 1.2, c.z, 0, 0, SLOT[c.col], .7, .35);
      if (on && c.drift && c.y <= 0) { const n = tier(c.charge); for (const e of [-1,1]) this.trail(bx+Math.cos(c.h)*.6*e, .15, bz-Math.sin(c.h)*.6*e, -Math.sin(c.h)*3, -Math.cos(c.h)*3, SPARK[n], n ? .3 : .16, .3+n*.05); }
      if (on && c.rev > 0) this.trail(c.x+(Math.random()-.5), 2.9, c.z+(Math.random()-.5), 0, 0, '#2fd08a', .22, .5);
      if (on && c.boss > 0 && Math.random() < .4) this.trail(c.x, 3, c.z, 0, 0, '#e5372b', .28, .5);
    }
    T.boxes.forEach((o,i) => { const a = S.boxT[o.id] > S.t ? 0 : 1; q.setFromAxisAngle(Y, t*1.4+i); this.boxes.setMatrixAt(i, m4.compose(p.set(o.x, 1.05+Math.sin(t*2.4+i)*.14, o.z), q, sc.setScalar(a))); }); this.boxes.instanceMatrix.needsUpdate = true;
    T.crates.forEach((o,i) => { this.crates[i].visible = !(S.crateT[o.id] > S.t); });
    T.robots.forEach((o,i) => { const r = robotPos(T, o, S.t); this.robots[i].position.set(r.x,0,r.z); this.robots[i].rotation.y = o.h+(r.v > 0 ? -1.57 : 1.57); });
    this.drawSecret(dt, t, S, c0);
    const live = new Set(); for (const d of S.drops) { live.add(d.id); let m = this.dyn.get(d.id); if (!m) { m = this.proto[d.t === 'ban' ? 'ban' : 'paper'].clone(); m.position.set(d.x, d.t === 'paper' ? 6 : 1.4, d.z); m.rotation.y = d.x; this.world.add(m); this.dyn.set(d.id, m); } m.position.y = Math.max(0, m.position.y-dt*12); }
    for (const d of S.shots) if (d.x !== undefined) { live.add(d.id); let m = this.dyn.get(d.id); if (!m) { m = this.proto.shot.clone(); this.world.add(m); this.dyn.set(d.id, m); } m.position.set(d.x,0,d.z); m.rotation.y = d.h; m.scale.setScalar(1.6); this.trail(d.x,1,d.z,0,0,'#ffffff',.14,.25); }
    for (const [id,m] of this.dyn) if (!live.has(id)) { this.world.remove(m); this.dyn.delete(id); }
    for (let i = 0; i < this.PN; i++) { const a = this.pp[i]; if (a.l <= 0) { if (a.z0 !== 1) { this.pm.setMatrixAt(i, m4.makeScale(0,0,0)); a.z0 = 1; } continue; } a.z0 = 0; a.l -= dt; a.vy -= a.g*dt; a.x += a.vx*dt; a.y += a.vy*dt; a.z += a.vz*dt; if (a.y < .08) { a.y = .08; a.vy *= -.35; }
      q.setFromAxisAngle(Y, a.l*9); this.pm.setMatrixAt(i, m4.compose(p.set(a.x,a.y,a.z), q, sc.setScalar(a.s*Math.max(0,a.l/a.L)))); } this.pm.instanceMatrix.needsUpdate = true;
    const c = follow; if (c) {
      const h = this.camH = this.first ? c.h : this.camH+Math.atan2(Math.sin(c.h-this.camH),Math.cos(c.h-this.camH))*Math.min(1, dt*(c.stun > 0 ? 0 : 5)), sp = Math.hypot(c.vx,c.vz);
      const back = this.top ? 11 : 8, up = this.top ? 25 : 5.3, ah = this.top ? 7 : 6;
      this.cam.position.set(c.x-Math.sin(h)*back, up, c.z-Math.cos(h)*back); this.shake = Math.max(0, this.shake-dt*2.2); if (this.shake) { this.cam.position.x += (Math.random()-.5)*this.shake*.6; this.cam.position.y += (Math.random()-.5)*this.shake*.6; }
      this.cam.lookAt(c.x+Math.sin(h)*ah, this.top ? 0 : 1.1, c.z+Math.cos(h)*ah); const fov = 60+Math.min(16, Math.max(0, sp-14)*1.1); this.cam.fov += (fov-this.cam.fov)*Math.min(1,dt*4); this.cam.updateProjectionMatrix(); this.first = false;
    }
    for (const r of this.riders.values()) if (r.tag) { const d = r.g.position.distanceToSquared(this.cam.position); r.tag.visible = d > 64; r.g.visible = d > 30; }
    this.r.render(this.scene, this.cam);
  }
}
