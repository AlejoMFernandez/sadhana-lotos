import { rpc, NEGOCIO, msg } from './api.js';
import { sonarLoto, sonarCompleta, sonarCanje } from './sonido.js?v=2';

const $ = (s) => document.querySelector(s);
const CLAVE = 'sadhana-caja-pin';
let pin = null;
let actual = null;       // cliente en pantalla
let flujo = null;        // MediaStream
let leyendo = false;
let ultimoLeido = '';
let ultimoT = 0;

function leerPin() {
  try { return localStorage.getItem(CLAVE) || sessionStorage.getItem(CLAVE); } catch (e) { return null; }
}
function guardarPin(p, recordar) {
  try {
    if (recordar) localStorage.setItem(CLAVE, p); else sessionStorage.setItem(CLAVE, p);
  } catch (e) {}
}
function borrarPin() { try { localStorage.removeItem(CLAVE); sessionStorage.removeItem(CLAVE); } catch (e) {} }

function vista(id) {
  $('#v-pin').hidden = id !== 'pin';
  $('#v-panel').hidden = id !== 'panel';
}

function toast(texto) {
  document.querySelector('.toast')?.remove();
  const t = document.createElement('div');
  t.className = 'toast'; t.textContent = texto; t.setAttribute('role', 'status');
  document.body.appendChild(t);
  setTimeout(() => t.remove(), 3000);
}

async function resumen() {
  const r = await rpc('sellos_caja_resumen', { p_negocio: NEGOCIO, p_pin: pin });
  if (r.error) throw new Error(r.error);
  $('#r-lotos').textContent = r.lotosHoy;
  $('#r-extra').textContent = `${r.canjesHoy} ${r.canjesHoy === 1 ? 'canje' : 'canjes'} · ${r.altasHoy} ${r.altasHoy === 1 ? 'alta' : 'altas'}`;
  $('#r-prueba').hidden = !r.prueba;
  return r;
}

// --- PIN ---
$('#f-pin').addEventListener('submit', async (e) => {
  e.preventDefault();
  const p = $('#i-pin').value.trim();
  $('#e-pin').textContent = '';
  if (!p) { $('#e-pin').textContent = 'Ingresá el PIN.'; return; }
  const b = $('#b-pin'); b.disabled = true;
  pin = p;
  try {
    await resumen();
    guardarPin(p, $('#i-recordar').checked);
    vista('panel');
    iniciarCamara();
    revisarURL();
  } catch (er) {
    pin = null;
    $('#e-pin').textContent = msg(er);
  } finally { b.disabled = false; }
});

// --- Cliente ---
function pintarCliente(d, nuevo = false) {
  actual = d;
  const total = d.total || 10;
  $('#cliente').hidden = false;
  $('#c-nombre').textContent = d.nombre;
  $('#c-dato').textContent = `${d.celular} · ${d.codigo} · ${d.avisos ? 'avisos activados' : 'sin avisos'}`;
  $('#b-avisar').hidden = !d.avisos;
  $('#c-lotos').textContent = d.lotos;
  $('#c-total').textContent = total;
  const barra = $('#c-barra'); barra.innerHTML = '';
  const regalo = d.completadas === 0 ? 2 : 0;
  for (let i = 0; i < total; i++) {
    const s = document.createElement('span');
    if (i < regalo && i < d.lotos) s.className = 'r'; else if (i < d.lotos) s.className = 'o';
    if (nuevo && i === d.lotos - 1) s.classList.add('n');
    barra.appendChild(s);
  }
  const lleno = d.lotos >= total;
  $('#b-sumar').disabled = lleno || (d.lotoHoy && !d.prueba);
  $('#b-sumar').textContent = lleno ? 'Tiene el máximo (10): que canjee' : (d.lotoHoy && !d.prueba) ? 'Ya sumó su loto de hoy' : '+ Sumar un loto';
  // canje pedido desde el celu del cliente
  $('#c-pedido').hidden = !d.canje;
  if (d.canje) $('#c-pedido-nom').textContent = `${d.canje.nombre} · ${d.canje.costo} lotos`;
  // premios que le alcanzan
  const lista = (d.premios || premiosCache).filter((p) => p.activo !== false);
  if (d.premios) premiosCache = d.premios;
  const alcanza = lista.filter((p) => d.lotos >= p.costo);
  $('#c-canjes').hidden = d.canje || !alcanza.length;
  $('#c-premios').innerHTML = alcanza.map((p) => `<button type="button" data-premio="${p.id}">${p.nombre}<b>${p.costo} lotos</b></button>`).join('');
}
let premiosCache = [];
function aviso(t, mal = false) { const a = $('#c-aviso'); a.textContent = t; a.classList.toggle('mal', mal); }

const esGift = (d) => /(^\s*G-|[?&#]g=)/i.test(d);
const pesos = (n) => '$' + Number(n).toLocaleString('es-AR');
const ESTADOS = { pendiente: 'Reservada, falta cobrarla', activa: 'Activa', usada: 'Ya se usó', vencida: 'Vencida', cancelada: 'Cancelada' };
let giftActual = null;
function pintarGift(g) {
  giftActual = g;
  $('#cliente').hidden = true; $('#gift').hidden = false;
  $('#g-cod').textContent = g.codigo;
  $('#g-item').textContent = g.tipo === 'monto' ? `Monto: ${pesos(g.monto)}` : g.item;
  $('#g-para').textContent = `Para ${g.para} · de ${g.de} · cel ${g.celular}`;
  let e = ESTADOS[g.estado] || g.estado;
  if (g.estado === 'activa') e += ` · vence ${g.vence.split('-').reverse().join('/')}` + (g.tipo === 'monto' ? ` · saldo ${pesos(g.saldo)}` : '');
  const est = $('#g-estado'); est.textContent = e; est.dataset.estado = g.estado;
  $('#g-activar').hidden = g.estado !== 'pendiente';
  $('#g-cancelar').hidden = g.estado !== 'pendiente';
  $('#g-usar').hidden = !(g.estado === 'activa' && g.tipo === 'experiencia');
  $('#g-descontar').hidden = !(g.estado === 'activa' && g.tipo === 'monto');
  $('#g-activar').textContent = g.tipo === 'monto' ? `Cobrada (${pesos(g.monto)}): activar` : 'Cobrada: activar gift card';
}
async function gift(accion, extra = {}) {
  const r = await rpc('sellos_caja_gift', { p_negocio: NEGOCIO, p_pin: pin, p_dato: giftActual.codigo, p_accion: accion, ...extra });
  return r;
}
const G_ERR = { estado: 'No se puede: la gift card no está en ese estado.', saldo: 'El importe supera el saldo.', monto: 'Poné un importe válido.', gift: 'No encontramos esa gift card.' };
async function accionGift(accion, extra, ok) {
  const av = $('#g-aviso'); av.textContent = ''; av.classList.remove('mal');
  try {
    const r = await gift(accion, extra);
    if (r.error && r.error === 'pin') return salir();
    if (r.codigo) pintarGift(r);
    if (r.error) { av.textContent = G_ERR[r.error] || msg(r.error); av.classList.add('mal'); return; }
    av.textContent = ok(r); sonarCanje();
  } catch (e) { av.textContent = msg(e); av.classList.add('mal'); }
}
$('#g-activar').addEventListener('click', () => accionGift('activar', {}, (r) => `Activada. Vale hasta el ${r.vence.split('-').reverse().join('/')}.`));
$('#g-usar').addEventListener('click', () => accionGift('usar', {}, () => 'Canjeada. ¡Que la disfrute!'));
$('#g-cancelar').addEventListener('click', () => { if (confirm('¿Cancelar esta reserva de gift card?')) accionGift('cancelar', {}, () => 'Reserva cancelada.'); });
$('#g-descontar').addEventListener('submit', (e) => {
  e.preventDefault();
  const v = parseInt($('#g-importe').value, 10);
  accionGift('usar', { p_monto: v }, (r) => r.saldo > 0 ? `Descontado ${pesos(v)}. Le quedan ${pesos(r.saldo)}.` : 'Saldo agotado: la gift card quedó usada.');
  $('#g-importe').value = '';
});
$('#g-otro').addEventListener('click', () => {
  $('#gift').hidden = true; giftActual = null;
  $('#visor').classList.remove('ok'); ultimoLeido = ''; reanudarLectura();
  $('#visor').scrollIntoView({ behavior: 'smooth', block: 'center' });
});

async function buscar(dato) {
  aviso('');
  if (esGift(dato)) {
    try {
      const g = await rpc('sellos_caja_gift', { p_negocio: NEGOCIO, p_pin: pin, p_dato: dato, p_accion: 'ver' });
      if (g.error) { if (g.error === 'pin') return salir(); throw new Error(g.error); }
      $('#g-aviso').textContent = '';
      pintarGift(g); pausarLectura(); $('#visor').classList.add('ok');
      try { navigator.vibrate && navigator.vibrate(60); } catch (e) {}
      $('#gift').scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    } catch (e) { toast(G_ERR[e.message] || msg(e)); reanudarLectura(); }
    return;
  }
  $('#gift').hidden = true;
  try {
    const d = await rpc('sellos_caja_buscar', { p_negocio: NEGOCIO, p_pin: pin, p_dato: dato });
    if (d.error) { if (d.error === 'pin') return salir(); throw new Error(d.error); }
    pintarCliente(d);
    pausarLectura();
    $('#visor').classList.add('ok');
    try { navigator.vibrate && navigator.vibrate(60); } catch (e) {}
    $('#cliente').scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  } catch (e) {
    toast(msg(e));
    reanudarLectura();
  }
}

$('#b-sumar').addEventListener('click', async () => {
  if (!actual) return;
  const b = $('#b-sumar'); b.disabled = true;
  try {
    const d = await rpc('sellos_caja_sumar', { p_negocio: NEGOCIO, p_pin: pin, p_codigo: actual.codigo });
    if (d.error) { if (d.lotos !== undefined) pintarCliente(d); aviso(msg(d.error), true); return; }
    pintarCliente(d, true);
    const total = d.total || 10;
    if (d.lotos >= total) sonarCompleta(); else sonarLoto();
    aviso(d.lotos >= total ? `Llegó al máximo (${total}). Ya puede canjear.` : `Loto sumado · tiene ${d.lotos} de ${total}`);
    resumen().catch(() => {});
  } catch (e) { aviso(msg(e), true); b.disabled = false; }
});

async function canjear(premioId, boton) {
  if (!actual) return;
  if (boton) boton.disabled = true;
  try {
    const d = await rpc('sellos_caja_canjear_premio', { p_negocio: NEGOCIO, p_pin: pin, p_codigo: actual.codigo, p_premio: premioId });
    if (d.error) { if (d.lotos !== undefined) pintarCliente(d); aviso(msg(d.error), true); return; }
    pintarCliente(d);
    sonarCanje();
    aviso(`Canjeado: ${d.canjeado}. Le quedan ${d.lotos} lotos.`);
    resumen().catch(() => {});
  } catch (e) { aviso(msg(e), true); }
  finally { if (boton) boton.disabled = false; }
}
$('#b-confirmar').addEventListener('click', (e) => canjear(null, e.currentTarget));
$('#c-premios').addEventListener('click', (e) => {
  const b = e.target.closest('[data-premio]');
  if (b && confirm(`¿Canjear "${b.firstChild.textContent}"?`)) canjear(Number(b.dataset.premio), b);
});

$('#b-avisar').addEventListener('click', async () => {
  if (!actual) return;
  const b = $('#b-avisar'); b.disabled = true;
  try {
    const d = await rpc('sellos_caja_avisar', { p_negocio: NEGOCIO, p_pin: pin, p_codigo: actual.codigo });
    if (d.error) { aviso(d.error === 'sin_avisos' ? 'Este cliente no activó los avisos.' : msg(d.error), true); return; }
    aviso(`Recordatorio enviado: "${d.titulo}"`);
  } catch (e) { aviso(msg(e), true); } finally { b.disabled = false; }
});

$('#b-otro').addEventListener('click', () => {
  actual = null; $('#cliente').hidden = true; $('#visor').classList.remove('ok');
  ultimoLeido = ''; reanudarLectura();
  $('#visor').scrollIntoView({ behavior: 'smooth', block: 'center' });
});

$('#f-buscar').addEventListener('submit', (e) => {
  e.preventDefault();
  const v = $('#i-buscar').value.trim();
  if (v) { buscar(v); $('#i-buscar').blur(); }
});

function salir() {
  borrarPin(); pin = null; detenerCamara();
  $('#i-pin').value = ''; vista('pin');
}
$('#b-salir').addEventListener('click', salir);

// --- Cámara + lectura de QR (jsQR, funciona también en iPhone) ---
async function iniciarCamara() {
  if (flujo) { reanudarLectura(); return; }
  if (!navigator.mediaDevices?.getUserMedia) { $('#visor-txt').textContent = 'Este navegador no deja usar la cámara. Buscá por código o celular.'; return; }
  try {
    flujo = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: 'environment' }, width: { ideal: 1280 }, height: { ideal: 720 } }, audio: false });
    const v = $('#video'); v.srcObject = flujo; await v.play().catch(() => {});
    $('#visor').classList.add('activo');
    $('#visor-txt').textContent = 'Apuntá la cámara al QR del cliente';
    reanudarLectura();
  } catch (e) {
    $('#visor-txt').textContent = 'Necesitamos permiso para la cámara. Tocá "Activar cámara".';
  }
}
function detenerCamara() {
  leyendo = false;
  if (flujo) { flujo.getTracks().forEach((t) => t.stop()); flujo = null; }
  $('#visor').classList.remove('activo', 'ok');
}
function pausarLectura() { leyendo = false; }
function reanudarLectura() { if (flujo && !leyendo) { leyendo = true; requestAnimationFrame(leer); } }

const lienzo = document.getElementById('lienzo');
const ctx = lienzo.getContext('2d', { willReadFrequently: true });
let ultimoFrame = 0;
function leer(t) {
  if (!leyendo) return;
  const v = $('#video');
  if (t - ultimoFrame > 140 && v.readyState >= 2 && window.jsQR) {
    ultimoFrame = t;
    const w = 480, h = Math.round((v.videoHeight / v.videoWidth) * 480) || 360;
    lienzo.width = w; lienzo.height = h;
    ctx.drawImage(v, 0, 0, w, h);
    const img = ctx.getImageData(0, 0, w, h);
    const r = window.jsQR(img.data, w, h, { inversionAttempts: 'dontInvert' });
    if (r && r.data) {
      const ahora = Date.now();
      if (r.data !== ultimoLeido || ahora - ultimoT > 4000) {
        ultimoLeido = r.data; ultimoT = ahora;
        leyendo = false;
        buscar(r.data);
        return;
      }
    }
  }
  requestAnimationFrame(leer);
}
$('#b-camara').addEventListener('click', iniciarCamara);
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'hidden') detenerCamara();
  else if (pin && !$('#v-panel').hidden) iniciarCamara();
});

// Si alguien abrió el QR del cliente con la cámara del celu de caja: /caja/?c=CODIGO
function revisarURL() {
  const q = new URLSearchParams(location.search); const c = q.get('c') || q.get('k') || (q.get('g') ? 'G=' + q.get('g') : null);
  if (c) { history.replaceState(null, '', '/caja/'); buscar(c.startsWith('G=') ? '?g=' + c.slice(2) : c); }
}

// --- Arranque ---
pin = leerPin();
if (pin) {
  resumen().then(() => { vista('panel'); iniciarCamara(); revisarURL(); })
    .catch((e) => { if (e.message === 'pin') borrarPin(); pin = null; vista('pin'); if (e.message !== 'pin') $('#e-pin').textContent = msg(e); });
} else {
  vista('pin');
}
