// Conexión con Supabase: solo funciones (RPC). Las tablas están cerradas al público.
const SB_URL = 'https://wqqfkuqaxkjgksiocrem.supabase.co/rest/v1/rpc/';
const SB_KEY = 'sb_publishable_Hpg30GOJFCJ5bW3gyzlOVg_e2O5wBvd';
export const NEGOCIO = 'sadhana';

export async function rpc(fn, args) {
  let res;
  try {
    res = await fetch(SB_URL + fn, {
      method: 'POST',
      headers: { apikey: SB_KEY, 'Content-Type': 'application/json' },
      body: JSON.stringify(args || {})
    });
  } catch (e) {
    throw new Error('red');
  }
  const data = await res.json().catch(() => null);
  if (!res.ok) throw new Error((data && data.message) || 'error');
  return data;
}

export const MENSAJES = {
  red: 'Sin conexión. Probá de nuevo en un ratito.',
  celular: 'Revisá el celular: tiene que tener código de área.',
  nombre: 'Contanos cómo te llamás.',
  tarjeta: 'No encontramos tu tarjeta.',
  pin: 'PIN incorrecto.',
  bloqueado: 'Demasiados intentos. Esperá 5 minutos.',
  cliente: 'No encontramos esa tarjeta.',
  hoy: 'Ya sumó su loto de hoy.',
  completa: 'Tiene 10 lotos, el máximo: que canjee un premio.',
  faltan: 'No le alcanzan los lotos para ese premio.',
  premio: 'Ese premio ya no está disponible.',
  sin_canje: 'No tiene un canje pedido.',
  costo: 'El costo tiene que ser entre 1 y 10 lotos.',
  incompleta: 'Todavía no completó la tarjeta.',
  negocio: 'Negocio no configurado.',
  error: 'Algo salió mal. Probá de nuevo.'
};
export const msg = (e) => MENSAJES[(e && e.message) || e] || MENSAJES.error;

// Loto en SVG (mismo trazo en toda la app)
export const LOTO = '<svg viewBox="0 0 100 100" aria-hidden="true"><g fill="none" stroke="currentColor" stroke-width="4" stroke-linejoin="round" stroke-linecap="round"><path d="M50 18C61 33 61 55 50 70C39 55 39 33 50 18Z"/><path d="M50 70C35 63 27 49 29 34C42 40 49 55 50 70Z"/><path d="M50 70C65 63 73 49 71 34C58 40 51 55 50 70Z"/><path d="M50 71C32 72 18 63 11 51C27 49 42 57 50 71Z"/><path d="M50 71C68 72 82 63 89 51C73 49 58 57 50 71Z"/></g></svg>';
