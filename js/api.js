// Conexión con el servidor. Acá solo viaja lo que cada uno decide compartir.
const URL_SERVIDOR = 'https://script.google.com/macros/s/AKfycbz7G2EHo-EWczNyLY3uAIeSmaji9A8fEH6ubFc9GM8VC9B74d165GLeOk2hW3zNiNyX/exec';
const CLAVE = 'nosotros.sesion';

export const sesion = {
  get token() { return localStorage.getItem(CLAVE); },
  guardar(t) { localStorage.setItem(CLAVE, t); },
  borrar() { localStorage.removeItem(CLAVE); localStorage.removeItem('nosotros.ultimo'); },
};

export class Aviso extends Error {}
export class SinSesion extends Error {}

export async function pedir(accion, datos = {}, extra = {}) {
  let r;
  const corte = new AbortController(), reloj = setTimeout(() => corte.abort(), 30000);
  try {
    // Sin encabezados propios: así el navegador no hace una consulta previa que Apps Script no contesta
    const res = await fetch(URL_SERVIDOR, { method: 'POST', body: JSON.stringify({ accion, datos, token: sesion.token, ...extra }), signal: corte.signal });
    r = await res.json();
  } catch {
    throw new Aviso(navigator.onLine ? 'No pude conectarme. Probá de nuevo en un ratito.' : 'Estás sin internet. Probá cuando vuelva.');
  } finally { clearTimeout(reloj); }
  if (r.ok) return r;
  if (r.error === 'sesion') throw new SinSesion();
  throw new Aviso(r.mensaje || 'Algo falló. Probá de nuevo en un ratito.');
}
