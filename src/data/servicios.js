// Datos de las fichas /servicios/<slug>/ (MAPA §3 "Plantilla de servicio"). La base (title, h1, description, intro, trabajos, clave, cta,
// waText, related) vive en site.js; aquí solo lo que la ficha necesita y site.js no trae. [redactado] salvo que diga [cliente].
import { services, serviceBySlug, spares } from './site.js';

// "Motores ventiladores, válvulas solenoide, …, compresores e instrumentos" desde spares.families (una sola lista que mantener)
const familias = new Intl.ListFormat('es', { type: 'conjunction' }).format(spares.families.map((f) => f.name.toLowerCase()));

// Bloque "relacionados": la línea de negocio que aplica a cada servicio (MAPA §3, tabla de slugs).
// La propuesta no tiene /repuestos/ ni /academia/ (Q6): van a su sección del home.
const lines = {
  repuestos: {
    href: '/#repuestos',
    name: 'Repuestos y herramientas',
    text: `${familias[0].toUpperCase()}${familias.slice(1)}, con ${spares.shipping.toLowerCase()}.`, // [cliente · IG DYaleOhjqsC]
  },
  academia: {
    href: '/#academia',
    name: 'Academia ARIR',
    text: 'Perfeccionamiento técnico en carga térmica, válvulas de expansión y presostatos.', // [cliente · IG DXE-G0FjnyB] · Q6
  },
};

// equipos y sectores: «para qué equipos y en qué sectores» de la propuesta [redactado sobre los trabajos de cada servicio y los rubros del
// brochure p6]; por aprobar con el cliente.
const extra = {
  instalacion: {
    alcance: 'Del cálculo al arranque: el proyecto se dimensiona antes de comprar un solo equipo y se entrega funcionando.',
    equipos: 'Chillers, cavas cuarto, túneles de congelación, unidades de compresión y climatización de almacenes.',
    sectores: 'Industria alimentaria, supermercados, laboratorios, almacenes de frío y centros de distribución.',
  },
  especializada: {
    alcance: 'Para los sistemas centrales de frío, con buenas prácticas en el manejo de refrigerantes, de la evaluación al mantenimiento.',
    equipos: 'Racks de compresores y sistemas centrales con glicol o amoníaco.',
    sectores: 'Frigoríficos, embutidoras, lácteos, cervecerías y refresqueras, supermercados y almacenes de frío.',
  },
  mantenimiento: {
    alcance: 'Desde la rutina preventiva hasta la reparación de la falla, con el equipo en sitio y a cualquier hora.',
    equipos: 'Cavas, cámaras, chillers, compresores, exhibidores y tableros eléctricos de refrigeración.',
    sectores: 'Industria alimentaria, supermercados, farmacias, clínicas, hoteles, restaurantes y almacenes de frío.',
  },
  diagnostico: {
    alcance: 'Para sistemas que consumen de más, fallan seguido o no sostienen la temperatura: primero la medición, después la decisión.',
    equipos: 'Chillers, racks, cavas, cámaras y unidades condensadoras en operación.',
    sectores: 'Industria alimentaria, retail y supermercados, salud y gastronomía, logística y bebidas.',
  },
  restauracion: {
    alcance: 'Para equipos con corrosión, desgaste o pintura vencida, antes de que la falla obligue a reemplazarlos.',
    equipos: 'Serpentines, unidades condensadoras, chillers, tuberías y su aislamiento.',
    sectores: 'Plantas, comercios y almacenes de cualquier rubro, sobre todo en zonas costeras o húmedas.',
  },
};

export const paginas = services.map((s) => ({
  ...s,
  ...extra[s.slug],
  relatedServices: s.related.services.map(serviceBySlug),
  relatedLine: lines[s.related.line] ?? null,
}));
