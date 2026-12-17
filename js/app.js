import { rpc, NEGOCIO, msg, LOTO } from './api.js';
import { sonarLoto, sonarCompleta, sonarCanje } from './sonido.js?v=2';

const $ = (s) => document.querySelector(s);
const CLAVE = 'sadhana-lotos-token';
const ORIGEN = location.origin;
let token = null;
let estado = null;
let sondeo = null;
let promptInstalar = null;
const instalada = matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;

// --- token: viaja en la URL (?t=) para que "Agregar a inicio" abra la misma tarjeta ---
function leerToken() {
  const p = new URLSearchParams(location.search).get('t');
  let guardado = null;
  try { guardado = localStorage.getItem(CLAVE); } catch (e) {}
  const t = p || guardado;
  if (t && /^[0-9a-f-]{36}$/i.test(t)) {
    try { localStorage.setItem(CLAVE, t); } catch (e) {}
    if (!p) history.replaceState(null, '', '/?t=' + t);
    return t;
  }
  return null;
}

function mostrar(id) {
  ['#v-alta', '#v-tarjeta', '#v-cargando'].forEach((v) => { $(v).hidden = v !== id; });
  const el = $(id);
  el.classList.remove('entra'); void el.offsetWidth; el.classList.add('entra');
}

function toast(texto) {
  document.querySelector('.toast')?.remove();
  const t = document.createElement('div');
  t.className = 'toast'; t.textContent = texto; t.setAttribute('role', 'status');
  document.body.appendChild(t);
  setTimeout(() => t.remove(), 3200);
}

function filaMini(el, lotos, total, regalo = 2) {
  el.innerHTML = '';
  for (let i = 0; i < total; i++) {
    const s = document.createElement('span');
    if (i < Math.min(lotos, regalo)) s.className = 'r';
    else if (i < lotos) s.className = 'o';
    el.appendChild(s);
  }
}

// --- QR: lleva a /caja con el código, así cualquier cámara lo lee ---
function pintarQR(codigo) {
  const qr = qrcode(0, 'M');
  qr.addData(ORIGEN + '/caja/?c=' + codigo);
  qr.make();
  $('#qr').innerHTML = qr.createSvgTag({ cellSize: 4, margin: 0, scalable: true });
  const svg = $('#qr svg');
  if (svg) { svg.removeAttribute('width'); svg.removeAttribute('height'); svg.querySelectorAll('path').forEach(p => p.setAttribute('fill', '#2B3A33')); }
}

function pintarTarjeta(d, nuevos = 0) {
  const total = d.total || 10;
  $('#t-nombre').textContent = d.nombre;
  $('#t-lotos').textContent = d.lotos;
  $('#t-total').textContent = total;
  $('#t-codigo').textContent = d.codigo;
  $('#t-barra').style.width = Math.min(100, (d.lotos / total) * 100) + '%';
  const grilla = $('#grilla');
  grilla.innerHTML = '';
  for (let i = 0; i < total; i++) {
    const c = document.createElement('div');
    c.className = 'loto' + (i < 2 && i < d.lotos ? ' loto--regalo' : i < d.lotos ? ' loto--ok' : '');
    if (nuevos && i >= d.lotos - nuevos && i < d.lotos) { c.classList.add('loto--nuevo'); c.style.animationDelay = (i - (d.lotos - nuevos)) * 0.12 + 's'; }
    c.innerHTML = LOTO;
    grilla.appendChild(c);
  }
  const faltan = total - d.lotos;
  const completa = faltan <= 0;
  $('#t-msg').innerHTML = completa
    ? '¡Tarjeta completa! Mostrá tu QR en caja para canjear el premio.'
    : `Te ${faltan === 1 ? 'falta' : 'faltan'} <strong>${faltan} ${faltan === 1 ? 'loto' : 'lotos'}</strong> para tu <strong>desayuno o merienda</strong> de regalo`;
  $('#premio').hidden = !completa;
  $('#t-premio').textContent = d.premio;
  $('#t-vence').textContent = d.premioVence ? 'Vence el ' + new Date(d.premioVence).toLocaleDateString('es-AR', { day: 'numeric', month: 'long' }) : '';
  $('#qr-titulo').textContent = completa ? 'Mostralo para canjear' : 'Mostralo en caja';
  $('#t-prueba').hidden = !d.prueba;
  if (!estado || estado.codigo !== d.codigo) pintarQR(d.codigo);
  document.title = `${d.lotos}/${total} lotos · Sadhana`;
}

function momentoSello(d, antes) {
  const total = d.total || 10;
  const canje = d.lotos < antes; // pasó de completa a tarjeta nueva
  $('#s-loto').innerHTML = LOTO;
  filaMini($('#s-mini'), d.lotos, total);
  if (canje) {
    $('#s-script').textContent = '¡que lo disfrutes!';
    $('#s-titulo').textContent = 'Premio canjeado';
    $('#s-texto').textContent = `Arrancás una tarjeta nueva, otra vez con ${d.lotos} lotos de regalo.`;
  } else if (d.lotos >= total) {
    $('#s-script').textContent = '¡lo lograste!';
    $('#s-titulo').textContent = '¡Tarjeta completa!';
    $('#s-texto').textContent = `Tu ${d.premio.toLowerCase()} te espera. Mostrá tu QR en caja para canjearlo.`;
  } else {
    const f = total - d.lotos;
    $('#s-script').textContent = 'gracias por volver';
    $('#s-titulo').textContent = '¡Sumaste un loto!';
    $('#s-texto').innerHTML = `Llevás <strong>${d.lotos} de ${total}</strong>. ${f === 1 ? 'Una visita más' : f + ' visitas más'} y el desayuno corre por nuestra cuenta.`;
  }
  const s = $('#sello');
  s.hidden = false;
  s.querySelectorAll('.sello__loto, .sello__brillo > svg').forEach((el) => { el.style.animation = 'none'; void el.offsetWidth; el.style.animation = ''; });
  try { navigator.vibrate && navigator.vibrate([40, 60, 120]); } catch (e) {}
  setTimeout(() => { if (canje) sonarCanje(); else if (d.lotos >= total) sonarCompleta(); else sonarLoto(); }, 120);
  $('#s-cerrar').focus({ preventScroll: true });
}

function cerrarSello() {
  $('#sello').hidden = true;
  if (estado) { const c = $('#carton'); c.classList.remove('late'); void c.offsetWidth; c.classList.add('late'); }
}

async function refrescar(primera = false) {
  if (!token) return;
  try {
    const d = await rpc('sellos_ver', { p_token: token });
    if (primera || !estado) {
      pintarTarjeta(d);
      estado = d;
      mostrar('#v-tarjeta');
      revisarAvisos(d);
      return;
    }
    if (d.version !== estado.version) {
      const antes = estado.lotos;
      const nuevos = d.lotos > antes ? d.lotos - antes : 0;
      pintarTarjeta(d, nuevos);
      estado = d;
      if (d.lotos !== antes) momentoSello(d, antes);
    }
  } catch (e) {
    if (e.message === 'tarjeta') {
      try { localStorage.removeItem(CLAVE); } catch (er) {}
      token = null; history.replaceState(null, '', '/');
      mostrarAlta();
      toast('No encontramos tu tarjeta. Volvé a cargar tu celular.');
    } else if (primera) {
      mostrar('#v-alta');
      $('#e-alta').textContent = msg(e);
    }
  }
}

function arrancarSondeo() {
  clearInterval(sondeo);
  sondeo = setInterval(() => { if (document.visibilityState === 'visible') refrescar(); }, 3000);
}

function mostrarAlta() {
  filaMini($('#mini-alta'), 2, 10);
  mostrar('#v-alta');
}

$('#f-alta').addEventListener('submit', async (ev) => {
  ev.preventDefault();
  const nombre = $('#i-nombre').value.trim();
  const celular = $('#i-cel').value.trim();
  $('#e-alta').textContent = '';
  if (nombre.length < 2) { $('#e-alta').textContent = msg('nombre'); $('#i-nombre').focus(); return; }
  if (celular.replace(/\D/g, '').length < 8) { $('#e-alta').textContent = msg('celular'); $('#i-cel').focus(); return; }
  const b = $('#b-alta'); b.disabled = true; b.textContent = 'Creando tu tarjeta…';
  try {
    const d = await rpc('sellos_alta', { p_negocio: NEGOCIO, p_nombre: nombre, p_celular: celular });
    token = d.token;
    try { localStorage.setItem(CLAVE, token); } catch (e) {}
    history.replaceState(null, '', '/?t=' + token);
    estado = null;
    pintarTarjeta(d, d.nueva ? d.lotos : 0);
    estado = d;
    mostrar('#v-tarjeta');
    revisarAvisos(d);
    window.scrollTo(0, 0);
    if (d.nueva) setTimeout(sonarLoto, 250);
    toast(d.nueva ? `¡Bienvenida/o, ${d.nombre}! Ya tenés ${d.lotos} lotos de regalo.` : `¡Hola de nuevo, ${d.nombre}! Recuperamos tu tarjeta.`);
    arrancarSondeo();
  } catch (e) {
    $('#e-alta').textContent = msg(e);
  } finally {
    b.disabled = false; b.textContent = 'Crear mi tarjeta';
  }
});

$('#s-cerrar').addEventListener('click', cerrarSello);
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') { if (!$('#sello').hidden) cerrarSello(); if (!$('#hoja').hidden) $('#hoja').hidden = true; }
});

// --- Agregar a inicio ---
if (instalada) $('#b-inicio').hidden = true;
window.addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); promptInstalar = e; });
$('#b-inicio').addEventListener('click', async () => {
  if (promptInstalar) {
    promptInstalar.prompt();
    const r = await promptInstalar.userChoice.catch(() => null);
    if (r && r.outcome === 'accepted') $('#b-inicio').hidden = true;
    promptInstalar = null;
  } else {
    $('#hoja').hidden = false;
  }
});
$('#hoja').addEventListener('click', (e) => { if (e.target.closest('[data-cerrar]')) $('#hoja').hidden = true; });

document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') refrescar(); });

// --- Avisos (Web Push) ---
const VAPID = 'BBBQilUwNkUBczJUcY9bWuE_GalRURnWFtoaj_JLK0zxDxwqQSKwejHOyITBzOhrND1pvVQqCXMacqFOEfHz47k';
const esIOS = /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
const soportaPush = 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;
const b64aBytes = (b) => { const p = '='.repeat((4 - (b.length % 4)) % 4); const r = atob((b + p).replace(/-/g, '+').replace(/_/g, '/')); return Uint8Array.from(r, (c) => c.charCodeAt(0)); };
const bytesAb64 = (buf) => btoa(String.fromCharCode(...new Uint8Array(buf))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');

function pintarAvisos(estadoAv) {
  const box = $('#avisos'), b = $('#b-avisos');
  box.hidden = false; box.classList.remove('ok'); b.hidden = false; b.disabled = false;
  if (estadoAv === 'ok') {
    box.classList.add('ok'); b.hidden = true;
    $('#av-titulo').textContent = 'Avisos activados';
    $('#av-texto').textContent = 'Te avisamos cuando sumás un loto y cuando tu desayuno esté cerca.';
  } else if (estadoAv === 'instalar') {
    $('#av-titulo').textContent = 'Avisos en tu celu';
    $('#av-texto').textContent = 'En iPhone, primero agregá la tarjeta a tu pantalla de inicio.';
    b.textContent = 'Cómo';
  } else if (estadoAv === 'bloqueado') {
    $('#av-titulo').textContent = 'Avisos bloqueados';
    $('#av-texto').textContent = 'Los podés habilitar desde los ajustes del celu, en Notificaciones.';
    b.hidden = true;
  } else {
    $('#av-titulo').textContent = 'Activá los avisos';
    $('#av-texto').textContent = 'Te contamos cuando sumás un loto y te recordamos tu desayuno.';
    b.textContent = 'Activar';
  }
}

async function revisarAvisos(d) {
  if (!soportaPush) { if (esIOS && !instalada) pintarAvisos('instalar'); else $('#avisos').hidden = true; return; }
  if (Notification.permission === 'denied') return pintarAvisos('bloqueado');
  try {
    const reg = await navigator.serviceWorker.ready;
    const sub = await reg.pushManager.getSubscription();
    if (sub && Notification.permission === 'granted') {
      if (!d.avisos) await guardarSub(sub); // se había perdido del lado del servidor
      return pintarAvisos('ok');
    }
  } catch (e) {}
  pintarAvisos('activar');
}

async function guardarSub(sub) {
  const j = sub.toJSON();
  const d = await rpc('sellos_push_guardar', { p_token: token, p_endpoint: sub.endpoint, p_p256dh: j.keys.p256dh, p_auth: j.keys.auth });
  if (estado) estado.avisos = d.avisos;
}

$('#b-avisos').addEventListener('click', async () => {
  if (!soportaPush) { $('#hoja').hidden = false; return; }
  const b = $('#b-avisos'); b.disabled = true; b.textContent = '…';
  try {
    const permiso = await Notification.requestPermission();
    if (permiso !== 'granted') { pintarAvisos(permiso === 'denied' ? 'bloqueado' : 'activar'); return; }
    const reg = await navigator.serviceWorker.ready;
    let sub = await reg.pushManager.getSubscription();
    if (!sub) sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: b64aBytes(VAPID) });
    await guardarSub(sub);
    pintarAvisos('ok');
    toast('¡Listo! Te mandamos un aviso de prueba.');
  } catch (e) {
    pintarAvisos('activar');
    toast('No se pudieron activar los avisos. Probá de nuevo.');
  }
});

// el service worker avisa cuando llega un push con la tarjeta abierta
if ('serviceWorker' in navigator) navigator.serviceWorker.addEventListener('message', (e) => { if (e.data && e.data.tipo === 'aviso') refrescar(); });


// --- Arranque ---
if (document.documentElement.classList.contains('con-intro')) {
  try { sessionStorage.setItem('intro', '1'); } catch (e) {}
  setTimeout(() => document.documentElement.classList.remove('con-intro'), 2000);
}
token = leerToken();
if (token) { refrescar(true).then(arrancarSondeo); }
else mostrarAlta();
if ('serviceWorker' in navigator) navigator.serviceWorker.register('/sw.js').catch(() => {});
