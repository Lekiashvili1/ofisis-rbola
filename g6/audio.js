// All sounds are synthesised, so there are no audio files.
let ac, out, roll, rollG, music, on = true;
export const sound = {
  get on() { return on; },
  set(v) { on = v; if (out) out.gain.value = v ? .5 : 0; },
  pause(p) { if (ac) p ? ac.suspend() : ac.resume(); },
  wake() { if (ac && ac.state !== 'running' && !document.hidden) ac.resume(); },
  start() {
    if (ac) { ac.resume(); return; } const C = window.AudioContext || window.webkitAudioContext; if (!C) return; ac = new C(); out = ac.createGain(); out.gain.value = on ? .5 : 0; out.connect(ac.destination);
    const b = ac.createBuffer(1, ac.sampleRate, ac.sampleRate), d = b.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = (Math.random()*2-1)*(i%2200 < 260 ? 1 : .35); noise = b;
    roll = ac.createBufferSource(); roll.buffer = b; roll.loop = true; const f = ac.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = 420; f.Q.value = .8; rollG = ac.createGain(); rollG.gain.value = 0; roll.connect(f).connect(rollG).connect(out); roll.start();
  },
  speed(v) { if (!ac) return; rollG.gain.setTargetAtTime(Math.min(.3, v/70), ac.currentTime, .1); roll.playbackRate.setTargetAtTime(.4+v/20, ac.currentTime, .1); },
  tone(f, d = .12, type = 'square', v = .16, to, at = 0) { if (!ac) return; const t = ac.currentTime+at, o = ac.createOscillator(), g = ac.createGain(); o.type = type; o.frequency.setValueAtTime(f, t); if (to) o.frequency.exponentialRampToValueAtTime(to, t+d); g.gain.setValueAtTime(v, t); g.gain.exponentialRampToValueAtTime(.001, t+d); o.connect(g).connect(out); o.start(t); o.stop(t+d+.02); },
  hiss(d = .3, f = 1200, v = .3, q = .7) { if (!ac) return; const t = ac.currentTime, s = ac.createBufferSource(), b = ac.createBiquadFilter(), g = ac.createGain(); s.buffer = noise; b.type = 'bandpass'; b.frequency.value = f; b.Q.value = q; g.gain.setValueAtTime(v, t); g.gain.exponentialRampToValueAtTime(.001, t+d); s.connect(b).connect(g).connect(out); s.start(t, Math.random()*.4); s.stop(t+d); },
  play(n) { const T = this.tone.bind(this), H = this.hiss.bind(this); ({
    beep: () => T(440,.16), go: () => T(880,.5), box: () => { T(660,.07); T(880,.09,'square',.13,0,.07); }, got: () => { T(784,.07); T(1047,.12,'square',.14,0,.07); },
    jump: () => T(260,.16,'sine',.3,620), land: () => { H(.08,260,.6); }, trick: () => { T(700,.08,'triangle',.25); T(1050,.14,'triangle',.25,0,.07); }, tier1: () => T(620,.1,'triangle',.25), tier2: () => T(830,.12,'triangle',.28), tier3: () => { T(1110,.1,'triangle',.3); T(1400,.16,'triangle',.25,0,.08); }, door: () => { T(150,.3,'sawtooth',.12,320); H(.3,600,.3); },
    boost: () => { T(200,.45,'sawtooth',.14,900); H(.4,1800,.25); }, ext: () => H(1.6,2600,.4), shield: () => T(520,.3,'sine',.25,1040), shot: () => { H(.06,3000,.5); T(1200,.08,'square',.1,500); }, drop: () => T(500,.2,'sine',.2,160),
    hit: () => { T(320,.5,'sawtooth',.2,70); H(.25,700,.5); }, saved: () => { T(1200,.12,'sine',.25); T(1600,.2,'sine',.2,0,.08); }, bump: () => { H(.12,300,.8); T(120,.1,'sine',.3,60); }, crate: () => H(.25,500,.8), splash: () => H(.3,900,.4), cable: () => { T(90,.08,'square',.2); T(80,.08,'square',.2,0,.1); }, paper: () => H(.25,3500,.35),
    skill: () => { T(300,.1,'square',.15,600); T(600,.18,'square',.15,1200,.1); }, glob: () => { for (let i = 0; i < 3; i++) { T(988,.13,'square',.16,0,i*.26); T(740,.13,'square',.16,0,i*.26+.13); } }, gready: () => { [523,659,784,1047].forEach((f,i) => T(f,.1,'triangle',.25,0,i*.08)); }, no: () => T(180,.16,'square',.12),
    fin: () => { [523,523,523,698,880,784,1047].forEach((f,i) => T(f,.18,'square',.15,0,i*.12)); } }[n]||(()=>{}))(); },
  music(play) {                                // small shuffle loop during the race
    clearInterval(music); if (!play || !ac) return; let i = 0, next = ac.currentTime+.1; const bass = [131,0,131,156,175,0,196,156, 117,0,117,147,156,0,175,147], lead = [523,0,622,0,698,622,0,523, 466,0,587,0,622,587,0,466];
    music = setInterval(() => { if (ac.currentTime-next > 1) next = ac.currentTime+.05; while (next < ac.currentTime+.25) { const at = Math.max(0, next-ac.currentTime), k = i%16; if (bass[k]) this.tone(bass[k],.15,'triangle',.2,0,at); if (lead[k] && (i%64) >= 32) this.tone(lead[k],.09,'square',.035,0,at); if (k%4 === 2) this.tone(5200,.03,'square',.018,0,at); next += .135; i++; } }, 80); },
};
let noise;
