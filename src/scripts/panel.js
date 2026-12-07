// Panel de contenido (/panel/, src/pages/panel/index.astro). App de una pantalla, sin librerías: pinta los formularios desde el esquema
// compartido (src/data/panel/esquema.js) y valida con su validar() mientras el cliente escribe (sin la lista de vetos: esa solo la aplica
// el Worker). Vistas por el hash: #inicio, #<colección>, #historial, #ayuda.
// · Real: lee y guarda por /panel/api/* (worker/index.js). Cada colección guarda su `sha`; el PUT lo manda como `base` y un 409 ofrece
//   recargar. Tras guardar consulta /estado cada 10 s mientras dura "Publicando…" (sin consultas con la página quieta).
// · Demostración (cfg.demo): los datos salen de /panel/datos/<id>.json y lo guardado va a localStorage (rf-panel:*): misma interfaz,
//   nada se publica. La publicación se simula (~9 s) para que el recorrido se vea completo.
// · Fotos: el navegador recorta (guía de encuadre) y prepara los 3 WebP de la ranura con canvas; la vista previa va en data: (la CSP solo
//   admite img-src 'self' data:). Real: POST /foto con los 3 en base64 (un commit). Demostración: se ven en el panel y no se suben.
// Confirmaciones con un aviso propio (Sí / No), nunca window.confirm. Aviso del navegador al salir con cambios sin guardar.
import { colecciones, coleccion, validar, RANURAS } from '../data/panel/esquema.js';
import { icono } from './panel-iconos.js';

const CFG = JSON.parse(document.getElementById('panel-cfg').textContent);
const DEMO = CFG.demo;
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const cuerpo = document.body;
const editor = $('#pn-editor');
const barra = $('#pn-barra');
const VISTAS = ['inicio', ...colecciones.map((c) => c.id), 'historial', 'ayuda'];

const S = {
  vista: null,
  cols: {},      // id → { servidor (lo publicado o guardado), borrador (lo que se edita), sha }
  tocados: {},   // id → Set de rutas que el cliente ya dejó (sus errores se muestran)
  intento: {},   // id → true tras pulsar Guardar (se muestran todos los errores)
  srv: {},       // id → errores que devolvió el Worker (400)
  abiertos: new Set(), // 'id:ruta' de los elementos abiertos en las listas de grupos
  previas: {},   // base de una foto nueva → data: de su versión chica (aún no está publicada)
  pub: { fase: 'quieto' }, // quieto | publicando | publicado | fallo
  ultima: null,  // fecha de la última publicación conocida
  guardando: false,
};

/* ---------- utilidades ---------- */
function h(tag, props = {}, ...hijos) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) {
    if (v == null || v === false) continue;
    if (k === 'class') el.className = v;
    else if (k === 'value' || k === 'checked') el[k] = v;
    else if (typeof v === 'function') el.addEventListener(k.slice(2), v);
    else el.setAttribute(k, v === true ? '' : String(v));
  }
  el.append(...hijos.flat(Infinity).filter((x) => x != null && x !== false && x !== ''));
  return el;
}
// replaceChildren sin los huecos (null, false, '', 0) que dejan los && de las vistas
const llenar = (el, ...hijos) => el.replaceChildren(...hijos.flat(Infinity).filter((x) => x != null && x !== false && x !== '' && x !== 0));
const ico = (n, s = 20, cls) => {
  const t = document.createElement('template');
  t.innerHTML = icono(n, s); // solo iconos propios (panel-iconos.js), nunca datos del cliente
  const svg = t.content.firstElementChild;
  if (cls) svg.classList.add(cls);
  return svg;
};
const partes = (ruta) => (ruta === '' ? [] : ruta.split('.'));
const leer = (o, ruta) => partes(ruta).reduce((x, k) => x?.[k], o);
function poner(o, ruta, v) {
  const p = partes(ruta);
  const ult = p.pop();
  p.reduce((x, k) => x[k], o)[ult] = v;
}
const unir = (r, k) => (r ? `${r}.${k}` : String(k));
const fid = (ruta) => `f-${ruta.replace(/\./g, '-')}`;
const dos = (n) => String(n).padStart(2, '0');
const copia = (x) => structuredClone(x);
const json = (x) => JSON.stringify(x);
const pausa = (ms) => new Promise((r) => setTimeout(r, ms));
const quieto = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
const ls = (k, v) => {
  try {
    if (v === undefined) return localStorage.getItem(k);
    if (v === null) localStorage.removeItem(k);
    else localStorage.setItem(k, v);
  } catch {}
  return null;
};
const fmtHora = new Intl.DateTimeFormat('es-VE', { hour: 'numeric', minute: '2-digit' });
const fmtDia = new Intl.DateTimeFormat('es-VE', { day: 'numeric', month: 'short' });
const cuando = (d) => {
  d = new Date(d);
  return d.toDateString() === new Date().toDateString() ? `hoy a las ${fmtHora.format(d)}` : `el ${fmtDia.format(d)} a las ${fmtHora.format(d)}`;
};
// hojas que cambian entre dos versiones (lo que dice la barra: "3 cambios sin guardar")
function cambios(a, b) {
  if (a === null || b === null || typeof a !== 'object' || typeof b !== 'object') return a === b ? 0 : 1;
  let n = 0;
  for (const k of new Set([...Object.keys(a), ...Object.keys(b)])) if (!k.startsWith('_')) n += cambios(a[k], b[k]);
  return n;
}
const sucia = (id) => !!S.cols[id] && json(S.cols[id].borrador) !== json(S.cols[id].servidor);
const algoSucio = () => colecciones.some((c) => sucia(c.id));

function anunciar(t) {
  const a = $('#pn-anuncio');
  a.textContent = '';
  setTimeout(() => (a.textContent = t), 40);
}

/* ---------- API (modo real) ---------- */
async function api(ruta, { metodo = 'GET', datos } = {}) {
  try {
    const r = await fetch(CFG.api + ruta, {
      method: metodo, cache: 'no-store', credentials: 'same-origin',
      headers: datos ? { 'Content-Type': 'application/json' } : undefined,
      body: datos && json(datos),
    });
    const x = await r.json().catch(() => ({}));
    if (r.status === 401) sesionVencida();
    else S.vencida = false;
    return { ...x, ok: r.ok && x.ok !== false, status: r.status, error: x.error || 'No pudimos completar la operación. Intente de nuevo en un momento.' };
  } catch {
    // sin red, o Access redirigió a su página de entrada (sesión vencida): la petición no llega
    return { ok: false, status: 0, error: 'No pudimos conectar con el panel. Revise su conexión; si dejó el panel abierto mucho tiempo, vuelva a entrar.' };
  }
}

function sesionVencida() {
  if (S.vencida) return;
  S.vencida = true;
  aviso({
    error: true, ms: 0, titulo: 'Su sesión venció',
    texto: 'Entre de nuevo en la pestaña que se abre y vuelva aquí: sus cambios sin guardar siguen en esta.',
    accion: { texto: 'Entrar de nuevo', href: location.href.split('#')[0] },
  });
}

async function cargar(id) {
  if (S.cols[id]) return S.cols[id];
  let datos, sha = null;
  if (DEMO) {
    const guardado = ls(`rf-panel:${id}`);
    if (guardado) datos = JSON.parse(guardado);
    else {
      const r = await fetch(`${CFG.datos}${id}.json`, { cache: 'no-store' }).catch(() => null);
      if (!r?.ok) throw new Error('No pudimos leer los datos de la demostración. Recargue la página.');
      datos = await r.json();
    }
  } else {
    const r = await api(`coleccion/${id}`);
    if (!r.ok) throw new Error(r.error);
    ({ datos, sha } = r);
  }
  return (S.cols[id] = { servidor: datos, borrador: copia(datos), sha });
}

/* ---------- avisos (toasts) ---------- */
function aviso({ titulo, texto, error, accion, ms = 6000 }) {
  const cerrar = () => el.remove();
  const el = h('div', { class: `pn-aviso${error ? ' pn-aviso--error' : ''}`, 'data-theme': 'dark', role: error ? 'alert' : null },
    h('div', { class: 'pn-aviso__cab' },
      h('span', { class: 'pn-aviso__ico' }, ico(error ? 'aviso' : 'check', 16)),
      h('div', { class: 'pn-aviso__txt' }, h('p', { class: 'pn-aviso__titulo' }, titulo), texto && h('p', { class: 'pn-aviso__desc' }, texto)),
      h('button', { class: 'pn-ib', type: 'button', onclick: cerrar }, ico('cerrar', 18), h('span', { class: 'sr-only' }, 'Cerrar aviso'))),
    accion && h('div', { class: 'pn-aviso__acciones' },
      accion.href
        ? h('a', { class: 'pn-btn pn-btn--si', href: accion.href, target: '_blank', rel: 'noopener noreferrer' }, accion.texto, h('span', { class: 'sr-only' }, ' (se abre en una pestaña nueva)'))
        : h('button', { class: 'pn-btn pn-btn--si', type: 'button', onclick: () => { cerrar(); accion.alPulsar(); } }, accion.texto)));
  const caja = $('#pn-avisos');
  $$('.pn-aviso:not([role="alertdialog"])', caja).slice(0, -1).forEach((x) => x.remove()); // como mucho 2 a la vez
  caja.append(el);
  if (!error) anunciar(`${titulo}. ${texto ?? ''}`);
  if (ms) setTimeout(cerrar, ms);
}

// Confirmación: aviso con "Sí, …" / "No" (Escape = No). Vuelve el foco a donde estaba.
function confirmar({ titulo, texto, si, no = 'No', icono: i = 'ayuda' }, alSi) {
  S.confirmacion?.(false);
  const previo = document.activeElement;
  const id = `pn-c${Date.now()}`;
  const btnSi = h('button', { class: 'pn-btn pn-btn--si', type: 'button' }, si);
  const btnNo = h('button', { class: 'pn-btn pn-btn--no', type: 'button' }, no);
  const el = h('div', { class: 'pn-aviso', 'data-theme': 'dark', role: 'alertdialog', 'aria-modal': 'false', 'aria-labelledby': `${id}t`, 'aria-describedby': texto ? `${id}d` : null },
    h('div', { class: 'pn-aviso__cab' },
      h('span', { class: 'pn-aviso__ico' }, ico(i, 16)),
      h('div', { class: 'pn-aviso__txt' }, h('p', { class: 'pn-aviso__titulo', id: `${id}t` }, titulo), texto && h('p', { class: 'pn-aviso__desc', id: `${id}d` }, texto))),
    h('div', { class: 'pn-aviso__acciones' }, btnSi, btnNo));
  const esc = (e) => { if (e.key === 'Escape') { e.preventDefault(); cerrar(false); } };
  const cerrar = (ok) => {
    el.remove();
    S.confirmacion = null;
    document.removeEventListener('keydown', esc, true);
    if (previo?.isConnected) previo.focus({ preventScroll: true });
    if (ok) alSi();
  };
  btnSi.addEventListener('click', () => cerrar(true));
  btnNo.addEventListener('click', () => cerrar(false));
  document.addEventListener('keydown', esc, true);
  S.confirmacion = cerrar;
  $('#pn-avisos').append(el);
  btnSi.focus({ preventScroll: true });
}

/* ---------- estado de publicación (barra superior) ---------- */
function fase() {
  if (S.pub.fase === 'publicando' || S.pub.fase === 'fallo') return S.pub.fase;
  if (algoSucio()) return 'sucio';
  return S.pub.fase === 'publicado' ? 'publicado' : 'quieto';
}
function contenidoEstado(f) {
  const punto = h('span', { class: 'pn-estado__punto', 'aria-hidden': 'true' });
  const extra = (t) => h('span', { class: 'pn-estado__extra' }, t);
  if (f === 'publicando') return [punto, h('span', {}, 'Publicando…'), extra('~2 min'), h('span', { class: 'pn-estado__barra', 'aria-hidden': 'true' }, h('i'))];
  if (f === 'fallo') return [punto, h('span', {}, 'No se pudo publicar'), extra('avise a Kindra Project')];
  if (f === 'sucio') return [punto, h('span', {}, 'Cambios sin guardar')];
  if (f === 'publicado')
    return [h('span', { class: 'pn-estado__ico' }, ico('check', 16)), h('span', {}, 'Publicado'),
      h('a', { href: CFG.web, target: '_blank', rel: 'noopener noreferrer' }, 'Ver la web', h('span', { class: 'sr-only' }, ' (se abre en una pestaña nueva)'))];
  return [punto, h('span', {}, 'Sin cambios'), S.ultima && extra(`publicado ${cuando(S.ultima)}`)];
}
function pintarEstado() {
  const el = $('#pn-estado');
  const f = fase();
  const clave = `${f}${S.pub.desde ?? ''}${S.ultima ?? ''}`;
  if (el.dataset.clave === clave) return; // sin repintar: la barra de "Publicando…" sigue y la región viva no repite
  el.dataset.clave = clave;
  el.dataset.fase = f;
  llenar(el, contenidoEstado(f));
}

function publicar(commit) {
  clearTimeout(S.sondeo);
  S.pub = { fase: 'publicando', desde: Date.now(), commit };
  actualizar();
  S.sondeo = setTimeout(DEMO ? () => fin('publicado') : sondear, DEMO ? 9000 : 12000);
}
async function sondear() {
  if (S.pub.fase !== 'publicando') return;
  const r = await api('estado');
  const d = r.ok && r.deploy;
  if (d?.estado === 'publicado') return fin('publicado', d.fecha);
  if (d?.estado === 'fallo') return fin('fallo');
  // sin permiso de Actions (deploy null) no se puede saber: pasados ~2,5 min se da por publicado
  if (r.ok && !r.deploy && Date.now() - S.pub.desde > 150e3) return fin('publicado');
  if (Date.now() - S.pub.desde > 15 * 60e3) return fin('fallo');
  S.sondeo = setTimeout(sondear, 10000);
}
function fin(f, fecha) {
  S.pub = { fase: f };
  if (f === 'publicado') {
    S.ultima = fecha ? new Date(fecha) : new Date();
    aviso({
      titulo: DEMO ? 'Publicado (demostración)' : 'Publicado',
      texto: DEMO ? 'En la versión real, aquí la web ya muestra el cambio.' : 'Los cambios ya están en la web. Recárguela para verlos.',
      accion: { texto: 'Ver la web', href: CFG.web },
    });
  } else aviso({ error: true, ms: 0, titulo: 'No se pudo publicar', texto: 'Los cambios quedaron guardados, pero la web no se actualizó. Avise a Kindra Project.' });
  actualizar();
  if (S.vista === 'inicio') pintar(vistaInicio());
}

/* ---------- navegación ---------- */
const btnMenu = $('#pn-abrir-menu');
const principal = $('#pn-principal');
function abrirMenu() {
  cuerpo.classList.add('menu-abierto');
  btnMenu.setAttribute('aria-expanded', 'true');
  principal.inert = true;
  ($('.pn-nav__item[aria-current="page"]') ?? $('.pn-nav__item')).focus();
}
function cerrarMenu(volver) {
  if (!cuerpo.classList.contains('menu-abierto')) return;
  cuerpo.classList.remove('menu-abierto');
  btnMenu.setAttribute('aria-expanded', 'false');
  principal.inert = false;
  if (volver) btnMenu.focus();
}
btnMenu.addEventListener('click', abrirMenu);
$('#pn-velo').addEventListener('click', () => cerrarMenu(true));
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape' && cuerpo.classList.contains('menu-abierto')) cerrarMenu(true);
  if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's' && coleccion(S.vista)) { e.preventDefault(); if (sucia(S.vista)) guardar(S.vista); }
});

function pintar(nodo) {
  editor.replaceChildren(nodo);
  editor.scrollTop = 0;
}
async function ir(v, { foco = true } = {}) {
  cerrarMenu();
  S.vista = v;
  for (const a of $$('[data-vista]')) a.dataset.vista === v ? a.setAttribute('aria-current', 'page') : a.removeAttribute('aria-current');
  const col = coleccion(v);
  document.title = `${col?.etiqueta ?? { inicio: 'Inicio', ayuda: 'Ayuda', historial: 'Historial' }[v]} · Panel · Refridi, C.A.`;
  if (v === 'inicio') pintar(vistaInicio());
  else if (v === 'ayuda') pintar($('#pn-ayuda').content.cloneNode(true));
  else if (v === 'historial') pintar(vistaHistorial());
  else {
    if (!S.cols[v]) pintar(esqueleto());
    try { await cargar(v); } catch (e) { if (S.vista === v) pintar(vistaError(e.message, () => ir(v))); actualizar(); return; }
    if (S.vista !== v) return;
    pintar(vistaColeccion(v));
  }
  actualizar();
  if (foco) $('.pn-h1', editor)?.focus({ preventScroll: true });
}
// solo los hash de las vistas: el "Saltar al editor" (#pn-editor) no cambia de vista
addEventListener('hashchange', () => {
  const v = location.hash.slice(1);
  if (VISTAS.includes(v)) ir(v);
});
addEventListener('beforeunload', (e) => {
  if (algoSucio()) { e.preventDefault(); e.returnValue = ''; }
});

// tras cada cambio: barra de guardar, puntos de la barra lateral, estado
function actualizar() {
  for (const c of colecciones) {
    const p = $(`[data-vista="${c.id}"] .pn-nav__punto`);
    if (p) p.hidden = !sucia(c.id);
  }
  pintarEstado();
  const col = coleccion(S.vista);
  const c = col && S.cols[S.vista];
  barra.hidden = !c;
  if (!c) return;
  const n = cambios(c.borrador, c.servidor);
  barra.classList.toggle('es-limpio', !n);
  $('#pn-guardar').disabled = !n || S.guardando;
  $('#pn-descartar').disabled = !n || S.guardando;
  $('#pn-guardar span').textContent = S.guardando ? 'Guardando…' : 'Guardar y publicar';
  llenar($('#pn-barra-txt'), (n
    ? [h('span', { class: 'pn-nav__punto', 'aria-hidden': 'true' }), h('span', {}, h('strong', {}, `${n} ${n === 1 ? 'cambio sin guardar' : 'cambios sin guardar'}`), ` en ${col.etiqueta}`)]
    : [h('span', {}, `Sin cambios en ${col.etiqueta}. `, S.vista === 'fotos' ? 'Las fotos nuevas se publican al subirlas.' : 'Lo que escriba se publica al pulsar «Guardar y publicar».')]));
}

/* ---------- vistas comunes ---------- */
function cabecera({ eyebrow, titulo, lead, enlace }) {
  return h('header', { class: 'pn-cab' },
    h('div', { class: 'pn-cab__txt' },
      h('p', { class: 'pn-eyebrow' }, eyebrow),
      h('h1', { class: 'pn-h1', tabindex: '-1' }, titulo),
      lead && h('p', { class: 'pn-lead' }, lead)),
    enlace && h('a', { class: 'pn-btn pn-btn--sec', href: enlace, target: '_blank', rel: 'noopener noreferrer' },
      h('span', {}, 'Ver en la web'), ico('externo', 18), h('span', { class: 'sr-only' }, ' (se abre en una pestaña nueva)')));
}
const escarcha = (cls) => {
  const s = $('.pn-lado__escarcha').cloneNode(true);
  s.setAttribute('class', cls);
  return s;
};
const pasos = (lista) => h('ol', { class: 'pn-pasos', role: 'list' }, lista.map((t, i) => h('li', {}, h('span', { class: 'pn-pasos__n', 'aria-hidden': 'true' }, String(i + 1)), h('p', {}, t))));
const esqueleto = () => h('div', { class: 'pn-vista' }, h('div', { class: 'pn-esqueleto', 'aria-busy': 'true' }, h('i'), h('i'), h('i'), h('span', { class: 'sr-only' }, 'Cargando…')));
const vistaError = (msj, reintentar) => h('div', { class: 'pn-pantalla' },
  h('section', { class: 'pn-placa' },
    h('p', { class: 'pn-eyebrow' }, 'No se pudo cargar'),
    h('h1', { class: 'pn-h1', tabindex: '-1' }, 'Algo no respondió'),
    h('p', {}, msj),
    h('button', { class: 'pn-btn pn-btn--pri', type: 'button', onclick: reintentar }, 'Intentar de nuevo')));

function vistaInicio() {
  const hora = new Date().getHours();
  const tarjetas = colecciones.map((c) => h('li', {},
    h('div', { class: 'pn-tarjeta' },
      h('div', { class: 'pn-tarjeta__cab' },
        h('span', { class: 'pn-tarjeta__ico' }, ico(c.id, 20)),
        h('h2', {}, h('a', { href: `#${c.id}` }, c.etiqueta)),
        ico('flecha', 18, 'pn-tarjeta__flecha')),
      h('div', {}, h('p', {}, c.descripcion), sucia(c.id) && h('p', { class: 'pn-tarjeta__sucio' }, 'Cambios sin guardar')))));
  const f = fase();
  const pub = h('section', { class: 'pn-placa-dark', 'data-theme': 'dark' }, escarcha('pn-placa-dark__escarcha'),
    h('h2', {}, 'Publicación'),
    h('p', { class: 'pn-pub__estado', 'data-fase': f }, h('span', { class: 'pn-estado__punto', 'aria-hidden': 'true' }),
      { quieto: 'Todo publicado', sucio: 'Hay cambios sin guardar', publicando: 'Publicando… ~2 min', publicado: 'Publicado', fallo: 'No se pudo publicar' }[f]),
    h('p', {}, S.ultima ? `Última publicación: ${cuando(S.ultima)}.` : DEMO ? 'En la demostración nada se publica: pruebe con confianza.' : 'Al guardar, la web se reconstruye y se publica sola.'),
    h('a', { class: 'pn-btn pn-btn--claro', href: CFG.web, target: '_blank', rel: 'noopener noreferrer' }, 'Ver la web', ico('externo', 18), h('span', { class: 'sr-only' }, ' (se abre en una pestaña nueva)')));
  const como = h('section', { class: 'pn-placa' }, h('h2', { class: 'pn-placa__titulo' }, 'Cómo funciona'),
    pasos(['Elija qué cambiar: textos, servicios, cursos, productos o fotos.', 'Escriba encima del texto actual o suba una foto nueva.', 'Pulse «Guardar y publicar»: en unos 2 minutos está en la web.']));
  return h('div', { class: 'pn-vista' },
    cabecera({ eyebrow: 'Inicio', titulo: hora < 12 ? 'Buenos días' : hora < 19 ? 'Buenas tardes' : 'Buenas noches', lead: 'Aquí cambia los textos, las fotos, los cursos y los productos de refridi.com.ve. Elija una sección para empezar.' }),
    h('div', { class: 'pn-inicio' }, h('ul', { class: 'pn-tarjetas', role: 'list' }, tarjetas), h('div', { class: 'pn-inicio__lado' }, pub, como)));
}

function vistaHistorial() {
  const lista = h('div', {}, h('p', { class: 'pn-ayuda' }, 'Cargando…'));
  const placa = h('section', { class: 'pn-placa' }, h('h2', { class: 'pn-placa__titulo' }, 'Últimos cambios', h('small', {}, DEMO ? 'En esta demostración' : 'Guardados desde el panel')), lista);
  const mostrar = (cambios) => lista.replaceChildren(cambios.length
    ? h('ol', { class: 'pn-hist', role: 'list' }, cambios.map((c) => h('li', {},
      h('span', { class: 'pn-hist__ico' }, ico(colecciones.find((x) => c.cambio.startsWith(x.etiqueta))?.id ?? 'historial', 18)),
      h('div', {}, h('p', { class: 'pn-hist__que' }, c.cambio), h('p', { class: 'pn-hist__quien' }, c.correo)),
      h('time', { class: 'pn-hist__cuando', datetime: c.fecha }, cuando(c.fecha)))))
    : h('div', { class: 'pn-vacio' }, ico('historial', 32), h('p', {}, 'Todavía no hay cambios. Cuando guarde algo desde el panel, aparecerá aquí con la fecha y quién lo hizo.')));
  if (DEMO) mostrar(JSON.parse(ls('rf-panel:historial') ?? '[]'));
  else api('historial').then((r) => (r.ok ? mostrar(r.cambios) : lista.replaceChildren(h('p', { class: 'pn-nota pn-nota--error' }, r.error))));
  return h('div', { class: 'pn-vista' }, cabecera({ eyebrow: 'Panel', titulo: 'Historial', lead: 'Qué se cambió, cuándo y desde qué correo. Los cambios más nuevos van primero.' }), h('div', { class: 'pn-cuerpo' }, h('div', { class: 'pn-form' }, placa)));
}

/* ---------- colección: formulario desde el esquema ---------- */
function vistaColeccion(id) {
  const col = coleccion(id);
  const n = colecciones.indexOf(col) + 1;
  let placas = [];
  if (id === 'fotos') placas = [h('section', { class: 'pn-placa pn-tira', 'aria-label': 'Cómo cambiar una foto' }, pasos(PASOS_FOTO)), vistaFotos()];
  else {
    const sueltos = col.campos.filter((f) => !f.fijo && f.tipo !== 'grupo' && f.tipo !== 'lista-de-grupos');
    for (const f of col.campos) {
      if (f.fijo) continue;
      if (f.tipo === 'grupo') placas.push(placa(f.id, f.etiqueta, campos(id, f.campos, f.id)));
      else if (f.tipo === 'lista-de-grupos') placas.push(placa(f.id, f.etiqueta, [listaGrupos(id, f, f.id)], resumenLista(f, leer(S.cols[id].borrador, f.id).length)));
      else if (f === sueltos[0]) placas.push(placa('general', 'Textos generales', campos(id, sueltos, '')));
    }
  }
  const vista = h('div', { class: 'pn-vista' },
    cabecera({ eyebrow: `Contenido de la web · ${n} de ${colecciones.length}`, titulo: col.etiqueta, lead: col.descripcion, enlace: CFG.paginas[id] }),
    h('div', { class: `pn-cuerpo${id === 'fotos' ? ' pn-cuerpo--ancho' : ''}` }, h('div', { class: 'pn-form' }, placas), id !== 'fotos' && riel(id, placas)));
  marcarErrores(id, vista);
  return vista;
}
const PASOS_FOTO = ['Pulse «Cambiar foto», elíjala y encuádrela en el recuadro.', 'Escriba qué se ve en la foto: lo leen Google y quien no puede verla.', 'Al subirla se publica sola en unos 2 minutos.'];
const resumenLista = (f, n) => (f.fija ? `${n} · no se agregan ni se quitan` : `${n} de ${f.maxItems} como máximo`);

function placa(clave, titulo, hijos, nota) {
  const pid = `t-${clave}`;
  return h('section', { class: 'pn-placa', id: pid, 'aria-labelledby': `${pid}-h`, 'data-titulo': titulo },
    h('h2', { class: 'pn-placa__titulo', id: `${pid}-h`, tabindex: '-1' }, titulo, nota && h('small', {}, nota)),
    hijos);
}

function riel(id, placas) {
  const enlaces = placas.filter((p) => p.dataset.titulo).map((p) => h('li', {},
    h('a', { href: `#${p.id}`, onclick: (e) => { e.preventDefault(); p.scrollIntoView({ block: 'start', behavior: quieto() ? 'auto' : 'smooth' }); p.querySelector('h2').focus({ preventScroll: true }); } }, p.dataset.titulo)));
  const ayuda = ['Cambie lo que necesite: el punto rojo marca lo que falta guardar.', 'Pulse «Guardar y publicar» y confirme.', 'En unos 2 minutos la web muestra el cambio.'];
  return h('aside', { class: 'pn-riel', 'aria-label': 'Guía de la sección' },
    enlaces.length > 1 && h('nav', { class: 'pn-indice', 'aria-label': 'Grupos de esta sección' }, h('p', { class: 'pn-indice__titulo' }, 'En esta sección'), h('ul', { role: 'list' }, enlaces)),
    h('section', { class: 'pn-placa-dark', 'data-theme': 'dark' }, escarcha('pn-placa-dark__escarcha'), h('h2', {}, 'Cómo se publica'), pasos(ayuda)));
}

const corto = (c) => c.tipo === 'interruptor' || c.tipo === 'selección' || (c.tipo === 'texto' && c.max <= 12);
function campos(id, lista, base) {
  const out = [];
  let fila = null;
  for (const c of lista) {
    if (c.fijo) continue;
    const el = campo(id, c, unir(base, c.id));
    if (corto(c)) {
      if (!fila) out.push((fila = h('div', { class: 'pn-fila' })));
      fila.append(el);
    } else {
      fila = null;
      out.push(el);
    }
  }
  return out;
}
function campo(id, c, ruta) {
  if (c.tipo === 'grupo') return h('fieldset', { class: 'pn-sub' }, h('legend', {}, c.etiqueta), campos(id, c.campos, ruta));
  if (c.tipo === 'lista') return campoLista(id, c, ruta);
  if (c.tipo === 'lista-de-grupos') return listaGrupos(id, c, ruta);
  if (c.tipo === 'interruptor') return campoSwitch(id, c, ruta);
  if (c.tipo === 'selección') return campoSelect(id, c, ruta);
  return campoTexto(id, c, ruta);
}
const error = (i) => h('p', { class: 'pn-error', id: `${i}-e`, hidden: true });
const ayudaDe = (c, i) => c.ayuda && h('p', { class: 'pn-ayuda', id: `${i}-a` }, c.ayuda);
const describe = (...ids) => ids.filter(Boolean).join(' ');

function campoTexto(id, c, ruta) {
  const b = S.cols[id].borrador;
  const i = fid(ruta);
  const tipo = { correo: 'email', url: 'url', teléfono: 'tel' }[c.tipo] ?? 'text';
  const props = {
    class: 'pn-control', id: i, value: leer(b, ruta) ?? '', maxlength: c.max, 'data-foco': ruta, 'aria-required': c.requerido ? 'true' : null,
    'aria-describedby': describe(c.ayuda && `${i}-a`, c.max && `${i}-c`, `${i}-e`), spellcheck: tipo === 'text' ? 'true' : 'false',
  };
  // texto largo (más de 70 caracteres): textarea de una sola línea que crece (Enter no salta de línea), para leerlo entero
  const linea = c.tipo === 'texto' && c.max > 70;
  const control = c.tipo === 'párrafo' || linea
    ? h('textarea', { ...props, rows: linea ? 1 : 2, class: linea ? 'pn-control pn-control--linea' : 'pn-control' })
    : h('input', { ...props, type: tipo, autocomplete: 'off' });
  if (linea) control.addEventListener('keydown', (e) => e.key === 'Enter' && e.preventDefault());
  const cuenta = c.max && h('span', { class: 'pn-cuenta', id: `${i}-c` });
  const contar = () => {
    if (!cuenta) return;
    const n = control.value.length;
    cuenta.replaceChildren(`${n}/${c.max}`, h('span', { class: 'sr-only' }, ' caracteres'));
    cuenta.classList.toggle('pn-cuenta--cerca', n >= c.max * 0.9);
  };
  contar();
  control.addEventListener('input', () => {
    if (linea && /[\r\n]/.test(control.value)) control.value = control.value.replace(/[\r\n]+/g, ' ');
    poner(b, ruta, control.value);
    contar();
    cambio(id, ruta);
  });
  control.addEventListener('blur', () => tocar(id, ruta));
  return h('div', { class: 'pn-campo', 'data-ruta': ruta },
    h('div', { class: 'pn-campo__cab' }, h('label', { class: 'pn-label', for: i }, c.etiqueta, !c.requerido && h('span', { class: 'pn-opc' }, ' · opcional')), cuenta),
    control, ayudaDe(c, i), error(i));
}

function campoSwitch(id, c, ruta) {
  const b = S.cols[id].borrador;
  const i = fid(ruta);
  const inp = h('input', { type: 'checkbox', role: 'switch', id: i, checked: !!leer(b, ruta), 'data-foco': ruta, 'aria-describedby': describe(c.ayuda && `${i}-a`) || null });
  inp.addEventListener('change', () => { poner(b, ruta, inp.checked); cambio(id, ruta); });
  return h('div', { class: 'pn-campo', 'data-ruta': ruta }, h('label', { class: 'pn-switch' }, inp, h('span', { class: 'pn-switch__txt' }, c.etiqueta)), ayudaDe(c, i), error(i));
}

function campoSelect(id, c, ruta) {
  const b = S.cols[id].borrador;
  const i = fid(ruta);
  const sel = h('select', { id: i, 'data-foco': ruta, 'aria-describedby': describe(c.ayuda && `${i}-a`, `${i}-e`) }, c.opciones.map((o, k) => h('option', { value: String(k) }, o.etiqueta)));
  sel.value = String(Math.max(0, c.opciones.findIndex((o) => o.valor === (leer(b, ruta) ?? null))));
  sel.addEventListener('change', () => { poner(b, ruta, c.opciones[+sel.value].valor); cambio(id, ruta); });
  return h('div', { class: 'pn-campo', 'data-ruta': ruta }, h('label', { class: 'pn-label', for: i }, c.etiqueta), h('div', { class: 'pn-select' }, sel), ayudaDe(c, i), error(i));
}

const rango = (c, n) => (c.minItems != null && c.maxItems != null ? `${n} · de ${c.minItems} a ${c.maxItems}` : String(n));
function botonIco(nombre, etiqueta, desactivado, alPulsar, foco, peligro) {
  return h('button', { class: `pn-ib${peligro ? ' pn-ib--peligro' : ''}`, type: 'button', disabled: desactivado, 'data-foco': foco, onclick: alPulsar },
    ico(nombre, 20), h('span', { class: 'sr-only' }, etiqueta));
}
// foco tras mover: el mismo botón en la posición nueva, o el contrario si quedó en un extremo
const focoMover = (ruta, k, n, d) => {
  let b = d < 0 ? 'subir' : 'bajar';
  if (b === 'subir' && k === 0) b = 'bajar';
  if (b === 'bajar' && k === n - 1) b = 'subir';
  return `${ruta}|${b}|${k}`;
};

function campoLista(id, c, ruta) {
  const arr = leer(S.cols[id].borrador, ruta);
  const i = fid(ruta);
  const n = arr.length;
  const filas = arr.map((x, k) => {
    const r = unir(ruta, k);
    const fi = fid(r);
    const control = h('input', { class: 'pn-control', id: fi, value: x, maxlength: c.max, autocomplete: 'off', 'data-foco': r, 'aria-label': `${c.etiqueta}: línea ${k + 1} de ${n}`, 'aria-describedby': `${fi}-e` });
    control.addEventListener('input', () => { arr[k] = control.value; cambio(id, r); });
    control.addEventListener('blur', () => tocar(id, r));
    return h('li', { class: 'pn-lista__item', 'data-ruta': r },
      h('span', { class: 'pn-n', 'aria-hidden': 'true' }, dos(k + 1)), control,
      h('div', { class: 'pn-ops' },
        botonIco('subir', `Subir la línea ${k + 1}`, k === 0, () => mover(id, arr, ruta, k, -1), `${ruta}|subir|${k}`),
        botonIco('bajar', `Bajar la línea ${k + 1}`, k === n - 1, () => mover(id, arr, ruta, k, 1), `${ruta}|bajar|${k}`),
        botonIco('quitar', `Quitar la línea ${k + 1}`, n <= (c.minItems ?? 0), () => {
          arr.splice(k, 1);
          rehacer(id, n - 1 > k ? `${ruta}|quitar|${k}` : `${ruta}|agregar`, `Línea ${k + 1} quitada.`);
        }, `${ruta}|quitar|${k}`, true)),
      error(fi));
  });
  return h('fieldset', { class: 'pn-lista', 'data-ruta': ruta, 'aria-describedby': describe(c.ayuda && `${i}-a`, `${i}-e`) },
    h('legend', {}, h('span', { class: 'pn-label' }, c.etiqueta), h('span', { class: 'pn-cuenta' }, rango(c, n))),
    ayudaDe(c, i),
    h('ol', { role: 'list' }, filas),
    h('button', {
      class: 'pn-btn pn-btn--txt pn-agregar', type: 'button', 'data-foco': `${ruta}|agregar`, disabled: c.maxItems != null && n >= c.maxItems,
      onclick: () => { arr.push(''); rehacer(id, unir(ruta, n), 'Línea agregada.'); },
    }, ico('mas', 18), h('span', {}, 'Agregar línea')),
    error(i));
}
function mover(id, arr, ruta, k, d) {
  [arr[k], arr[k + d]] = [arr[k + d], arr[k]];
  // los elementos abiertos de una lista de grupos se mueven con su contenido
  const a = S.abiertos.has(`${id}:${unir(ruta, k)}`), b = S.abiertos.has(`${id}:${unir(ruta, k + d)}`);
  S.abiertos[a ? 'add' : 'delete'](`${id}:${unir(ruta, k + d)}`);
  S.abiertos[b ? 'add' : 'delete'](`${id}:${unir(ruta, k)}`);
  rehacer(id, focoMover(ruta, k + d, arr.length, d), `Movido a la posición ${k + d + 1} de ${arr.length}.`);
}

function nuevo(lista) {
  const o = {};
  for (const c of lista) {
    if (c.fijo) continue;
    o[c.id] = c.tipo === 'lista' ? [] : c.tipo === 'grupo' ? nuevo(c.campos) : c.tipo === 'interruptor' ? false : c.tipo === 'selección' ? c.opciones[0].valor : '';
  }
  return o;
}

function listaGrupos(id, f, ruta) {
  const arr = leer(S.cols[id].borrador, ruta);
  const n = arr.length;
  return h('div', { class: 'pn-grupos', 'data-ruta': ruta },
    h('ol', { class: 'pn-items', role: 'list' }, arr.map((x, k) => itemGrupo(id, f, arr, ruta, k))),
    !f.fija && h('button', {
      class: 'pn-btn pn-btn--txt pn-agregar', type: 'button', 'data-foco': `${ruta}|agregar`, disabled: f.maxItems != null && n >= f.maxItems,
      onclick: () => {
        arr.push(nuevo(f.campos));
        S.abiertos.add(`${id}:${unir(ruta, n)}`);
        const primero = f.campos.find((c) => !c.fijo);
        rehacer(id, unir(unir(ruta, n), primero.id), 'Elemento agregado.');
      },
    }, ico('mas', 18), h('span', {}, `Agregar ${f.etiqueta === 'Programas' ? 'curso' : 'elemento'}`)),
    error(fid(ruta)));
}

function itemGrupo(id, f, arr, ruta, k) {
  const r = unir(ruta, k);
  const clave = `${id}:${r}`;
  const abierto = S.abiertos.has(clave);
  const cid = `${fid(r)}-cuerpo`;
  const item = arr[k];
  const txt = h('span', { class: 'pn-item__txt' });
  const resumir = () => {
    const t = String(item[f.resumen] ?? '').trim();
    const chips = [];
    for (const c of f.campos) {
      if (c.tipo === 'interruptor') chips.push(h('span', { class: `pn-chip${item[c.id] ? ' pn-chip--si' : ''}` }, item[c.id] ? c.etiqueta : c.etiqueta.replace(/^Con /, 'Sin ')));
      if (c.tipo === 'selección') {
        const o = c.opciones.find((x) => x.valor === (item[c.id] ?? null));
        if (o) chips.push(h('span', { class: 'pn-chip' }, `${c.etiqueta}: ${o.etiqueta}`));
      }
    }
    llenar(txt, h('span', { class: `pn-item__titulo${t ? '' : ' es-vacio'}` }, t || 'Sin título'), chips.length > 0 && h('span', { class: 'pn-chips' }, chips));
  };
  resumir();
  const cuerpoItem = h('div', { class: 'pn-item__cuerpo', id: cid, hidden: !abierto }, campos(id, f.campos, r));
  const li = h('li', { class: `pn-item${abierto ? ' es-abierto' : ''}`, 'data-item': r });
  const abrir = h('button', {
    class: 'pn-item__abrir', type: 'button', 'aria-expanded': String(abierto), 'aria-controls': cid, 'data-foco': `${r}|abrir`,
    onclick: () => {
      const a = !S.abiertos.has(clave);
      S.abiertos[a ? 'add' : 'delete'](clave);
      cuerpoItem.hidden = !a;
      abrir.setAttribute('aria-expanded', String(a));
      li.classList.toggle('es-abierto', a);
    },
  },
  h('span', { class: 'pn-n', 'aria-hidden': 'true' }, dos(k + 1)),
  item.archivos?.imagen && h('img', { class: 'pn-item__mini', src: `${CFG.assets}${item.archivos.imagen}-${item.archivos.anchos[0]}.webp`, alt: '', width: 40, height: 40, loading: 'lazy', decoding: 'async' }),
  txt, ico('desplegar', 20, 'pn-item__flecha'));
  const nombre = () => String(item[f.resumen] ?? '').trim() || `el elemento ${k + 1}`;
  const ops = !f.fija && h('div', { class: 'pn-ops' },
    botonIco('subir', `Subir ${nombre()}`, k === 0, () => mover(id, arr, ruta, k, -1), `${ruta}|subir|${k}`),
    botonIco('bajar', `Bajar ${nombre()}`, k === arr.length - 1, () => mover(id, arr, ruta, k, 1), `${ruta}|bajar|${k}`),
    botonIco('quitar', `Quitar ${nombre()}`, arr.length <= (f.minItems ?? 0), () => confirmar(
      { titulo: `¿Quitar «${nombre()}»?`, texto: 'Se quita de la web al guardar. Hasta entonces puede descartar el cambio.', si: 'Sí, quitar', icono: 'quitar' },
      () => {
        arr.splice(k, 1);
        for (let j = k; j <= arr.length; j++) S.abiertos[S.abiertos.has(`${id}:${unir(ruta, j + 1)}`) ? 'add' : 'delete'](`${id}:${unir(ruta, j)}`);
        rehacer(id, arr.length > k ? `${unir(ruta, k)}|abrir` : `${ruta}|agregar`, 'Elemento quitado.');
      }), `${ruta}|quitar|${k}`, true));
  li.append(h('div', { class: 'pn-item__cab' }, abrir, ops), cuerpoItem);
  li.addEventListener('input', resumir);
  li.addEventListener('change', resumir);
  return li;
}

// repinta la colección sin perder el scroll y pone el foco donde corresponde (tras agregar, quitar o mover)
function rehacer(id, foco, mensaje) {
  if (S.vista !== id) return;
  const y = editor.scrollTop;
  editor.replaceChildren(vistaColeccion(id));
  editor.scrollTop = y;
  if (foco) $(`[data-foco="${CSS.escape(foco)}"]`, editor)?.focus({ preventScroll: false });
  if (mensaje) anunciar(mensaje);
  actualizar();
}

/* ---------- validación ---------- */
function cambio(id, ruta) {
  if (S.srv[id]) S.srv[id] = S.srv[id].filter((e) => e.ruta !== ruta);
  marcarErrores(id);
  actualizar();
}
function tocar(id, ruta) {
  (S.tocados[id] ??= new Set()).add(ruta);
  marcarErrores(id);
}
const erroresDe = (id) => [...validar(coleccion(id), S.cols[id].borrador), ...(S.srv[id] ?? [])];
function marcarErrores(id, raiz = editor) {
  const errores = erroresDe(id);
  const por = new Map();
  for (const e of errores) por.set(e.ruta, [...(por.get(e.ruta) ?? []), e.mensaje]);
  const ver = (r) => S.intento[id] || S.tocados[id]?.has(r) || S.srv[id]?.some((e) => e.ruta === r);
  for (const w of $$('[data-ruta]', raiz)) {
    const r = w.dataset.ruta;
    const m = por.get(r);
    const on = !!m && ver(r);
    w.classList.toggle('es-error', on);
    const ctl = $(`[data-foco="${CSS.escape(r)}"]`, w);
    if (ctl) on ? ctl.setAttribute('aria-invalid', 'true') : ctl.removeAttribute('aria-invalid');
    const p = $(':scope > .pn-error', w);
    if (p && (p.hidden === on || (on && p.dataset.m !== m.join(' ')))) {
      p.hidden = !on;
      p.dataset.m = on ? m.join(' ') : '';
      p.replaceChildren(...(on ? [ico('aviso', 16), h('span', {}, m.join(' '))] : []));
    }
  }
  for (const li of $$('.pn-item', raiz)) li.classList.toggle('tiene-error', !!$('.es-error', li));
  return errores;
}

/* ---------- guardar, descartar ---------- */
async function guardar(id) {
  const col = coleccion(id);
  const c = S.cols[id];
  if (!c || S.guardando || !sucia(id)) return;
  S.intento[id] = true;
  const errores = validar(col, c.borrador);
  if (errores.length) {
    // abre los elementos que tienen errores y lleva el foco al primero
    for (const e of errores) partes(e.ruta).forEach((_, i, p) => S.abiertos.add(`${id}:${p.slice(0, i + 1).join('.')}`));
    rehacer(id);
    $('.es-error [aria-invalid="true"], .es-error .pn-control', editor)?.focus();
    return aviso({ error: true, titulo: errores.length === 1 ? 'Revise el campo marcado' : `Revise los ${errores.length} campos marcados`, texto: 'Están en rojo, con lo que falta debajo de cada uno.' });
  }
  confirmar({
    titulo: `¿Guardar y publicar ${col.etiqueta}?`,
    texto: DEMO ? 'En la demostración se guarda solo en este navegador.' : 'La web se actualiza sola en unos 2 minutos.',
    si: 'Sí, guardar', icono: 'cargar',
  }, async () => {
    S.guardando = true;
    actualizar();
    try {
      if (DEMO) {
        await pausa(500);
        ls(`rf-panel:${id}`, json(c.borrador));
        historialDemo(col.etiqueta);
        c.servidor = copia(c.borrador);
        publicar(null);
        return aviso({ titulo: 'Guardado', texto: 'La web se está publicando (en la demostración, simulado).' });
      }
      const r = await api(`coleccion/${id}`, { metodo: 'PUT', datos: { datos: c.borrador, base: c.sha } });
      if (r.ok) {
        c.sha = r.sha;
        c.servidor = copia(c.borrador);
        if (!r.commit) return aviso({ titulo: 'No había cambios que guardar' });
        publicar(r.commit);
        return aviso({ titulo: 'Guardado', texto: 'La web se está publicando: en unos 2 minutos verá el cambio.' });
      }
      if (r.status === 409) return conflicto(id);
      if (r.status === 400 && Array.isArray(r.errores)) {
        S.srv[id] = r.errores;
        rehacer(id);
        $('.es-error [aria-invalid="true"]', editor)?.focus();
      }
      if (r.status !== 401) aviso({ error: true, titulo: 'No se guardó', texto: r.error });
    } finally {
      S.guardando = false;
      actualizar();
    }
  });
}
function conflicto(id) {
  const col = coleccion(id);
  confirmar({
    titulo: 'Alguien guardó antes que usted', icono: 'aviso',
    texto: `Hay una versión más nueva de ${col.etiqueta}. Recárguela para verla; sus cambios de esta sección se pierden.`,
    si: 'Recargar la sección', no: 'Ahora no',
  }, () => {
    delete S.cols[id];
    S.intento[id] = false;
    S.srv[id] = [];
    ir(id);
  });
}
function historialDemo(cambio) {
  const h0 = JSON.parse(ls('rf-panel:historial') ?? '[]');
  h0.unshift({ cambio, correo: 'Sesión de demostración', fecha: new Date().toISOString() });
  ls('rf-panel:historial', json(h0.slice(0, 20)));
}
$('#pn-guardar').addEventListener('click', () => guardar(S.vista));
$('#pn-descartar').addEventListener('click', () => {
  const id = S.vista;
  confirmar({ titulo: `¿Descartar los cambios de ${coleccion(id).etiqueta}?`, texto: 'La sección vuelve a como está publicada.', si: 'Sí, descartar', icono: 'deshacer' }, () => {
    const c = S.cols[id];
    c.borrador = copia(c.servidor);
    S.intento[id] = false;
    S.tocados[id] = new Set();
    S.srv[id] = [];
    rehacer(id);
    aviso({ titulo: 'Cambios descartados' });
  });
});

/* ---------- fotos ---------- */
function vistaFotos() {
  const c = S.cols.fotos;
  return h('ul', { class: 'pn-fotos', role: 'list', 'data-titulo': '' }, RANURAS.map((r) => {
    const f = c.borrador[r.id];
    const guardada = c.servidor[r.id];
    const [pw, ph] = r.proporcion;
    const src = f ? (S.previas[f.base] ?? `${CFG.assets}${f.base}-${f.anchos[0]}.webp`) : CFG.originales[r.id].src;
    const img = h('img', { src, alt: '', decoding: 'async', loading: 'lazy' });
    const fig = h('figure', { class: 'pn-foto__fig' }, img,
      h('span', { class: `pn-foto__marca${f ? ' pn-foto__marca--nueva' : ''}` }, f ? 'Foto nueva' : guardada ? 'Original al guardar' : 'Foto de la propuesta'),
      h('span', { class: 'pn-foto__forma' }, `${pw > ph ? 'Horizontal' : 'Vertical'} ${pw}:${ph}`));
    img.addEventListener('error', () => fig.classList.add('sin-archivo'), { once: true });
    const ruta = `${r.id}.alt`;
    return h('li', { class: `pn-foto${f ? ' es-cambiada' : ''}`, 'data-ruta': r.id },
      fig,
      h('div', { class: 'pn-foto__info' },
        h('h2', {}, r.etiqueta),
        h('p', { class: 'pn-ayuda' }, `${r.ayuda} Mínimo ${r.anchos.at(-1)} px de ancho.`),
        f && campoTexto('fotos', { tipo: 'texto', etiqueta: 'Qué se ve en la foto', requerido: true, max: 160 }, ruta),
        h('div', { class: 'pn-foto__acciones' },
          h('button', { class: 'pn-btn pn-btn--sec', type: 'button', 'data-foco': `${r.id}|cambiar`, onclick: () => elegirFoto(r) }, ico('cargar', 18), h('span', {}, 'Cambiar foto')),
          f && h('button', { class: 'pn-btn pn-btn--txt', type: 'button', onclick: () => { delete c.borrador[r.id]; rehacer('fotos', `${r.id}|cambiar`, 'Volverá la foto original al guardar.'); } }, 'Volver a la original'),
          !f && guardada && h('button', { class: 'pn-btn pn-btn--txt', type: 'button', onclick: () => { c.borrador[r.id] = copia(guardada); rehacer('fotos', `${r.id}|cambiar`, 'Se mantiene la foto nueva.'); } }, ico('deshacer', 18), h('span', {}, 'Deshacer'))),
        error(fid(r.id))));
  }));
}

const archivo = $('#pn-archivo');
const dlg = $('#pn-recorte');
const lienzo = $('#pn-rec-lienzo');
const escena = $('#pn-rec-escena');
const zoom = $('#pn-rec-zoom');
const altIn = $('#pn-rec-alt');
let R = null; // el recorte en curso: { r, bmp, z, x, y, fw, fh, dpr, salida, alt }

function elegirFoto(r) {
  S.ranura = r;
  archivo.value = '';
  archivo.click();
}
archivo.addEventListener('change', () => archivo.files[0] && abrirRecorte(S.ranura, archivo.files[0]));

const paso = (n) => {
  for (const el of $$('[data-paso]', dlg)) el.hidden = el.dataset.paso !== String(n);
  for (const el of $$('[data-paso-btn]', dlg)) el.hidden = el.dataset.pasoBtn !== String(n);
};
const errorRec = (t) => {
  const el = $('#pn-rec-error');
  el.hidden = !t;
  el.replaceChildren(...(t ? [ico('aviso', 16), h('span', {}, t)] : []));
};

async function abrirRecorte(r, f) {
  if (!/^image\//.test(f.type)) return aviso({ error: true, titulo: 'Ese archivo no es una foto', texto: 'Elija una imagen JPG, PNG o WebP.' });
  let bmp;
  try { bmp = await createImageBitmap(f); } catch {
    return aviso({ error: true, titulo: 'No pudimos abrir esa foto', texto: 'Pruebe con una imagen JPG o PNG. Una foto HEIC del iPhone se convierte enviándola primero por WhatsApp o por correo.' });
  }
  R = { r, bmp, z: 1 };
  $('#pn-recorte-titulo').textContent = r.etiqueta;
  $('#pn-rec-ayuda').textContent = r.ayuda;
  $('.pn-rec__franja', dlg).hidden = !CFG.franja.includes(r.id);
  $('.pn-rec__placa', dlg).hidden = r.id !== 'hero';
  zoom.value = '1';
  altIn.value = '';
  contarAlt();
  marcarAlt('');
  paso(1);
  errorRec('');
  dlg.showModal();
  medir();
  centrar();
  dibujar();
  lienzo.focus();
}
dlg.addEventListener('close', () => { R?.bmp.close(); R = null; });
dlg.addEventListener('cancel', (e) => { if (S.subiendo) e.preventDefault(); });
for (const b of $$('[data-cerrar]', dlg)) b.addEventListener('click', () => !S.subiendo && dlg.close());

function medir() {
  const [pw, ph] = R.r.proporcion;
  const cs = getComputedStyle(escena);
  const W = escena.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight);
  const H = escena.clientHeight - parseFloat(cs.paddingTop) - parseFloat(cs.paddingBottom);
  const k = Math.min(W / pw, H / ph);
  R.fw = Math.floor(pw * k);
  R.fh = Math.floor(ph * k);
  R.dpr = Math.min(2, devicePixelRatio || 1);
  lienzo.width = Math.round(R.fw * R.dpr);
  lienzo.height = Math.round(R.fh * R.dpr);
  lienzo.style.width = `${R.fw}px`;
  lienzo.style.height = `${R.fh}px`;
}
const escala = () => Math.max(R.fw / R.bmp.width, R.fh / R.bmp.height) * R.z; // px de pantalla por px de la foto
const centro = () => { const s = escala(); return [(R.fw / 2 - R.x) / s, (R.fh / 2 - R.y) / s]; };
function fijarCentro([cx, cy]) {
  const s = escala();
  R.x = R.fw / 2 - cx * s;
  R.y = R.fh / 2 - cy * s;
  limitar();
}
const centrar = () => fijarCentro([R.bmp.width / 2, R.bmp.height / 2]);
function limitar() {
  const s = escala();
  R.x = Math.min(0, Math.max(R.fw - R.bmp.width * s, R.x));
  R.y = Math.min(0, Math.max(R.fh - R.bmp.height * s, R.y));
}
const recorte = () => { const s = escala(); return { sx: -R.x / s, sy: -R.y / s, sw: R.fw / s, sh: R.fh / s }; };
function dibujar() {
  const cx = lienzo.getContext('2d');
  const s = escala();
  cx.setTransform(R.dpr, 0, 0, R.dpr, 0, 0);
  cx.imageSmoothingQuality = 'high';
  cx.clearRect(0, 0, R.fw, R.fh);
  cx.drawImage(R.bmp, R.x, R.y, R.bmp.width * s, R.bmp.height * s);
  // aviso si el recorte queda más angosto que la versión mayor (se verá menos nítida)
  const sw = Math.round(recorte().sw);
  const max = R.r.anchos.at(-1);
  const el = $('#pn-rec-chica');
  const chica = sw < max * 0.98;
  if (el.dataset.sw !== String(chica && sw)) {
    el.dataset.sw = String(chica && sw);
    el.hidden = !chica;
    el.replaceChildren(...(chica ? [ico('aviso', 16), h('span', {}, `Así la foto queda de ${sw} px de ancho y este espacio usa hasta ${max} px: en pantallas grandes se verá menos nítida. Use una foto más grande o acerque menos.`)] : []));
  }
}
function acercar(z) {
  const c = centro();
  R.z = Math.min(3, Math.max(1, z));
  zoom.value = String(R.z);
  fijarCentro(c);
  dibujar();
}
zoom.addEventListener('input', () => R && acercar(+zoom.value));
lienzo.addEventListener('pointerdown', (e) => { if (!R) return; lienzo.setPointerCapture(e.pointerId); R.arr = [e.clientX, e.clientY]; });
lienzo.addEventListener('pointermove', (e) => {
  if (!R?.arr || !lienzo.hasPointerCapture(e.pointerId)) return;
  R.x += e.clientX - R.arr[0];
  R.y += e.clientY - R.arr[1];
  R.arr = [e.clientX, e.clientY];
  limitar();
  dibujar();
});
lienzo.addEventListener('pointerup', () => R && (R.arr = null));
lienzo.addEventListener('wheel', (e) => { if (!R) return; e.preventDefault(); acercar(R.z * (e.deltaY < 0 ? 1.06 : 1 / 1.06)); }, { passive: false });
lienzo.addEventListener('keydown', (e) => {
  if (!R) return;
  const p = e.shiftKey ? 40 : 10;
  const d = { ArrowLeft: [-p, 0], ArrowRight: [p, 0], ArrowUp: [0, -p], ArrowDown: [0, p] }[e.key];
  if (d) { e.preventDefault(); R.x += d[0]; R.y += d[1]; limitar(); dibujar(); }
  else if (e.key === '+' || e.key === '=') { e.preventDefault(); acercar(R.z + 0.1); }
  else if (e.key === '-' || e.key === '_') { e.preventDefault(); acercar(R.z - 0.1); }
});
addEventListener('resize', () => { if (R && dlg.open && !$('[data-paso="1"]', dlg).hidden) { const c = centro(); medir(); fijarCentro(c); dibujar(); } });

const contarAlt = () => {
  const n = altIn.value.length;
  const el = $('#pn-rec-alt-cuenta');
  el.replaceChildren(`${n}/160`, h('span', { class: 'sr-only' }, ' caracteres'));
  el.classList.toggle('pn-cuenta--cerca', n >= 144);
};
function marcarAlt(t) {
  const p = $('#pn-rec-alt-error');
  p.hidden = !t;
  p.replaceChildren(...(t ? [ico('aviso', 16), h('span', {}, t)] : []));
  t ? altIn.setAttribute('aria-invalid', 'true') : altIn.removeAttribute('aria-invalid');
  altIn.closest('.pn-campo').classList.toggle('es-error', !!t);
}
altIn.addEventListener('input', () => { altIn.value = altIn.value.replace(/[\r\n]+/g, ' '); contarAlt(); if (altIn.value.trim()) marcarAlt(''); });

const dataURL = (b) => new Promise((ok, mal) => { const fr = new FileReader(); fr.onload = () => ok(fr.result); fr.onerror = mal; fr.readAsDataURL(b); });
// los 3 WebP de la ranura (RANURAS[].anchos, del menor al mayor), del mismo recorte; calidad 0,82 y menos si una versión pasa de 560 KB
async function procesar() {
  const { r, bmp } = R;
  const [pw, ph] = r.proporcion;
  const c = recorte();
  const out = [];
  for (const W of r.anchos) {
    const H = Math.round((W * ph) / pw);
    const cv = document.createElement('canvas');
    cv.width = W;
    cv.height = H;
    const cx = cv.getContext('2d');
    cx.imageSmoothingQuality = 'high';
    cx.drawImage(bmp, c.sx, c.sy, c.sw, c.sh, 0, 0, W, H);
    let q = 0.82, blob;
    for (;;) {
      blob = await new Promise((ok) => cv.toBlob(ok, 'image/webp', q));
      // Safari puede devolver PNG en lugar de WebP: el Worker lo rechazaría
      if (!blob || blob.type !== 'image/webp') throw new Error('Este navegador no puede preparar fotos en WebP. Use Chrome, Edge o Firefox.');
      if (blob.size <= 560 * 1024 || q < 0.5) break;
      q -= 0.08;
    }
    if (blob.size > 600 * 1024) throw new Error(`La versión de ${W} px pesa más de 600 KB. Pruebe con otra foto.`);
    out.push({ W, H, peso: blob.size, url: await dataURL(blob) });
  }
  return out;
}
const kb = (n) => `${Math.round(n / 1024)} KB`;

$('#pn-rec-preparar').addEventListener('click', async (e) => {
  const alt = altIn.value.trim();
  if (!alt) { marcarAlt('Escriba qué se ve en la foto: es obligatorio.'); altIn.focus(); return; }
  if (/<[a-z!/?]/i.test(alt)) { marcarAlt('Sin etiquetas HTML: quite los signos < >.'); altIn.focus(); return; }
  const btn = e.currentTarget;
  btn.disabled = true;
  btn.textContent = 'Preparando…';
  errorRec('');
  try {
    R.salida = await procesar();
    R.alt = alt;
  } catch (err) {
    return errorRec(err.message);
  } finally {
    btn.disabled = false;
    btn.textContent = 'Preparar foto';
  }
  const mayor = R.salida.at(-1);
  const vista = $('#pn-rec-vista');
  vista.src = mayor.url;
  vista.alt = alt;
  vista.width = mayor.W;
  vista.height = mayor.H;
  $('#pn-rec-pesos').replaceChildren(...R.salida.map((o) => h('li', {}, h('span', {}, `${o.W} × ${o.H} px`), h('span', {}, kb(o.peso)))));
  $('#pn-rec-alt-final').replaceChildren(h('strong', {}, 'Descripción: '), alt);
  $('#pn-rec-demo').hidden = !DEMO;
  paso(2);
  $('#pn-rec-subir').focus();
});
$('#pn-rec-volver').addEventListener('click', () => { paso(1); errorRec(''); medir(); limitar(); dibujar(); lienzo.focus(); });
$('#pn-rec-subir').addEventListener('click', async (e) => {
  const { r, salida, alt } = R;
  const btn = e.currentTarget;
  const etiqueta = $('span', btn).textContent;
  btn.disabled = true;
  S.subiendo = true;
  $('span', btn).textContent = DEMO ? 'Preparando…' : 'Subiendo…';
  errorRec('');
  try {
    const c = await cargar('fotos');
    let foto, commit = null;
    if (DEMO) {
      await pausa(600);
      foto = { base: `img/panel/${r.id}-demo${Date.now().toString(36)}`, w: salida.at(-1).W, h: salida.at(-1).H, anchos: r.anchos, alt };
      c.servidor = { ...c.servidor, [r.id]: foto };
      S.previas[foto.base] = salida[0].url;
      ls('rf-panel:fotos', json(c.servidor));
      ls('rf-panel:previas', json(S.previas));
      historialDemo(`Fotos, ${r.etiqueta}`);
    } else {
      const res = await api('foto', { metodo: 'POST', datos: { ranura: r.id, alt, archivos: salida.map((o) => o.url.slice(o.url.indexOf(',') + 1)) } });
      if (!res.ok) return errorRec(res.status === 409 ? 'Alguien cambió las fotos al mismo tiempo. Cierre esta ventana, recargue la página y vuelva a intentarlo.' : res.error);
      ({ foto, commit } = res);
      c.servidor = { ...c.servidor, [r.id]: foto };
      c.sha = res.sha;
      S.previas[foto.base] = salida[0].url;
    }
    c.borrador[r.id] = copia(foto);
    S.subiendo = false;
    dlg.close();
    publicar(commit);
    aviso({ titulo: 'Foto lista', texto: DEMO ? 'En la demostración se ve aquí, pero no se sube a la web.' : 'La web se está publicando con la foto nueva (unos 2 minutos).' });
    if (S.vista === 'fotos') rehacer('fotos', `${r.id}|cambiar`);
  } finally {
    S.subiendo = false;
    btn.disabled = false;
    $('span', btn).textContent = etiqueta;
  }
});

/* ---------- sesión y arranque ---------- */
function pantallaError(r) {
  const [titulo, texto, boton] = r.status === 401
    ? ['Su sesión venció', 'Vuelva a entrar al panel con el código que llega a su correo.', 'Entrar de nuevo']
    : r.status === 503
      ? ['El panel todavía no está activo', `${r.error} Avise a Kindra Project para terminar de activarlo.`, 'Intentar de nuevo']
      : ['No pudimos abrir el panel', r.error, 'Intentar de nuevo'];
  pintar(h('div', { class: 'pn-pantalla' }, h('section', { class: 'pn-placa' },
    h('p', { class: 'pn-eyebrow' }, 'Panel de contenido'), h('h1', { class: 'pn-h1', tabindex: '-1' }, titulo), h('p', {}, texto),
    h('button', { class: 'pn-btn pn-btn--pri', type: 'button', onclick: () => location.reload() }, boton))));
  $('#pn-estado').hidden = true;
}

async function iniciar() {
  if (DEMO) {
    $('#pn-correo').textContent = 'Sesión de demostración';
    S.previas = JSON.parse(ls('rf-panel:previas') ?? '{}');
    $('#pn-salir').addEventListener('click', (e) => {
      e.preventDefault();
      aviso({ titulo: 'En la demostración no hay sesión', texto: 'En la versión real, «Cerrar sesión» sale de su cuenta y la próxima vez pide un código nuevo.' });
    });
    $('#pn-restablecer').addEventListener('click', () => confirmar(
      { titulo: '¿Restablecer la demostración?', texto: 'Se borran los cambios de prueba guardados en este navegador.', si: 'Sí, restablecer', icono: 'deshacer' },
      () => {
        try { Object.keys(localStorage).filter((k) => k.startsWith('rf-panel:')).forEach((k) => localStorage.removeItem(k)); } catch {}
        clearTimeout(S.sondeo);
        Object.assign(S, { cols: {}, tocados: {}, intento: {}, srv: {}, previas: {}, pub: { fase: 'quieto' }, ultima: null });
        ir(S.vista, { foco: false });
        aviso({ titulo: 'Demostración restablecida', texto: 'El panel muestra otra vez el contenido de la web.' });
      }));
  } else {
    const r = await api('colecciones');
    if (!r.ok) return pantallaError(r);
    $('#pn-correo').textContent = r.correo;
    api('estado').then((e) => {
      if (!e.ok) return;
      S.ultima = e.deploy?.estado === 'publicado' ? new Date(e.deploy.fecha) : null;
      if (e.deploy?.estado === 'publicando') { S.pub = { fase: 'publicando', desde: Date.now() }; S.sondeo = setTimeout(sondear, 10000); }
      if (e.deploy?.estado === 'fallo') S.pub = { fase: 'fallo' };
      actualizar();
      if (S.vista === 'inicio') pintar(vistaInicio());
    });
  }
  const v = location.hash.slice(1);
  await ir(VISTAS.includes(v) ? v : 'inicio', { foco: false });
}
iniciar();
