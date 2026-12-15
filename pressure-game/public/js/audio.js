// Synthesized sound: ambience, engine, alarms, sonar, creatures
export const A = { ctx: null, on: false };
let master, amb, eng, engF, hiss, hissG, alarmG, comp;
function noiseBuf(ctx, sec = 2) { const b = ctx.createBuffer(1, ctx.sampleRate * sec, ctx.sampleRate); const d = b.getChannelData(0); let l = 0; for (let i = 0; i < d.length; i++) { const w = Math.random() * 2 - 1; l = (l + .02 * w) / 1.02; d[i] = l * 3.5; } return b; }
function whiteBuf(ctx, sec = 1) { const b = ctx.createBuffer(1, ctx.sampleRate * sec, ctx.sampleRate); const d = b.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; return b; }
export function initAudio() {
  if (A.ctx) { if (A.ctx.state === 'suspended') A.ctx.resume(); return; }
  try {
    const ctx = new (window.AudioContext || window.webkitAudioContext)(); A.ctx = ctx;
    comp = ctx.createDynamicsCompressor(); comp.connect(ctx.destination);
    master = ctx.createGain(); master.gain.value = .8 * (A.vol ?? 1); master.connect(comp);
    // deep ambience: brown noise lowpassed + low drone
    const n = ctx.createBufferSource(); n.buffer = noiseBuf(ctx, 4); n.loop = true; const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 260; amb = ctx.createGain(); amb.gain.value = .35; n.connect(lp).connect(amb).connect(master); n.start();
    const o1 = ctx.createOscillator(); o1.frequency.value = 43; const o2 = ctx.createOscillator(); o2.frequency.value = 43.6; const dg = ctx.createGain(); dg.gain.value = .05; o1.connect(dg); o2.connect(dg); dg.connect(master); o1.start(); o2.start();
    // engine hum
    eng = ctx.createGain(); eng.gain.value = 0; engF = ctx.createBiquadFilter(); engF.type = 'lowpass'; engF.frequency.value = 300;
    const e1 = ctx.createOscillator(); e1.type = 'sawtooth'; e1.frequency.value = 55; const e2 = ctx.createOscillator(); e2.type = 'square'; e2.frequency.value = 82.5;
    const eg2 = ctx.createGain(); eg2.gain.value = .3; e1.connect(engF); e2.connect(eg2).connect(engF); engF.connect(eng).connect(master); e1.start(); e2.start(); A.e1 = e1; A.e2 = e2;
    // leak hiss
    const h = ctx.createBufferSource(); h.buffer = whiteBuf(ctx, 2); h.loop = true; const bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 2400; bp.Q.value = .6; hissG = ctx.createGain(); hissG.gain.value = 0; h.connect(bp).connect(hissG).connect(master); h.start();
    alarmG = ctx.createGain(); alarmG.gain.value = 0; const ao = ctx.createOscillator(); ao.type = 'square'; ao.frequency.value = 660; const af = ctx.createBiquadFilter(); af.type = 'lowpass'; af.frequency.value = 1400; ao.connect(af).connect(alarmG).connect(master); ao.start(); A.ao = ao;
    A.on = true;
  } catch (e) { A.ctx = null; }
}
export function setVolume(v) { A.vol = v; if (master) master.gain.value = .8 * v; }
const t0 = () => A.ctx.currentTime;
function tone(f, dur, { type = 'sine', vol = .3, f2 = null, delay = 0, attack = .01 } = {}) {
  if (!A.on) return; const ctx = A.ctx, t = t0() + delay; const o = ctx.createOscillator(); o.type = type; o.frequency.setValueAtTime(f, t); if (f2) o.frequency.exponentialRampToValueAtTime(f2, t + dur);
  const g = ctx.createGain(); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + attack); g.gain.exponentialRampToValueAtTime(.0008, t + dur); o.connect(g).connect(master); o.start(t); o.stop(t + dur + .05);
}
function burst(dur, { freq = 800, q = 1, vol = .4, type = 'lowpass', delay = 0, f2 = null } = {}) {
  if (!A.on) return; const ctx = A.ctx, t = t0() + delay; const s = ctx.createBufferSource(); s.buffer = whiteBuf(ctx, Math.max(.1, dur)); const f = ctx.createBiquadFilter(); f.type = type; f.frequency.setValueAtTime(freq, t); if (f2) f.frequency.exponentialRampToValueAtTime(f2, t + dur); f.Q.value = q;
  const g = ctx.createGain(); g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(.001, t + dur); s.connect(f).connect(g).connect(master); s.start(t); s.stop(t + dur + .05);
}
export const SFX = {
  ping() { tone(1180, 2.2, { vol: .25 }); tone(1180, 1.6, { vol: .08, delay: .45 }); tone(1180, 1.2, { vol: .03, delay: .9 }); },
  step() { burst(.06, { freq: 300 + Math.random() * 200, vol: .12, type: 'bandpass', q: 3 }); tone(120 + Math.random() * 30, .07, { vol: .06, type: 'triangle' }); },
  hit() { burst(1.2, { freq: 180, vol: 1.1, f2: 40 }); tone(70, .9, { type: 'sawtooth', vol: .3, f2: 30 }); burst(.4, { freq: 2500, vol: .25, type: 'highpass', delay: .05 }); },
  creak() { tone(90, 1.8, { type: 'sawtooth', vol: .12, f2: 60, attack: .4 }); tone(140, 1.4, { type: 'triangle', vol: .08, f2: 95, attack: .5, delay: .3 }); },
  roar(big) { const b = big ? .5 : 1; tone(110 * b, 1.6, { type: 'sawtooth', vol: .2, f2: 55 * b, attack: .2 }); burst(1.4, { freq: 500 * b, vol: .3, f2: 120, attack: .2 }); },
  fire() { tone(900, .35, { type: 'square', vol: .08, f2: 160 }); burst(.25, { freq: 3000, vol: .2, type: 'highpass' }); tone(220, .3, { vol: .15, f2: 60 }); },
  zap() { burst(.3, { freq: 1800, vol: .3, type: 'bandpass', q: 2 }); tone(500, .25, { type: 'sawtooth', vol: .07, f2: 1200 }); },
  kill() { tone(330, .5, { type: 'triangle', vol: .15 }); tone(495, .5, { type: 'triangle', vol: .12, delay: .1 }); tone(660, .7, { type: 'triangle', vol: .12, delay: .2 }); },
  loot() { [784, 988, 1175, 1568].forEach((f, i) => tone(f, .5, { vol: .1, delay: i * .07, type: 'triangle' })); },
  beam() { tone(220, 1.3, { type: 'sine', vol: .1, f2: 880, attack: .3 }); },
  cash() { [1047, 1319, 1568, 2093].forEach((f, i) => tone(f, .35, { vol: .1, delay: i * .06, type: 'square' })); burst(.15, { freq: 6000, vol: .12, type: 'highpass', delay: .25 }); },
  buy() { tone(440, .25, { type: 'square', vol: .08 }); tone(880, .4, { type: 'square', vol: .08, delay: .12 }); },
  deny() { tone(180, .3, { type: 'square', vol: .1 }); },
  fix() { tone(660, .2, { type: 'triangle', vol: .1 }); tone(990, .3, { type: 'triangle', vol: .1, delay: .08 }); },
  weld() { burst(.08, { freq: 4000 + Math.random() * 2000, vol: .07, type: 'highpass' }); },
  dock() { burst(.8, { freq: 300, vol: .5, f2: 80 }); tone(196, .6, { vol: .15, type: 'triangle' }); tone(294, .8, { vol: .12, type: 'triangle', delay: .2 }); },
  ui() { tone(1400, .06, { vol: .06, type: 'square' }); },
  obj() { [523, 659, 784].forEach((f, i) => tone(f, .6, { vol: .1, delay: i * .1, type: 'triangle' })); },
  lost() { tone(220, 3, { type: 'sawtooth', vol: .2, f2: 40 }); burst(3, { freq: 400, vol: .6, f2: 50 }); },
  win() { [523, 659, 784, 1047, 784, 1047, 1319].forEach((f, i) => tone(f, .8, { vol: .12, delay: i * .14, type: 'triangle' })); },
  grab() { burst(.15, { freq: 900, vol: .4, type: 'bandpass', q: 4 }); tone(160, .3, { type: 'square', vol: .1, f2: 90 }); tone(880, .25, { vol: .1, delay: .12, type: 'triangle' }); },
  clack() { burst(.1, { freq: 1200, vol: .35, type: 'bandpass', q: 5 }); tone(200, .15, { type: 'square', vol: .06, f2: 120 }); },
  disc() { [392, 523, 659, 784, 1047].forEach((f, i) => tone(f, 1.2, { vol: .09, delay: i * .12, type: 'sine' })); tone(98, 2.5, { vol: .15, type: 'triangle', attack: .4 }); },
  seat() { burst(.12, { freq: 500, vol: .15, type: 'bandpass', q: 2 }); },
};
export function audioUpdate(dt, { throttle = 0, leaks = 0, alarm = false, depth = 0, inside = true }) {
  if (!A.on) return; const t = t0();
  eng.gain.setTargetAtTime(.04 + Math.abs(throttle) * .12, t, .3);
  A.e1.frequency.setTargetAtTime(48 + Math.abs(throttle) * 30, t, .4); A.e2.frequency.setTargetAtTime(72 + Math.abs(throttle) * 45, t, .4);
  engF.frequency.setTargetAtTime(220 + Math.abs(throttle) * 500, t, .3);
  hissG.gain.setTargetAtTime(Math.min(.25, leaks * .07), t, .2);
  alarmG.gain.setTargetAtTime(alarm ? (Math.floor(t * 2.2) % 2 ? .035 : 0) : 0, t, .02);
  A.ao.frequency.setTargetAtTime(Math.floor(t * 2.2) % 2 ? 660 : 520, t, .01);
  amb.gain.setTargetAtTime(.25 + Math.min(.35, depth / 600), t, 1);
}
