// Galería de trabajos: fotos y reels del IG de Refridi (#trabajos en el home y "En obra" en cada ficha de servicio). Los datos, editables
// desde el panel que viene, en galeria.json (origen y pendientes en su _fuente); aquí solo lo que se deriva de ellos.
// Archivos: public/img/ig/<id>-<ancho>.{avif,webp,jpg} (la foto o el póster del video) y public/video/<id>.mp4 (insumos/galeria.py).
// Sin imports de Astro/Vite: lo prueba tests/site.test.mjs.
import data from './galeria.json' with { type: 'json' };
import { serviceBySlug } from './site.js';

/** 10.2 → '0:10' */
export const reloj = (s) => { const t = Math.round(s); return `${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')}`; };

// img: la forma que espera ui/Picture.astro · r: ancho / alto (la rejilla reparte cada fila por r) · servicioData: la entrada de site.js
export const piezas = data.piezas.map((p) => ({
  ...p,
  img: { base: p.archivos.imagen, w: p.w, h: p.h, widths: p.archivos.anchos, alt: p.alt },
  r: +(p.w / p.h).toFixed(4),
  reloj: p.tipo === 'video' ? reloj(p.duracion) : null,
  servicioData: p.servicio ? serviceBySlug(p.servicio) : null,
}));

/** Las piezas de un servicio (ficha /servicios/<slug>/), en el orden del JSON. */
export const piezasDe = (slug, n = 3) => piezas.filter((p) => p.servicio === slug).slice(0, n);
