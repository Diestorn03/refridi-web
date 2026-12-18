#!/usr/bin/env node
// Fotos que subió el cliente desde /panel/ → los tamaños y formatos que pinta ui/Picture.astro. Las fijas (src/data/fotos-panel/<lugar>.jpg,
// ya recortadas al tamaño del hueco) van encima de las de public/img/fotos/, con su niebla (ui/Vidrio.astro); las nuevas de la galería
// (src/data/galeria-panel/<id>.jpg, a GALERIA de panel.js) van a public/img/galeria/, solo las que siguen en contenido.json. Corre antes
// de cada `npm run build`; sin fotos subidas no hace nada. Un archivo dañado o que falta detiene el build: el sitio publicado se queda como estaba.
// Uso: node tools/fotos-panel.mjs [carpeta de salida]
import sharp from 'sharp';
import { existsSync, mkdirSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import contenido from '../src/data/contenido.json' with { type: 'json' };
import { fotos } from '../src/data/fotos.js';
import { rutaFoto, nueva, GALERIA } from '../src/data/panel.js';
import { niebla } from './niebla.mjs';

const raiz = fileURLToPath(new URL('../', import.meta.url));
const salida = resolve(process.argv[2] ?? `${raiz}public`);

async function tamanos(src, base, { w: W, h: H }, anchos) {
  for (const w of anchos) {
    const im = () => sharp(src, { failOn: 'error' }).resize(w, Math.round((w * H) / W), { fit: 'cover' });
    const a = `${salida}/${base}-${w}`;
    await im().avif({ quality: 52 }).toFile(`${a}.avif`);
    await im().webp({ quality: 76 }).toFile(`${a}.webp`);
    await im().jpeg({ quality: 78, mozjpeg: true }).toFile(`${a}.jpg`);
  }
}

for (const [lugar, f] of Object.entries(fotos)) {
  const src = raiz + rutaFoto(lugar);
  if (!existsSync(src)) continue;
  await tamanos(src, f.base, f, f.widths);
  await niebla(src, `${salida}/${f.base}-niebla.avif`);
  console.log(`fotos-panel: ${lugar}`);
}

for (const { id } of contenido.galeria.filter((g) => nueva(g.id))) {
  mkdirSync(`${salida}/img/galeria`, { recursive: true });
  await tamanos(raiz + rutaFoto(id), `img/galeria/${id}`, GALERIA, GALERIA.anchos);
  console.log(`fotos-panel: galería ${id}`);
}
