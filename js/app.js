import { pedir, sesion, Aviso, SinSesion } from './api.js';
import { leerNotas, nuevaNota, guardarNota, borrarNota } from './privado.js';
import * as avisos from './avisos.js';
import { ANIMOS, FRANJAS, lugares, nombreDia, fechaCorta, turno, diaMas, diaDe, terminoTurno, mayus } from './textos.js';

const $ = (s, e = document) => e.querySelector(s);
const pantalla = $('#pantalla'), hoja = $('#hoja'), cartel = $('#cartel'), pestanas = $('#pestanas');
const esc = (t) => String(t ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

let D = null;            // lo último que mandó el servidor
let seccion = 'hoy';
let nota = null;         // nota privada abierta
let conAvisos = false;
let ocupado = false;
let envios = 0;             // para descartar respuestas viejas

/* ---------- Datos ---------- */

const yo = () => D.yo, otro = () => (D.yo === 1 ? 2 : 1);
const suNombre = () => esc(D.nombres[otro() - 1]);
const ahora = () => Date.now();

function recibir(r) {
  D = { yo: r.yo, nombres: r.nombres, vapid: r.vapid, sinClave: r.sinClave, estado: r.estado };
  localStorage.setItem('nosotros.ultimo', JSON.stringify(D));
}

async function actualizar(callado = true) {
  if (!sesion.token || ocupado) return;
  const n = envios;
  try {
    const r = await pedir('ver');
    if (n !== envios || !sesion.token) return; // mientras tanto se mandó algo: esa respuesta es más nueva
    const antes = JSON.stringify({ ...D?.estado, ahora: 0 });
    const primera = !D;
    recibir(r);
    if (primera || antes !== JSON.stringify({ ...D.estado, ahora: 0 })) dibujar(true);
  } catch (e) { fallo(e, callado && !!D); }
}

function fallo(e, callado) {
  if (e instanceof SinSesion) { sesion.borrar(); D = null; hoja.close(); dibujar(); decir('Volvé a entrar con tu clave.'); return; }
  if (!(e instanceof Aviso)) console.error(e);
  if (!D) { pantalla.innerHTML = `<section class="vacia"><p>${esc(e.message)}</p><button class="principal" data-hacer="reintentar">Probar de nuevo</button></section>`; return; }
  if (!callado) decir(e.message);
}

// Manda algo. Mientras viaja, el botón queda ocupado para que no salga dos veces.
async function mandar(accion, datos, listo, boton) {
  if (ocupado) return false;
  ocupado = true; envios++; boton?.setAttribute('aria-busy', 'true');
  try { recibir(await pedir(accion, datos)); if (hoja.open) hoja.close(); dibujar(); if (listo) decir(listo); return true; }
  catch (e) { if (e instanceof Aviso && hoja.open) enHoja(e.message); else fallo(e); return false; }
  finally { ocupado = false; boton?.removeAttribute('aria-busy'); }
}

let relojCartel;
function decir(t) { cartel.textContent = t; cartel.classList.add('ver'); clearTimeout(relojCartel); relojCartel = setTimeout(() => cartel.classList.remove('ver'), 4500); }

/* ---------- Piezas ---------- */

const veOtro = () => `<p class="quien ve">Lo ve ${suNombre()}</p>`;
const soloYo = '<p class="quien solo">Solo lo ves vos</p>';

function frase(t) {
  const partes = [t.senti && `Me sentí ${esc(t.senti)}`, t.cuando && `cuando ${esc(t.cuando)}`].filter(Boolean).join(' ');
  return `<p class="cita">Quiero que hablemos de ${esc(t.tema)}</p>${partes || t.necesito ? `<p class="detalle">${mayus(partes)}${partes ? '. ' : ''}${t.necesito ? `Necesito ${esc(t.necesito)}.` : ''}</p>` : ''}`;
}

function etapa() {
  const E = D.estado, activas = [1, 2].filter((p) => E.pausas[p] && E.pausas[p].hasta > ahora());
  if (E.plan) return { id: 'plan', activas };
  if (activas.length) return { id: 'tiempo', activas, hasta: Math.max(...activas.map((p) => E.pausas[p].hasta)) };
  const abierto = E.opciones.mias || E.opciones.respondio || [1, 2].some((p) => E.animos[p]?.tipo === 'hablar' || E.pausas[p]);
  const dijo = (p) => E.animos[p] || E.temas[p];
  return { id: abierto ? 'cerca' : dijo(otro()) ? 'leer' : dijo(yo()) ? 'paso' : 'calma', activas };
}

function cabecera(et) {
  const E = D.estado, L = lugares(D.nombres);
  const [titulo, bajada] = {
    calma: ['Todo en calma', 'Cuando quieras decir algo, elegí una opción acá abajo.'],
    leer: [`${D.nombres[otro() - 1]} dio un paso`, 'Leelo tranqui. No hace falta contestar ya.'],
    paso: ['Ya diste el primer paso', 'Era lo más difícil. No tenés que hacer nada más por ahora.'],
    tiempo: [`Hablan ${et.hasta ? nombreDia(diaDe(et.hasta), ahora()) : ''}`, 'Es un tiempo para bajar un cambio. No es un corte: tiene fecha.'],
    cerca: ['Falta elegir cuándo y dónde', 'Lo importante se habla en persona. Acá solo se ponen de acuerdo.'],
    plan: E.plan && [mayus(turno(E.plan.turno, ahora())), esc(L[E.plan.lugar])],
  }[et.id];
  return `<header class="cabeza">
    <svg class="circulos ${et.id}" viewBox="0 0 220 110" aria-hidden="true"><circle class="uno" cx="110" cy="55" r="42"/><circle class="dos" cx="110" cy="55" r="42"/></svg>
    <h1>${esc(titulo)}</h1><p>${bajada}</p></header>`;
}

/* ---------- Hoy ---------- */

function deLaOtraPersona(et) {
  const E = D.estado, a = E.animos[otro()], t = E.temas[otro()], p = E.pausas[otro()];
  const pide = p && p.hasta > ahora();
  if (!a && !t && !pide) return '';
  const respuestas = [];
  if (a?.tipo === 'hablar' && E.animos[yo()]?.tipo !== 'hablar' && !E.plan) respuestas.push('<button class="principal" data-animo="hablar">Yo también puedo</button>');
  if ((a?.tipo === 'empezar' || a?.tipo === 'triste') && !E.plan && !et.activas.length) respuestas.push('<button class="principal" data-hacer="opciones">Proponer un encuentro</button>');
  if (a && a.tipo !== 'hablar' && E.animos[yo()]?.tipo !== 'quiero') respuestas.push('<button data-animo="quiero">Decirle que no te vas</button>');
  return `<section class="tarjeta suya"><h2>${suNombre()} te dice</h2>
    ${pide ? `<p class="cita">Necesito un tiempo. Hablamos ${nombreDia(diaDe(p.hasta), ahora())}.</p>` : ''}
    ${a ? `<p class="cita">${ANIMOS[a.tipo].dice}</p>` : ''}${t ? frase(t) : ''}
    ${respuestas.length ? `<div class="fila">${respuestas.join('')}</div>` : ''}</section>`;
}

function encuentro(et) {
  const E = D.estado, L = lugares(D.nombres), o = E.opciones, c = o.comunes;
  if (E.plan) {
    if (E.plan.paso || terminoTurno(E.plan.turno, ahora())) return `<section class="tarjeta"><h2>¿Pudieron hablar?</h2><div class="fila"><button class="principal" data-hacer="hablamos">Sí, ya hablamos</button><button data-hacer="cambiarPlan">Elegir otro momento</button></div></section>`;
    return `<section class="tarjeta"><h2>Para cuando se vean</h2><ul class="consejos"><li>Uno habla y el otro escucha hasta el final. Después cambian.</li><li>Un tema por vez.</li><li>Si sube el tono, 20 minutos de pausa y vuelven.</li><li>Si te cuesta decirlo, leé lo que escribiste en "Solo para mí".</li></ul>
      <div class="fila"><button class="principal" data-hacer="hablamos">Ya hablamos</button><button data-hacer="cambiarPlan">Cambiar el momento</button></div></section>`;
  }
  if (c.turnos.length && c.lugares.length) return `<section class="tarjeta destacada"><h2>Coinciden</h2><p>Elegí uno y queda confirmado para los dos.</p>
    <form data-form="plan"><fieldset><legend>Cuándo</legend>${c.turnos.map((t, i) => `<label class="opcion"><input type="radio" name="turno" value="${t}" ${i ? '' : 'checked'}><span>${mayus(turno(t, ahora()))}</span></label>`).join('')}</fieldset>
    <fieldset><legend>Dónde</legend>${c.lugares.map((l, i) => `<label class="opcion"><input type="radio" name="lugar" value="${l}" ${i ? '' : 'checked'}><span>${esc(L[l])}</span></label>`).join('')}</fieldset>
    <button class="principal">Quedamos así</button></form></section>`;
  if (o.mias && o.suyas) {
    const falta = !c.turnos.length && !c.lugares.length ? 'ni el momento ni el lugar' : !c.turnos.length ? 'el momento' : 'el lugar';
    return `<section class="tarjeta destacada"><h2>Todavía no coincide ${falta}</h2><p>${suNombre()} puede ${o.suyas.turnos.map((t) => turno(t, ahora())).join(', ')}.</p><p>Lugares que le sirven: ${o.suyas.lugares.map((l) => esc(L[l].charAt(0).toLowerCase() + L[l].slice(1))).join(', ')}.</p><button class="principal" data-hacer="opciones">Sumar opciones</button></section>`;
  }
  if (o.mias) return `<section class="tarjeta"><h2>Ya marcaste cuándo podés</h2><p>Cuando ${suNombre()} marque lo suyo, acá aparece en qué coinciden.</p><button data-hacer="opciones">Cambiar lo que marqué</button></section>`;
  if (o.respondio) return `<section class="tarjeta destacada"><h2>${suNombre()} ya marcó cuándo puede</h2><p>Marcá lo tuyo y vemos en qué coinciden.</p><button class="principal" data-hacer="opciones">Elegir cuándo y dónde</button></section>`;
  if (et.id === 'cerca') return `<section class="tarjeta destacada"><h2>¿Cuándo y dónde?</h2><p>Marcá todo lo que te sirva. No hace falta venir a una casa: también puede ser una plaza o un café.</p><button class="principal" data-hacer="opciones">Elegir cuándo y dónde</button></section>`;
  return '';
}

function loMio() {
  const E = D.estado, a = E.animos[yo()], t = E.temas[yo()], p = E.pausas[yo()], activa = p && p.hasta > ahora();
  if (!a && !t && !p) return '';
  return `<section class="tarjeta mia"><h2>Lo que mandaste</h2>${veOtro()}
    ${activa ? `<p class="cita">Necesito un tiempo. Hablamos ${nombreDia(diaDe(p.hasta), ahora())}.</p>` : ''}
    ${p && !p.extendida && !E.plan ? '<button class="texto" data-hacer="extender">Necesito un día más</button>' : ''}
    ${a ? `<p class="cita">${ANIMOS[a.tipo].dice}</p><button class="texto" data-hacer="sacarAnimo">Sacarlo</button>` : ''}
    ${t ? `${frase(t)}<button class="texto" data-hacer="sacarTema">Sacarlo</button>` : ''}</section>`;
}

function tarjetaAvisos() {
  if (conAvisos) return '';
  if (avisos.esIphone && !avisos.instalada) return `<section class="tarjeta"><h2>Para que te lleguen avisos</h2>${pasosIphone}</section>`;
  if (!avisos.puede) return '<section class="tarjeta"><h2>Sin avisos en este navegador</h2><p>Abrí la página en Chrome para recibirlos.</p></section>';
  return `<section class="tarjeta"><h2>Que te llegue un aviso</h2><p>Dice solamente "Tenés una novedad". Nadie que mire tu celular se entera de más.</p><button class="principal" data-hacer="activar">Activar avisos</button></section>`;
}
const pasosIphone = '<ol class="pasos"><li>Abrí esta página en Safari.</li><li>Tocá Compartir, el cuadrado con la flecha.</li><li>Elegí "Agregar a inicio".</li><li>Abrila desde el icono nuevo y entrá.</li></ol>';

function hoy() {
  const E = D.estado, et = etapa(), tiempo = !E.pausas[yo()];
  return `${cabecera(et)}${deLaOtraPersona(et)}${encuentro(et)}
    <section class="tarjeta"><h2>Decirle algo a ${suNombre()}</h2><p>Tocá una opción. Antes de mandarla te mostramos qué va a leer.</p>
      <div class="botones">${tiempo ? '<button data-hacer="pausa">Necesito un tiempo</button>' : ''}${Object.entries(ANIMOS).filter(([k]) => E.animos[yo()]?.tipo !== k).map(([k, a]) => `<button data-animo="${k}">${a.boton}</button>`).join('')}
      <button data-hacer="tema">Quiero que hablemos de…</button>${et.id === 'calma' || et.id === 'paso' ? '<button data-hacer="opciones">Proponer un encuentro</button>' : ''}</div></section>
    ${loMio()}${tarjetaAvisos()}
    <footer><button class="texto" data-hacer="ayuda">Quién ve cada cosa</button></footer>`;
}

/* ---------- Solo para mí ---------- */

function privado() {
  if (nota) return `<header class="cabeza corta"><h1>Solo para mí</h1>${soloYo}</header>
    <section><label for="nota" class="oculto">Tu nota</label><textarea id="nota" placeholder="Escribí todo, como te salga. Nadie lo va a leer.">${esc(nota.texto)}</textarea>
    <p id="guardada" class="chico" role="status">${nota.texto ? 'Guardado en este celular' : 'Se guarda sola, en este celular'}</p>
    <div class="fila"><button class="principal" data-hacer="cerrarNota">Listo</button><button data-hacer="copiarNota">Copiar</button><button data-hacer="borrarNota">Borrar</button></div></section>
    <section class="tarjeta"><h2>¿Querés contarle algo?</h2><p>Elegí una sola frase. El resto de lo que escribiste se queda acá.</p><button data-hacer="tema">Escribir la frase para ${suNombre()}</button></section>`;
  const notas = leerNotas();
  return `<header class="cabeza corta"><h1>Solo para mí</h1>${soloYo}
    <p>Descargate tranqui. Lo que escribas acá <strong>no se manda</strong>: queda en este celular y ${suNombre()} no lo puede ver.</p></header>
    <button class="principal ancho" data-hacer="nuevaNota">Escribir</button>
    ${notas.length ? `<ul class="notas">${notas.map((n) => `<li><button data-nota="${esc(n.id)}"><span>${esc(n.texto.trim().slice(0, 90))}</span><small>${fechaCorta(n.ts)}</small></button></li>`).join('')}</ul>` : ''}
    <p class="chico">Si borrás la app o los datos del navegador, estas notas se pierden. Con "Copiar" podés guardarlas en otro lado.</p>`;
}

/* ---------- La semana ---------- */

const respuesta = (r) => `${r.molesto ? `<p class="chico">Algo chiquito que me molestó</p><p class="cita">${esc(r.molesto)}</p>` : ''}${r.gusto ? `<p class="chico">Algo que me gustó</p><p class="cita">${esc(r.gusto)}</p>` : ''}`;

function semana() {
  const E = D.estado, k = E.semana, esta = E.semanas[k] || {}, mia = esta[yo()], b = borrador();
  const claves = Object.keys(E.semanas).sort().reverse();
  return `<header class="cabeza corta"><h1>La semana</h1><p>Una vez por semana, dos preguntas cortas. Decir lo chiquito a tiempo evita que se junte.</p></header>
    ${mia ? '' : `<section class="tarjeta"><h2>Tu semana</h2>${veOtro()}<form data-form="semana">
      <label for="molesto">¿Hay algo chiquito que te molestó?</label><textarea id="molesto" name="molesto" maxlength="300" rows="3">${esc(b.molesto)}</textarea>
      <label for="gusto">¿Algo que te gustó?</label><textarea id="gusto" name="gusto" maxlength="300" rows="3">${esc(b.gusto)}</textarea>
      <button class="principal">Mandar a ${suNombre()}</button></form></section>`}
    ${claves.map((c) => [otro(), yo()].filter((p) => E.semanas[c][p]).map((p) => { const r = E.semanas[c][p]; return `<section class="tarjeta ${p === yo() ? 'mia' : 'suya'}">
      <h2>${p === yo() ? 'Vos' : suNombre()}<small>${c === k ? 'esta semana' : 'semana del ' + fechaCorta(Date.parse(c + 'T15:00:00Z'))}</small></h2>${respuesta(r)}
      ${p === yo() ? (r.gracias ? `<p class="chico">${suNombre()} te agradeció que se lo cuentes.</p>` : '') : r.gracias ? '<p class="chico">Ya le agradeciste.</p>' : `<button data-gracias="${c}">Gracias por contarme</button>`}</section>`; }).join('')).join('')}`;
}
function borrador() { try { return JSON.parse(localStorage.getItem('nosotros.borrador')) || {}; } catch { return {}; } }

/* ---------- Acuerdos ---------- */

function acuerdos() {
  const A = D.estado.acuerdos, C = D.estado.charlas;
  const lista = (p) => A[p].length ? `<ul class="acuerdos">${A[p].map((a) => `<li><span>${esc(a.texto)}</span>${p === yo() ? `<button class="texto" data-borrar-acuerdo="${esc(a.id)}" aria-label="Borrar: ${esc(a.texto)}">Borrar</button>` : ''}</li>`).join('')}</ul>` : `<p class="chico">${p === yo() ? 'Todavía no escribiste ninguno.' : 'Todavía no escribió ninguno.'}</p>`;
  return `<header class="cabeza corta"><h1>Acuerdos</h1><p>Cada uno escribe los suyos, con sus palabras. Son para acordarse, no para pasar factura.</p></header>
    <section class="tarjeta mia"><h2>Yo me comprometo a</h2>${veOtro()}${lista(yo())}${A[yo()].length < 5 ? '<button data-hacer="acuerdo">Agregar</button>' : ''}</section>
    <section class="tarjeta suya"><h2>${suNombre()} se compromete a</h2>${lista(otro())}</section>
    ${C.length ? `<section class="tarjeta"><h2>Lo que quedó de cada charla</h2><ul class="charlas">${C.map((c) => `<li><small>${fechaCorta(c.ts)}</small>${esc(c.frase)}</li>`).join('')}</ul></section>` : ''}`;
}

/* ---------- Entrada ---------- */

let sinIcono = false;
function entrada() {
  if (avisos.esIphone && !avisos.instalada && !sinIcono) return `<section class="entrada"><img src="./img/icono-192.png" alt="" width="88" height="88"><h1>Primero, ponela en tu inicio</h1><p>En iPhone, los avisos llegan solo si la página está en la pantalla de inicio.</p>${pasosIphone}<button class="texto" data-hacer="sinIcono">Entrar igual, sin avisos</button></section>`;
  const nueva = localStorage.getItem('nosotros.conClave') ? modo === 'invitacion' : modo !== 'clave';
  return `<section class="entrada"><img src="./img/icono-192.png" alt="" width="88" height="88"><h1>Nosotros</h1><p>Un lugar tranquilo para ponerse de acuerdo y hablar en persona.</p>
    ${nueva ? `<form data-form="estrenar"><label for="codigo">Tu invitación</label><input id="codigo" name="codigo" autocomplete="off" autocapitalize="characters" spellcheck="false" maxlength="14" placeholder="XXXXX-XXXXX" required>${clavesNuevas}<p class="error" role="alert"></p><button class="principal">Crear mi clave y entrar</button></form><button class="texto" data-modo="clave">Ya tengo mi clave</button>`
    : `<form data-form="entrar"><label for="nombre">Tu nombre</label><input id="nombre" name="nombre" autocomplete="username" autocapitalize="words" spellcheck="false" maxlength="40" required>${campoClave('clave', 'Tu clave', 'current-password')}<p class="error" role="alert"></p><button class="principal">Entrar</button></form><button class="texto" data-modo="invitacion">Tengo una invitación</button>`}</section>`;
}
let modo = '';
const campoClave = (n, texto, tipo) => `<label for="${n}">${texto}</label><input id="${n}" name="${n}" type="password" autocomplete="${tipo}" autocapitalize="none" spellcheck="false" minlength="${tipo === 'new-password' ? 8 : 1}" maxlength="100" required>`;
const clavesNuevas = `${campoClave('clave', 'Creá tu clave', 'new-password')}${campoClave('repetida', 'Repetila', 'new-password')}<p class="chico">Mínimo 8 letras o números. Solo la sabés vos: no se la pases a nadie.</p>`;

// Para quien entró antes de que existieran las claves
function crearClave() {
  return `<section class="entrada"><img src="./img/icono-192.png" alt="" width="88" height="88"><h1>Creá tu clave</h1><p>Desde ahora cada uno entra con su propia clave.</p><form data-form="crearClave">${clavesNuevas}<p class="error" role="alert"></p><button class="principal">Guardar mi clave</button></form></section>`;
}
function claveNueva(d, f) {
  if (d.get('clave') === d.get('repetida')) return true;
  $('.error', f.closest('dialog') || f).textContent = 'Las dos claves no son iguales.'; return false;
}

/* ---------- Dibujar ---------- */

function dibujar(deFondo) {
  const adentro = !!(sesion.token && D && !D.sinClave);
  // No tocar la pantalla si se está escribiendo
  if (deFondo && pantalla.contains(document.activeElement) && /TEXTAREA|INPUT/.test(document.activeElement.tagName)) return;
  pestanas.hidden = !adentro;
  document.body.classList.toggle('noche', adentro && seccion === 'privado');
  $('meta[name=theme-color]').content = adentro && seccion === 'privado' ? '#1c2138' : '#e9eef3';
  for (const b of pestanas.children) b.toggleAttribute('aria-current', b.dataset.ir === seccion);
  if (!sesion.token) pantalla.innerHTML = entrada();
  else if (!D) pantalla.innerHTML = '<p class="vacia" role="status">Abriendo…</p>';
  else if (D.sinClave) pantalla.innerHTML = crearClave();
  else pantalla.innerHTML = { hoy, privado, semana, acuerdos }[seccion]();
}

function ir(s) { seccion = s; nota = null; dibujar(); scrollTo(0, 0); pantalla.focus({ preventScroll: true }); if (s !== 'privado') actualizar(); }

/* ---------- Hojas (ventanas de abajo) ---------- */

function abrirHoja(titulo, cuerpo) {
  hoja.innerHTML = `<h2 id="hoja-titulo">${titulo}</h2>${cuerpo}<p class="error" role="alert"></p>`;
  if (!hoja.open) hoja.showModal();
  hoja.scrollTop = 0;
}
function enHoja(t) { const e = $('.error', hoja); e.textContent = t; e.scrollIntoView({ block: 'nearest' }); }
const cerrar = '<button type="button" data-hacer="cerrar">Todavía no</button>';

function confirmar(texto, accion, datos, listo) {
  abrirHoja(`${suNombre()} va a leer`, `<blockquote>${texto}</blockquote><div class="fila"><button class="principal" id="si">Mandar</button>${cerrar}</div>`);
  $('#si').onclick = (e) => mandar(accion, datos, listo, e.currentTarget);
}

function turnosPosibles(desde = 0) {
  const r = [];
  for (let i = desde; i < desde + 6; i++) { const dia = diaMas(ahora(), i); const ts = Object.keys(FRANJAS).map((f) => `${dia}|${f}`).filter((t) => !terminoTurno(t, ahora())); if (ts.length) r.push([dia, ts]); }
  return r;
}
const grillaTurnos = (tipo, marcados, desde) => turnosPosibles(desde).map(([dia, ts]) => `<div class="dia"><span>${mayus(nombreDia(dia, ahora()).replace(/^el /, ''))}</span><div>${ts.map((t) => `<label class="ficha"><input type="${tipo}" name="turno" value="${t}" ${marcados.includes(t) ? 'checked' : ''}><span>${{ m: 'Mañana', t: 'Tarde', n: 'Noche' }[t.slice(-1)]}</span></label>`).join('')}</div></div>`).join('');
const grillaLugares = (tipo, marcados) => `<div class="fichas">${Object.entries(lugares(D.nombres)).map(([k, v]) => `<label class="ficha"><input type="${tipo}" name="lugar" value="${k}" ${marcados.includes(k) ? 'checked' : ''}><span>${esc(v)}</span></label>`).join('')}</div>`;

const hacer = {
  cerrar: () => hoja.close(),
  reintentar: () => { dibujar(); actualizar(false); },
  sinIcono: () => { sinIcono = true; dibujar(); },
  pausa() {
    const tarde = new Date(ahora() - 3 * 3600e3).getUTCHours() >= 20;
    abrirHoja('¿Cuánto tiempo necesitás?', `<p>Como mucho 2 días. ${suNombre()} va a saber qué día hablan, así la espera no pesa.</p><div class="botones">${[[0, 'Hasta hoy a la noche'], [1, 'Hasta mañana'], [2, '2 días']].slice(tarde ? 1 : 0).map(([n, t]) => `<button data-dias="${n}">${t}</button>`).join('')}</div>${cerrar}`);
  },
  extender() {
    const p = D.estado.pausas[yo()], desde = Math.max(1, Math.round((Date.parse(diaDe(p.hasta)) - Date.parse(diaDe(ahora()))) / 86400e3) + 1);
    abrirHoja('Un día más', `<p>Se puede una sola vez, y ya proponiendo cuándo y dónde hablar.</p><form data-form="extender">${grillaTurnos('radio', [], desde)}<h3>Dónde</h3>${grillaLugares('radio', [])}<div class="fila"><button class="principal">Pedir un día más</button>${cerrar}</div></form>`);
  },
  opciones() {
    const m = D.estado.opciones.mias || { turnos: [], lugares: [] };
    abrirHoja('¿Cuándo y dónde podés?', `<p>Marcá todo lo que te sirva. ${suNombre()} ve lo que marcaste recién cuando marque lo suyo.</p><form data-form="opciones">${grillaTurnos('checkbox', m.turnos)}<h3>Dónde</h3>${grillaLugares('checkbox', m.lugares)}<div class="fila"><button class="principal">Listo</button>${cerrar}</div></form>`);
  },
  tema() {
    const t = D.estado.temas[yo()] || {}, campo = (n, e, ej, req) => `<label for="t-${n}">${e}</label><input id="t-${n}" name="${n}" maxlength="${req ? 200 : 300}" value="${esc(t[n])}" placeholder="${ej}" ${req ? 'required' : ''} autocomplete="off">`;
    abrirHoja('Quiero que hablemos', `<p>Una frase alcanza. La charla es en persona.</p><form data-form="tema">${campo('tema', 'Quiero que hablemos de', 'lo que pasó el sábado', 1)}<p class="chico">Si te sirve, sumá esto:</p>${campo('senti', 'Me sentí', 'dejada de lado')}${campo('cuando', 'cuando', 'no me contestaste')}${campo('necesito', 'Necesito', 'que me escuches')}<div class="fila"><button class="principal">Ver cómo queda</button>${cerrar}</div></form>`);
  },
  acuerdo() { abrirHoja('Yo me comprometo a', `<p>Algo tuyo, concreto y que puedas cumplir. ${suNombre()} lo va a ver.</p><form data-form="acuerdo"><label for="acuerdo" class="oculto">Acuerdo</label><textarea id="acuerdo" name="texto" maxlength="160" rows="3" required placeholder="Avisarte en el día si algo me molesta"></textarea><div class="fila"><button class="principal">Agregar</button>${cerrar}</div></form>`); },
  hablamos() { abrirHoja('Qué bueno que hablaron', `<p>Si quieren, escriban juntos en una frase qué quedó. Se guarda en Acuerdos y la ven los dos. El resto de los avisos se borra.</p><form data-form="hablamos"><label for="frase">En qué quedaron (opcional)</label><textarea id="frase" name="frase" maxlength="300" rows="3"></textarea><div class="fila"><button class="principal">Cerrar la charla</button>${cerrar}</div></form>`); },
  cambiarPlan() { abrirHoja('¿Elegir otro momento?', `<p>Se borra el encuentro y los dos vuelven a marcar cuándo pueden.</p><div class="fila"><button class="principal" id="si">Sí, cambiar</button>${cerrar}</div>`); $('#si').onclick = (e) => mandar('cambiarPlan', {}, 'Listo. Marcá cuándo podés.', e.currentTarget); },
  sacarAnimo: (b) => mandar('sacarAnimo', {}, 'Listo, ya no se ve.', b),
  sacarTema: (b) => mandar('sacarTema', {}, 'Listo, ya no se ve.', b),
  nuevaNota() { nota = nuevaNota(); dibujar(); scrollTo(0, 0); $('#nota').focus(); },
  cerrarNota() { nota = null; dibujar(); scrollTo(0, 0); },
  async copiarNota() { try { await navigator.clipboard.writeText(nota.texto); decir('Copiado.'); } catch { $('#nota').select(); decir('Quedó seleccionado: tocá Copiar en el celular.'); } },
  borrarNota() { abrirHoja('¿Borrar esta nota?', `<p>No se puede recuperar.</p><div class="fila"><button class="principal" id="si">Borrar</button><button data-hacer="cerrar">Dejarla</button></div>`); $('#si').onclick = () => { borrarNota(nota.id); nota = null; hoja.close(); dibujar(); }; },
  async activar(b) {
    b.setAttribute('aria-busy', 'true');
    try { await avisos.activar(D.vapid); conAvisos = true; if (hoja.open) hoja.close(); dibujar(); decir('Avisos activados.'); } catch (e) { b.removeAttribute('aria-busy'); fallo(e); if (hoja.open) enHoja(e.message); }
  },
  async probar(b) { b.setAttribute('aria-busy', 'true'); try { await pedir('probar'); enHoja('Listo. Te tiene que llegar en unos segundos.'); } catch (e) { enHoja(e.message); } b.removeAttribute('aria-busy'); },
  ayuda() {
    abrirHoja('Quién ve cada cosa', `<dl><dt>Solo para mí</dt><dd>Solo vos. No sale de este celular, ni siquiera a internet.</dd>
      <dt>Lo que mandás, la semana y los acuerdos</dt><dd>Lo ven los dos. Se guarda en una planilla de Google privada, de quien armó la página.</dd>
      <dt>Cuándo y dónde podés</dt><dd>${suNombre()} ve que marcaste, pero no qué, hasta que marque lo suyo.</dd>
      <dt>Tu clave</dt><dd>Nadie la puede leer, ni en la planilla. Si aparece una sesión cerrada que no cerraste vos, cambiala.</dd>
      <dt>Los avisos</dt><dd>Dicen siempre lo mismo: "Tenés una novedad".</dd>
      <dt>Lo que nadie ve</dt><dd>Si leíste algo, cuándo entraste o cuánto tardaste en contestar. Eso no se guarda ni se muestra.</dd></dl>
      <div class="fila">${conAvisos ? '<button data-hacer="probar">Mandarme un aviso de prueba</button>' : ''}<button class="principal" data-hacer="cerrar">Entendido</button></div>
      <div class="fila"><button class="texto" data-hacer="cambiarClave">Cambiar mi clave</button><button class="texto" data-hacer="salir">Salir de este celular</button></div>`);
  },
  cambiarClave() { abrirHoja('Cambiar mi clave', `<p>Se cierra la página en cualquier otro celular donde hayas entrado.</p><form data-form="cambiarClave">${campoClave('actual', 'Clave actual', 'current-password')}${clavesNuevas}<div class="fila"><button class="principal">Cambiar</button>${cerrar}</div></form>`); },
  salir() { abrirHoja('¿Salir?', `<p>Dejan de llegarte avisos y para volver vas a necesitar tu clave. Tus notas privadas quedan guardadas en este celular.</p><div class="fila"><button class="principal" id="si">Salir</button><button data-hacer="cerrar">Quedarme</button></div>`); $('#si').onclick = async (e) => { e.currentTarget.setAttribute('aria-busy', 'true'); try { await pedir('salir'); } catch (x) { if (x instanceof Aviso) return enHoja(x.message); } sesion.borrar(); D = null; conAvisos = false; seccion = 'hoy'; hoja.close(); dibujar(); }; },
};

async function abrirSesion(accion, datos, f, b) {
  b.setAttribute('aria-busy', 'true'); $('.error', f).textContent = '';
  try {
    const r = await pedir(accion, {}, datos);
    sesion.guardar(r.token); localStorage.setItem('nosotros.conClave', '1'); modo = '';
    dibujar(); await actualizar(false);
    conAvisos = await avisos.activados(); if (conAvisos) avisos.renovar(); if (D) dibujar();
  } catch (e) { $('.error', f).textContent = e.message; b.removeAttribute('aria-busy'); }
}

const formularios = {
  entrar: (d, f, b) => abrirSesion('entrar', { nombre: d.get('nombre'), clave: d.get('clave') }, f, b),
  estrenar: (d, f, b) => claveNueva(d, f) && abrirSesion('estrenar', { codigo: d.get('codigo'), clave: d.get('clave') }, f, b),
  async crearClave(d, f, b) {
    if (!claveNueva(d, f)) return;
    b.setAttribute('aria-busy', 'true');
    try { await pedir('crearClave', { clave: d.get('clave') }); localStorage.setItem('nosotros.conClave', '1'); D.sinClave = false; localStorage.setItem('nosotros.ultimo', JSON.stringify(D)); envios++; dibujar(); decir('Clave guardada.'); }
    catch (e) { if (e instanceof SinSesion) return fallo(e); $('.error', f).textContent = e.message; b.removeAttribute('aria-busy'); }
  },
  async cambiarClave(d, f, b) {
    if (!claveNueva(d, f)) return;
    b.setAttribute('aria-busy', 'true');
    try { await pedir('cambiarClave', { actual: d.get('actual'), clave: d.get('clave') }); hoja.close(); decir('Clave cambiada.'); }
    catch (e) { if (e instanceof SinSesion) return fallo(e); enHoja(e.message); b.removeAttribute('aria-busy'); }
  },
  plan: (d, f, b) => mandar('plan', { turno: d.get('turno'), lugar: d.get('lugar') }, 'Quedó confirmado.', b),
  opciones: (d, f, b) => mandar('opciones', { turnos: d.getAll('turno'), lugares: d.getAll('lugar') }, 'Listo.', b),
  extender: (d, f, b) => mandar('extender', { turno: d.get('turno'), lugar: d.get('lugar') }, 'Listo, un día más.', b),
  tema(d) { const t = Object.fromEntries(['tema', 'senti', 'cuando', 'necesito'].map((k) => [k, d.get(k).trim()])); if (!t.tema) return enHoja('Falta completar de qué querés hablar.'); confirmar(frase(t), 'tema', t, 'Mandado.'); },
  async semana(d, f, b) { if (await mandar('semana', { molesto: d.get('molesto'), gusto: d.get('gusto') }, 'Mandado. Gracias por contarlo.', b)) localStorage.removeItem('nosotros.borrador'); },
  acuerdo: (d, f, b) => mandar('acuerdo', { texto: d.get('texto') }, 'Agregado.', b),
  hablamos: (d, f, b) => mandar('hablamos', { frase: d.get('frase') }, 'Charla cerrada.', b),
};

/* ---------- Eventos ---------- */

document.addEventListener('click', (e) => {
  const b = e.target.closest('button'); if (e.target === hoja) return hoja.close(); if (!b) return;
  const d = b.dataset;
  if (d.ir) ir(d.ir);
  else if (d.modo) { modo = d.modo; dibujar(); }
  else if (d.hacer) hacer[d.hacer](b);
  else if (d.animo) confirmar(`<p class="cita">${ANIMOS[d.animo].dice}</p>`, 'animo', { tipo: d.animo }, 'Mandado.');
  else if (d.dias) confirmar(`<p class="cita">Necesito un tiempo. Hablamos ${nombreDia(diaMas(ahora(), +d.dias), ahora())}.</p>`, 'pausa', { dias: +d.dias }, 'Mandado. Tomate tu tiempo.');
  else if (d.nota) { nota = leerNotas().find((n) => n.id === d.nota) || nuevaNota(); dibujar(); scrollTo(0, 0); }
  else if (d.gracias) mandar('gracias', { semana: d.gracias }, 'Le avisamos.', b);
  else if (d.borrarAcuerdo) mandar('borrarAcuerdo', { id: d.borrarAcuerdo }, 'Borrado.', b);
});
document.addEventListener('submit', (e) => { e.preventDefault(); const f = e.target; formularios[f.dataset.form](new FormData(f), f, e.submitter || $('button.principal', f)); });
pantalla.addEventListener('input', (e) => {
  if (e.target.id === 'nota') {
    nota.texto = e.target.value;
    try { guardarNota(nota); $('#guardada').textContent = 'Guardado en este celular'; } catch { $('#guardada').textContent = 'No se pudo guardar. Copiá el texto antes de salir.'; }
  }
  if (e.target.name === 'molesto' || e.target.name === 'gusto') localStorage.setItem('nosotros.borrador', JSON.stringify({ ...borrador(), [e.target.name]: e.target.value }));
});
document.addEventListener('visibilitychange', () => { if (!document.hidden) actualizar(); });
setInterval(() => { if (!document.hidden) actualizar(); }, 60000);

/* ---------- Arranque ---------- */

if (sesion.token) { try { D = JSON.parse(localStorage.getItem('nosotros.ultimo')); } catch { D = null; } }
dibujar();
actualizar();
avisos.registrar(() => actualizar()).then(avisos.activados).then((si) => { conAvisos = si; if (D) dibujar(true); if (si && sesion.token) avisos.renovar(); });
