// Sonidos sintetizados con Web Audio (sin archivos). En iPhone el audio se
// habilita recién con el primer toque en la pantalla, por eso "desbloquear".
let ctx = null;
let master = null;

function crear() {
  if (ctx) return ctx;
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return null;
  ctx = new AC();
  master = ctx.createGain();
  master.gain.value = 0.55;
  // un poco de "sala" con un delay suave
  const delay = ctx.createDelay(); delay.delayTime.value = 0.13;
  const fb = ctx.createGain(); fb.gain.value = 0.22;
  const wet = ctx.createGain(); wet.gain.value = 0.25;
  master.connect(ctx.destination);
  master.connect(delay); delay.connect(fb); fb.connect(delay); delay.connect(wet); wet.connect(ctx.destination);
  return ctx;
}

export function desbloquear() {
  const c = crear();
  if (!c) return;
  if (c.state === 'suspended') c.resume();
  const b = c.createBuffer(1, 1, 22050);
  const s = c.createBufferSource(); s.buffer = b; s.connect(c.destination); s.start(0);
}
['pointerdown', 'touchend', 'keydown'].forEach((ev) =>
  window.addEventListener(ev, desbloquear, { once: false, passive: true }));

// campana: fundamental + parciales inarmónicos que se apagan solos
function campana(t, frec, vol = 0.5, largo = 1.6) {
  const parciales = [[1, 1], [2.01, 0.45], [3.02, 0.22], [4.17, 0.12], [5.43, 0.06]];
  parciales.forEach(([r, a]) => {
    const o = ctx.createOscillator(); const g = ctx.createGain();
    o.type = 'sine'; o.frequency.value = frec * r;
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol * a, t + 0.008);
    g.gain.exponentialRampToValueAtTime(0.0001, t + largo / (r * 0.8));
    o.connect(g); g.connect(master); o.start(t); o.stop(t + largo + 0.1);
  });
}

// golpe del sello: un "tum" grave y corto con un poco de papel
function golpe(t) {
  const o = ctx.createOscillator(); const g = ctx.createGain();
  o.type = 'sine';
  o.frequency.setValueAtTime(170, t); o.frequency.exponentialRampToValueAtTime(55, t + 0.18);
  g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.9, t + 0.005); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.22);
  o.connect(g); g.connect(master); o.start(t); o.stop(t + 0.25);
  const n = ctx.createBuffer(1, Math.floor(ctx.sampleRate * 0.06), ctx.sampleRate);
  const d = n.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / d.length, 3);
  const s = ctx.createBufferSource(); s.buffer = n;
  const f = ctx.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = 2200; f.Q.value = 0.8;
  const gn = ctx.createGain(); gn.gain.value = 0.35;
  s.connect(f); f.connect(gn); gn.connect(master); s.start(t);
}

function listo() {
  const c = crear();
  if (!c || c.state !== 'running') return false;
  return true;
}

// loto sumado: el sello golpea y suenan dos campanitas (Do6 → Sol6)
export function sonarLoto() {
  if (!listo()) return;
  const t = ctx.currentTime + 0.05;
  golpe(t);
  campana(t + 0.09, 1046.5, 0.32, 1.5);
  campana(t + 0.22, 1568, 0.26, 1.8);
}

// tarjeta completa: arpegio ascendente
export function sonarCompleta() {
  if (!listo()) return;
  const t = ctx.currentTime + 0.05;
  golpe(t);
  [1046.5, 1318.5, 1568, 2093].forEach((f, i) => campana(t + 0.1 + i * 0.11, f, 0.28, 2));
}

// premio canjeado: dos notas cálidas que bajan
export function sonarCanje() {
  if (!listo()) return;
  const t = ctx.currentTime + 0.05;
  campana(t, 1568, 0.26, 1.6);
  campana(t + 0.16, 1046.5, 0.3, 2.2);
  campana(t + 0.16, 784, 0.18, 2.2);
}
