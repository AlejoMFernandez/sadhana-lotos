import { rpc, NEGOCIO, msg } from './api.js';
import { sonarLoto, sonarCompleta, sonarCanje } from './sonido.js?v=2';

const $ = (s) => document.querySelector(s);
const CLAVE = 'sadhana-caja-pin';
let pin = null;
let resumenD = null;
let clientes = [];
let filtro = 'todos';
let busqueda = '';

const DIA = 864e5;
const hace = (iso) => {
  if (!iso) return '—';
  const d = new Date(iso), ahora = new Date();
  const dias = Math.floor((new Date(ahora.toDateString()) - new Date(d.toDateString())) / DIA);
  if (dias <= 0) return 'hoy, ' + d.toLocaleTimeString('es-AR', { hour: '2-digit', minute: '2-digit' });
  if (dias === 1) return 'ayer';
  return `hace ${dias} días`;
};
const diasDesde = (iso) => iso ? (Date.now() - new Date(iso)) / DIA : 999;
const celu = (c) => { const d = c.replace(/^549?/, ''); return d.length === 10 ? `${d.slice(0, 2)} ${d.slice(2, 6)} ${d.slice(6)}` : c; };
const esc = (s) => String(s).replace(/[&<>"']/g, (m) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[m]));

function toast(t) {
  document.querySelector('.toast')?.remove();
  const el = document.createElement('div'); el.className = 'toast'; el.textContent = t; el.setAttribute('role', 'status');
  document.body.appendChild(el); setTimeout(() => el.remove(), 3200);
}
function leerPin() { try { return localStorage.getItem(CLAVE) || sessionStorage.getItem(CLAVE); } catch (e) { return null; } }
function guardarPin(p, r) { try { (r ? localStorage : sessionStorage).setItem(CLAVE, p); } catch (e) {} }
function borrarPin() { try { localStorage.removeItem(CLAVE); sessionStorage.removeItem(CLAVE); } catch (e) {} }

async function llamar(fn, args = {}) {
  const d = await rpc(fn, { p_negocio: NEGOCIO, p_pin: pin, ...args });
  if (d && d.error === 'pin') { salir(); throw new Error('pin'); }
  return d;
}

// ---------- Resumen ----------
async function cargarResumen() {
  const r = await llamar('sellos_admin_resumen');
  if (r.error) throw new Error(r.error);
  resumenD = r;
  $('#l-prueba').hidden = !r.prueba;
  const pct = r.clientes ? Math.round((r.conAvisos / r.clientes) * 100) : 0;
  const stats = [
    ['Clientes', r.clientes, `+${r.nuevosSemana} esta semana`, 'var(--tinta)'],
    ['Lotos hoy', r.lotosHoy, `${r.lotosSemana} en la semana`, 'var(--verde)'],
    ['Pueden canjear', r.premiosListos, `tienen ${r.minimo} lotos o más`, 'var(--oro-o)'],
    ['Canjes del mes', r.canjesMes, r.canjesMes === 1 ? '1 premio entregado' : `${r.canjesMes} premios entregados`, 'var(--tinta)'],
    ['Con avisos', r.conAvisos, `${pct}% de los clientes`, 'var(--verde)']
  ];
  $('#stats').innerHTML = stats.map(([t, n, d, c], i) =>
    `<div class="stat" style="animation-delay:${i * 60}ms"><b>${t}</b><strong style="color:${c}">${n}</strong><span>${d}</span></div>`).join('');
  const max = Math.max(4, ...r.barras.map((b) => b.n));
  $('#barras').innerHTML = r.barras.map((b, i) =>
    `<div class="barra" title="${new Date(b.dia + 'T12:00').toLocaleDateString('es-AR', { weekday: 'long', day: 'numeric', month: 'short' })}: ${b.n} lotos"><small>${b.n || ''}</small><i style="height:${Math.max(3, (b.n / max) * 118)}px;animation-delay:${i * 30}ms"></i></div>`).join('');
  $('#eje-ini').textContent = new Date(r.barras[0].dia + 'T12:00').toLocaleDateString('es-AR', { day: 'numeric', month: 'short' });
}

// ---------- Clientes ----------
async function cargarClientes() {
  const d = await llamar('sellos_admin_clientes');
  if (d.error) throw new Error(d.error);
  clientes = d.clientes;
  pintarTabla();
  pintarHoy();
}

function segmentos(l, total, regalo = 2) {
  let h = '';
  for (let i = 0; i < total; i++) h += `<i class="${i < regalo && i < l ? 'r' : i < l ? 'o' : ''}"></i>`;
  return h;
}

function filaHTML(c, total) {
  const minimo = resumenD?.minimo || total;
  const lleno = c.lotos >= total;
  const puede = c.lotos >= minimo;
  const viejo = diasDesde(c.ultimoMov) > 15 && !lleno;
  const bloqueadoHoy = c.lotoHoy && !(resumenD && resumenD.prueba);
  return `<div class="tabla__fila" role="row" data-cod="${c.codigo}">
    <div class="cli" role="cell"><b>${esc(c.nombre)}</b><small>${celu(c.celular)} · ${c.codigo}${c.canje ? ' · <span class="av-si">pidió ' + esc(c.canje.nombre) + '</span>' : ''}</small></div>
    <div class="lotos" role="cell"><div class="lotos__seg" aria-hidden="true">${segmentos(c.lotos, total, c.completadas === 0 ? 2 : 0)}</div><strong>${c.lotos}/${total}</strong></div>
    <div class="prem" role="cell">${c.completadas} ${c.completadas === 1 ? 'canje' : 'canjes'}</div>
    <div class="ult ${viejo ? 'viejo' : ''}" role="cell">${hace(c.ultimoMov)}</div>
    <div class="av ${c.avisos ? 'av-si' : 'av-no'}" role="cell">${c.avisos ? 'Avisos sí' : 'Avisos no'}</div>
    <div class="acc" role="cell">
      ${lleno ? '' : `<button type="button" class="sumar" data-acc="sumar" ${bloqueadoHoy ? 'disabled title="Ya sumó su loto de hoy"' : ''}>${bloqueadoHoy ? 'Ya sumó hoy' : '+1 loto'}</button>`}
      ${puede ? `<button type="button" class="canjear" data-acc="canjear">${c.canje ? 'Confirmar canje' : 'Canjear'}</button>` : ''}
      ${c.avisos ? '<button type="button" data-acc="recordar">Recordar</button>' : ''}
      <button type="button" data-acc="historial">Historial</button>
    </div>
  </div>`;
}

function filtrados() {
  const total = resumenD?.total || 10;
  const q = busqueda.trim().toLowerCase();
  const qd = q.replace(/\D/g, '');
  return clientes.filter((c) => {
    if (filtro === 'premio' && c.lotos < (resumenD?.minimo || total)) return false;
    if (filtro === 'inactivos' && !(diasDesde(c.ultimoMov) > 15 && c.lotos < total)) return false;
    if (filtro === 'avisos' && !c.avisos) return false;
    if (!q) return true;
    return c.nombre.toLowerCase().includes(q) || c.codigo.toLowerCase().includes(q) || (qd.length >= 3 && c.celular.includes(qd));
  });
}

function pintarTabla(resaltar) {
  const total = resumenD?.total || 10;
  const lista = filtrados();
  $('#filas').innerHTML = lista.map((c) => filaHTML(c, total)).join('');
  $('#vacio').hidden = lista.length > 0;
  $('#c-cuenta').textContent = `${lista.length}${lista.length !== clientes.length ? ' de ' + clientes.length : ''}`;
  if (resaltar) $(`.tabla__fila[data-cod="${resaltar}"]`)?.classList.add('nueva');
}

function pintarHoy() {
  const total = resumenD?.total || 10;
  const minimo = resumenD?.minimo || total;
  const items = [];
  clientes.forEach((c) => {
    const n = esc(c.nombre.split(' ')[0]);
    if (c.canje) items.push({ p: 0, c: 'var(--verde)', t: `<strong>${n}</strong> · pidió ${esc(c.canje.nombre)}`, a: 'Confirmar', acc: 'canjear', cod: c.codigo });
    else if (c.lotos >= total) items.push({ p: 1, c: 'var(--oro)', t: `<strong>${n}</strong> · llegó al máximo, que canjee`, a: 'Canjear', acc: 'canjear', cod: c.codigo });
    else if (c.lotos >= minimo) items.push({ p: 2, c: 'var(--oro)', t: `<strong>${n}</strong> · tiene ${c.lotos} lotos, puede canjear`, a: 'Canjear', acc: 'canjear', cod: c.codigo });
    else if (minimo - c.lotos === 1) items.push({ p: 3, c: 'var(--verde)', t: `<strong>${n}</strong> · le falta 1 loto para canjear`, a: '+1 loto', acc: 'sumar', cod: c.codigo });
    else if (diasDesde(c.ultimoMov) > 15 && diasDesde(c.ultimoMov) < 120) items.push({ p: 4, c: '#A33A2B', t: `<strong>${n}</strong> · ${Math.floor(diasDesde(c.ultimoMov))} días sin venir · ${c.lotos}/${total}`, a: c.avisos ? 'Recordar' : '', acc: 'recordar', cod: c.codigo });
  });
  items.sort((a, b) => a.p - b.p);
  $('#hoy').innerHTML = items.length
    ? items.slice(0, 6).map((i) => `<li data-cod="${i.cod}"><i style="background:${i.c}"></i><div>${i.t}</div>${i.a ? `<button type="button" data-acc="${i.acc}">${i.a}</button>` : ''}</li>`).join('')
    : '<li class="nada">Nada pendiente por ahora. Los canjes pedidos, quienes pueden canjear y quienes hace mucho que no vienen van a aparecer acá.</li>';
}

// ---------- Acciones ----------
async function accion(acc, cod, boton) {
  const c = clientes.find((x) => x.codigo === cod);
  if (!c) return;
  if (acc === 'historial') return historial(c);
  if (boton) boton.disabled = true;
  try {
    if (acc === 'sumar') {
      const d = await llamar('sellos_caja_sumar', { p_codigo: cod });
      if (d.error) { toast(msg(d.error)); return; }
      const total = d.total || 10;
      d.lotos >= total ? sonarCompleta() : sonarLoto();
      toast(d.lotos >= total ? `${c.nombre} llegó al máximo: ya puede canjear` : `Loto sumado a ${c.nombre} · ${d.lotos}/${total}`);
    } else if (acc === 'canjear') {
      return abrirCanje(c);
    } else if (acc === 'recordar') {
      const d = await llamar('sellos_caja_avisar', { p_codigo: cod });
      if (d.error) { toast(d.error === 'sin_avisos' ? `${c.nombre} no activó los avisos.` : msg(d.error)); return; }
      toast(`Recordatorio enviado a ${c.nombre}`);
    }
    await Promise.all([cargarResumen(), cargarClientes()]);
    pintarTabla(cod);
  } catch (e) { if (e.message !== 'pin') toast(msg(e)); }
  finally { if (boton) boton.disabled = false; }
}

document.addEventListener('click', (e) => {
  const b = e.target.closest('[data-acc]');
  if (!b) return;
  const cod = b.closest('[data-cod]')?.dataset.cod;
  if (cod) accion(b.dataset.acc, cod, b);
});

const NOMBRES = { alta: 'Se sumó · lotos de regalo', loto: 'Sumó un loto', canje: 'Canjeó', vencido: 'Se vencieron los lotos' };
async function historial(c) {
  $('#h-nom').textContent = c.nombre;
  $('#h-dato').textContent = `${celu(c.celular)} · ${c.codigo} · ${c.visitas} ${c.visitas === 1 ? 'visita' : 'visitas'} · cliente desde ${new Date(c.desde).toLocaleDateString('es-AR', { day: 'numeric', month: 'long' })}`;
  $('#h-lista').innerHTML = '<li>Cargando…</li>';
  abrir('#m-hist');
  try {
    const d = await llamar('sellos_admin_historial', { p_codigo: c.codigo });
    $('#h-lista').innerHTML = (d.movimientos || []).map((m) =>
      `<li><div>${NOMBRES[m.tipo] || m.tipo}${m.detalle ? ': ' + esc(m.detalle) : ''} <small>(queda en ${m.lotos})</small></div><span>${new Date(m.fecha).toLocaleString('es-AR', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}</span></li>`).join('') || '<li>Sin movimientos.</li>';
  } catch (e) { $('#h-lista').innerHTML = `<li>${msg(e)}</li>`; }
}

// ---------- Modales ----------
let ultimoFoco = null;
function abrir(id) { ultimoFoco = document.activeElement; $(id).hidden = false; $(id).querySelector('.modal__x').focus(); document.body.style.overflow = 'hidden'; }
function cerrar(m) { m.hidden = true; document.body.style.overflow = ''; ultimoFoco?.focus?.(); }
document.querySelectorAll('.modal').forEach((m) => m.addEventListener('click', (e) => { if (e.target.closest('[data-cerrar]')) cerrar(m); }));
document.addEventListener('keydown', (e) => { if (e.key === 'Escape') document.querySelectorAll('.modal:not([hidden])').forEach(cerrar); });

function abrirAvisos() {
  const n = resumenD?.conAvisos || 0;
  $('#a-cuantos').textContent = n ? `Le llega a ${n} ${n === 1 ? 'cliente' : 'clientes'} con los avisos activados.` : 'Todavía ningún cliente activó los avisos.';
  $('#e-avisos').textContent = '';
  abrir('#m-avisos');
}
$('#b-avisos').addEventListener('click', abrirAvisos);
$('#n-avisos').addEventListener('click', abrirAvisos);
['#a-titulo', '#a-cuerpo'].forEach((s) => $(s).addEventListener('input', () => {
  $('#a-v-t').textContent = $('#a-titulo').value || 'Título';
  $('#a-v-c').textContent = $('#a-cuerpo').value || 'Mensaje';
}));
$('#f-avisos').addEventListener('submit', async (e) => {
  e.preventDefault();
  const t = $('#a-titulo').value.trim(), c = $('#a-cuerpo').value.trim();
  if (t.length < 2 || c.length < 2) { $('#e-avisos').textContent = 'Completá el título y el mensaje.'; return; }
  if (!confirm(`¿Mandar este aviso a ${resumenD?.conAvisos || 0} clientes?`)) return;
  const b = $('#b-enviar'); b.disabled = true;
  try {
    const d = await llamar('sellos_admin_avisar_todos', { p_titulo: t, p_cuerpo: c });
    if (d.error) { $('#e-avisos').textContent = d.error === 'texto' ? 'Completá el título y el mensaje.' : msg(d.error); return; }
    cerrar($('#m-avisos'));
    $('#a-titulo').value = ''; $('#a-cuerpo').value = '';
    toast(`Aviso enviado a ${d.enviados} ${d.enviados === 1 ? 'cliente' : 'clientes'}`);
  } catch (er) { $('#e-avisos').textContent = msg(er); }
  finally { b.disabled = false; }
});


// ---------- Canjear desde el panel ----------
async function abrirCanje(c) {
  const premios = (resumenD?.premios || []);
  $('#c-tit').textContent = `Canjear · ${c.nombre}`;
  $('#c-sub').textContent = c.canje ? `Pidió ${c.canje.nombre} desde su celu. Confirmalo o elegí otro.` : `Tiene ${c.lotos} lotos. Elegí el premio que se lleva.`;
  $('#c-elegir').innerHTML = (c.canje ? `<button type="button" class="pedido-ok" data-canje="pedido"><span>Confirmar: ${esc(c.canje.nombre)}</span><b>${c.canje.costo} lotos</b></button>` : '') +
    premios.map((p) => `<button type="button" data-canje="${p.id}" ${c.lotos >= p.costo ? '' : 'disabled'}><img src="${p.foto || '/img/icon-192.png'}" alt=""><span>${esc(p.nombre)}</span><b>${p.costo} lotos</b></button>`).join('');
  $('#c-elegir').dataset.cod = c.codigo;
  abrir('#m-canje');
}
$('#c-elegir').addEventListener('click', async (e) => {
  const b = e.target.closest('[data-canje]');
  if (!b || b.disabled) return;
  const cod = $('#c-elegir').dataset.cod;
  const c = clientes.find((x) => x.codigo === cod);
  b.disabled = true;
  try {
    const d = await llamar('sellos_caja_canjear_premio', { p_codigo: cod, p_premio: b.dataset.canje === 'pedido' ? null : Number(b.dataset.canje) });
    if (d.error) { toast(msg(d.error)); return; }
    sonarCanje();
    cerrar($('#m-canje'));
    toast(`${c ? c.nombre : 'Cliente'} canjeó ${d.canjeado}. Le quedan ${d.lotos} lotos.`);
    await Promise.all([cargarResumen(), cargarClientes()]);
    pintarTabla(cod);
  } catch (er) { if (er.message !== 'pin') toast(msg(er)); }
  finally { b.disabled = false; }
});

// ---------- Catálogo de premios ----------
let premiosEd = [];
function filaPremio(p) {
  return `<form class="ed ${p.activo === false ? 'off' : ''}" data-id="${p.id ?? ''}">
    <label>Premio<input type="text" name="nombre" maxlength="60" value="${esc(p.nombre || '')}" placeholder="Ej: Café + medialuna" required></label>
    <label>Lotos<input type="number" name="costo" min="1" max="10" value="${p.costo ?? 8}" inputmode="numeric"></label>
    <button type="submit">Guardar</button>
    <label class="ed__det">Detalle<input type="text" name="detalle" maxlength="90" value="${esc(p.detalle || '')}" placeholder="Qué incluye"></label>
    <label class="ed__act"><input type="checkbox" name="activo" ${p.activo === false ? '' : 'checked'}> Visible</label>
  </form>`;
}
async function abrirPremios() {
  const d = await llamar('sellos_admin_premios');
  premiosEd = d.premios || [];
  $('#pr-lista').innerHTML = premiosEd.map(filaPremio).join('');
  abrir('#m-premios');
}
$('#n-premios').addEventListener('click', () => abrirPremios().catch((e) => toast(msg(e))));
$('#pr-agregar').addEventListener('click', () => {
  $('#pr-lista').insertAdjacentHTML('beforeend', filaPremio({ costo: 8 }));
  $('#pr-lista').lastElementChild.querySelector('input').focus();
});
$('#pr-lista').addEventListener('submit', async (e) => {
  e.preventDefault();
  const f = e.target, fd = new FormData(f);
  const b = f.querySelector('button'); b.disabled = true; b.textContent = '…';
  try {
    const d = await llamar('sellos_admin_premio_guardar', {
      p_id: f.dataset.id ? Number(f.dataset.id) : null, p_nombre: fd.get('nombre'), p_detalle: fd.get('detalle'),
      p_costo: Number(fd.get('costo')), p_activo: fd.get('activo') === 'on' });
    if (d.error) { toast(msg(d.error)); return; }
    premiosEd = d.premios;
    $('#pr-lista').innerHTML = premiosEd.map(filaPremio).join('');
    toast('Premio guardado');
    cargarResumen().catch(() => {});
  } catch (er) { if (er.message !== 'pin') toast(msg(er)); }
  finally { b.disabled = false; b.textContent = 'Guardar'; }
});

// ---------- Filtros y navegación ----------
$('#buscar').addEventListener('input', (e) => { busqueda = e.target.value; pintarTabla(); });
document.querySelectorAll('.chip').forEach((ch) => ch.addEventListener('click', () => {
  document.querySelectorAll('.chip').forEach((x) => x.classList.toggle('activo', x === ch));
  filtro = ch.dataset.f; pintarTabla();
}));
document.querySelectorAll('[data-ir]').forEach((a) => a.addEventListener('click', () => {
  document.querySelectorAll('[data-ir]').forEach((x) => x.classList.toggle('activo', x === a));
}));

// ---------- Gift cards ----------
const G_EST = { pendiente: 'Falta cobrar', activa: 'Activa', usada: 'Usada', vencida: 'Vencida', cancelada: 'Cancelada' };
const pesosG = (n) => '$' + Number(n).toLocaleString('es-AR');
const esc = (t) => String(t ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
let gifts = [];
async function cargarGifts() {
  const d = await llamar('sellos_admin_gifts');
  if (d.error) throw new Error(d.error);
  gifts = d.gifts || [];
  const pend = gifts.filter((g) => g.estado === 'pendiente').length;
  $('#g-cuenta').textContent = gifts.length ? `${gifts.length} · ${pend} por cobrar` : '';
  $('#g-vacio').hidden = gifts.length > 0;
  $('#g-filas').innerHTML = gifts.map((g) => {
    const vence = g.estado === 'activa' ? g.vence.split('-').reverse().join('/') + (g.tipo === 'monto' ? ' · ' + pesosG(g.saldo) : '') : '—';
    let acc = '';
    if (g.estado === 'pendiente') acc = `<button class="sumar" data-g="activar" data-c="${g.codigo}">Cobrada: activar</button><button data-g="cancelar" data-c="${g.codigo}">Cancelar</button>`;
    else if (g.estado === 'activa' && g.tipo === 'experiencia') acc = `<button class="sumar" data-g="usar" data-c="${g.codigo}">Canjear</button>`;
    else if (g.estado === 'activa') acc = `<button class="sumar" data-g="descontar" data-c="${g.codigo}">Descontar</button>`;
    return `<div class="tabla__fila gfila" role="row"><span role="cell"><strong>${esc(g.codigo)}</strong><br><small>${esc(g.tipo === 'monto' ? pesosG(g.monto) : g.item)}</small></span><span role="cell">${esc(g.para)} · ${esc(g.de)}</span><span role="cell">${esc(g.celular)}</span><span role="cell">${G_EST[g.estado] || g.estado}</span><span role="cell">${vence}</span><span role="cell" class="acc">${acc}</span></div>`;
  }).join('');
}
$('#g-filas').addEventListener('click', async (e) => {
  const b = e.target.closest('[data-g]'); if (!b) return;
  let acc = b.dataset.g, extra = {};
  if (acc === 'cancelar' && !confirm('¿Cancelar la reserva ' + b.dataset.c + '?')) return;
  if (acc === 'descontar') { const v = parseInt(prompt('Importe a descontar de ' + b.dataset.c), 10); if (!v) return; acc = 'usar'; extra = { p_monto: v }; }
  b.disabled = true;
  try {
    const r = await llamar('sellos_caja_gift', { p_dato: b.dataset.c, p_accion: acc, ...extra });
    if (r.error) alert(r.error === 'saldo' ? 'El importe supera el saldo.' : 'No se pudo: ' + r.error);
  } catch (er) { alert(msg(er)); }
  cargarGifts().catch(() => {});
});

// ---------- Sesión ----------
function vista(id) { $('#v-pin').hidden = id !== 'pin'; $('#v-panel').hidden = id !== 'panel'; }
function salir() { borrarPin(); pin = null; vista('pin'); }
$('#b-salir').addEventListener('click', salir);

async function entrar() {
  await cargarResumen();
  vista('panel');
  const h = new Date().getHours();
  $('#saludo').textContent = h < 13 ? 'buen día' : h < 20 ? 'buenas tardes' : 'buenas noches';
  await cargarClientes();
  cargarGifts().catch(() => {});
}

$('#f-pin').addEventListener('submit', async (e) => {
  e.preventDefault();
  const p = $('#i-pin').value.trim();
  $('#e-pin').textContent = '';
  if (!p) { $('#e-pin').textContent = 'Ingresá el PIN.'; return; }
  pin = p; $('#b-pin').disabled = true;
  try { await entrar(); guardarPin(p, $('#i-recordar').checked); }
  catch (er) { pin = null; vista('pin'); $('#e-pin').textContent = msg(er); }
  finally { $('#b-pin').disabled = false; }
});

// se actualiza solo cada 20 s (por si la caja suma desde el celu)
setInterval(() => { if (pin && document.visibilityState === 'visible' && document.querySelectorAll('.modal:not([hidden])').length === 0) { cargarResumen().catch(() => {}); cargarClientes().catch(() => {}); cargarGifts().catch(() => {}); } }, 20000);

pin = leerPin();
if (pin) entrar().catch((e) => { pin = null; if (e.message === 'pin') borrarPin(); vista('pin'); });
else vista('pin');
