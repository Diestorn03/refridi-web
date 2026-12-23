// Cotizador de servicios (Pro Max): la lógica sobre cotizador.json (lo que el cliente edita) y site.js (servicios, sectores y WhatsApp).
// Sin imports de Astro/Vite: lo prueba `node --test` (tests/cotizador.test.mjs) y lo importa tal cual el <script> de /cotizador/.
// Devuelve rutas internas sin base ('/servicios/x/'): la página las pasa por url().
// Textos de cotizador.json (sin notas dentro: viaja al navegador): [redactado sobre el brochure p5 y site.js]; POR CONFIRMAR con Refridi
// equipos, necesidades, reglas y cada «porque». reglas: la primera que coincide manda; sin «equipos» vale para cualquiera; «servicio» es un
// slug de site.js (de ahí salen nombre y ficha) y, sin servicio, «titulo» y «href» dicen adónde lleva. campos: etiqueta, ejemplo y tope.
import datos from './cotizador.json' with { type: 'json' };
import { serviceBySlug, sectors, wa } from './site.js';

export const { pagina, pasos, equipos, necesidades, urgencias, estados, campos } = datos;
// los 4 grupos de "Aliados de la industria y el comercio" (site.js) + "Otro sector"
export const sectores = [...sectors.map((s) => ({ id: s.id, nombre: s.name })), { id: 'otro', nombre: campos.sector.otro }];

const porId = (lista, id) => lista.find((x) => x.id === id);

/** FormData | URLSearchParams | objeto → selección válida: solo ids conocidos y textos recortados a su largo (la URL la escribe cualquiera). */
export function leer(fuente) {
  const get = (k) => String((typeof fuente.get === 'function' ? fuente.get(k) : fuente[k]) ?? '').trim();
  const id = (k, lista) => (porId(lista, get(k)) ? get(k) : '');
  const txt = (k) => get(k).replace(/\s+/g, ' ').slice(0, campos[k].max);
  return {
    servicio: serviceBySlug(get('servicio')) ? get('servicio') : '', // llegó desde una ficha (?servicio=slug)
    equipo: id('equipo', equipos),
    necesidad: id('necesidad', necesidades),
    sector: id('sector', sectores),
    estado: estados.includes(get('estado')) ? get('estado') : '',
    urgencia: id('urgencia', urgencias),
    capacidad: txt('capacidad'),
    nombre: txt('nombre'),
    empresa: txt('empresa'),
  };
}

/** (equipo, necesidad) → { servicio (de site.js) | null, linea, titulo, porque, href }. Manda la primera regla que coincide; sin necesidad
 *  vale el servicio de la ficha de origen. null = todavía no hay con qué recomendar. */
export function recomendar(sel) {
  const regla = sel.necesidad
    ? datos.reglas.find((r) => r.necesidad === sel.necesidad && (!r.equipos || r.equipos.includes(sel.equipo)))
    : sel.servicio && datos.reglas.find((r) => r.servicio === sel.servicio);
  if (!regla) return null;
  const servicio = regla.servicio ? serviceBySlug(regla.servicio) : null;
  return {
    servicio,
    linea: regla.linea ?? 'servicios',
    titulo: regla.titulo ?? servicio.name,
    porque: regla.porque,
    href: regla.href ?? `/servicios/${servicio.slug}/`,
  };
}

/** El texto de WhatsApp: saludo con lo que se cotiza, el caso (equipo → servicio → detalles) y quién escribe. Solo las líneas con dato. */
export function mensaje(sel) {
  const equipo = porId(equipos, sel.equipo);
  const rec = recomendar(sel);
  const que = sel.necesidad === 'repuestos' ? 'repuestos' : 'un servicio';
  const bloque = (filas) => filas.filter(([, v]) => v).map(([k, v]) => `${k}: ${v}`).join('\n');
  return [
    `Hola Refridi, quiero cotizar ${que} ${equipo ? `para ${equipo.enFrase}` : 'de refrigeración'}. Le escribo desde el cotizador de la web.`,
    bloque([
      ['Equipo', equipo?.nombre],
      ['Necesidad', porId(necesidades, sel.necesidad)?.nombre],
      ['Servicio recomendado', rec?.servicio?.name],
      ['Capacidad', sel.capacidad],
      ['Para cuándo', porId(urgencias, sel.urgencia)?.nombre],
      ['Sector', porId(sectores, sel.sector)?.nombre],
      ['Ubicación', sel.estado],
    ]),
    bloque([['Nombre', sel.nombre], ['Empresa', sel.empresa]]),
  ].filter(Boolean).join('\n\n');
}

/** wa.me de la línea que atiende el caso (repuestos o servicios) con el mensaje armado. */
export const enlace = (sel) => wa(recomendar(sel)?.linea ?? 'servicios', mensaje(sel));
