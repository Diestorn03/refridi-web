#!/usr/bin/env node
// Fotos que subió el cliente desde /panel/ (src/data/fotos-panel/<lugar>.jpg, ya recortadas al tamaño del hueco) → los tamaños y formatos
// que pinta ui/Picture.astro y la niebla de ui/Vidrio.astro, encima de los de public/img/fotos/. Corre antes de cada `npm run build`; sin
// fotos subidas no hace nada. Un archivo dañado detiene el build: el sitio publicado se queda como estaba.
// Uso: node tools/fotos-panel.mjs [carpeta de salida]
import sharp from 'sharp';
import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { fotos } from '../src/data/fotos.js';
import { rutaFoto } from '../src/data/panel.js';
import { niebla } from './niebla.mjs';

const raiz = fileURLToPath(new URL('../', import.meta.url));
const salida = resolve(process.argv[2] ?? `${raiz}public`);
for (const [lugar, f] of Object.entries(fotos)) {
  const src = raiz + rutaFoto(lugar);
  if (!existsSync(src)) continue;
  for (const w of f.widths) {
    const im = () => sharp(src, { failOn: 'error' }).resize(w, Math.round((w * f.h) / f.w), { fit: 'cover' });
    const a = `${salida}/${f.base}-${w}`;
    await im().avif({ quality: 52 }).toFile(`${a}.avif`);
    await im().webp({ quality: 76 }).toFile(`${a}.webp`);
    await im().jpeg({ quality: 78, mozjpeg: true }).toFile(`${a}.jpg`);
  }
  await niebla(src, `${salida}/${f.base}-niebla.avif`);
  console.log(`fotos-panel: ${lugar}`);
}
