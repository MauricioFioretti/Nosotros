// Avisos al celular.
import { pedir, Aviso } from './api.js';

export const esIphone = /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
export const instalada = matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
export const puede = 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;

export async function registrar(alHaberNovedad) {
  if (!('serviceWorker' in navigator)) return;
  navigator.serviceWorker.addEventListener('message', (e) => { if (e.data === 'novedad') alHaberNovedad(); });
  try { await navigator.serviceWorker.register('./sw.js'); } catch (e) { console.warn('Sin avisos:', e.message); }
}

const bytes = (b64) => Uint8Array.from(atob(b64.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0));
const listo = () => Promise.race([navigator.serviceWorker.ready, new Promise((_, mal) => setTimeout(() => mal(new Error('demora')), 10000))]);

export async function activados() {
  if (!puede || Notification.permission !== 'granted') return false;
  try { return !!(await (await listo()).pushManager.getSubscription()); } catch { return false; }
}

export async function activar(vapid) {
  // Primero el permiso: el iPhone exige que salga apenas se toca el botón
  const permiso = await Notification.requestPermission();
  if (permiso !== 'granted') throw new Aviso('El celular tiene bloqueados los avisos de esta página. Se cambian en los ajustes del celular.');
  let s;
  try {
    const pm = (await listo()).pushManager, clave = bytes(vapid);
    s = await pm.getSubscription();
    const vieja = s?.options.applicationServerKey && new Uint8Array(s.options.applicationServerKey);
    if (vieja && (vieja.length !== clave.length || vieja.some((b, i) => b !== clave[i]))) { await s.unsubscribe(); s = null; }
    s ||= await pm.subscribe({ userVisibleOnly: true, applicationServerKey: clave });
  } catch {
    throw new Aviso(navigator.brave
      ? 'Brave no dejó activar los avisos. En Brave: Configuración, Privacidad y seguridad, activá "Usar servicios de Google para mensajes push" y volvé a probar.'
      : 'No pude activar los avisos. Cerrá la página, abrila de nuevo y probá otra vez.');
  }
  await pedir('suscribir', { endpoint: s.endpoint });
}

// Por si el celular cambió la dirección de los avisos por su cuenta
export async function renovar() {
  if (!(await activados())) return;
  try { const s = await (await listo()).pushManager.getSubscription(); await pedir('suscribir', { endpoint: s.endpoint }); } catch { /* se reintenta al abrir */ }
}
