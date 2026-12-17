// Única fuente de verdad de lo que el sitio dice de Refridi, C.A. (docs/MAPA.md, docs/INSUMOS.md). Solo lectura para las secciones.
// Etiquetas: [cliente · fuente] = dato suyo · [redactado] = nuestro, sin aprobar · POR CONFIRMAR Qn = docs/PREGUNTAS-REFRIDI.md.
// Fuentes del cliente: IG (@refridioficial_), Google, y desde el 2026-10-21 el brochure de septiembre de 2026 y el manual de marca de
// CREATIVEN (insumos/brochure/, fuera del repo). Los logos de clientes y marcas viven en logos.js.
// Sin imports de Astro/Vite: se prueba con `node --test` (tests/site.test.mjs). Los enlaces internos van como rutas; los componentes
// los pasan por url() de src/lib/url.js (el único que lee BASE_URL).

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

/* ---------- WhatsApp y teléfono: un solo número (Q3, respondida) ---------- */
// [cliente · ronda 1, 2026-12-07: "El único número que debe salir en toda la pág es este 424-1338650"]. Repuestos (0422 836 8270) y
// Academia (0412 234 4365) ya no salen: todo escribe a este número y el waText de cada página dice de dónde viene el chat.
export const lines = {
  servicios: { label: 'Refridi', number: '584241338650', display: '0424 133 8650', tel: 'tel:+584241338650', ld: '+58-424-133-8650' }, // [cliente · LT + GBP + brochure p12]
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

/** hora12('17:30') → '5:30 p.m.' (con espacio duro antes de a.m. / p.m.: no se separa la hora al partir la línea) */
export function hora12(hhmm) {
  const [h, m] = hhmm.split(':').map(Number);
  return `${((h + 11) % 12) + 1}:${String(m).padStart(2, '0')}\u00a0${h < 12 ? 'a.m.' : 'p.m.'}`;
}

/* ---------- contacto (NAP) · POR CONFIRMAR Q15 ---------- */
export const contact = {
  phone: lines.servicios,
  email: 'refridionline@gmail.com',             // [cliente · INSUMOS, fuente por registrar] · Q15
  emailHref: 'mailto:refridionline@gmail.com',
  street: 'Av. Sucre, Nro. 107 Sur',            // [cliente · Cylex + GBP]
  streetNote: 'a 30 m de la Av. Los Cedros',
  city: 'Maracay',
  region: 'Aragua',
  postalCode: '2103',
  country: 'VE',
  // Q22: sin pin confirmado, búsqueda por dirección (sin embed)
  mapsUrl: `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent('Refridi, C.A. Av. Sucre, Maracay 2103, Aragua')}`,
  // [cliente · GBP + IG destacado Horario]. El roll-up del manual (2023) dice "Lunes a Viernes 8:00am a 5:00pm": manda el de Google (Q15)
  // text, en hora de 12 (a.m. / p.m.) [cliente · ronda 1, 2026-12-07: "la hora normal"]; opens / closes siguen en 24 h para el JSON-LD
  hours: [
    { label: 'Lunes a viernes', days: ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday'], opens: '08:00', closes: '17:30' },
    { label: 'Sábados', days: ['Saturday'], opens: '09:00', closes: '14:00' },
  ].map((h) => ({ ...h, text: `${hora12(h.opens)} a ${hora12(h.closes)}` })),
  walkIn: false, // Q15: ¿reciben público / se retiran repuestos en la dirección? false = sin mostrador
  // [cliente · GBP, corte oct. 2026] · las citas de reseñas siguen fuera (Q20)
  rating: {
    text: '4,5 ★ · 48 opiniones en Google (oct. 2026)',
    url: `https://www.google.com/search?q=${encodeURIComponent('Refridi, C.A. Maracay')}`,
  },
};

/* ---------- redes [cliente · LT, bio de IG] ---------- */
export const social = {
  instagram: 'https://www.instagram.com/refridioficial_/',
  instagramHandle: '@refridioficial_',
  tiktok: 'https://www.tiktok.com/@refridi',
  facebook: 'https://www.facebook.com/refridi',
  arir: 'https://www.instagram.com/arir_ve/',
  arirHandle: '@arir_ve',
  // POR CONFIRMAR: tienda de Mercado Libre (no la encontramos; Diego se la pide al cliente). Con la URL de la tienda aparecen "Tienda" en
  // el menú y el pie, el botón de #repuestos y "Ver en Mercado Libre" en cada familia (spares.families[].ml, opcional: una búsqueda
  // dentro de la tienda; sin él, la tienda). null = no se pinta nada.
  mercadolibre: null,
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
export const home = {
  title: 'Refrigeración industrial y comercial en Maracay · Refridi',
  description: brand.description,
  h1: 'Refrigeración industrial y comercial: garantizamos su operatividad óptima, constante y permanente', // [cliente · brochure p12]
  marca: 'industrial y comercial',                                                                          // el tramo en la caja cian (brochure p2)
  subtitle: 'Instalación | Mantenimiento | Reparación',                                                     // [cliente · bio de IG]
  cta: 'Solicitar una inspección',                                                                          // [redactado sobre IG DZs-MXMFkYT]
  waText: waText.home,
  closing: 'Trabaje con los que saben.',                                                                    // [redactado sobre IG DY205E2FuaN]
};

// #nosotros [cliente · brochure p2 y manual p3]. `marca` = el tramo del título que va en la caja cian (el subrayado del brochure).
export const about = {
  title: 'Somos líderes en refrigeración industrial y comercial',
  marca: 'industrial y comercial',
  text: 'Con más de 40 años de experiencia, garantizamos la continuidad operativa y la rentabilidad de su empresa. Nos especializamos en el manejo de toda la cadena de frío, desde proyectos críticos hasta mantenimiento con técnicos acreditados por FONDOIN a nivel nacional.',
  family: 'Una empresa familiar con más de 40 años de trayectoria en el mercado venezolano.', // [cliente · manual p3]
  // [cliente · brochure p3]
  pillarsTitle: 'Nuestros pilares fundamentales',
  pillarsText: 'Más que una empresa de servicios, somos un socio estratégico guiado por principios inquebrantables que garantizan su tranquilidad.',
  pillars: ['Lealtad', 'Pasión', 'Seguridad', 'Calidad'],
};

// #criterio: la falla y la promesa [cliente · brochure p4]
export const promise = {
  failTitle: 'Una falla no es un gasto: es una pérdida directa de rentabilidad',
  failMark: 'pérdida directa',
  failText: 'En la cadena de frío, el tiempo es el recurso más crítico. Un sistema detenido significa:',
  losses: ['Pérdida de inventario', 'Detención de líneas de producción', 'Incumplimiento con sus clientes'],
  title: 'Nuestra promesa',
  text: 'Transformamos su sistema de refrigeración de un “riesgo latente” a una ventaja competitiva. Garantizamos un rendimiento óptimo y durabilidad excepcional para que su operación sea:',
  close: 'Constante y permanente.',
  seal: 'Adiós paradas no planificadas',
};

// Servicios: las 4 "Soluciones integrales 360°" del brochure (p5), en su orden, + Tratamiento fenólico y restauración (IG; confirmado en la ronda 2). `name` es el rótulo
// viajero (Archivo de ancho normal, sin código ni mayúsculas). Solo las 4 primeras líneas de trabajos van en la fila del home.
export const solutions = { title: 'Soluciones integrales 360°', coverage: 'Con alcance en todo el territorio nacional' }; // [cliente · brochure p5]
export const services = [
  {
    slug: 'instalacion',
    name: 'Proyectos llave en mano',
    title: 'Proyectos llave en mano de refrigeración · Refridi',
    h1: 'Proyectos llave en mano de refrigeración industrial y comercial',
    description: 'Instalación de chillers, cavas cuarto, túneles y climatización de almacenes: del cálculo de carga térmica al arranque, en todo el país.',
    intro: 'Instalación de chillers, cavas cuarto, túneles y climatización de almacenes. Cada proyecto empieza por el cálculo de carga térmica.', // [cliente · brochure p5 + IG DWO2-bmDn4f]
    trabajos: [
      'Instalación de chillers',          // [cliente · brochure p5]
      'Cavas cuarto y túneles',           // [cliente · brochure p5]
      'Climatización de almacenes',       // [cliente · brochure p5]
      'Cálculo de carga térmica y balance térmico',
      'Unidades de compresión de alta eficiencia',
      'Automatización y control térmico para evitar mermas',
    ],
    clave: { text: 'Todo gran proyecto comienza con un número clave: la Carga Térmica', quote: true, source: 'IG DWO2-bmDn4f' }, // [cliente] literal
    cta: 'Pedir cotización del proyecto',
    waText: 'Hola Refridi, vi en la web los proyectos llave en mano. Quiero cotizar un proyecto de refrigeración.',
    related: { services: ['especializada', 'mantenimiento'], line: 'academia' },
  },
  {
    slug: 'especializada',
    name: 'Refrigeración especializada',
    title: 'Sistemas de racks, glicol y amoníaco · Refridi',
    h1: 'Refrigeración especializada en sistemas de racks, glicol y amoníaco',
    description: 'Expertos en sistemas de racks de compresores, refrigeración con glicol y amoníaco, con técnicos acreditados por FONDOIN en buenas prácticas.',
    intro: 'Expertos en sistemas de racks, glicol y amoníaco: las instalaciones centrales de la industria y el gran comercio, donde una falla detiene la línea entera.', // [cliente · brochure p5 + redactado]
    trabajos: [
      'Sistemas de racks de compresores', // [cliente · brochure p5]
      'Refrigeración con glicol',         // [cliente · brochure p5]
      'Sistemas de amoníaco',             // [cliente · brochure p5]
      'Buenas prácticas en refrigeración, con personal acreditado por FONDOIN', // [cliente · brochure p7]
    ],
    clave: { text: 'No improvisamos: nuestro personal está acreditado por FONDOIN en buenas prácticas de refrigeración industrial.', quote: false }, // [cliente · brochure p7]
    cta: 'Consultar su sistema',
    waText: 'Hola Refridi, vi en la web la refrigeración especializada. Quiero consultar por un sistema de racks, glicol o amoníaco.',
    related: { services: ['instalacion', 'diagnostico'], line: 'academia' },
  },
  {
    slug: 'mantenimiento',
    name: 'Mantenimiento 24/7',
    title: 'Mantenimiento 24/7 de refrigeración industrial · Refridi',
    h1: 'Mantenimiento 24/7 de refrigeración industrial y comercial',
    description: 'Mantenimiento preventivo y correctivo las 24 horas para asegurar la continuidad de su cadena de frío: cavas, cámaras, chillers y compresores.',
    intro: 'Preventivo y correctivo, las 24 horas, para asegurar la continuidad. Primero el diagnóstico, después la reparación: no ponemos parches.', // [cliente · brochure p5 + IG DYDlNeHjlEV]
    trabajos: [
      'Mantenimiento preventivo y correctivo, 24/7', // [cliente · brochure p5]
      'Mantenimiento predictivo',                     // [cliente · INSUMOS §Qué hacen]
      'Reparación de equipos de refrigeración',
      'Tableros eléctricos de refrigeración',
    ],
    clave: { text: 'La continuidad de su producción empieza en el tablero.', quote: false }, // [redactado sobre IG DXNQ1NwFrhv]
    cta: 'Reportar una falla',
    waText: 'Hola Refridi, vi en la web el mantenimiento 24/7. Quiero reportar una falla en un equipo de refrigeración.',
    related: { services: ['diagnostico', 'restauracion'], line: 'repuestos' },
  },
  {
    slug: 'diagnostico',
    name: 'Diagnóstico avanzado',
    title: 'Diagnóstico avanzado y eficiencia energética · Refridi',
    h1: 'Diagnóstico avanzado para optimizar la eficiencia energética',
    description: 'Evaluación técnica de su sistema de refrigeración con instrumentación, para corregir la causa de cada falla y optimizar la eficiencia energética.',
    intro: 'Evaluación técnica para optimizar la eficiencia energética. Medimos antes de reparar: se corrige la causa de la falla, no el síntoma.', // [cliente · brochure p5 + IG DYDlNeHjlEV]
    trabajos: [
      'Evaluación técnica del sistema',                              // [cliente · brochure p5]
      'Medición de presiones, temperaturas y consumo eléctrico',     // [redactado sobre IG CU7v2SUAElR]
      'Optimización de la eficiencia energética',                     // [cliente · brochure p5 y p8]
      'Recomendaciones para prolongar la vida útil de los equipos',   // [cliente · brochure p8]
    ],
    clave: { text: 'No ponemos parches', quote: true, source: 'IG DYDlNeHjlEV' }, // [cliente] literal
    cta: 'Solicitar evaluación técnica',
    waText: 'Hola Refridi, vi en la web el diagnóstico avanzado. Quiero una evaluación técnica de mi sistema de refrigeración.',
    related: { services: ['mantenimiento', 'especializada'], line: 'repuestos' },
  },
  {
    slug: 'restauracion',
    name: 'Tratamiento fenólico y restauración', // ronda 2: el tratamiento fenólico, por delante (servicio principal)
    title: 'Tratamiento fenólico y restauración de equipos · Refridi',
    h1: 'Tratamiento fenólico y restauración de equipos de refrigeración',
    description: 'Tratamiento fenólico anticorrosivo para serpentines en zonas costeras o húmedas, restauración integral de equipos y pintura de tuberías y aislamiento.',
    intro: 'Devolvemos a servicio equipos castigados por la corrosión y protegemos los que trabajan en zonas costeras o húmedas.', // [redactado]
    trabajos: [
      'Tratamiento fenólico anticorrosivo para serpentines',
      'Restauración integral de equipos',
      'Pintura y protección de tuberías y aislamiento',
    ],
    // [redactado sobre IG DbHL0NFFiKL y Db34Hmllo7K]
    clave: { text: 'En zonas costeras o húmedas, la corrosión empieza por el serpentín. El recubrimiento fenólico lo protege; el blanco o el aluminio en tuberías y aislamiento funcionan como escudo térmico.', quote: false },
    cta: 'Solicitar evaluación',
    waText: 'Hola Refridi, vi en la web el tratamiento fenólico y la restauración de equipos. Quiero una evaluación.',
    related: { services: ['mantenimiento', 'diagnostico'], line: null },
  },
];
export const serviceBySlug = (slug) => services.find((s) => s.slug === slug);

// "Aliados de la industria y el comercio" [cliente · brochure p6]: 4 grupos con sus rubros (el brochure cierra cada lista con "Y más…")
export const sectorsTitle = 'Aliados de la industria y el comercio';
export const sectors = [
  { id: 'alimentaria', name: 'Industria alimentaria', items: ['Frigoríficos', 'Mataderos', 'Embutidoras', 'Hieleras', 'Lácteos', 'Almacenes de cereales', 'Almacenes de granos'] },
  { id: 'retail', name: 'Retail y supermercados', items: ['Supermercados', 'Markets', 'Carnicerías', 'Pescaderías', 'Bodegones'] },
  { id: 'salud', name: 'Salud y gastronomía', items: ['Farmacias', 'Laboratorios', 'Clínicas', 'Hoteles', 'Restaurantes', 'Pastelerías', 'Heladerías'] },
  { id: 'logistica', name: 'Logística y bebidas', items: ['Cervecerías y refresqueras', 'Almacenes de frío', 'Centros de distribución'] },
];

// #clientes [cliente · brochure p7 y p11]; los logos, en logos.js
export const clientsSection = {
  title: 'Aliados con renombre',
  text: 'Más de 50 empresas gestionadas en la industria, el comercio y la logística confían su cadena de frío a Refridi.', // [redactado sobre p7]
};

// #calidad [cliente · brochure p7, p8 y p9; el de p9, abreviado]
export const quality = {
  title: 'Calidad que se puede certificar',
  text: 'No improvisamos. Nuestro personal está acreditado por FONDOIN en buenas prácticas de refrigeración industrial, y somos sede oficial de la Academia ARIR: eso nos mantiene a la vanguardia de la tecnología y de la formación técnica continua.',
  importer: 'Somos líderes en la comercialización de insumos de las marcas más reconocidas del mercado e importadores directos de la marca Danfoss Maneurop.',
  greenTitle: 'Comprometidos con la sostenibilidad',
  greenText: 'Integramos innovación tecnológica con estándares de seguridad y eficiencia energética. Diseñamos soluciones que optimizan el rendimiento de sus equipos, prolongan su vida útil y aseguran un control térmico confiable en procesos críticos.',
  greenSeal: 'Juntos por un futuro sostenible',
  lawTitle: 'Cumplimiento ambiental',
  lawText: 'Garantizamos el cumplimiento de las leyes y normativas ambientales vigentes en materia de refrigeración industrial. Implementamos refrigerantes ecológicos de bajo impacto ambiental y buenas prácticas para prevenir fugas y recuperar gases.',
};

// Repuestos [cliente · IG DZ43wAWOvVA, DYaleOhjqsC, DWCmPz3jtpN, DZn5gEwOoaB, IG destacado Repuestos; marcas: brochure p10] · sin precios
export const spares = {
  shipping: 'Envíos a Nivel Nacional', // [cliente · IG DYaleOhjqsC]
  cta: 'Consultar disponibilidad',
  brandsTitle: 'Insumos de primer nivel',              // [cliente · brochure p10]
  importer: 'Importadores directos de Danfoss Maneurop', // [cliente · brochure p7]
  families: [
    { id: 'motores', name: 'Motores ventiladores', detail: 'Kielmann KM42-515 de 1/4 HP · RGC de 1/4 a 1 HP', ask: 'motores ventiladores' },
    { id: 'valvulas', name: 'Válvulas solenoide', detail: 'DEGAR Parts', ask: 'válvulas solenoide' },
    { id: 'filtros', name: 'Filtros deshidratadores', detail: 'RGC', ask: 'filtros deshidratadores' },
    { id: 'compresores', name: 'Compresores', detail: 'Danfoss Maneurop, Copeland, Tecumseh, Embraco y más', ask: 'compresores' }, // [cliente · brochure p7 y p10]
    { id: 'instrumentos', name: 'Instrumentos', detail: 'Medidor de aislamiento UNI-T · manómetro digital Elitech MS-4000s', ask: 'instrumentos de medición' },
  ],
};

// Academia ARIR [cliente · bio de IG; "sede oficial": brochure p7] · sin precios, fechas ni instructores
export const academy = {
  name: 'Academia ARIR',
  seat: 'Sede oficial de la Academia ARIR', // [cliente · brochure p7]
  programs: [
    'Refrigeración Básica, Módulo 1',                                  // [cliente · IG DdUkv8dFu1P]
    'Buenas Prácticas en Refrigeración, con FONDOIN',                  // [cliente · IG DXp3QJuFMih]
    'Perfeccionamiento técnico: válvulas de expansión, presostatos y carga térmica', // [cliente · IG DXE-G0FjnyB]
  ],
  attendance: 'Más de 40 profesionales de toda Venezuela', // [cliente · IG DV9w2lTDlk4] asistieron a una capacitación con FONDOIN
  cta: 'Pedir la próxima fecha',
  waText: waText.academia,
};
