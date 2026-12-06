// Esquema del panel (refridi.com.ve/panel/): qué colecciones edita el cliente, en qué archivo vive cada una y qué vale en cada campo. Lo
// usan la UI del panel (pinta los formularios desde aquí) y worker/ (valida con validar() antes de hacer el commit). Sin imports de Astro,
// Vite ni del DOM: lo prueba `node --test` (tests/esquema.test.mjs, que además valida cada JSON actual contra su colección).
//
// Colección: { id, archivo, etiqueta, descripcion, campos[] }. `archivo` es la lista blanca de rutas que el Worker puede escribir (más
// las fotos: archivosFoto()). Los campos describen las claves de primer nivel del JSON.
// Campo: { id (la clave), tipo, etiqueta, ayuda?, requerido?, max?, patron?, aviso?, … } según el tipo:
//   texto · párrafo · teléfono · correo · url   string; max = caracteres; patron (RegExp en texto) + aviso = el mensaje si no calza.
//                                                texto y los otros: una línea; párrafo admite saltos (se pintan como espacio).
//   lista            textos; minItems / maxItems; max = caracteres por ítem.
//   grupo            objeto con sus campos[].
//   lista-de-grupos  objetos con campos[]; minItems / maxItems; resumen = el campo que titula cada ítem en la UI.
//                    fija: true = no se agregan, quitan ni reordenan (cada ítem es una página, un dibujo o un estado del mapa).
//   interruptor      boolean.
//   selección        opciones [{ valor, etiqueta }] (valor null = "ninguno").
//   foto             { base, w, h, anchos, alt }, o ausente o null (= la foto de la propuesta). proporcion [ancho, alto] y anchos: los 3 WebP
//                    que la UI genera con canvas (el mayor es w) en public/<base>-<ancho>.webp; base = img/panel/<ranura>-<marca>.
//   fijo: true       (cualquier campo, sin tipo) no se pinta ni se edita: se conserva tal cual. Solo dentro de listas fijas o grupos.
// Las claves que empiezan por "_" (_fuente, _nota: el origen del dato) no se muestran al cliente y se conservan; si no, clave desconocida.
// Requerido: no vacío (sin contar espacios). Ningún texto lleva etiquetas HTML (< seguido de letra, /, ! o ?) ni caracteres de control:
// algunos textos van con set:html (páginas legales) o dentro del JSON-LD.
import servicios from '../servicios.json' with { type: 'json' };

const t = (id, etiqueta, max, extra) => ({ id, tipo: 'texto', etiqueta, requerido: true, max, ...extra });
const p = (id, etiqueta, max, extra) => ({ id, tipo: 'párrafo', etiqueta, requerido: true, max, ...extra });
const grupo = (id, etiqueta, campos, extra) => ({ id, tipo: 'grupo', etiqueta, campos, ...extra });
const fijas = (id, etiqueta, resumen, campos, extra) => ({ id, tipo: 'lista-de-grupos', etiqueta, resumen, fija: true, campos, ...extra });
const fijo = (id) => ({ id, fijo: true });
const hora = (id, etiqueta) => t(id, etiqueta, 5, { patron: '^([01]\\d|2[0-3]):[0-5]\\d$', aviso: 'En formato de 24 horas, por ejemplo 08:00 o 17:30.' });

export const TIPOS = ['texto', 'párrafo', 'lista', 'grupo', 'lista-de-grupos', 'interruptor', 'selección', 'teléfono', 'correo', 'url', 'foto'];

// Las líneas de WhatsApp de site.js (lines): el número no se edita aquí (tests/esquema.test.mjs comprueba que sean las mismas)
export const LINEAS = [
  { valor: 'servicios', etiqueta: 'Servicios' },
  { valor: 'repuestos', etiqueta: 'Repuestos' },
  { valor: 'academia', etiqueta: 'Academia ARIR' },
];

// Ranuras de foto: las entradas de fotos.js. Servicios: 4:5 en su página; en la fila del inicio se recorta a 4:3 por el centro.
const servicio = (s) => ({ id: s.slug, etiqueta: `Servicio: ${s.name}`, proporcion: [4, 5], anchos: [480, 800, 1200], ayuda: 'Vertical 4:5 en la página del servicio; en el inicio se recorta a 4:3 por el centro.' });
export const RANURAS = [
  { id: 'hero', etiqueta: 'Portada', proporcion: [4, 5], anchos: [480, 800, 1500], ayuda: 'La foto grande del inicio, vertical 4:5. Deje aire arriba: la placa de datos tapa la esquina inferior.' },
  { id: 'nosotros', etiqueta: 'Nosotros (a todo el ancho)', proporcion: [16, 9], anchos: [800, 1200, 2160], ayuda: 'Horizontal 16:9, a todo el ancho de la pantalla.' },
  ...servicios.services.map(servicio),
  { id: 'repuestos', etiqueta: 'Repuestos (familia destacada)', proporcion: [4, 5], anchos: [480, 720, 960], ayuda: 'El producto de la tarjeta destacada, vertical 4:5.' },
  { id: 'academia', etiqueta: 'Academia ARIR', proporcion: [4, 3], anchos: [480, 800, 1200], ayuda: 'Horizontal 4:3.' },
  { id: 'calidad', etiqueta: 'Calidad', proporcion: [4, 5], anchos: [480, 800, 1080], ayuda: 'Vertical 4:5, primer bloque de Calidad.' },
  { id: 'sostenibilidad', etiqueta: 'Sostenibilidad', proporcion: [4, 5], anchos: [480, 800, 1200], ayuda: 'Vertical 4:5, bloque de sostenibilidad.' },
].map((r) => ({ ...r, tipo: 'foto', requerido: false }));

const waServicio = { patron: '^Hola Refridi, vi en la web ', aviso: 'Debe empezar con "Hola Refridi, vi en la web ": así Refridi sabe que el chat viene de la página.' };

export const colecciones = [
  {
    id: 'textos',
    archivo: 'src/data/textos.json',
    etiqueta: 'Textos de la página',
    descripcion: 'Portada, nosotros, la promesa, calidad, clientes y contacto.',
    campos: [
      grupo('hero', 'Portada', [
        t('title', 'Título en la pestaña y en Google', 60, { ayuda: 'Hasta 60 caracteres para que Google lo muestre completo.' }),
        t('h1', 'Título principal', 120, { ayuda: 'Lo que va antes de los dos puntos sale como antetítulo.' }),
        t('marca', 'Tramo resaltado del antetítulo', 40, { ayuda: 'Copie aquí una parte exacta del antetítulo: va en la caja cian. Si no aparece tal cual, no se resalta.' }),
        t('subtitle', 'Servicios bajo el título', 80, { ayuda: 'Separados por " | ".' }),
        t('cta', 'Botón de WhatsApp', 40, { ayuda: 'También es el botón de la sección Contacto.' }),
      ]),
      grupo('nosotros', 'Nosotros', [
        t('title', 'Título', 80),
        t('marca', 'Tramo resaltado del título', 40, { ayuda: 'Una parte exacta del título: va en la caja cian.' }),
        p('text', 'Texto', 400),
        p('family', 'Empresa familiar', 160),
        t('pillarsTitle', 'Título de los pilares', 60),
        p('pillarsText', 'Texto de los pilares', 200),
        fijo('pillars'),
      ]),
      grupo('promesa', 'La falla y la promesa', [
        t('failTitle', 'Título', 100),
        t('failMark', 'Tramo resaltado del título', 40, { ayuda: 'Una parte exacta del título: va en la caja roja.' }),
        p('failText', 'Texto de la falla', 200),
        { id: 'losses', tipo: 'lista', etiqueta: 'Lo que cuesta una falla', minItems: 2, maxItems: 5, max: 60 },
        t('title', 'Título de la promesa', 60),
        p('text', 'Texto de la promesa', 300),
        t('close', 'Remate', 60),
        t('seal', 'Sello', 60),
      ]),
      grupo('calidad', 'Calidad y sostenibilidad', [
        t('title', 'Título', 80),
        p('text', 'Texto', 400),
        p('importer', 'Comercialización e importación', 250),
        t('greenTitle', 'Título de sostenibilidad', 80),
        p('greenText', 'Texto de sostenibilidad', 400),
        t('greenSeal', 'Sello de sostenibilidad', 60),
        t('lawTitle', 'Título de cumplimiento ambiental', 80),
        p('lawText', 'Texto de cumplimiento ambiental', 400),
      ]),
      grupo('clientes', 'Clientes', [t('title', 'Título', 60), p('text', 'Texto', 250)]),
      grupo('contacto', 'Contacto', [
        t('closing', 'Título de la sección', 60),
        { id: 'email', tipo: 'correo', etiqueta: 'Correo', requerido: true, max: 254 },
        t('street', 'Dirección', 80),
        t('streetNote', 'Referencia', 80),
        fijas('hours', 'Horario', 'label', [t('label', 'Días', 30), fijo('days'), hora('opens', 'Abre'), hora('closes', 'Cierra')]),
        t('rating', 'Valoración de Google', 80, { patron: '★', aviso: 'Lleve la estrella ★, por ejemplo: 4,5 ★ · 48 opiniones en Google.' }),
      ]),
    ],
  },
  {
    id: 'servicios',
    archivo: 'src/data/servicios.json',
    etiqueta: 'Servicios',
    descripcion: 'Los 5 servicios: su fila en el inicio y su página.',
    campos: [
      grupo('solutions', 'Encabezado de la sección', [t('title', 'Título', 60), t('coverage', 'Alcance', 80)]),
      fijas('services', 'Servicios', 'name', [
        fijo('slug'),
        t('name', 'Nombre corto', 32, { ayuda: 'El rótulo del servicio en el inicio y en el menú.' }),
        t('title', 'Título en la pestaña y en Google', 60),
        t('h1', 'Título de la página', 110),
        p('description', 'Descripción para Google', 155),
        p('intro', 'Entrada', 260),
        p('alcance', 'Alcance', 200),
        { id: 'trabajos', tipo: 'lista', etiqueta: 'Trabajos', minItems: 3, maxItems: 8, max: 90, ayuda: 'Los 4 primeros salen también en el inicio.' },
        grupo('clave', 'Frase clave', [p('text', 'Frase', 260), fijo('quote'), fijo('source')]),
        t('cta', 'Botón de WhatsApp', 40),
        p('waText', 'Mensaje de WhatsApp', 300, waServicio),
        fijo('related'),
      ]),
    ],
  },
  {
    id: 'academia',
    archivo: 'src/data/academia.json',
    etiqueta: 'Cursos',
    descripcion: 'Academia ARIR: los programas, la cita y el botón.',
    campos: [
      t('seat', 'Antetítulo', 60),
      {
        id: 'programas', tipo: 'lista-de-grupos', etiqueta: 'Programas', resumen: 'nombre', minItems: 1, maxItems: 6,
        campos: [
          t('nombre', 'Nombre del curso', 80),
          t('temas', 'Temas', 120, { requerido: false, ayuda: 'Opcional: abren el texto del curso.' }),
          p('detalle', 'Detalle', 200),
        ],
      },
      t('attendance', 'Cita destacada', 100, { ayuda: 'Sigue con "asistieron a una capacitación de la academia junto a FONDOIN."' }),
      t('cta', 'Botón de WhatsApp', 40),
    ],
  },
  {
    id: 'repuestos',
    archivo: 'src/data/repuestos.json',
    etiqueta: 'Productos',
    descripcion: 'Las familias de repuestos, los envíos y la tienda en línea.',
    campos: [
      t('shipping', 'Envíos', 40),
      t('cta', 'Enlace de cada familia', 40),
      t('brandsTitle', 'Título de las marcas', 60),
      t('importer', 'Importación directa', 80),
      { id: 'tienda', tipo: 'url', etiqueta: 'Tienda de Mercado Libre', requerido: false, max: 200, patron: '^https://([a-z0-9-]+\\.)*mercadolibre\\.com\\.ve/', aviso: 'La dirección de su tienda en mercadolibre.com.ve.', ayuda: 'Con la dirección de su tienda aparecen "Tienda" en el menú y "Ver en Mercado Libre" en cada familia. Vacía, no se muestra nada.' },
      fijas('families', 'Familias', 'name', [
        fijo('id'),
        t('name', 'Familia', 40),
        p('detail', 'Marcas y modelos', 160, { requerido: false }),
        t('ask', 'Cómo se pide por WhatsApp', 60, { ayuda: 'Completa la frase "¿Tienen disponible …?"' }),
        { id: 'ml', tipo: 'url', etiqueta: 'Búsqueda en su tienda', requerido: false, max: 300, ayuda: 'Opcional: la búsqueda de esta familia dentro de su tienda de Mercado Libre.' },
      ]),
    ],
  },
  {
    id: 'fotos',
    archivo: 'src/data/fotos-panel.json',
    etiqueta: 'Fotos',
    descripcion: 'Cambie las fotos de la página. Se guardan en WebP, en tres tamaños.',
    campos: RANURAS,
  },
  {
    id: 'galeria',
    archivo: 'src/data/galeria.json',
    etiqueta: 'Galería de Instagram',
    descripcion: 'El texto, la descripción y el servicio de cada pieza de la galería.',
    campos: [
      fijas('piezas', 'Piezas', 'texto', [
        fijo('id'), fijo('tipo'), fijo('archivos'), fijo('duracion'), fijo('w'), fijo('h'),
        p('alt', 'Descripción de la imagen', 200, { ayuda: 'Lo que se ve en la foto, para quien no puede verla y para Google.' }),
        p('texto', 'Texto', 140),
        { id: 'ig', tipo: 'url', etiqueta: 'Publicación de Instagram', requerido: true, max: 80, patron: '^https://www\\.instagram\\.com/(p|reel)/[\\w-]+/$', aviso: 'El enlace de la publicación, por ejemplo https://www.instagram.com/p/ABC123/' },
        {
          id: 'servicio', tipo: 'selección', etiqueta: 'Servicio', ayuda: 'El rótulo de la pieza lleva a ese servicio; también sale en su página.',
          opciones: [...servicios.services.map((s) => ({ valor: s.slug, etiqueta: s.name })), { valor: 'academia', etiqueta: 'Academia ARIR' }, { valor: null, etiqueta: 'Ninguno' }],
        },
      ]),
    ],
  },
  {
    id: 'presencia',
    archivo: 'src/data/presencia.json',
    etiqueta: 'Presencia por estado',
    descripcion: 'El mapa: en qué estados atienden y qué línea responde en cada uno.',
    campos: [
      t('eyebrow', 'Antetítulo', 60),
      t('titulo', 'Título', 80),
      p('entradilla', 'Entradilla', 300),
      t('etiqueta', 'Etiqueta de la lista', 40),
      t('elegir', 'Texto de la lista vacía', 40),
      p('ayuda', 'Ayuda', 160),
      t('atiende', 'Quién atiende', 120, { ayuda: '{linea} y {numero} se cambian por la línea y el número de WhatsApp del estado.' }),
      t('boton', 'Botón', 40),
      p('waTexto', 'Mensaje de WhatsApp desde un estado', 300, { patron: '\\{estado\\}', aviso: 'Lleve {estado}: ahí va el nombre del estado elegido.' }),
      p('waTextoGeneral', 'Mensaje de WhatsApp sin estado', 300),
      t('zona', 'Rótulo de la Zona en Reclamación', 40),
      grupo('sede', 'Sede', [fijo('estado'), t('rotulo', 'Rótulo de la sede', 40)]),
      fijas('estados', 'Estados', 'nombre', [
        fijo('id'),
        t('nombre', 'Estado', 40),
        { id: 'presencia', tipo: 'interruptor', etiqueta: 'Con presencia', ayuda: 'Encendido: el estado se resalta en el mapa y se puede tocar.' },
        { id: 'linea', tipo: 'selección', etiqueta: 'Línea que atiende', opciones: LINEAS },
        p('nota', 'Nota', 160, { requerido: false, ayuda: 'Opcional: reemplaza la frase de quién atiende.' }),
      ]),
    ],
  },
  {
    id: 'cotizador',
    archivo: 'src/data/cotizador.json',
    etiqueta: 'Cotizador',
    descripcion: 'Los textos del cotizador: pasos, equipos, necesidades y el porqué de cada recomendación.',
    campos: [
      grupo('pagina', 'Página', [
        t('title', 'Título en la pestaña y en Google', 60),
        p('description', 'Descripción para Google', 155),
        t('eyebrow', 'Antetítulo', 60),
        t('h1', 'Título', 80),
        p('lead', 'Entradilla', 250),
        t('nav', 'Nombre en el menú', 20),
        p('entrada', 'Invitación en la sección Servicios', 160),
        t('entradaFicha', 'Enlace en la página de cada servicio', 60),
      ]),
      fijas('pasos', 'Pasos', 'nombre', [fijo('id'), t('nombre', 'Paso', 30), t('pregunta', 'Pregunta', 80), p('ayuda', 'Ayuda', 160)]),
      fijas('equipos', 'Equipos', 'nombre', [
        fijo('id'), t('nombre', 'Equipo', 50), t('detalle', 'Detalle', 100),
        t('enFrase', 'En el mensaje', 60, { ayuda: 'Cómo se lee en el WhatsApp: "quiero cotizar un servicio para …".' }),
      ]),
      fijas('necesidades', 'Necesidades', 'nombre', [fijo('id'), t('nombre', 'Necesidad', 50), t('detalle', 'Detalle', 100)]),
      fijas('reglas', 'Recomendaciones', 'porque', [
        fijo('equipos'), fijo('necesidad'), fijo('servicio'), fijo('linea'), fijo('titulo'), fijo('href'),
        p('porque', 'Por qué se recomienda', 250),
      ]),
      fijas('urgencias', 'Para cuándo', 'nombre', [fijo('id'), t('nombre', 'Opción', 30)]),
      fijo('estados'),
      grupo('campos', 'Campos de los detalles', [
        grupo('sector', 'Sector', [t('etiqueta', 'Etiqueta', 40), t('otro', 'Opción "otro"', 40)]),
        grupo('estado', 'Estado', [t('etiqueta', 'Etiqueta', 40), t('vacio', 'Texto de la lista vacía', 40)]),
        grupo('urgencia', 'Para cuándo', [t('etiqueta', 'Etiqueta', 40)]),
        grupo('capacidad', 'Capacidad', [t('etiqueta', 'Etiqueta', 40), t('ejemplo', 'Ejemplo', 60), fijo('max')]),
        grupo('nombre', 'Nombre', [t('etiqueta', 'Etiqueta', 40), fijo('max')]),
        grupo('empresa', 'Empresa', [t('etiqueta', 'Etiqueta', 40), fijo('max')]),
      ]),
    ],
  },
  {
    id: 'despiece',
    archivo: 'src/data/despiece.json',
    etiqueta: 'Despiece de equipos',
    descripcion: 'Los textos de la escena que abre cada equipo pieza por pieza.',
    campos: [
      fijas('actos', 'Equipos', 'lema', [
        fijo('equipo'),
        p('aria', 'Descripción del dibujo', 300, { ayuda: 'Para quien no puede ver el dibujo.' }),
        t('lema', 'Antetítulo', 40),
        t('pre', 'Comienzo del título', 40),
        t('titulo', 'Final del título', 60),
        p('texto', 'Texto', 200),
        fijo('rotulos'),
      ]),
    ],
  },
];

export const coleccion = (id) => colecciones.find((c) => c.id === id) ?? null;

/** Los 3 WebP de una foto del panel, con la ruta del repo: public/img/panel/hero-abc-480.webp … */
export const archivosFoto = (f) => f.anchos.map((w) => `public/${f.base}-${w}.webp`);

/* ---------- validación ---------- */
const FORMATO = {
  correo: { re: /^[\w.%+-]+@[a-z\d-]+(\.[a-z\d-]+)*\.[a-z]{2,}$/i, aviso: 'Revise el correo (por ejemplo, nombre@empresa.com).' },
  url: { re: /^https:\/\/[^\s<>"'`]+$/, aviso: 'Una dirección completa que empiece por https://' },
  teléfono: { re: /^\+?[\d\s().-]{7,20}$/, aviso: 'Un teléfono con su código de área, por ejemplo 0424 133 8650.' },
};
const HTML = /<[a-z!/?]/i;
const CONTROL = /[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/;
const objeto = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
const igual = (a, b) => JSON.stringify(a) === JSON.stringify(b);

/**
 * datos de una colección → [{ ruta: 'services.2.title', mensaje }] (vacío = vale).
 * previo: el JSON guardado (el Worker lo lee de GitHub): con él, los campos fijos y el largo de las listas fijas no pueden cambiar.
 * vetos: RegExp de expresiones que el deploy rechaza (tools/vetos.mjs; solo el Worker la pasa: la lista no viaja al navegador).
 */
export function validar(col, datos, { previo, vetos } = {}) {
  const errores = [];
  const ctx = { errores, previo: previo !== undefined, vetos };
  if (!objeto(datos)) return [{ ruta: '', mensaje: 'Los datos deben ser un objeto.' }];
  revisarObjeto(col.campos, datos, '', previo, ctx);
  return errores;
}

function revisarObjeto(campos, v, ruta, prev, ctx) {
  const ids = new Set(campos.map((c) => c.id));
  for (const [k, x] of Object.entries(v)) {
    if (k.startsWith('_')) { if (typeof x !== 'string') ctx.errores.push({ ruta: unir(ruta, k), mensaje: 'Nota interna no válida.' }); }
    else if (!ids.has(k)) ctx.errores.push({ ruta: unir(ruta, k), mensaje: 'Campo desconocido.' });
  }
  for (const c of campos) revisar(c, v[c.id], unir(ruta, c.id), objeto(prev) ? prev[c.id] : undefined, ctx);
}

const unir = (ruta, k) => (ruta ? `${ruta}.${k}` : String(k));

function revisar(c, v, ruta, prev, ctx) {
  const mal = (mensaje) => ctx.errores.push({ ruta, mensaje });
  if (c.fijo) return ctx.previo && !igual(v, prev) ? mal('Este dato no se puede cambiar desde el panel.') : undefined;
  switch (c.tipo) {
    case 'texto': case 'párrafo': case 'teléfono': case 'correo': case 'url':
      return revisarTexto(c, v, ruta, ctx);
    case 'lista':
      if (!Array.isArray(v)) return mal('Debe ser una lista.');
      cuantos(c, v, mal);
      return v.forEach((x, i) => revisarTexto({ tipo: 'texto', requerido: true, max: c.max }, x, unir(ruta, i), ctx));
    case 'grupo':
      if (!objeto(v)) return mal('Faltan los datos de este grupo.');
      return revisarObjeto(c.campos, v, ruta, prev, ctx);
    case 'lista-de-grupos':
      if (!Array.isArray(v)) return mal('Debe ser una lista.');
      cuantos(c, v, mal);
      if (c.fija && ctx.previo && v.length !== prev?.length) return mal('En esta lista no se agregan ni se quitan elementos.');
      return v.forEach((x, i) => (objeto(x) ? revisarObjeto(c.campos, x, unir(ruta, i), prev?.[i], ctx) : ctx.errores.push({ ruta: unir(ruta, i), mensaje: 'Elemento no válido.' })));
    case 'interruptor':
      return typeof v === 'boolean' ? undefined : mal('Debe ser sí o no.');
    case 'selección':
      return c.opciones.some((o) => o.valor === (v ?? null)) ? undefined : mal('Elija una de las opciones.');
    case 'foto':
      return v == null && !c.requerido ? undefined : revisarFoto(c, v, ruta, ctx);
    default:
      return mal(`Tipo desconocido: ${c.tipo}`);
  }
}

function cuantos(c, v, mal) {
  if (c.minItems != null && v.length < c.minItems) mal(`Al menos ${c.minItems}.`);
  if (c.maxItems != null && v.length > c.maxItems) mal(`Como máximo ${c.maxItems}.`);
}

function revisarTexto(c, v, ruta, ctx) {
  const mal = (mensaje) => ctx.errores.push({ ruta, mensaje });
  if (v == null || v === '') return c.requerido ? mal('Este campo es obligatorio.') : undefined;
  if (typeof v !== 'string') return mal('Debe ser texto.');
  if (!v.trim()) return c.requerido ? mal('Este campo es obligatorio.') : undefined;
  if (c.max && v.length > c.max) mal(`Máximo ${c.max} caracteres (lleva ${v.length}).`);
  if (c.tipo !== 'párrafo' && /[\r\n]/.test(v)) mal('Va en una sola línea.');
  if (CONTROL.test(v)) mal('Tiene caracteres no válidos.');
  if (HTML.test(v)) mal('Sin etiquetas HTML: quite los signos < >.');
  const f = FORMATO[c.tipo];
  if (f && !f.re.test(v)) mal(f.aviso);
  if (c.patron && !new RegExp(c.patron).test(v)) mal(c.aviso ?? 'El formato no es válido.');
  const veto = ctx.vetos && v.match(ctx.vetos);
  if (veto) mal(`"${veto[0]}" no se puede publicar en la web: escríbalo de otra forma.`);
}

function revisarFoto(c, v, ruta, ctx) {
  const mal = (mensaje) => ctx.errores.push({ ruta, mensaje });
  if (!objeto(v)) return mal('Foto no válida.');
  for (const k of Object.keys(v)) if (!k.startsWith('_') && !['base', 'w', 'h', 'anchos', 'alt'].includes(k)) mal(`Dato desconocido en la foto: ${k}.`);
  if (typeof v.base !== 'string' || !new RegExp(`^img/panel/${c.id}-[a-z0-9]{1,24}$`).test(v.base)) mal(`El archivo debe ir en img/panel/${c.id}-….`);
  if (!igual(v.anchos, c.anchos)) mal(`Se esperan los anchos ${c.anchos.join(', ')}.`);
  if (v.w !== c.anchos.at(-1) || !Number.isInteger(v.h) || v.h <= 0) return mal('Medidas no válidas.');
  const [pw, ph] = c.proporcion;
  if (Math.abs(v.w / v.h - pw / ph) > 0.01 * (pw / ph)) mal(`La foto debe ir recortada a ${pw}:${ph}.`);
  revisarTexto({ tipo: 'texto', requerido: true, max: 160 }, v.alt, unir(ruta, 'alt'), ctx);
}
