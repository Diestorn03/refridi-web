// Galería de trabajos: fotos y videos de Refridi, del IG y de los que mandó el cliente (#trabajos en el home y "En obra" en cada ficha de servicio).
// Qué piezas, en qué orden y con qué pie, alt y servicio: contenido.json (galeria), que se edita desde /panel/. Los archivos de cada una:
// galeria.json (origen y pendientes en su _fuente) o, si se subió desde el panel, GALERIA de panel.js. Aquí solo lo que se deriva.
// Archivos: public/img/ig/<id>-<ancho>.{avif,webp,jpg} (la foto o el póster del video) y public/video/<id>.mp4 (insumos/galeria.py); las del
// panel, public/img/galeria/<id>-<ancho>.* (tools/fotos-panel.mjs, en cada build). Sin imports de Astro/Vite: lo prueba tests/site.test.mjs.
import data from './galeria.json' with { type: 'json' };
import contenido from './contenido.json' with { type: 'json' };
import { GALERIA } from './panel.js';
import { serviceBySlug, academy } from './site.js';

/** 10.2 → '0:10' */
export const reloj = (s) => { const t = Math.round(s); return `${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')}`; };

// servicio → a dónde lleva el rótulo de la pieza: la ficha del servicio, o la sección de la academia (no es un servicio de site.js)
const destino = (slug) => {
  if (slug === 'academia') return { name: academy.name, path: '/#academia' };
  const s = slug && serviceBySlug(slug);
  return s ? { name: s.name, path: `/servicios/${s.slug}/` } : null;
};

const catalogo = Object.fromEntries(data.piezas.map((p) => [p.id, p]));
const subida = (id) => ({ id, tipo: 'foto', archivos: { imagen: `img/galeria/${id}`, anchos: GALERIA.anchos }, w: GALERIA.w, h: GALERIA.h, ig: null });

/** Una fila de contenido.json → la pieza que pinta ui/Galeria.astro. img: la forma de ui/Picture.astro · r: ancho / alto (la rejilla
 *  reparte cada fila por r) · servicio: el slug o null · destino: { name, path } o null */
export function pieza({ id, texto, alt, servicio }) {
  const p = { ...(catalogo[id] ?? subida(id)), texto, alt, servicio: servicio || null };
  return {
    ...p,
    img: { base: p.archivos.imagen, w: p.w, h: p.h, widths: p.archivos.anchos, alt },
    r: +(p.w / p.h).toFixed(4),
    reloj: p.tipo === 'video' ? reloj(p.duracion) : null,
    destino: destino(p.servicio),
  };
}
export const piezas = contenido.galeria.map(pieza);

/** Las piezas de un servicio (ficha /servicios/<slug>/), en el orden del JSON. */
export const piezasDe = (slug, n = 3) => piezas.filter((p) => p.servicio === slug).slice(0, n);
