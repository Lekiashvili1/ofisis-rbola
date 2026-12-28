// Track geometry: a closed smooth centre line with walls on both sides.
export const HW = 8.6;            // half width of the road
const LS = HW/5.6;                // side offsets below were drawn for a 5.6 road
export const STEP = 1.5;          // distance between samples

export const TRACKS = [
  { id: 'open', name: 'ღია სივრცე', start: .07, theme: 'open', len: 900,
    pts: [[-78,-20],[-60,-46],[-20,-46],[20,-40],[58,-48],[82,-26],[74,6],[40,8],[14,-8],[-12,4],[2,30],[36,36],[62,44],[52,68],[10,70],[-34,66],[-46,40],[-40,12],[-66,8]],
    boxes: [.09,.33,.56,.8], pads: [[.045,-2.4],[.47,2],[.72,-2]],
    coffee: [[.14,-2.5],[.15,2.6],[.27,2.4],[.41,-2],[.63,2.6],[.64,-1.6],[.9,0]],
    cable: [.205,.38,.67],
    crates: [[.18,2.6],[.18,-1],[.36,-3],[.52,2.8],[.52,1.2],[.76,-2.8],[.76,-.8],[.94,3]],
    robots: [[.29,4],[.7,3.4],[.86,4]], cut: [.483,.692], key: 'card', items: [[.13,-4.4],[.36,4.4]] },
  { id: 'kitchen', name: 'სამზარეულო', start: .02, theme: 'kitchen', len: 930,
    pts: [[-60,-50],[-10,-54],[40,-52],[74,-40],[72,-14],[40,-14],[4,-22],[-18,-6],[4,12],[44,10],[76,20],[72,48],[36,52],[14,34],[-14,36],[-26,60],[-58,62],[-76,38],[-56,16],[-60,-10],[-80,-30]],
    boxes: [.08,.3,.52,.77], pads: [[.12,-2],[.42,0],[.9,1.5]],
    coffee: [[.16,2.5],[.24,-2.4],[.25,2],[.35,0],[.48,2.7],[.6,-2.6],[.73,1.8],[.88,-2]],
    cable: [.19,.455,.8],
    crates: [[.05,3],[.05,-3],[.2,-2.8],[.38,3],[.38,.9],[.56,-3],[.71,-2],[.94,2.8]],
    robots: [[.27,3.6],[.55,4],[.83,3.6]], cut: [.675,.87], key: 'turbo', items: [] },
  { id: 'server', name: 'სერვერული', start: .02, theme: 'server', len: 940,
    pts: [[-80,-40],[-50,-58],[-16,-46],[0,-20],[20,-46],[54,-58],[82,-40],[78,-8],[50,0],[42,22],[72,34],[72,60],[40,68],[14,54],[-10,34],[-34,52],[-64,64],[-84,44],[-68,20],[-38,14],[-44,-12],[-74,-14]],
    boxes: [.1,.34,.57,.76], pads: [[.045,0],[.3,1.5],[.64,-1.5],[.9,0]],
    coffee: [[.24,2.6],[.25,-2],[.5,-2.4],[.74,2.2]],
    cable: [.15,.29,.45,.61,.7,.88],
    crates: [[.07,-3],[.21,2.6],[.21,.6],[.4,-2.8],[.4,-.8],[.6,3],[.72,-3],[.95,2.6]],
    robots: [[.18,4],[.43,3.4],[.67,4],[.84,3.6]], cut: [.796,.955], key: 'code', items: [[.2,-4.2],[.48,4.2],[.66,-4.2]] },
];

function catmull(p0, p1, p2, p3, t) {          // centripetal-ish, uniform is fine here
  const f = (a, b, c, d) => .5 * (2*b + (c-a)*t + (2*a-5*b+4*c-d)*t*t + (3*b-a-3*c+d)*t*t*t);
  return [f(p0[0],p1[0],p2[0],p3[0]), f(p0[1],p1[1],p2[1],p3[1])];
}

export function buildTrack(i) {
  const def = TRACKS[i], P = def.pts, n = P.length;
  let raw = [];
  for (let k = 0; k < n; k++) for (let j = 0; j < 40; j++)
    raw.push(catmull(P[(k+n-1)%n], P[k], P[(k+1)%n], P[(k+2)%n], j/40));
  // relax sharp corners so the inner wall never folds over itself
  const turn = r => { let m = 0; const L = r.length;
    for (let a = 0; a < L; a += 2) { const p = r[(a+L-6)%L], q = r[a], s = r[(a+6)%L];
      const u = [q[0]-p[0],q[1]-p[1]], v = [s[0]-q[0],s[1]-q[1]], lu = Math.hypot(...u), lv = Math.hypot(...v);
      m = Math.max(m, Math.abs(Math.asin((u[0]*v[1]-u[1]*v[0])/(lu*lv)))/((lu+lv)/2)); }
    return m; };
  for (let r = 0; r < 4000 && (r < 200 || r % 40 || turn(raw) > 1/7.6); r++) raw = raw.map((p, a) => {
    const q = raw[(a+raw.length-1)%raw.length], s = raw[(a+1)%raw.length];
    return [p[0]*.5+(q[0]+s[0])*.25, p[1]*.5+(q[1]+s[1])*.25];
  });
  let L0 = 0; raw.forEach((p, a) => { const q = raw[(a+1)%raw.length]; L0 += Math.hypot(q[0]-p[0], q[1]-p[1]); });
  const sc = def.len/L0; raw = raw.map(p => [p[0]*sc, p[1]*sc]);
  const sh = Math.floor((def.start||0)*raw.length); raw = raw.slice(sh).concat(raw.slice(0, sh));
  const cum = [0];
  for (let a = 0; a < raw.length; a++) {
    const b = raw[(a+1)%raw.length]; cum.push(cum[a] + Math.hypot(b[0]-raw[a][0], b[1]-raw[a][1]));
  }
  const len0 = cum[raw.length], N = Math.round(len0/STEP), S = [];
  let a = 0;
  for (let k = 0; k < N; k++) {
    const d = k*len0/N; while (cum[a+1] < d) a++;
    const t = (d-cum[a])/(cum[a+1]-cum[a]), p = raw[a], q = raw[(a+1)%raw.length];
    S.push({ x: p[0]+(q[0]-p[0])*t, z: p[1]+(q[1]-p[1])*t });
  }
  for (let k = 0; k < N; k++) {
    const p = S[(k+N-1)%N], q = S[(k+1)%N], l = Math.hypot(q.x-p.x, q.z-p.z);
    S[k].tx = (q.x-p.x)/l; S[k].tz = (q.z-p.z)/l;
    S[k].nx = -S[k].tz; S[k].nz = S[k].tx;      // +n is the right-hand side when looking along t
    S[k].h = Math.atan2(S[k].tx, S[k].tz);
  }
  for (let k = 0; k < N; k++) {
    let d = S[(k+3)%N].h - S[(k+N-3)%N].h; d = Math.atan2(Math.sin(d), Math.cos(d));
    S[k].k = d / (6*len0/N);
  }
  const T = { i, def, S, N, len: len0, ds: len0/N, hw: HW };
  const at = (f, lat0) => { const lat = lat0*LS, s = S[Math.floor(f*N)%N]; return { x: s.x+s.nx*lat, z: s.z+s.nz*lat, idx: Math.floor(f*N)%N, lat, h: s.h }; };
  T.at = at;
  let id = 0;
  T.boxes = def.boxes.flatMap(f => [-4.5,-2.7,-.9,.9,2.7,4.5].map(l => ({ id: id++, ...at(f,l) })));
  id = 0;
  T.crates = def.crates.map(([f,l]) => ({ id: id++, ...at(f,l) }));
  T.coffee = def.coffee.map(([f,l]) => at(f,l));
  T.pads = def.pads.map(([f,l]) => at(f,l));
  T.cables = def.cable.map(f => at(f,0));
  T.robots = def.robots.map(([f,amp],k) => ({ ...at(f,0), amp: amp*LS, w: .7+.2*k, ph: k*2 }));
  T.items = def.items.map(([f,l], k) => ({ id: k, ...at(f,l) }));
  T.cut = buildCut(T, def);
  return T;
}

// The secret way: a narrow corridor between two points of the road, closed by a door.
export const CW = 3.3;
function buildCut(T, def) {
  const a = Math.floor(def.cut[0]*T.N), b = Math.floor(def.cut[1]*T.N), p = T.S[a], q = T.S[b];
  const sa = Math.sign((q.x-p.x)*p.nx+(q.z-p.z)*p.nz), sb = Math.sign((p.x-q.x)*q.nx+(p.z-q.z)*q.nz), o = T.hw-CW-1;
  const A = [p.x+p.nx*sa*o, p.z+p.nz*sa*o], B = [q.x+q.nx*sb*o, q.z+q.nz*sb*o], L = Math.hypot(B[0]-A[0], B[1]-A[1])*.42;
  const C = [A[0]+p.tx*L, A[1]+p.tz*L], D = [B[0]-q.tx*L, B[1]-q.tz*L], raw = [];
  for (let k = 0; k <= 400; k++) { const t = k/400, u = 1-t; raw.push([0,1].map(i => u*u*u*A[i]+3*u*u*t*C[i]+3*u*t*t*D[i]+t*t*t*B[i])); }
  const cum = [0]; for (let k = 1; k <= 400; k++) cum.push(cum[k-1]+Math.hypot(raw[k][0]-raw[k-1][0], raw[k][1]-raw[k-1][1]));
  const len = cum[400], N = Math.round(len/1.2), S = []; let j = 0;
  for (let k = 0; k <= N; k++) { const d = k*len/N; while (j < 399 && cum[j+1] < d) j++; const t = (d-cum[j])/(cum[j+1]-cum[j]); S.push({ x: raw[j][0]+(raw[j+1][0]-raw[j][0])*t, z: raw[j][1]+(raw[j+1][1]-raw[j][1])*t }); }
  S.forEach((s, k) => { const m = S[Math.max(0,k-1)], n = S[Math.min(N,k+1)], l = Math.hypot(n.x-m.x, n.z-m.z); s.tx = (n.x-m.x)/l; s.tz = (n.z-m.z)/l; s.nx = -s.tz; s.nz = s.tx; s.h = Math.atan2(s.tx, s.tz); s.d = Math.min(...T.S.map(r => Math.hypot(r.x-s.x, r.z-s.z))); });
  let k0 = 0, k1 = N; while (k0 < N && S[k0].d < T.hw) k0++; while (k1 > 0 && S[k1].d < T.hw) k1--;
  return { a, b, S, N, len, ds: len/N, hw: CW, side: sa, sideB: sb, k0, k1, key: def.key, save: (b-a)*T.ds-len };
}
// Nearest point of the secret way. All samples are checked: there are fewer than a hundred.
export function locateCut(C, x, z) {
  let best = 1e9, bi = 0; C.S.forEach((s, k) => { const d = (s.x-x)**2+(s.z-z)**2; if (d < best) { best = d; bi = k; } });
  const s = C.S[bi]; return { k: bi, lat: (x-s.x)*s.nx+(z-s.z)*s.nz };
}

// Nearest centre-line sample close to a previous index; returns index and signed side offset.
export function locate(T, x, z, idx, win = 14) {
  let best = 1e9, bi = idx;
  for (let d = -win; d <= win; d++) {
    const k = (idx+d+T.N*2)%T.N, s = T.S[k], q = (s.x-x)**2+(s.z-z)**2;
    if (q < best) { best = q; bi = k; }
  }
  const s = T.S[bi];
  return { idx: bi, lat: (x-s.x)*s.nx+(z-s.z)*s.nz, along: (x-s.x)*s.tx+(z-s.z)*s.tz };
}
export function robotPos(T, r, t) {
  const s = T.S[r.idx], l = Math.sin(t*r.w+r.ph)*r.amp;
  return { x: s.x+s.nx*l, z: s.z+s.nz*l, v: Math.cos(t*r.w+r.ph) };
}
