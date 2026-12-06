// Única fuente de verdad de lo que el sitio dice de Refridi, C.A. (docs/MAPA.md, docs/INSUMOS.md). Solo lectura para las secciones.
// Etiquetas: [cliente · fuente] = dato suyo · [redactado] = nuestro, sin aprobar · POR CONFIRMAR Qn = docs/PREGUNTAS-REFRIDI.md.
// Fuentes del cliente: IG (@refridioficial_), Google, y desde el 2026-10-21 el brochure de septiembre de 2026 y el manual de marca de
// CREATIVEN (insumos/brochure/, fuera del repo). Los logos de clientes y marcas viven en logos.js.
// Sin imports de Astro/Vite: se prueba con `node --test` (tests/site.test.mjs). Los enlaces internos van como rutas; los componentes
// los pasan por url() de src/lib/url.js (el único que lee BASE_URL).
// Lo que el cliente edita desde el panel (src/data/panel/esquema.js) vive en JSON: textos, servicios, repuestos y academia. Aquí se
// importan y se exportan con los mismos nombres y formas de siempre; las etiquetas de origen de esos textos van en su campo _fuente.
import textos from './textos.json' with { type: 'json' };
import servicios from './servicios.json' with { type: 'json' };
import repuestos from './repuestos.json' with { type: 'json' };
import academia from './academia.json' with { type: 'json' };
// Cada export que lee un JSON va en /* @__PURE__ */ (() => …)(): los <script> del navegador que importan site.js solo por wa() o lines
// (Contacto, cotizador) dejan fuera esos JSON. Sin la marca, el bundler conservaba las lecturas y cada página bajaba los textos del home.

/* ---------- staging ---------- */
// PUBLIC_DEMO=1 o true → staging: noindex y marca "Vista previa". '', 0, off o false → producción.
export const normalizeDemo = (flag) => !!flag && !/^(0|off|false)$/i.test(String(flag).trim());
export const demo = normalizeDemo(import.meta.env?.PUBLIC_DEMO ?? globalThis.process?.env?.PUBLIC_DEMO);
// ¿El formulario de #contacto envía por correo? Solo en producción (Cloudflare, con worker/index.js). La vista previa (PUBLIC_DEMO o
// github.io) no tiene Worker: el formulario se ve completo y al enviar lo dice y ofrece WhatsApp. `site` = Astro.site.
export const formularioActivo = (site) => !demo && !site?.hostname.endsWith('github.io');
// Cloudflare Web Analytics (README, «Analítica»): el token del beacon, de la variable PUBLIC_CF_ANALYTICS_TOKEN del build. Solo en
// producción (donde el formulario envía), nunca en la vista previa. null = no se inyecta nada (Base.astro), la CSP de _headers queda sin
// sus hosts (astro.config.mjs) y /privacidad/ no la menciona. Un token que no es de 32 hex (p. ej. el snippet entero pegado) rompe el build.
export function analitica(site) {
  const t = String(import.meta.env?.PUBLIC_CF_ANALYTICS_TOKEN ?? globalThis.process?.env?.PUBLIC_CF_ANALYTICS_TOKEN ?? '').trim();
  if (!t || !formularioActivo(site)) return null;
  if (!/^[0-9a-f]{32}$/i.test(t)) throw new Error('PUBLIC_CF_ANALYTICS_TOKEN: se espera el token del snippet de Web Analytics (32 caracteres hex)');
  return t;
}

/* ---------- marca ---------- */
export const brand = {
  name: 'Refridi',                 // nombre corto de los títulos de página; el logo dice "Refridi, C.A." (manual)
  alternateName: 'REFRIDI C.A.',   // [cliente · nombre de la cuenta de IG]
  tagline: 'Refrigeración industrial y comercial',
  lema: 'Más de 40 años de experiencia nos avalan', // [cliente · manual de marca p2]
  // [redactado sobre el brochure p2 y p5] · también es la meta description del home (MAPA §2a)
  description: 'Refrigeración industrial y comercial con más de 40 años de experiencia: proyectos llave en mano, mantenimiento 24/7 y diagnóstico, en todo el país.',
};

export const legal = {
  company: 'Refridi, C.A.', // [cliente · manual y brochure]
  rif: 'J-30634792-5',      // [cliente · brochure p1 y p12]
  // POR CONFIRMAR: capital social suscrito y pagado, como en el Registro Mercantil (Código de Comercio, art. 225), p. ej.
  // 'Capital social Bs. … (pagado Bs. …)'. null = el aviso legal lo marca pendiente en la vista previa y lo omite en producción.
  capital: null,
};

/* ---------- WhatsApp y teléfonos por línea (POR CONFIRMAR Q3) ---------- */
// El 0414 590 6559 de algunos posts no se muestra (MAPA §2b).
export const lines = {
  servicios: { label: 'Servicios', number: '584241338650', display: '0424 133 8650', tel: 'tel:+584241338650', ld: '+58-424-133-8650' }, // [cliente · LT + GBP + brochure p12]
  repuestos: { label: 'Repuestos', number: '584228368270', display: '0422 836 8270', tel: 'tel:+584228368270', ld: '+58-422-836-8270' }, // [cliente · GBP, IG DYaleOhjqsC]
  academia: { label: 'Academia ARIR', number: '584122344365', display: '0412 234 4365', tel: 'tel:+584122344365', ld: '+58-412-234-4365' }, // [cliente · IG DXp3QJuFMih]
};
export const whatsapp = Object.fromEntries(Object.entries(lines).map(([k, v]) => [k, v.number]));

/** wa('servicios', 'Hola…') → https://wa.me/584241338650?text=Hola%E2%80%A6  (sin texto, sin ?text). Línea desconocida = error de build. */
export function wa(line, text) {
  const n = whatsapp[line];
  if (!n) throw new Error(`wa(): línea de WhatsApp desconocida "${line}"`);
  return `https://wa.me/${n}${text ? `?text=${encodeURIComponent(text)}` : ''}`;
}

// waText por página: dice de dónde viene el chat, para que el cliente los cuente sin cookies (MAPA §2b, [redactado])
export const waText = {
  home: 'Hola Refridi, vi en la web su servicio de refrigeración industrial y quiero solicitar una inspección.',
  repuestos: 'Hola Refridi, vi en la web la sección de repuestos. Busco: ',
  repuestosFamilia: (familia) => `Hola Refridi, vi en la web los repuestos. ¿Tienen disponible ${familia}?`,
  academia: 'Hola, vi en la web de Refridi los cursos de la Academia ARIR. Quiero información de la próxima fecha.',
  notFound: 'Hola Refridi, llegué a una página de su web que no existe. Busco: ',
};

/* ---------- contacto (NAP) · POR CONFIRMAR Q15 ---------- */
// Correo, dirección, horario y valoración: textos.json (contacto), editables desde el panel. Lo fijo (ciudad, mapa, mostrador), aquí.
const hora = (hhmm) => hhmm.replace(/^0/, ''); // '08:00' → '8:00'
export const contact = /* @__PURE__ */ (() => ({
  phone: lines.servicios,
  email: textos.contacto.email,
  emailHref: `mailto:${textos.contacto.email}`,
  street: textos.contacto.street,
  streetNote: textos.contacto.streetNote,
  city: 'Maracay',
  region: 'Aragua',
  postalCode: '2103',
  country: 'VE',
  // Q22: sin pin confirmado, búsqueda por dirección (sin embed)
  mapsUrl: `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent('Refridi, C.A. Av. Sucre, Maracay 2103, Aragua')}`,
  // days, opens y closes van al JSON-LD (Base.astro); text es lo que se lee: "8:00 a 17:30"
  hours: textos.contacto.hours.map((h) => ({ ...h, text: `${hora(h.opens)} a ${hora(h.closes)}` })),
  walkIn: false, // Q15: ¿reciben público / se retiran repuestos en la dirección? false = sin mostrador
  // las citas de reseñas siguen fuera (Q20)
  rating: {
    text: textos.contacto.rating,
    url: `https://www.google.com/search?q=${encodeURIComponent('Refridi, C.A. Maracay')}`,
  },
}))();

/* ---------- redes [cliente · LT, bio de IG] ---------- */
const tienda = /* @__PURE__ */ (() => repuestos.tienda || null)();
export const social = {
  instagram: 'https://www.instagram.com/refridioficial_/',
  instagramHandle: '@refridioficial_',
  tiktok: 'https://www.tiktok.com/@refridi',
  facebook: 'https://www.facebook.com/refridi',
  arir: 'https://www.instagram.com/arir_ve/',
  arirHandle: '@arir_ve',
  // POR CONFIRMAR: tienda de Mercado Libre (repuestos.json "tienda", editable desde el panel). Con la URL de la tienda aparecen "Tienda" en
  // el menú y el pie, el botón de #repuestos y "Ver en Mercado Libre" en cada familia (spares.families[].ml, opcional: una búsqueda
  // dentro de la tienda; sin él, la tienda). Vacía = null = no se pinta nada.
  mercadolibre: tienda,
};

/* ---------- cifras [cliente · brochure]: placa del hero y #nosotros ---------- */
// num: lo que se lee ("+40": el brochure pone el signo delante). null = no se pinta ese dato.
export const claims = {
  years: { num: '+40', text: 'Años siendo líderes' },              // [cliente · brochure p1 y p7, "+40 años siendo líderes en refrigeración"] · sin año de fundación (Q10)
  support24: { pre: 'Mantenimiento', num: '24/7' },                // [cliente · brochure p5, "Mantenimiento 24/7: preventivo y correctivo"]
  companies: { num: '+50', text: 'Empresas gestionadas' },         // [cliente · brochure p7]
  coverage: { text: 'Alcance en todo el territorio nacional' },    // [cliente · brochure p5]
};

/* ---------- navegación ---------- */
// La propuesta es el home + las páginas de servicio: el menú apunta a las secciones del home. nav[0] es Servicios (el desplegable).
// Las anclas del home empiezan por '/#'; lo demás son páginas (Cotizar: /cotizador/, Pro Max, va al final y destacado).
export const nav = [
  { path: '/#servicios', label: 'Servicios' },
  { path: '/#nosotros', label: 'Nosotros' },
  { path: '/#clientes', label: 'Clientes' },
  { path: '/#repuestos', label: 'Repuestos' },
  { path: '/#academia', label: 'Academia' },
  { path: '/#contacto', label: 'Contacto' },
  { path: '/cotizador/', label: 'Cotizar', destacado: true },
];

/* ---------- páginas ---------- */
// Textos del home en textos.json (editables desde el panel; origen en su _fuente). description es la de la marca; waText, el de la página.
export const home = /* @__PURE__ */ (() => ({ ...textos.hero, description: brand.description, waText: waText.home, closing: textos.contacto.closing }))();

// #nosotros. `marca` = el tramo del título que va en la caja cian (el subrayado del brochure).
export const about = /* @__PURE__ */ (() => textos.nosotros)();

// #criterio: la falla y la promesa
export const promise = /* @__PURE__ */ (() => textos.promesa)();

// Servicios: las 4 "Soluciones integrales 360°" del brochure (p5), en su orden, + Restauración (IG; Q4: ¿sigue?), en servicios.json
// (editables desde el panel salvo slug, related y la cita: su _fuente). `name` es el rótulo viajero (Archivo de ancho normal, sin código
// ni mayúsculas). Solo las 4 primeras líneas de trabajos van en la fila del home.
export const { solutions, services } = servicios;
export const serviceBySlug = (slug) => services.find((s) => s.slug === slug);

// "Aliados de la industria y el comercio" [cliente · brochure p6]: 4 grupos con sus rubros (el brochure cierra cada lista con "Y más…")
export const sectorsTitle = 'Aliados de la industria y el comercio';
export const sectors = [
  { id: 'alimentaria', name: 'Industria alimentaria', items: ['Frigoríficos', 'Mataderos', 'Embutidoras', 'Hieleras', 'Lácteos', 'Almacenes de cereales', 'Almacenes de granos'] },
  { id: 'retail', name: 'Retail y supermercados', items: ['Supermercados', 'Markets', 'Carnicerías', 'Pescaderías', 'Bodegones'] },
  { id: 'salud', name: 'Salud y gastronomía', items: ['Farmacias', 'Laboratorios', 'Clínicas', 'Hoteles', 'Restaurantes', 'Pastelerías', 'Heladerías'] },
  { id: 'logistica', name: 'Logística y bebidas', items: ['Cervecerías y refresqueras', 'Almacenes de frío', 'Centros de distribución'] },
];

// #clientes (los logos, en logos.js) y #calidad: textos.json
export const clientsSection = /* @__PURE__ */ (() => textos.clientes)();
export const quality = /* @__PURE__ */ (() => textos.calidad)();

// Repuestos (repuestos.json) y Academia ARIR (academia.json): editables desde el panel, origen en su _fuente. Sin precios.
export const spares = /* @__PURE__ */ (() => repuestos)();
// programas: { nombre, temas, detalle } (Academia.astro). El nombre de la academia y el WhatsApp no se editan.
export const academy = /* @__PURE__ */ (() => ({ name: 'Academia ARIR', ...academia, waText: waText.academia }))();
