import * as THREE from 'three';
import { mergeGeometries } from './lib/BufferGeometryUtils.js';
import { robotPos, CW } from './track.js';
import { tier } from './sim.js';
export const SPARK = ['#ffffff', '#35c9ff', '#ff8a3c', '#ff5cc8'];

export const SLOT = ['#f0322b', '#1f7bff', '#ffbe0b', '#a13df0'];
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
const BOX = new THREE.BoxGeometry(1,1,1), CYL = new THREE.CylinderGeometry(1,1,1,12), BALL = new THREE.SphereGeometry(1,14,10), LEAF = new THREE.SphereGeometry(1,6,4);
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
  b.cyl('#9aa0ab', .09, .5, 0, .5, 0); root.add(outlined(b));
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
  body.add(outlined(k)); root.add(body);
  const legs = [-1,1].map(s => {
    const l = new Kit(); l.add(new THREE.CapsuleGeometry(.13, .42, 3, 8), L.leg, 0, 0, .28, Math.PI/2); l.add(new THREE.CapsuleGeometry(.105, .42, 3, 8), L.leg, 0, -.32, .56);
    l.box(ch === 2 ? '#ffffff' : '#17191e', .2, .14, .4, 0, -.63, .64);
    const g = new THREE.Group(); g.add(outlined(l)); g.position.set(s*.19, .98, .12); body.add(g); return g;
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
  for (let i = 0; i < 9; i++) { const a = i*2.4; o.plant.add(LEAF, i%2 ? '#2f8f4e' : '#46a95f', Math.sin(a)*.42, 1.6+(i%4)*.3, Math.cos(a)*.42, .5*Math.cos(a), a, .5*Math.sin(a), .16, .66, .3); }
  o.cab = K().box('#8b98a5', 1.3, 2.4, 1.1, 0, 1.2, 0); for (let i = 0; i < 3; i++) o.cab.box('#a6b3bf', 1.16, .68, .04, 0, .5+i*.76, .56).box('#2b3038', .36, .07, .06, 0, .68+i*.76, .6);
  o.cool = K().box('#f2f5f7', .9, 1.9, .9, 0, .95, 0).cyl('#6cc3ef', .38, .9, 0, 2.35, 0).cyl('#4aa7da', .2, .15, 0, 1.92, 0).box('#e5372b', .1, .12, .08, -.18, 1.45, .48).box('#2b6fe5', .1, .12, .08, .18, 1.45, .48);
  o.table = K().cyl('#c98f57', 1.7, .14, 0, 1.45, 0).cyl('#5a616c', .13, 1.4, 0, .72, 0).cyl('#5a616c', .8, .08, 0, .05, 0).cyl('#ffffff', .4, .06, .5, 1.56, .3).ball('#e5372b', .2, .5, 1.72, .3).cyl('#2b6fe5', .14, .28, -.6, 1.66, -.3);
  for (let i = 0; i < 3; i++) { const a = i*2.09; o.table.box('#f2b400', .8, .1, .8, Math.sin(a)*2.4, .85, Math.cos(a)*2.4, a).box('#f2b400', .8, .85, .1, Math.sin(a)*2.78, 1.3, Math.cos(a)*2.78, a).cyl('#5a616c', .06, .85, Math.sin(a)*2.4, .42, Math.cos(a)*2.4); }
  o.fridge = K().box('#dfe6ea', 1.9, 3.7, 1.6, 0, 1.85, 0).box('#c3ccd2', 1.92, .06, 1.62, 0, 2.5, 0).box('#7c8891', .08, .9, .12, .7, 1.75, .85).box('#7c8891', .08, .6, .12, .7, 3.0, .85).box('#ffd93b', .34, .34, .02, -.3, 2.9, .82, 0, 0, .15).box('#ff8fa8', .34, .34, .02, -.2, 1.9, .82, 0, 0, -.1);
  o.counter = K().box('#f4f4f1', 4, 1.6, 1.4, 0, .8, 0).box('#6b4a35', 4.1, .14, 1.5, 0, 1.67, 0).box('#2b2f36', .95, 1.1, .8, -1.1, 2.28, 0).box('#e5372b', .7, .2, .05, -1.1, 2.6, .42).box('#d8dee2', 1.2, .75, .75, .7, 2.1, 0).box('#1b1e24', .75, .5, .04, .6, 2.1, .39);
  for (let i = -1; i < 3; i++) o.counter.box('#d9ddd8', .92, 1.3, .03, -.5+i, .8, .71);
  o.rack = K().box('#3b4379', 1.8, 4, 1.5, 0, 2, 0); for (let i = 0; i < 7; i++) o.rack.box('#22274f', 1.6, .4, .05, 0, .5+i*.52, .76);
  o.meet = K().box('#7a4f33', 5, .16, 2, 0, 1.5, 0).box('#4b3423', .5, 1.4, 1.2, -1.5, .7, 0).box('#4b3423', .5, 1.4, 1.2, 1.5, .7, 0).box('#1f232b', .7, .06, .5, .4, 1.62, .2).box('#1f232b', .7, .45, .04, .4, 1.85, -.05, 0, -.2);
  for (const x of [-1.6,0,1.6]) for (const s of [-1,1]) o.meet.box('#2b6fe5', .85, .12, .85, x, .9, s*1.8).box('#2b6fe5', .85, 1, .12, x, 1.5, s*2.25).cyl('#3a404a', .08, .85, x, .45, s*1.8);
  return o;
}
// Each track is split into zones with their own floor and wall colours, so you always know where you are.
const THEME = {
  open:    { sky: ['#5fb4e6','#d8effa'], fog: ['#d8effa', 55, 185], floor: '#efe6d6', hemi: ['#ffffff','#d9b99a', 2.05], sun: ['#fff0d2', 2.3], accent: '#ff7a2f', set: ['desk','desk','desk','plant','cab','cool','meet'], lamp: '#ffd23f', big: ['mug','pencils','mug'],
    zones: [[0,'რეცეფცია','#16888f','#ff7a2f'], [.3,'მარკეტინგი','#5a4fcf','#ff5ca8'], [.6,'ბუღალტერია','#2a8f5a','#2b6fe5'], [.84,'HR','#c2476a','#16888f']],
    posters: ['დედლაინი: გუშინ','ყავა დამთავრდა','KPI: ⟶ მარცხნივ','შაბათსაც ვმუშაობთ?'] },
  kitchen: { sky: ['#ff9d6b','#ffe9cf'], fog: ['#ffe3c4', 55, 185], floor: '#d9965f', hemi: ['#fff8ee','#d98f63', 2.05], sun: ['#ffe6bf', 2.3], accent: '#e5372b', set: ['table','table','counter','fridge','plant','counter'], lamp: '#ff5a4d', big: ['donut','mug','toaster'],
    zones: [[0,'სამზარეულო','#5fb39a','#e5372b'], [.33,'ბუფეტი','#e0764f','#2a9d8f'], [.63,'საწყობი','#5b7fa8','#ff8a3c'], [.87,'სასადილო','#b4547a','#3fae7a']],
    posters: ['ჩემს იოგურტს ხელი არ ახლო','ჭურჭელი გარეცხე!','მიკროტალღა დაკავებულია','თევზს ნუ აცხელებ'] },
  server:  { sky: ['#0a0d1f','#2a2358'], fog: ['#1d1a40', 45, 165], floor: '#23264a', hemi: ['#aab4ff','#4a3a8a', 2.5], sun: ['#c9d4ff', 1.7], accent: '#2fe0a0', set: ['rack','rack','rack','cab','desk'], lamp: '#6fe9ff', big: ['globe','tower','globe'], neon: true,
    zones: [[0,'შემავალი ტრაფიკი','#2f4a8f','#28e0ff'], [.32,'ღრუბელი','#5a3a9c','#ff4fd0'], [.62,'მონაცემთა ბაზა','#1f6f66','#7dff6a'], [.86,'Firewall','#8a3550','#ffb02e']],
    posters: ['რესტარტი სცადე?','404: გზა ვერ მოიძებნა','პაროლი: 12345','პარასკევს არ ვდებთ'] },
};

// Dark cartoon outline: the same shape, slightly inflated and seen from the inside.
const OUT = new THREE.MeshBasicMaterial({ color: '#161a2b', side: THREE.BackSide });
OUT.onBeforeCompile = s => { s.vertexShader = 'attribute vec3 sn;\n' + s.vertexShader.replace('#include <begin_vertex>', 'vec3 transformed = position + sn * .045;'); };
const ramp = new THREE.DataTexture(new Uint8Array([120,120,120,255, 200,200,200,255, 255,255,255,255]), 3, 1); ramp.needsUpdate = true;
const TOON = new THREE.MeshToonMaterial({ vertexColors: true, gradientMap: ramp });
function outlined(kit, mat = TOON, thick = 1) {
  const m = kit.mesh(mat), p = m.geometry.attributes.position, n = m.geometry.attributes.normal, map = new Map(), sn = new Float32Array(p.count*3), key = i => Math.round(p.getX(i)*200)+','+Math.round(p.getY(i)*200)+','+Math.round(p.getZ(i)*200);
  for (let i = 0; i < p.count; i++) { const k = key(i), v = map.get(k) || [0,0,0]; v[0] += n.getX(i); v[1] += n.getY(i); v[2] += n.getZ(i); map.set(k, v); }
  for (let i = 0; i < p.count; i++) { const v = map.get(key(i)), l = Math.hypot(...v)||1; sn[i*3] = v[0]/l*thick; sn[i*3+1] = v[1]/l*thick; sn[i*3+2] = v[2]/l*thick; }
  m.geometry.setAttribute('sn', new THREE.BufferAttribute(sn, 3)); m.castShadow = true; m.add(new THREE.Mesh(m.geometry, OUT)); return m;
}
// Oversized office things that serve as landmarks.
function landmarks() {
  const K = () => new Kit(), o = {}, TUBE = new THREE.CylinderGeometry(1,1,1,28);
  o.mug = K().add(TUBE, '#ffffff', 0,3,0, 0,0,0, 2.6,6,2.6).add(TUBE, '#5b351d', 0,6.02,0, 0,0,0, 2.3,.05,2.3).add(new THREE.TorusGeometry(1.5,.38,10,20), '#ffffff', 2.8,3.1,0).add(TUBE, '#e5372b', 0,2.2,0, 0,0,0, 2.64,1.3,2.64);
  o.pencils = K().add(TUBE, '#2b6fe5', 0,2.2,0, 0,0,0, 2.2,4.4,2.2).add(TUBE, '#1b3f86', 0,4.41,0, 0,0,0, 1.95,.04,1.95);
  [['#ffd23f',-.8,.2,.12],['#e5372b',.7,.5,-.14],['#2fae62',.1,-.9,.03],['#ff8a3c',-.2,.8,-.05]].forEach(([c,x,z,r]) => o.pencils.add(CYL, c, x-r*4,6,z, 0,0,r, .34,6,.34).add(new THREE.ConeGeometry(.34,.9,12), '#f0c79a', x-r*7.6,9.35,z, 0,0,r));
  o.donut = K().add(new THREE.TorusGeometry(2.4,1.1,14,28), '#d9a05b', 0,3.6,0).add(new THREE.TorusGeometry(2.4,1.12,14,28), '#ff7fb0', 0,3.6,.22, 0,0,0, 1,1,.95); for (let i = 0; i < 22; i++) { const a = i*2.4, r = 1.9+(i%4)*.35; o.donut.box(['#fff','#ffd23f','#35c9ff','#7dff6a'][i%4], .5,.14,.14, Math.sin(a)*r, 3.6+Math.cos(a)*r, 1.24, 0,0,a); }
  o.toaster = K().box('#e8edf2', 5.4,4,3, 0,2.3,0).box('#aab4bf', 5.5,.4,3.1, 0,.4,0).box('#1d2430', 4.2,.1,.6, 0,4.32,-.5).box('#1d2430', 4.2,.1,.6, 0,4.32,.5).box('#d99a4e', 3.4,2.6,.42, 0,5,-.5).box('#f4d29a', 2.9,2.1,.44, 0,5,-.5).box('#e5372b', .5,.9,.4, 2.9,2.8,0);
  o.globe = K().cyl('#39406e', 1.8,.8, 0,.4,0).cyl('#39406e', .4,2.4, 0,1.6,0).ball('#2f5bff', 2.4, 0,5.2,0); for (let i = 0; i < 3; i++) o.globe.add(new THREE.TorusGeometry(2.6+i*.35,.08,6,40), ['#28e0ff','#ff4fd0','#7dff6a'][i], 0,5.2,0, i*.9, i*.7, 0);
  o.tower = K().box('#262b52', 3.4,10,3.4, 0,5,0); for (let i = 0; i < 9; i++) for (const s of [-1,1]) o.tower.box(['#28e0ff','#ff4fd0','#7dff6a'][i%3], 2.8,.22,.1, 0,1+i,s*1.72).box(['#28e0ff','#ff4fd0','#7dff6a'][i%3], .1,.22,2.8, s*1.72,1+i,0);
  return o;
}
const soft = () => canvasTex(64,64,(c) => { const g = c.createRadialGradient(32,32,2,32,32,32); g.addColorStop(0,'rgba(255,255,255,1)'); g.addColorStop(.45,'rgba(255,255,255,.75)'); g.addColorStop(1,'rgba(255,255,255,0)'); c.fillStyle = g; c.fillRect(0,0,64,64); });

export class View {
  constructor(canvas) {
    const r = this.r = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
    this.ratio = Math.min(devicePixelRatio || 1, 2); r.setPixelRatio(this.ratio); r.shadowMap.enabled = true; r.shadowMap.type = THREE.PCFShadowMap;
    this.scene = new THREE.Scene(); this.cam = new THREE.PerspectiveCamera(62, 2, .3, 320);
    this.hemi = new THREE.HemisphereLight('#ffffff', '#a99c8c', 2); this.sun = new THREE.DirectionalLight('#fff3dc', 2); this.sun.position.set(14, 30, 10); this.sun.castShadow = true;
    const sc = this.sun.shadow; sc.mapSize.set(1024,1024); sc.camera.left = sc.camera.bottom = -24; sc.camera.right = sc.camera.top = 24; sc.camera.far = 80; sc.bias = -.002; sc.normalBias = .04;
    this.scene.add(this.hemi, this.sun, this.sun.target); this.furn = furniture(); this.riders = new Map(); this.world = null; this.top = false; this.shake = 0; this.cx = new V();
    const n = this.PN = 280, tex = soft(); this.pm = new THREE.InstancedMesh(new THREE.PlaneGeometry(1.5,1.5), new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false }), n); this.pm.frustumCulled = false; this.pm.renderOrder = 5;
    this.pp = Array.from({ length: n }, () => ({ l: 0 })); this.pi = 0; const m = new THREE.Matrix4().makeScale(0,0,0); for (let i = 0; i < n; i++) { this.pm.setMatrixAt(i, m); this.pm.setColorAt(i, new THREE.Color('#fff')); }
    this.scene.add(this.pm); this.shadowG = new THREE.PlaneGeometry(1,1).rotateX(-Math.PI/2); this.shadowM = new THREE.MeshBasicMaterial({ map: tex, color: '#000', transparent: true, opacity: .42, depthWrite: false });
    this.crown = outlined(new Kit().add(new THREE.CylinderGeometry(.42,.36,.3,10,1), '#ffd23f', 0,0,0).add(new THREE.ConeGeometry(.13,.36,6), '#ffd23f', .34,.3,0).add(new THREE.ConeGeometry(.13,.36,6), '#ffd23f', -.34,.3,0).add(new THREE.ConeGeometry(.15,.46,6), '#ffd23f', 0,.34,.3).add(new THREE.ConeGeometry(.15,.46,6), '#ffd23f', 0,.34,-.3).ball('#e5372b', .1, 0,.02,.4).ball('#2b6fe5', .1, .4,.02,0).ball('#2b6fe5', .1, -.4,.02,0));
    this.crown.visible = false; this.scene.add(this.crown);
    addEventListener('resize', () => this.size()); this.size(); this.slowT = 0;
  }
  size() { const w = innerWidth, h = innerHeight; this.r.setSize(w, h, false); this.cam.aspect = w/h; this.cam.updateProjectionMatrix(); }
  // Too slow for this phone: first a little less sharp, then no shadows, then softer still.
  quality(dt) {
    if (dt > .038) this.slowT += dt; else this.slowT = Math.max(0, this.slowT-dt*.5); if (this.slowT < 2.5) return; this.slowT = 0;
    if (this.ratio > 1.35) this.ratio *= .8; else if (this.sun.castShadow) { this.sun.castShadow = false; return; } else if (this.ratio > .8) this.ratio *= .84; else return;
    this.r.setPixelRatio(this.ratio); this.size();
  }
  clear() {
    for (const g of [this.world, ...[...this.riders.values()].map(r => r.g)]) if (g) { this.scene.remove(g); g.traverse(o => { if (o.geometry && o.geometry !== this.shadowG) o.geometry.dispose(); if (o.material && o.material.map && o.material !== this.shadowM) o.material.map.dispose(); }); }
    this.riders.clear(); this.world = null; this.dyn = null; this.crown.visible = false;
  }
  theme(id) { const t = THEME[id]; if (this.bgT) this.bgT.dispose();
    this.bgT = this.scene.background = canvasTex(4,256,(c) => { const g = c.createLinearGradient(0,0,0,256); g.addColorStop(0,t.sky[0]); g.addColorStop(.42,t.sky[1]); g.addColorStop(1,t.sky[1]); c.fillStyle = g; c.fillRect(0,0,4,256); });
    this.scene.fog = new THREE.Fog(...t.fog); this.hemi.color.set(t.hemi[0]); this.hemi.groundColor.set(t.hemi[1]); this.hemi.intensity = t.hemi[2]; this.sun.color.set(t.sun[0]); this.sun.intensity = t.sun[1]; return t; }

  // ---- menu stage ----
  menu() {
    this.clear(); this.mode = 'menu'; this.theme('open'); if (this.bgT) this.bgT.dispose(); this.bgT = this.scene.background = canvasTex(4,256,(c) => { const g = c.createLinearGradient(0,0,0,256); g.addColorStop(0,'#0f5e68'); g.addColorStop(.6,'#2fa5a5'); g.addColorStop(1,'#1b7f86'); c.fillStyle = g; c.fillRect(0,0,4,256); }); this.scene.fog = new THREE.Fog('#2a9a9c', 14, 42); const w = this.world = new THREE.Group();
    const f = new THREE.Mesh(new THREE.PlaneGeometry(200,200).rotateX(-Math.PI/2), new THREE.MeshLambertMaterial({ color: '#2c9a9c' })); f.receiveShadow = true; w.add(f);
    const k = new Kit(); k.put(this.furn.desk, -5.5, -5, .3).put(this.furn.plant, -2.6, -6).put(this.furn.cab, 1.6, -7).put(this.furn.cool, 3.4, -6.5).put(this.furn.desk, 7.5, -6, -.3).put(this.furn.meet, 0, -14).put(this.furn.desk, -9, -11, .2).put(this.furn.desk, 9, -12, -.2).put(this.furn.plant, 5, -9);
    w.add(k.mesh()); const pad = new THREE.Mesh(new THREE.CylinderGeometry(1.75,1.95,.3,40), new THREE.MeshLambertMaterial({ color: '#ffd23f' })); pad.position.y = -.08; pad.receiveShadow = true; w.add(pad);
    const ring = new THREE.Mesh(new THREE.TorusGeometry(1.95,.07,8,48).rotateX(Math.PI/2), new THREE.MeshBasicMaterial({ color: '#ffffff' })); ring.position.y = .05; w.add(ring); this.scene.add(w);
    this.sun.position.set(5,9,6); this.sun.target.position.set(0,0,0); this.cam.fov = 40; this.cam.updateProjectionMatrix();
  }
  showChar(ch, slot = 0) { if (this.hero) this.scene.remove(this.hero); this.hero = buildRider(ch, slot); this.hero.position.y = .07; this.hero.rotation.y = this.heroR || 0; this.scene.add(this.hero); this.heroS = .8; }
  drawMenu(dt, t) {
    if (this.hero) { this.heroR = (this.heroR||0)+dt*.7; this.hero.rotation.y = this.heroR; this.heroS = Math.min(1, (this.heroS||1)+dt*1.2); this.hero.scale.setScalar(this.heroS); this.kick(this.hero, t, .5, 0); }
    // keep the hero in the left third
    const a = this.cam.aspect, d = 7.2; this.cam.position.set(d*Math.tan(.349)*a*.46, 2.5, d); this.cam.lookAt(d*Math.tan(.349)*a*.46, 1.35, 0); this.r.render(this.scene, this.cam);
  }
  kick(g, t, amt, steer) { const u = g.userData; u.legs[0].rotation.x = Math.sin(t*9+u.ph)*.32*amt; u.legs[1].rotation.x = -Math.sin(t*9+u.ph)*.32*amt; u.body.rotation.z = steer*.16; }

  // ---- race world ----
  zone(T, th, i) {                              // zone colours at a sample, blended over a short stretch
    const f = i/T.N, Z = th.zones; let k = Z.length-1; while (k && Z[k][0] > f) k--; const next = Z[(k+1)%Z.length], end = k+1 < Z.length ? next[0] : 1, b = Math.max(0, 1-(end-f)*T.N/5);
    return { road: new THREE.Color(Z[k][2]).lerp(new THREE.Color(next[2]), b), acc: new THREE.Color(b > .5 ? next[3] : Z[k][3]) };
  }
  race(sim, meId) {
    this.clear(); if (this.hero) { this.scene.remove(this.hero); this.hero = null; } this.mode = 'race'; this.sim = sim; this.meId = meId; const T = sim.T, th = this.theme(T.def.theme), w = this.world = new THREE.Group(), dark = !!th.neon;
    this.scene.add(w); this.cam.fov = 64; this.cam.updateProjectionMatrix(); this.first = true; const N = T.N, zc = T.S.map((_, i) => this.zone(T, th, i));
    let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9; for (const s of T.S) { x0 = Math.min(x0,s.x); x1 = Math.max(x1,s.x); z0 = Math.min(z0,s.z); z1 = Math.max(z1,s.z); }
    const fl = new THREE.Mesh(new THREE.PlaneGeometry(x1-x0+90, z1-z0+90).rotateX(-Math.PI/2), new THREE.MeshLambertMaterial({ map: canvasTex(256,256,(c,W) => {
      c.fillStyle = th.floor; c.fillRect(0,0,W,W);
      if (T.def.theme === 'open') for (let i = 0; i < 8; i++) { c.fillStyle = i%2 ? 'rgba(190,140,90,.16)' : 'rgba(255,255,255,.18)'; c.fillRect(0,i*32,W,32); c.fillStyle = 'rgba(120,80,40,.16)'; c.fillRect(0,i*32,W,2); c.fillRect((i*97)%W,i*32,2,32); }
      else { c.fillStyle = dark ? 'rgba(120,130,255,.07)' : 'rgba(255,240,215,.28)'; c.fillRect(0,0,W/2,W/2); c.fillRect(W/2,W/2,W/2,W/2); c.strokeStyle = dark ? 'rgba(130,140,255,.22)' : 'rgba(110,50,20,.16)'; c.lineWidth = 3; c.strokeRect(0,0,W/2,W/2); c.strokeRect(W/2,W/2,W/2,W/2); } }, 1) }));
    fl.material.map.repeat.set(24,24); fl.position.set((x0+x1)/2, -.03, (z0+z1)/2); fl.receiveShadow = true; w.add(fl);
    // outer walls: windows with a city behind them, or a wall of lights in the server room
    const wt = canvasTex(512,256,(c) => { if (dark) { c.fillStyle = '#17163a'; c.fillRect(0,0,512,256); for (let i = 0; i < 90; i++) { c.fillStyle = ['#28e0ff','#ff4fd0','#7dff6a','#5a62c8'][i%4]; c.globalAlpha = .35+(i%5)*.12; c.fillRect((i*83)%500, 40+((i*47)%170), 10+(i%3)*12, 4); } c.globalAlpha = 1; c.fillStyle = '#28e0ff'; c.fillRect(0,228,512,5); return; }
      const g = c.createLinearGradient(0,20,0,200); g.addColorStop(0, th.sky[0]); g.addColorStop(1, th.sky[1]); c.fillStyle = g; c.fillRect(0,0,512,256);
      for (let i = 0; i < 16; i++) { const h = 40+((i*67)%80); c.fillStyle = i%2 ? 'rgba(70,110,160,.35)' : 'rgba(70,110,160,.55)'; c.fillRect(i*34-6, 200-h, 30, h); } c.fillStyle = T.def.theme === 'open' ? '#fff8ec' : '#fff0dc'; c.fillRect(0,0,512,22); c.fillRect(0,194,512,62); for (const x of [0,122,250,378,502]) c.fillRect(x,0,11,256); c.fillRect(0,104,512,6); c.fillStyle = th.accent; c.fillRect(0,206,512,9); }, 1);
    const wall = (W, x, z, ry) => { const t = wt.clone(); t.repeat.set(Math.round(W/36),1); const m = new THREE.Mesh(new THREE.PlaneGeometry(W, 18), new THREE.MeshBasicMaterial({ map: t })); m.position.set(x, 9, z); m.rotation.y = ry; w.add(m); };
    const X = x1-x0+80, Z = z1-z0+80, mx = (x0+x1)/2, mz = (z0+z1)/2; wall(X, mx, z0-40, 0); wall(X, mx, z1+40, Math.PI); wall(Z, x0-40, mz, Math.PI/2); wall(Z, x1+40, mz, -Math.PI/2);
    // road ribbon, tinted by zone
    const pos = [], uv = [], ix = [], rc = []; for (let i = 0; i <= N; i++) { const s = T.S[i%N], c = zc[i%N].road; for (const e of [-1,1]) { pos.push(s.x+s.nx*e*T.hw, 0, s.z+s.nz*e*T.hw); uv.push(e > 0 ? 1 : 0, i*T.ds/(T.hw*2)); rc.push(c.r,c.g,c.b); } if (i < N) { const a = i*2; ix.push(a, a+2, a+1, a+1, a+2, a+3); } }
    const rg = new THREE.BufferGeometry(); rg.setAttribute('position', new THREE.Float32BufferAttribute(pos,3)); rg.setAttribute('uv', new THREE.Float32BufferAttribute(uv,2)); rg.setAttribute('color', new THREE.Float32BufferAttribute(rc,3)); rg.setIndex(ix); rg.computeVertexNormals(); if (rg.attributes.normal.getY(0) < 0) { for (let i = 0; i < ix.length; i += 3) { const t = ix[i]; ix[i] = ix[i+1]; ix[i+1] = t; } rg.setIndex(ix); rg.computeVertexNormals(); }
    const road = new THREE.Mesh(rg, new THREE.MeshLambertMaterial({ vertexColors: true, map: canvasTex(512,512,(c,W) => {
      const n = 8, q = W/n; for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) { const v = (i+j)%2 ? 255 : 236; c.fillStyle = `rgb(${v},${v},${v})`; c.fillRect(i*q,j*q,q+1,q+1); }
      for (let i = 0; i < 2600; i++) { c.fillStyle = i%2 ? 'rgba(0,0,0,.05)' : 'rgba(255,255,255,.10)'; c.fillRect((i*137.5)%W, (i*71.3)%W, 3, 3); }
      for (const e of [0,1]) { const g = c.createLinearGradient(e ? W : 0, 0, e ? W-90 : 90, 0); g.addColorStop(0,'rgba(0,0,0,.3)'); g.addColorStop(1,'rgba(0,0,0,0)'); c.fillStyle = g; c.fillRect(e ? W-90 : 0,0,90,W); }
      c.fillStyle = 'rgba(255,255,255,.5)'; for (const x of [W/3,W*2/3]) for (const y of [20,W/2+20]) c.fillRect(x-3,y,6,W/4); }, 1) })); road.material.map.anisotropy = 8; road.receiveShadow = true; w.add(road);
    // kerbs along both edges, partition walls behind them
    const wp = [], wc = [], kp = [], kc = [], np = [], nc = [], H = 1.05, TH = .4, white = new THREE.Color(dark ? '#3a3f78' : '#ffffff'), kw = new THREE.Color('#ffffff');
    for (const e of [-1,1]) for (let i = 0; i < N; i++) { const s = T.S[i], q = T.S[(i+1)%N], ac = zc[i].acc, c = Math.floor(i/4)%2 ? ac : white, gx = (s.x+q.x)/2+s.nx*e*T.hw, gz = (s.z+q.z)/2+s.nz*e*T.hw, P = (o, r, y) => [o.x+o.nx*e*r, y, o.z+o.nz*e*r];
      const quad = (A, C, a,b,d,f,col,m) => { for (const v of [a,b,d,d,b,f]) { A.push(...v); C.push(col.r*m,col.g*m,col.b*m); } }, r1 = T.hw, r2 = T.hw+TH, gap = T.cut.S.some(o => (o.x-gx)**2+(o.z-gz)**2 < CW*CW);
      if (!gap) { const kk = Math.floor(i/2)%2 ? ac : kw; quad(kp,kc, P(s,r1-.75,.02),P(q,r1-.75,.02),P(s,r1,.07),P(q,r1,.07),kk,.95);
        quad(wp,wc, P(s,r1,0),P(q,r1,0),P(s,r1,H*.5),P(q,r1,H*.5),c,.62); quad(wp,wc, P(s,r1,H*.5),P(q,r1,H*.5),P(s,r1,H),P(q,r1,H),c,.86); quad(wp,wc, P(s,r1,H),P(q,r1,H),P(s,r2,H),P(q,r2,H),c,1); quad(wp,wc, P(s,r2,0),P(q,r2,0),P(s,r2,H),P(q,r2,H),c,.55);
        quad(np,nc, P(s,r1-.02,H-.02),P(q,r1-.02,H-.02),P(s,r1+.1,H+.1),P(q,r1+.1,H+.1),dark ? ac : kw,1); } }
    const strip = (p, c, mat) => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p,3)); g.setAttribute('color', new THREE.Float32BufferAttribute(c,3)); const m = new THREE.Mesh(g, mat || new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide })); w.add(m); return m; };
    strip(wp,wc); strip(kp,kc); strip(np,nc);
    // flat painted things: arrows on the road and signs in corners share two textures
    const flat2 = (list, tex, basic = true) => { if (!list.length) return; const m = new THREE.Mesh(mergeGeometries(list), new THREE.MeshBasicMaterial({ map: tex, transparent: true, side: THREE.DoubleSide, depthWrite: !basic, alphaTest: basic ? 0 : .4 })); w.add(m); return m; };
    const place = (g, x, y, z, ry) => g.applyMatrix4(new THREE.Matrix4().compose(new V(x,y,z), new THREE.Quaternion().setFromEuler(new THREE.Euler(0,ry,0)), new V(1,1,1)));
    const arrows = []; for (let i = 24; i < N-10; i += 38) { const s = T.S[i]; arrows.push(place(new THREE.PlaneGeometry(4.6,3.2).rotateX(-Math.PI/2), s.x, .018, s.z, s.h+Math.PI)); }
    flat2(arrows, canvasTex(128,96,(c) => { c.fillStyle = 'rgba(255,255,255,.55)'; for (const y of [0,40]) { c.beginPath(); c.moveTo(6,48+y); c.lineTo(64,4+y); c.lineTo(122,48+y); c.lineTo(122,66+y); c.lineTo(64,24+y); c.lineTo(6,66+y); c.fill(); } }));
    const chev = { 1: [], '-1': [] }, posts = new Kit(); let lastC = -9; for (let i = 0; i < N; i++) { const s = T.S[i], k = T.S[(i+3)%N].k; if (Math.abs(k) < .042 || i-lastC < 6) continue; const e = Math.sign(k), x = s.x+s.nx*e*(T.hw+.75), z = s.z+s.nz*e*(T.hw+.75); if (T.cut.S.some(o => (o.x-x)**2+(o.z-z)**2 < 40)) continue; lastC = i;
      chev[e].push(place(new THREE.PlaneGeometry(2.7,1.7), x, 2.35, z, T.S[(i+N-9)%N].h+Math.PI)); posts.cyl('#39406e', .1, 1.6, x, .8, z); }
    const ct = d => canvasTex(160,100,(c) => { c.fillStyle = '#161a2b'; c.beginPath(); c.roundRect(0,0,160,100,16); c.fill(); c.fillStyle = '#ffd23f'; c.save(); if (d > 0) { c.translate(160,0); c.scale(-1,1); } for (const x of [18,64,110]) { c.beginPath(); c.moveTo(x,14); c.lineTo(x+20,14); c.lineTo(x+40,50); c.lineTo(x+20,86); c.lineTo(x,86); c.lineTo(x+20,50); c.fill(); } c.restore(); });
    flat2(chev[1], ct(1), false); flat2(chev[-1], ct(-1), false); if (posts.g.length) w.add(posts.mesh());
    // furniture around the road, in chunks so that what is out of sight costs nothing
    const chunks = {}, glow = new Kit(), taken = [], sh = []; const free = (x,z,r) => T.S.every(s => (s.x-x)**2+(s.z-z)**2 > (T.hw+r)**2) && T.cut.S.every(s => (s.x-x)**2+(s.z-z)**2 > (CW+.5+r)**2) && taken.every(o => (o[0]-x)**2+(o[1]-z)**2 > (o[2]+r)**2);
    const drop = (x,z,r) => sh.push(place(new THREE.PlaneGeometry(r*3.1,r*3.1).rotateX(-Math.PI/2), x, -.012, z, 0)), chunk = (x,z) => chunks[Math.floor(x/45)+','+Math.floor(z/45)] ||= new Kit();
    const L = this.marks ||= landmarks(); th.big.forEach((b, i) => { for (let tr = 0; tr < 80; tr++) { const s = T.S[Math.floor(N*(.12+i*.31)+tr*3)%N], e = tr%2 ? 1 : -1, d = T.hw+5+(tr%3)*2, x = s.x+s.nx*e*d, z = s.z+s.nz*e*d; if (!free(x,z,3.6)) continue; taken.push([x,z,3.6]); drop(x,z,3.4); chunk(x,z).put(L[b], x, z, Math.atan2(-s.nx*e,-s.nz*e)); break; } });
    for (let i = 0; i < N; i += 3) for (const e of [-1,1]) for (const far of [0, 7]) { if (rnd() < (far ? .55 : .2)) continue;
      const s = T.S[i], k = th.set[Math.floor(rnd()*th.set.length)], r = { desk: 2, table: 3.3, counter: 2.4, meet: 3.4, fridge: 1.4, rack: 1.2 }[k] || .9, d = T.hw+r+1.3+far+rnd()*1.5, x = s.x+s.nx*e*d, z = s.z+s.nz*e*d;
      if (!free(x,z,r+.3)) continue; taken.push([x,z,r]); drop(x,z,r); const ry = Math.atan2(-s.nx*e,-s.nz*e)+(k === 'rack' || k === 'fridge' ? 0 : (rnd()-.5)*.5); chunk(x,z).put(this.furn[k], x, z, ry);
      if (k === 'rack') { const g = new Kit(); for (let j = 0; j < 7; j++) for (let m = 0; m < 4; m++) if (rnd() < .7) g.box(['#2fe0a0','#28e0ff','#ffd23f','#ff4fd0','#4db8ff'][Math.floor(rnd()*5)], .14, .12, .04, -.6+m*.2, .5+j*.52, .8); glow.put(g, x, z, ry); } }
    // hanging lamps
    for (let i = 10; i < N; i += 26) { const s = T.S[i], e = (i/26|0)%2 ? 1 : -1, x = s.x+s.nx*e*(T.hw+1.6), z = s.z+s.nz*e*(T.hw+1.6); chunk(x,z).cyl('#39406e', .05, 9, x, 13.5, z).add(new THREE.ConeGeometry(1.5,1.2,18,1,true), th.lamp, x, 9, z).add(new THREE.ConeGeometry(1.45,1.1,18,1,true), '#ffffff', x, 8.95, z, 0,0,0, -1,1,1); glow.add(LEAF, '#fffbe0', x, 8.6, z, 0,0,0, .55,.55,.55); }
    for (const k in chunks) w.add(chunks[k].mesh()); if (glow.g.length) w.add(glow.mesh(GLOW)); if (sh.length) { const m = new THREE.Mesh(mergeGeometries(sh), new THREE.MeshBasicMaterial({ map: soft(), color: dark ? '#05061a' : '#5a3d28', transparent: true, opacity: .5, depthWrite: false })); w.add(m); }
    // posters
    th.posters.forEach((txt, i) => { for (let tr = 0; tr < 40; tr++) { const s = T.S[Math.floor(N*(.07+i*.24)+tr*2)%N], e = tr%2 ? 1 : -1, d = T.hw+1.6, x = s.x+s.nx*e*d, z = s.z+s.nz*e*d; if (!T.S.every(o => (o.x-x)**2+(o.z-z)**2 > (T.hw+1.2)**2) || T.cut.S.some(o => (o.x-x)**2+(o.z-z)**2 < 90) || Math.abs(s.k) > .035) continue;
      const m = new THREE.Mesh(new THREE.PlaneGeometry(8, 2.4), new THREE.MeshBasicMaterial({ map: canvasTex(640,192,(c,W,Hh) => { c.fillStyle = '#161a2b'; c.fillRect(0,0,W,Hh); c.fillStyle = ['#ffd23f','#ffffff','#e5372b','#2b6fe5'][i]; c.beginPath(); c.roundRect(9,9,W-18,Hh-18,14); c.fill(); c.fillStyle = i > 1 ? '#fff' : '#161a2b'; let f = 76; do c.font = `900 ${f}px ${FONT}`; while (c.measureText(txt).width > W-60 && (f -= 3)); c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(txt, W/2, Hh/2+5); }) }));
      m.position.set(x, 3.7, z); m.rotation.y = s.h+Math.PI+(e > 0 ? .55 : -.55); w.add(m); const m2 = m.clone(); m2.rotation.y += Math.PI; w.add(m2); w.add(new Kit().cyl('#39406e', .12, 2.6, x, 1.3, z).mesh()); break; } });
    // start line, start gate and a gate at every zone
    const s0 = T.S[0], st = new THREE.Mesh(new THREE.PlaneGeometry(T.hw*2, 2.6).rotateX(-Math.PI/2), new THREE.MeshBasicMaterial({ map: canvasTex(224,40,(c) => { for (let i = 0; i < 12; i++) for (let j = 0; j < 2; j++) { c.fillStyle = (i+j)%2 ? '#161a2b' : '#fff'; c.fillRect(i*19,j*20,19,20); } }) })); st.position.set(s0.x,.025,s0.z); st.rotation.y = s0.h; w.add(st);
    const gate = (i, txt, bg, fg, big) => { const s = T.S[i], g = new THREE.Group(), gk = new Kit(), y = big ? 7.4 : 7.2, h = big ? 1.9 : 1.3; for (const e of [-1,1]) { gk.box('#39406e',.5,y+.9,.5,e*(T.hw+.7),(y+.9)/2,0); for (let j = 0; j < 4; j++) gk.box(j%2 ? '#ffffff' : bg,.54,.7,.54,e*(T.hw+.7),1.4+j*.7,0); } gk.box('#39406e',T.hw*2+1.9,h+.3,.3,0,y,0); g.add(gk.mesh());
      const tex = canvasTex(1024,big ? 128 : 88,(c,W,Hh) => { c.fillStyle = bg; c.fillRect(0,0,W,Hh); if (big) for (let j = 0; j < 4; j++) for (let q = 0; q < 6; q++) { c.fillStyle = (j+q)%2 ? '#fff' : '#161a2b'; c.fillRect(q*22,j*32,22,32); c.fillRect(W-22-q*22,j*32,22,32); } c.fillStyle = fg; c.font = `900 ${big ? 88 : 62}px ${FONT}`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(txt, W/2, Hh/2+5); });
      for (const e of [-1,1]) { const m = new THREE.Mesh(new THREE.PlaneGeometry(T.hw*2+1.5, h), new THREE.MeshBasicMaterial({ map: tex })); m.position.set(0,y,e*-.17); m.rotation.y = e > 0 ? Math.PI : 0; g.add(m); } g.position.set(s.x,0,s.z); g.rotation.y = s.h; w.add(g); };
    gate(0, 'ოფისის რბოლა', '#e5372b', '#ffffff', true); th.zones.slice(1).forEach(z => gate(Math.floor(z[0]*N), z[1], z[3], ['#ffd23f','#7dff6a','#28e0ff','#ffb02e'].includes(z[3]) ? '#161a2b' : '#ffffff'));
    // floor hazards: a pale ring under everything that hurts keeps it readable on any floor
    const flat = new Kit(), D = new THREE.CylinderGeometry(1,1,1,26); for (const o of T.coffee) {
      for (const [sc, col, y] of [[1.16,'#f7e3c4',.022],[1,'#3b1f0f',.034],[.72,'#5e361c',.046]]) for (let i = 0; i < 6; i++) flat.add(D, col, o.x+Math.sin(i*1.05)*.98*sc, y, o.z+Math.cos(i*1.05)*.98*sc, 0,0,0, (.98+(i%3)*.2)*sc,.02,(.98+(i%2)*.2)*sc);
      for (const [sc, col, y] of [[1,'#3b1f0f',.036],[.8,'#5e361c',.048]]) flat.add(D, col, o.x, y, o.z, 0,0,0, 1.5*sc,.02,1.5*sc); flat.add(D, '#c98d5c', o.x-.6, .062, o.z-.5, 0,.6,0, .55,.01,.16); }
    w.add(flat.mesh(GLOW)); const wet = new Kit().box('#ffd23f',.95,1.5,.08,0,.78,.24,0,-.3).box('#ffd23f',.95,1.5,.08,0,.78,-.24,0,.3).box('#161a2b',.14,.6,.1,0,.95,-.3,0,.3).box('#161a2b',.14,.14,.1,0,.42,-.45,0,.3).box('#161a2b',.14,.6,.1,0,.95,.3,0,-.3).box('#161a2b',.14,.14,.1,0,.42,.45,0,-.3);
    for (const o of T.coffee) { const m = outlined(wet); m.position.set(o.x, 0, o.z); m.rotation.y = o.h; w.add(m); }
    for (const o of T.cables) { const c = new Kit(), s = T.S[o.idx], n = 14, W = T.hw*2-.3; for (let i = 0; i < n; i++) c.box(i%2 ? '#161a2b' : '#ffd23f', W/n, .2, 1.25, -W/2+(i+.5)*W/n, .1, 0); for (const z of [-.9,.9]) c.cyl(z < 0 ? '#e5372b' : '#2b6fe5', .1, W, 0, .1, z, 0, Math.PI/2); const m = outlined(c, LAMB); m.position.set(s.x,0,s.z); m.rotation.y = s.h; w.add(m); }
    const pt = this.padT = canvasTex(128,128,(c) => { c.fillStyle = '#0b6bff'; c.fillRect(0,0,128,128); c.fillStyle = '#fff'; for (let i = 0; i < 2; i++) { c.beginPath(); c.moveTo(14,60+i*64); c.lineTo(64,10+i*64); c.lineTo(114,60+i*64); c.lineTo(114,84+i*64); c.lineTo(64,34+i*64); c.lineTo(14,84+i*64); c.fill(); } }, 1);
    for (const o of T.pads) { const b = new THREE.Mesh(new THREE.PlaneGeometry(5,4.8).rotateX(-Math.PI/2), new THREE.MeshBasicMaterial({ color: '#7de8ff' })), m = new THREE.Mesh(new THREE.PlaneGeometry(4.5,4.3).rotateX(-Math.PI/2), new THREE.MeshBasicMaterial({ map: pt })); b.position.set(o.x,.022,o.z); b.rotation.y = o.h; m.position.set(o.x,.034,o.z); m.rotation.y = o.h+Math.PI; w.add(b, m); }
    const ck = new Kit().box('#c98d4f',1.6,1.2,1.6,0,.6,0,.15).box('#dfae72',1.2,1,1.2,.1,1.7,0,.6).box('#f6e2b8',.3,1.22,1.62,0,.6,0,.15).box('#f6e2b8',.24,1.02,1.22,.1,1.7,0,.6).box('#e5372b',.5,.5,.03,.38,.62,-.86,.15);
    this.crates = T.crates.map(o => { const m = outlined(ck); m.position.set(o.x,0,o.z); m.rotation.y = o.h; w.add(m); return m; });
    const rk = new Kit().add(D,'#f4f7fa',0,.34,0,0,0,0,1.15,.4,1.15).add(D,'#ff5a3c',0,.16,0,0,0,0,1.24,.16,1.24).add(D,'#262b3d',0,.58,0,0,0,0,.42,.14,.42).box('#161a2b',.9,.18,.1,0,.4,1.12).ball('#ff3b30',.17,0,.74,0).cyl('#161a2b',.03,.9,-.6,.95,-.4).box('#ff3b30',.5,.3,.03,-.36,1.25,-.4);
    this.robots = T.robots.map(() => { const m = outlined(rk); w.add(m); return m; });
    const qt = canvasTex(128,128,(c) => { const g = c.createLinearGradient(0,0,128,128); g.addColorStop(0,'#ffe066'); g.addColorStop(1,'#ff9f1c'); c.fillStyle = g; c.fillRect(0,0,128,128); c.strokeStyle = '#fff'; c.lineWidth = 12; c.strokeRect(6,6,116,116); c.fillStyle = '#161a2b'; c.font = `900 92px ${FONT}`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('?',64,72); });
    this.boxes = new THREE.InstancedMesh(new THREE.BoxGeometry(1.3,1.3,1.3), new THREE.MeshLambertMaterial({ map: qt, emissive: '#ffffff', emissiveMap: qt, emissiveIntensity: .55 }), T.boxes.length); this.boxes.frustumCulled = false; this.boxes.castShadow = true; w.add(this.boxes);
    this.boxesO = new THREE.InstancedMesh(new THREE.BoxGeometry(1.44,1.44,1.44), new THREE.MeshBasicMaterial({ color: '#161a2b', side: THREE.BackSide }), T.boxes.length); this.boxesO.frustumCulled = false; w.add(this.boxesO);
    this.halo = new THREE.InstancedMesh(new THREE.RingGeometry(.95,1.25,26).rotateX(-Math.PI/2), new THREE.MeshBasicMaterial({ color: '#ffe066', transparent: true, opacity: .8, depthWrite: false }), T.boxes.length); this.halo.frustumCulled = false; w.add(this.halo);
    // skid marks: a ring of dark quads
    this.skN = 420; this.skI = 0; this.skid = new Map(); const sg = new THREE.BufferGeometry(); sg.setAttribute('position', new THREE.BufferAttribute(new Float32Array(this.skN*18), 3)); this.sk = new THREE.Mesh(sg, new THREE.MeshBasicMaterial({ color: dark ? '#05061a' : '#10202a', transparent: true, opacity: .34, depthWrite: false, side: THREE.DoubleSide })); this.sk.frustumCulled = false; w.add(this.sk);
    this.secret(T, w, th);
    // reusable banana, paper and staple meshes
    const bk = new Kit(); for (let i = 0; i < 4; i++) { const a = i*1.57; bk.add(BALL, '#ffe14a', Math.sin(a)*.5, .16, Math.cos(a)*.5, 0, a, 0, .27, .12, .6); } bk.ball('#fff0a0', .3, 0, .38, 0).cyl('#6b4a1e', .09, .34, 0, .66, 0);
    const pk = new Kit(); for (let i = 0; i < 6; i++) pk.box(i%2 ? '#ffffff' : '#dbe6f0', 1.3, .11, 1, (rnd()-.5)*.5, .06+i*.12, (rnd()-.5)*.5, i*.7);
    const sk = new Kit().box('#ffffff',.8,.18,.18,0,.9,0).box('#ffffff',.18,.18,.8,-.33,.9,.36).box('#ffffff',.18,.18,.8,.33,.9,.36);
    this.proto = { ban: outlined(bk), paper: outlined(pk), shot: outlined(sk) }; this.dyn = new Map();
    for (const c of sim.cars) this.addRider(c, c.cid === meId);
  }
  // The hidden corridor: floor, walls, a door that opens for whoever has earned it, and what opens it.
  secret(T, w, th) {
    const C = T.cut, pos = [], ix = [], col = [], wp = [], wc = [], cf = new THREE.Color(th.accent).multiplyScalar(.4), cf2 = new THREE.Color(th.accent).multiplyScalar(.55), cw = new THREE.Color(th.accent);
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
    const door = this.door = outlined(k, LAMB); door.position.set(D.x, 0, D.z); door.rotation.y = D.h; w.add(door); this.lamps = [];
    if (C.key === 'code') for (let i = 0; i < 3; i++) { const m = new THREE.Mesh(BALL, new THREE.MeshBasicMaterial({ color: '#ff4d4d' })); m.scale.setScalar(.26); m.position.set((1-i)*1.3, 2.45, -.2); door.add(m); this.lamps.push(m); }
    const cur = new Kit(); for (let i = 0; i < 9; i++) cur.box(i%2 ? '#ff8a3c' : '#ffb27a', W/9-.06, 2.9, .06, -W/2+(i+.5)*W/9, 1.5, 0); const cm = this.curtain = cur.mesh(new THREE.MeshLambertMaterial({ vertexColors: true, transparent: true, opacity: .75 })); cm.position.set(X.x,0,X.z); cm.rotation.y = X.h; w.add(cm);
    this.items = T.items.map(o => { let m; if (C.key === 'card') { m = new THREE.Group(); const q = new Kit().box('#ffffff', 1.5, 1, .1, 0, 0, 0).box('#2b6fe5', 1.52, .3, .12, 0, .36, 0).box('#f0bf98', .42, .46, .13, -.42, -.12, 0).box('#1d2430', .6, .09, .13, .3, -.05, 0).box('#1d2430', .45, .09, .13, .23, -.25, 0).box('#e5372b', .3, .5, .06, 0, .72, 0); m.add(outlined(q, GLOW, 1.3)); const h = new THREE.Mesh(new THREE.RingGeometry(1.1,1.5,30).rotateX(-Math.PI/2), new THREE.MeshBasicMaterial({ color: '#28e0ff', transparent: true, opacity: .85, depthWrite: false })); h.position.y = -1.45; m.add(h); }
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
    const g = new THREE.Group(), m = buildRider(c.char, c.col); g.add(m); const sh = new THREE.Mesh(this.shadowG, this.shadowM); sh.position.y = .05; sh.scale.setScalar(3.3); g.add(sh); const ring = new THREE.Mesh(new THREE.RingGeometry(me ? 1.22 : 1.15, me ? 1.5 : 1.32, 34).rotateX(-Math.PI/2), new THREE.MeshBasicMaterial({ color: me ? '#ffffff' : SLOT[c.col], transparent: true, opacity: .85, depthWrite: false })); ring.position.y = .06; g.add(ring);
    const bub = new THREE.Mesh(new THREE.SphereGeometry(1.75,18,12), new THREE.MeshBasicMaterial({ color: '#ffd93b', transparent: true, opacity: .3, depthWrite: false })); bub.position.y = 1.3; bub.visible = false; g.add(bub);
    if (!me) { const t = new THREE.Sprite(new THREE.SpriteMaterial({ depthTest: false, map: canvasTex(384,88,(x,W,H) => { x.font = `900 44px ${FONT}`; const w = Math.min(W-6, x.measureText(c.name).width+44); x.fillStyle = SLOT[c.col]; x.strokeStyle = '#ffffff'; x.lineWidth = 6; x.beginPath(); x.roundRect((W-w)/2,5,w,H-10,20); x.fill(); x.stroke(); x.fillStyle = c.col === 2 ? '#1d2430' : '#fff'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(c.name, W/2, H/2+3, W-24); }) })); t.scale.set(4.2,.96,1); t.position.y = 3.5; t.renderOrder = 6; g.add(t); }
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
    T.boxes.forEach((o,i) => { const a = S.boxT[o.id] > S.t ? 0 : 1; q.setFromAxisAngle(Y, t*1.4+i); m4.compose(p.set(o.x, 1.2+Math.sin(t*2.4+i)*.16, o.z), q, sc.setScalar(a)); this.boxes.setMatrixAt(i, m4); this.boxesO.setMatrixAt(i, m4); this.halo.setMatrixAt(i, m4.compose(p.set(o.x,.05,o.z), q, sc.setScalar(a*(1+Math.sin(t*4+i)*.08)))); }); for (const m of [this.boxes, this.boxesO, this.halo]) m.instanceMatrix.needsUpdate = true;
    T.crates.forEach((o,i) => { this.crates[i].visible = !(S.crateT[o.id] > S.t); });
    T.robots.forEach((o,i) => { const r = robotPos(T, o, S.t); this.robots[i].position.set(r.x,0,r.z); this.robots[i].rotation.y = o.h+(r.v > 0 ? -1.57 : 1.57); });
    this.drawSecret(dt, t, S, c0);
    const live = new Set(); this.padT.offset.y = -(t*1.6)%1; for (const d of S.drops) { live.add(d.id); let m = this.dyn.get(d.id); if (!m) { m = this.proto[d.t === 'ban' ? 'ban' : 'paper'].clone(); m.position.set(d.x, d.t === 'paper' ? 6 : 1.4, d.z); m.rotation.y = d.x; this.world.add(m); this.dyn.set(d.id, m); } m.position.y = Math.max(0, m.position.y-dt*12); }
    for (const d of S.shots) if (d.x !== undefined) { live.add(d.id); let m = this.dyn.get(d.id); if (!m) { m = this.proto.shot.clone(); this.world.add(m); this.dyn.set(d.id, m); } m.position.set(d.x,0,d.z); m.rotation.y = d.h; m.scale.setScalar(1.6); this.trail(d.x,1,d.z,0,0,'#ffffff',.14,.25); }
    for (const [id,m] of this.dyn) if (!live.has(id)) { this.world.remove(m); this.dyn.delete(id); }
    for (let i = 0; i < this.PN; i++) { const a = this.pp[i]; if (a.l <= 0) { if (a.z0 !== 1) { this.pm.setMatrixAt(i, m4.makeScale(0,0,0)); a.z0 = 1; } continue; } a.z0 = 0; a.l -= dt; a.vy -= a.g*dt; a.x += a.vx*dt; a.y += a.vy*dt; a.z += a.vz*dt; if (a.y < .08) { a.y = .08; a.vy *= -.35; }
      this.pm.setMatrixAt(i, m4.compose(p.set(a.x,a.y,a.z), this.cam.quaternion, sc.setScalar(a.s*1.3*Math.max(0,a.l/a.L)))); } this.pm.instanceMatrix.needsUpdate = true;
    // crown over the leader, so everybody sees whom the global skills will hit
    const ld = S.t > 3 ? S.leader() : null, lr = ld && this.riders.get(ld.cid); this.crown.visible = !!lr; if (lr) { this.crown.position.set(ld.x, ld.y+3.05+Math.sin(t*3)*.08+(ld.cid === this.meId ? 0 : 1.15), ld.z); this.crown.rotation.y = t*1.5; }
    for (const c of S.cars) { const on = c.drift && c.y <= 0 && Math.hypot(c.vx,c.vz) > 6, L = this.skid.get(c.cid), P = on ? [-1,1].map(e => [c.x-Math.sin(c.h)*.5+Math.cos(c.h)*.62*e, c.z-Math.cos(c.h)*.5-Math.sin(c.h)*.62*e]) : null;
      if (P && L && Math.hypot(P[0][0]-L[0][0],P[0][1]-L[0][1]) < .45) continue; if (P && L && Math.hypot(P[0][0]-L[0][0],P[0][1]-L[0][1]) < 5) for (const e of [0,1]) { const a = L[e], b = P[e], dx = b[0]-a[0], dz = b[1]-a[1], l = Math.hypot(dx,dz)||1, nx = -dz/l*.13, nz = dx/l*.13, A = this.sk.geometry.attributes.position; A.array.set([a[0]-nx,.03,a[1]-nz, a[0]+nx,.03,a[1]+nz, b[0]-nx,.03,b[1]-nz, b[0]-nx,.03,b[1]-nz, a[0]+nx,.03,a[1]+nz, b[0]+nx,.03,b[1]+nz], (this.skI = (this.skI+1)%this.skN)*18); A.needsUpdate = true; } if (P) this.skid.set(c.cid, P); else this.skid.delete(c.cid); }
    const c = follow; if (c) { this.sun.position.set(c.x+12, 30, c.z+8); this.sun.target.position.set(c.x, 0, c.z);
      const h = this.camH = this.first ? c.h : this.camH+Math.atan2(Math.sin(c.h-this.camH),Math.cos(c.h-this.camH))*Math.min(1, dt*(c.stun > 0 ? 0 : 5)), sp = Math.hypot(c.vx,c.vz);
      const back = this.top ? 11 : 8, up = this.top ? 25 : 5.3, ah = this.top ? 7 : 6;
      this.cam.position.set(c.x-Math.sin(h)*back, up, c.z-Math.cos(h)*back); this.shake = Math.max(0, this.shake-dt*2.2); if (this.shake) { this.cam.position.x += (Math.random()-.5)*this.shake*.6; this.cam.position.y += (Math.random()-.5)*this.shake*.6; }
      this.cam.lookAt(c.x+Math.sin(h)*ah, this.top ? 0 : 1.1, c.z+Math.cos(h)*ah); const fov = 60+Math.min(16, Math.max(0, sp-14)*1.1); this.cam.fov += (fov-this.cam.fov)*Math.min(1,dt*4); this.cam.updateProjectionMatrix(); this.first = false;
    }
    for (const r of this.riders.values()) if (r.tag) { const d = r.g.position.distanceToSquared(this.cam.position); r.tag.visible = d > 64; r.g.visible = d > 30; }
    this.r.render(this.scene, this.cam);
  }
}
