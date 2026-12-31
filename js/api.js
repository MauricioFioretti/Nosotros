// Conexión con el servidor. Acá solo viaja lo que cada uno decide compartir.
const URL_SERVIDOR = 'https://script.google.com/macros/s/AKfycbz7G2EHo-EWczNyLY3uAIeSmaji9A8fEH6ubFc9GM8VC9B74d165GLeOk2hW3zNiNyX/exec';
const CLIENTE = '914190895179-5413g01n3oek5nanmenlgbgn57rredsq.apps.googleusercontent.com'; // identificador público de esta página en Google
const CLAVE = 'nosotros.sesion', IDA = 'nosotros.ida';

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

/* Entrar con Google: se va a la página de Google y se vuelve con un pase que dice quién sos.
   Solo se pide el mail: no da acceso a Drive, correos ni nada de la cuenta. */
const azar = () => Array.from(crypto.getRandomValues(new Uint8Array(24)), (b) => b.toString(16).padStart(2, '0')).join('');

export function irAGoogle() {
  const ida = { state: azar(), nonce: azar() };
  localStorage.setItem(IDA, JSON.stringify(ida));
  location.assign('https://accounts.google.com/o/oauth2/v2/auth?' + new URLSearchParams({
    client_id: CLIENTE, redirect_uri: new URL('./', location.href).href.split(/[?#]/)[0],
    response_type: 'id_token', scope: 'openid email', prompt: 'select_account', hl: 'es', ...ida,
  }));
}

// Al volver de Google. Devuelve true si se abrió la sesión, false si no venía de ahí.
export async function volverDeGoogle() {
  const d = new URLSearchParams(location.hash.slice(1));
  if (!d.has('state')) return false;
  history.replaceState(null, '', location.pathname); // que el pase no quede en la dirección
  let ida; try { ida = JSON.parse(localStorage.getItem(IDA)); } catch { ida = null; }
  localStorage.removeItem(IDA);
  if (d.get('error') === 'access_denied') throw new Aviso('No se completó. Cuando quieras, probá de nuevo.');
  if (!ida || ida.state !== d.get('state') || !d.get('id_token')) throw new Aviso('No se pudo completar. Tocá "Continuar con Google" otra vez.');
  sesion.guardar((await pedir('entrar', {}, { pase: d.get('id_token'), nonce: ida.nonce })).token);
  return true;
}
