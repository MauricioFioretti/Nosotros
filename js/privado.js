// Notas privadas. Este archivo no se conecta a ningún lado: guarda y lee solo en este celular.
const CLAVE = 'nosotros.privado';

export function leerNotas() {
  try { const n = JSON.parse(localStorage.getItem(CLAVE)); return Array.isArray(n) ? n : []; } catch { return []; }
}
function guardar(notas) { localStorage.setItem(CLAVE, JSON.stringify(notas)); }

export function nuevaNota() { return { id: String(Date.now()), texto: '', ts: Date.now() }; }

export function guardarNota(nota) {
  const notas = leerNotas().filter((n) => n.id !== nota.id);
  if (nota.texto.trim()) notas.push({ ...nota, ts: Date.now() });
  guardar(notas.sort((a, b) => b.ts - a.ts));
}
export function borrarNota(id) { guardar(leerNotas().filter((n) => n.id !== id)); }
