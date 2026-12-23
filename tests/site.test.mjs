// node --test tests/   (sin dependencias: node:test + node:assert)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import * as site from '../src/data/site.js';
import { fotos } from '../src/data/fotos.js';
import contenido from '../src/data/contenido.json' with { type: 'json' };
import { clientes, marcas, sellos } from '../src/data/logos.js';
import { piezas, piezasDe, pieza, reloj } from '../src/data/galeria.js';
import { listas, rutaFoto, nueva } from '../src/data/panel.js';

const { wa, whatsapp, waText, normalizeDemo, services, sectors } = site;
const pub = (p) => new URL(`../public/${p}`, import.meta.url);

test('wa() apunta al único número (Q3: 0424 133 8650)', () => {
  assert.equal(wa('servicios'), 'https://wa.me/584241338650');
  assert.deepEqual(Object.keys(whatsapp), ['servicios']);
  for (const otra of ['repuestos', 'academia', 'ventas']) assert.throws(() => wa(otra, 'x'), /desconocida/);
});

test('wa() codifica el texto (tildes, ñ, signos, espacios, &, #)', () => {
  const t = '¿Tienen disponible válvulas solenoide? Año & #2 ñ';
  const u = new URL(wa('servicios', t));
  assert.equal(u.searchParams.get('text'), t);
  assert.ok(!/[ ¿ñá&#]/.test(u.search.slice(1).replace(/^text=/, '')), 'el query no lleva caracteres sin codificar');
  assert.equal(wa('servicios', waText.home), `https://wa.me/${whatsapp.servicios}?text=${encodeURIComponent(waText.home)}`);
});

test('demo se normaliza', () => {
  for (const v of ['1', 'true', 'TRUE', 'yes', 1, true]) assert.equal(normalizeDemo(v), true, String(v));
  for (const v of ['', 'off', 'OFF', '0', 'false', ' off ', undefined, null, 0, false]) assert.equal(normalizeDemo(v), false, String(v));
  assert.equal(typeof site.demo, 'boolean');
});

test('analitica(): solo con un token de 32 hex y fuera de la vista previa', { skip: site.demo && 'build de vista previa' }, () => {
  const prod = new URL('https://refridi.com.ve'), vista = new URL('https://diestorn03.github.io');
  const antes = process.env.PUBLIC_CF_ANALYTICS_TOKEN;
  try {
    delete process.env.PUBLIC_CF_ANALYTICS_TOKEN;
    assert.equal(site.analitica(prod), null, 'sin token, nada');
    process.env.PUBLIC_CF_ANALYTICS_TOKEN = ` ${'a1'.repeat(16)} `;
    assert.equal(site.analitica(prod), 'a1'.repeat(16));
    assert.equal(site.analitica(vista), null, 'nunca en github.io');
    process.env.PUBLIC_CF_ANALYTICS_TOKEN = `{"token": "${'a1'.repeat(16)}"}`;
    assert.throws(() => site.analitica(prod), /32 caracteres/);
  } finally {
    if (antes === undefined) delete process.env.PUBLIC_CF_ANALYTICS_TOKEN; else process.env.PUBLIC_CF_ANALYTICS_TOKEN = antes;
  }
});

test('cada servicio tiene slug, nombre, waText y CTA', () => {
  // las 4 soluciones del brochure (p5), en su orden, y restauración (IG)
  assert.deepEqual(services.map((s) => s.slug), ['instalacion', 'especializada', 'mantenimiento', 'diagnostico', 'restauracion']);
  for (const s of services) {
    assert.match(s.slug, /^[a-z]+(-[a-z]+)*$/, 'slug en minúsculas, sin tildes');
    for (const k of ['name', 'h1', 'title', 'description', 'intro', 'cta', 'waText']) assert.ok(s[k]?.trim(), `${s.slug}.${k}`);
    assert.ok(s.title.length <= 60, `${s.slug}: title ≤60 (${s.title.length})`);
    assert.ok(s.description.length <= 155, `${s.slug}: description ≤155 (${s.description.length})`);
    assert.match(s.waText, /^Hola Refridi, vi en la web /);
    assert.ok(s.trabajos.length >= 3);
    for (const r of s.related.services) assert.ok(site.serviceBySlug(r), `${s.slug}: relacionado ${r}`);
  }
  assert.equal(sectors.length, 4);
  assert.ok(site.brand.description.length <= 155, `brand.description ≤155 (${site.brand.description.length})`);
});

test('waText de todas las páginas dicen de dónde vienen', () => {
  for (const [k, v] of Object.entries(waText)) {
    const t = typeof v === 'function' ? v('compresores') : v;
    assert.match(t, /web/, k);
  }
});

test('no hay números ni textos de otros clientes', () => {
  // sin lo que escribe el cliente en /panel/: sus palabras no se vetan (y una suya no puede frenar la publicación). Los de 1 o 2
  // letras se quedan: un pie «24» se borraría también de dentro del número de WhatsApp
  const suyo = [];
  JSON.stringify(contenido, (k, v) => (typeof v === 'string' && v.length > 2 && suyo.push(JSON.stringify(v).slice(1, -1).toLowerCase()), v));
  let dump = JSON.stringify(site, (k, v) => (typeof v === 'function' ? v.toString() : v)).toLowerCase(); // spares.families[].ask va con la inicial en minúscula
  for (const t of suyo.sort((a, b) => b.length - a.length)) dump = dump.replaceAll(t, '');
  // otros proyectos del estudio (gate de higiene, PREPARACION §8)
  assert.doesNotMatch(dump, /visual ?dental|vd[:-]|ssds|renew|expertsddt|polanco|15106760418|dimensionar|Cotizar por WhatsApp|visita técnica/i);
  // CTAs vetados (CONCEPTO §8)
  assert.doesNotMatch(dump, /pedir diagnóstico|\bagend|coordinar visita|solicitar visita/i);
  // los clientes de Refridi (Q13) viven solo en logos.js: site.js no los nombra
  assert.doesNotMatch(dump, /polar|plumrose|del monte|puig|luxor|catania|euroma|deliplaza/i);
  // solo el número de Refridi (Q3: un solo número, 0424 133 8650); nada de prefijos +1
  const nums = dump.match(/\b\d{10,13}\b/g) ?? [];
  for (const n of nums) assert.equal(n, '584241338650', `número ajeno: ${n}`);
});

test('cada foto tiene sus archivos (3 formatos por ancho + niebla) y su alt', () => {
  for (const [lugar, f] of Object.entries(fotos)) {
    assert.ok(f.alt?.trim(), `${lugar}: alt`);
    assert.equal(f.widths.at(-1), f.w, `${lugar}: el último ancho es el nativo`);
    for (const w of f.widths) for (const ext of ['avif', 'webp', 'jpg']) assert.ok(existsSync(pub(`${f.base}-${w}.${ext}`)), `${f.base}-${w}.${ext}`);
    assert.ok(existsSync(pub(`${f.base}-niebla.avif`)), `${lugar}: niebla`);
  }
});

test('logos del brochure: archivo, nombre y tamaño', () => {
  assert.equal(clientes.length, 36, 'clientes del brochure p11, menos los 2 que tachó el cliente en la ronda 1, más los 3 de la ronda 2');
  assert.equal(marcas.length, 26, 'marcas del brochure p10');
  const all = [...clientes, ...marcas, ...Object.values(sellos)];
  assert.equal(new Set(all.map((l) => l.id)).size, all.length, 'ids únicos');
  for (const l of all) {
    assert.ok(l.name?.trim(), `${l.id}: nombre`);
    assert.ok(l.w > 0 && l.h > 0 && l.w <= 280 && l.h <= 140, `${l.id}: tamaño`);
    assert.ok(existsSync(pub(l.src)), l.src);
  }
});

test('galería: archivos, alt, texto, enlace y servicio', () => {
  const { min, tope } = listas.galeria;
  assert.ok(piezas.length >= min && piezas.length <= tope, `${min}-${tope} piezas (${piezas.length})`);
  assert.equal(new Set(piezas.map((p) => p.id)).size, piezas.length, 'ids únicos');
  for (const p of piezas) {
    assert.ok(['foto', 'video'].includes(p.tipo), `${p.id}: tipo`);
    assert.ok(p.alt?.trim() && p.texto?.trim(), `${p.id}: alt y texto`);
    assert.ok(p.texto.length <= 140, `${p.id}: texto corto (${p.texto.length})`);
    if (p.ig !== null) assert.match(p.ig, /^https:\/\/www\.instagram\.com\/(p|reel)\/[\w-]+\/$/, `${p.id}: enlace al post`);
    assert.ok(p.servicio === null || p.servicio === 'academia' || site.serviceBySlug(p.servicio), `${p.id}: servicio ${p.servicio}`);
    assert.equal(!!p.destino, p.servicio !== null, `${p.id}: destino`);
    assert.equal(p.archivos.anchos.at(-1), p.w, `${p.id}: el último ancho es el nativo`);
    // las subidas desde el panel: sus tamaños los saca el build (tools/fotos-panel.mjs), que corre después de npm test
    if (nueva(p.id)) { assert.ok(existsSync(new URL(`../${rutaFoto(p.id)}`, import.meta.url)), rutaFoto(p.id)); continue; }
    for (const w of p.archivos.anchos) for (const ext of ['avif', 'webp', 'jpg']) assert.ok(existsSync(pub(`${p.archivos.imagen}-${w}.${ext}`)), `${p.archivos.imagen}-${w}.${ext}`);
    if (p.tipo === 'video') {
      assert.ok(existsSync(pub(p.archivos.video)), p.archivos.video);
      assert.ok(p.duracion > 0 && p.duracion <= 20, `${p.id}: duración`);
    }
  }
  assert.ok(piezasDe('instalacion').length <= 3 && piezasDe('instalacion').every((p) => p.servicio === 'instalacion'));
  const n = pieza({ id: 'n0000000000001', texto: 'Cava nueva', alt: 'Una cava', servicio: '' });
  assert.deepEqual([n.tipo, n.img.base, n.img.widths.at(-1), n.r, n.ig, n.servicio, n.destino], ['foto', 'img/galeria/n0000000000001', 1200, 0.8, null, null, null]);
  assert.equal(pieza({ id: 'altura', texto: 'x', alt: 'y', servicio: 'academia' }).destino.path, '/#academia');
  assert.equal(reloj(10.2), '0:10');
  assert.equal(reloj(59.6), '1:00');
});

test('despiece.json: un acto por dibujo y cada rótulo con su pieza en el componente', () => {
  const actos = JSON.parse(readFileSync(new URL('../src/data/despiece.json', import.meta.url), 'utf8')).actos;
  const dibujo = { unidad: 'Equipo', chiller: 'Chiller' };
  assert.deepEqual(actos.map((a) => a.equipo), ['unidad', 'chiller']);
  for (const a of actos) {
    for (const k of ['aria', 'lema', 'pre', 'titulo', 'texto']) assert.ok(a[k]?.trim(), `${a.equipo}: falta ${k}`);
    const src = readFileSync(new URL(`../src/components/ui/${dibujo[a.equipo]}.astro`, import.meta.url), 'utf8');
    // la clave es la pieza: rotulos.<pieza> en el componente (los ventiladores de Equipo, por índice: rotulos[`fan${n}`])
    for (const p of Object.keys(a.rotulos)) assert.ok(src.includes(`rotulos.${p} `) || (/^fan\d$/.test(p) && src.includes('rotulos[`fan${n}`]')), `${a.equipo}: la pieza "${p}" no está en ${dibujo[a.equipo]}.astro`);
  }
});

test('horario en hora de 12 (ronda 1: "la hora normal")', () => {
  assert.deepEqual(site.contact.hours.map((h) => h.text), ['8:00 a.m. a 5:30 p.m.', '9:00 a.m. a 2:00 p.m.']);
  assert.deepEqual(['00:00', '12:00', '12:30', '23:59'].map(site.hora12), ['12:00 a.m.', '12:00 p.m.', '12:30 p.m.', '11:59 p.m.']);
});
