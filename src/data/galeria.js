// Galería de trabajos: fotos y videos de Refridi, del IG y de los que mandó el cliente (#trabajos en el home y "En obra" en cada ficha de servicio).
// Qué piezas, en qué orden y con qué pie, alt y servicio: contenido.json (galeria), que se edita desde /panel/. Los archivos de cada una:
// galeria.json (sin notas dentro: viaja al navegador) o, si se subió desde el panel, GALERIA de panel.js. Aquí solo lo que se deriva.
// Archivos: public/img/ig/<id>-<ancho>.{avif,webp,jpg} (la foto o el póster del video) y public/video/<id>.mp4 (insumos/galeria.py); las del
// panel, public/img/galeria/<id>-<ancho>.* (tools/fotos-panel.mjs, en cada build). Sin imports de Astro/Vite: lo prueba tests/site.test.mjs.
// Origen: [cliente · IG @refridioficial_ y material que mandó por WhatsApp el 2026-12-17 (ronda 2)]; Diego autorizó usar lo del IG (2026-10-07 y
// 2026-12-05). ig = enlace al post, o null si la pieza no salió del IG (el visor esconde «Ver en Instagram»). Pies y alt de la ronda 2,
// [redactado]. Una pieza que se quita en el panel sigue en galeria.json: no se pierde su archivo. Nadie con la gorra hacia atrás (pedido del
// cliente): salieron tablero, azotea y academia-bpr; diagnostico-camara se recortó; a planta, cava-cuarto y manos-expertas se les quitó ese
// tramo. Nada con la marca de agua de Gemini. POR CONFIRMAR Q21: casi todas muestran técnicos o participantes reconocibles.
// restauracion-integral es el recorte de un flyer (sin su texto); academia-practica, un reel en colaboración con @arir_ve. Videos sin audio.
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
