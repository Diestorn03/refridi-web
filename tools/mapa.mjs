#!/usr/bin/env node
// Mapa de presencia (#presencia, src/components/home/Presencia.astro): genera src/data/mapa-ve.js (no se edita a mano) desde Natural Earth
// admin-1 10m (dominio público). Sale: un path por estado (23 + Distrito Capital; Vargas va como La Guaira, su nombre desde 2019), el
// contorno del país, las Dependencias Federales (islas, sin interacción; Isla de Aves, a 15,7° N, queda fuera del cuadro), la Zona en
// Reclamación (las 5 regiones de Guyana al oeste del Esequibo, unidas en un contorno) y la escarcha de triángulos: rejilla cuadrada sobre
// el país, cada celda entera o partida por una diagonal, un path por tono (el tono 0 es el fondo, no se dibuja), más clara cerca de Maracay.
// Semilla fija: misma salida en cada corrida. El build solo la recorta con los estados que tienen presencia (src/data/presencia.json).
// Proyección: Mercator esférica (a 0-12° N casi no deforma), ajustada a ANCHO de ancho, coordenadas enteras y relativas.
// Insumos (insumos/ va en .gitignore):
//   mkdir -p insumos/mapa && curl -L -o insumos/mapa/ne.zip https://naciscdn.org/naturalearth/10m/cultural/ne_10m_admin_1_states_provinces.zip
//   unzip -o insumos/mapa/ne.zip -d insumos/mapa
// Uso: node tools/mapa.mjs   (llama dos veces a `npx -y mapshaper`: sin dependencias nuevas)
import { spawnSync } from 'node:child_process';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const ROOT = fileURLToPath(new URL('../', import.meta.url));
const DIR = 'insumos/mapa/';
const SHP = `${DIR}ne_10m_admin_1_states_provinces.shp`;
const OUT = `${ROOT}src/data/mapa-ve.js`;
const ANCHO = 1000;
const MARGEN = 8;
const SIMPLIFICAR = 'interval=1500'; // mapshaper -simplify: tolerancia de 1,5 km (≈0,8 unidades del viewBox; meta: < 35 KB entre estados, contorno, islas y zona)
const ESEQUIBO = ['GY-BA', 'GY-PM', 'GY-CU', 'GY-PT', 'GY-UT']; // Barima-Waini, Pomeroon-Supenaam, Cuyuni-Mazaruni, Potaro-Siparuni, Alto Tacutu-Alto Esequibo
const MARACAY = [-67.5958, 10.2469];      // lon, lat del centro de Maracay
// escarcha: lado de la celda (unidades del viewBox), alcance del aclarado alrededor de Maracay y semilla
const CELDA = 26;
const ALCANCE = 560;
const SEMILLA = 20261205;

if (!existsSync(`${ROOT}${SHP}`)) {
  console.error(`Falta ${SHP}. Descárguelo (ver la cabecera de tools/mapa.mjs).`);
  process.exit(1);
}
// shell: Windows no deja lanzar npx.cmd sin ella. Las expresiones van entre comillas dobles (sirven en cmd y en sh)
const mapshaper = (args) => {
  const r = spawnSync('npx', ['-y', 'mapshaper', ...args], { cwd: ROOT, shell: true, stdio: 'inherit' });
  if (r.status !== 0) process.exit(r.status ?? 1);
};

/* ---------- 1. Venezuela y Guyana, con los campos que hacen falta ---------- */
mapshaper([SHP, '-filter', `"adm0_a3=='VEN'||adm0_a3=='GUY'"`, '-filter-fields', 'adm0_a3,iso_3166_2,name', '-o', 'format=geojson', 'precision=0.00001', `${DIR}ve-guy.json`]);
const slug = (s) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z]+/g, '-');
const NOMBRE = { 'VE-X': 'La Guaira' };
const entrada = JSON.parse(readFileSync(`${ROOT}${DIR}ve-guy.json`, 'utf8'));
entrada.features = entrada.features.flatMap((f) => {
  const { adm0_a3: pais, iso_3166_2: iso, name } = f.properties;
  if (pais === 'GUY') return ESEQUIBO.includes(iso) ? [{ ...f, properties: { grupo: 'esequibo' } }] : [];
  if (iso === 'VE-W') return [{ ...f, properties: { grupo: 'dependencias' } }];
  if (!name) return []; // VE-X01~: Isla de Aves
  const nombre = NOMBRE[iso] ?? name;
  return [{ ...f, properties: { grupo: 'estado', id: slug(nombre), nombre } }];
});
writeFileSync(`${ROOT}${DIR}ve-entrada.json`, JSON.stringify(entrada));

/* ---------- 2. simplificar con topología (las fronteras compartidas siguen pegadas) y unir por grupo ---------- */
mapshaper([`${DIR}ve-entrada.json`, 'name=estados', '-simplify', SIMPLIFICAR, 'keep-shapes', '-dissolve', 'grupo', '+', 'name=grupos', '-o', 'target=*', 'format=geojson', 'precision=0.00001', DIR]);
const estados = JSON.parse(readFileSync(`${ROOT}${DIR}estados.json`, 'utf8')).features.filter((f) => f.properties.grupo === 'estado');
const grupos = Object.fromEntries(JSON.parse(readFileSync(`${ROOT}${DIR}grupos.json`, 'utf8')).features.map((f) => [f.properties.grupo, f]));

/* ---------- 3. proyección y ajuste ---------- */
const merc = ([lon, lat]) => [lon, (-Math.log(Math.tan(Math.PI / 4 + (lat * Math.PI) / 360)) * 180) / Math.PI];
const anillos = (f) => (f.geometry.type === 'Polygon' ? [f.geometry.coordinates] : f.geometry.coordinates).flat(); // [[lon,lat]…] por anillo
const todos = Object.values(grupos).flatMap(anillos).flat().map(merc);
const [x0, y0, x1, y1] = todos.reduce(([a, b, c, d], [x, y]) => [Math.min(a, x), Math.min(b, y), Math.max(c, x), Math.max(d, y)], [Infinity, Infinity, -Infinity, -Infinity]);
const k = (ANCHO - 2 * MARGEN) / (x1 - x0);
const ALTO = Math.ceil((y1 - y0) * k + 2 * MARGEN);
const pr = (p) => { const [x, y] = merc(p); return [(x - x0) * k + MARGEN, (y - y0) * k + MARGEN]; };

// anillo → "M x y l dx dy … z" con enteros (relativos desde el punto redondeado: sin deriva). Anillos de < 3 puntos se caen.
const junta = (ns) => ns.reduce((s, n, i) => s + (i && n >= 0 ? ' ' : '') + n, '');
function anillo(ring) {
  const pts = [];
  for (const p of ring.slice(0, -1).map(pr)) {
    const q = [Math.round(p[0]), Math.round(p[1])];
    if (!pts.length || q[0] !== pts.at(-1)[0] || q[1] !== pts.at(-1)[1]) pts.push(q);
  }
  if (pts.length > 1 && pts[0][0] === pts.at(-1)[0] && pts[0][1] === pts.at(-1)[1]) pts.pop();
  if (pts.length < 3) return '';
  const d = pts.slice(1).flatMap((q, i) => [q[0] - pts[i][0], q[1] - pts[i][1]]);
  return `M${junta(pts[0])}l${junta(d)}z`;
}
const path = (f) => anillos(f).map(anillo).join('');

/* ---------- 4. escarcha ---------- */
// punto en polígono (par-impar sobre todos los anillos del país, proyectados)
const pais = anillos(grupos.estado).map((r) => r.map(pr));
const dentro = ([x, y]) => {
  let c = false;
  for (const r of pais) for (let i = 0, j = r.length - 1; i < r.length; j = i++) {
    const [xi, yi] = r[i], [xj, yj] = r[j];
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) c = !c;
  }
  return c;
};
// una celda entra si alguna de sus 5×5 muestras cae en el país o si contiene un vértice (penínsulas y cayos más finos que la muestra)
const vertices = pais.flat();
const toca = (cx, cy) => {
  for (let i = 0; i <= 4; i++) for (let j = 0; j <= 4; j++) if (dentro([cx + (i * CELDA) / 4, cy + (j * CELDA) / 4])) return true;
  return vertices.some(([x, y]) => x >= cx && x <= cx + CELDA && y >= cy && y <= cy + CELDA);
};
let s = SEMILLA; // mulberry32
const azar = () => { s = (s + 0x6d2b79f5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const TONOS = 6;
const tono = (t) => Math.max(0, Math.min(TONOS - 1, Math.round(t)));
const sede = pr(MARACAY);
const capas = Array.from({ length: TONOS }, () => []);
const caja = pais.flat().reduce(([a, b, c, d], [x, y]) => [Math.min(a, x), Math.min(b, y), Math.max(c, x), Math.max(d, y)], [Infinity, Infinity, -Infinity, -Infinity]);
for (let cy = Math.floor(caja[1] / CELDA) * CELDA; cy < caja[3]; cy += CELDA) {
  for (let cx = Math.floor(caja[0] / CELDA) * CELDA; cx < caja[2]; cx += CELDA) {
    if (!toca(cx, cy)) continue;
    const d = Math.hypot(cx + CELDA / 2 - sede[0], cy + CELDA / 2 - sede[1]) / ALCANCE;
    const cerca = (1 - Math.min(1, d)) ** 1.6;                                     // 1 en Maracay → 0 en el borde del alcance
    const t = tono(0.35 + 4.8 * cerca + (azar() - 0.5) * 1.7 + (azar() < 0.035 ? 1.6 : 0)); // ruido y algún destello lejos
    const n = CELDA;
    const [a, b] = [cx, cy];
    if (azar() < 0.28) { capas[t].push(`M${a} ${b}h${n}v${n}h-${n}z`); continue; }
    const t2 = tono(t + (azar() < 0.5 ? -1 : 1) * (azar() < 0.25 ? 2 : 1));
    if (azar() < 0.5) { // diagonal "\": arriba-derecha / abajo-izquierda
      capas[t].push(`M${a} ${b}h${n}v${n}z`);
      capas[t2].push(`M${a} ${b}l${n} ${n}h-${n}z`);
    } else {            // diagonal "/": arriba-izquierda / abajo-derecha
      capas[t].push(`M${a} ${b}h${n}l-${n} ${n}z`);
      capas[t2].push(`M${a + n} ${b}v${n}h-${n}z`);
    }
  }
}

/* ---------- 5. salida ---------- */
const centro = (f) => { const p = anillos(f).flat().map(pr); const xs = p.map((q) => q[0]), ys = p.map((q) => q[1]); return [Math.round((Math.min(...xs) + Math.max(...xs)) / 2), Math.round((Math.min(...ys) + Math.max(...ys)) / 2)]; };
const ESTADOS = Object.fromEntries(estados.map((f) => [f.properties.id, path(f)]).sort(([a], [b]) => a.localeCompare(b)));
const datos = {
  MAPA: { w: ANCHO, h: ALTO },
  SEDE: { x: +sede[0].toFixed(1), y: +sede[1].toFixed(1) },
  ESTADOS,
  CONTORNO: path(grupos.estado),
  DEPENDENCIAS: path(grupos.dependencias),
  ESEQUIBO: path(grupos.esequibo),
  ESEQUIBO_CENTRO: centro(grupos.esequibo),
  ESCARCHA: capas.slice(1).map((c) => c.join('')),
};
const js = `// GENERADO por tools/mapa.mjs desde Natural Earth admin-1 10m (dominio público). No se edita a mano: se regenera con node tools/mapa.mjs.
// viewBox 0 0 MAPA.w MAPA.h (Mercator). ESTADOS: un path por estado, por id (los de src/data/presencia.json). SEDE: Maracay.
// ESCARCHA: un path por tono (1-${TONOS - 1}; el 0 es el fondo), más claro cerca de la sede.
${Object.entries(datos).map(([n, v]) => `export const ${n} = ${JSON.stringify(v)};`).join('\n')}
`;
writeFileSync(OUT, js);
const kb = (x) => (Buffer.byteLength(typeof x === 'string' ? x : JSON.stringify(x)) / 1024).toFixed(1);
console.log(`mapa-ve.js: ${kb(js)} KB · viewBox 0 0 ${ANCHO} ${ALTO} · ${Object.keys(ESTADOS).length} estados (${kb(ESTADOS)} KB) · contorno ${kb(datos.CONTORNO)} KB · dependencias ${kb(datos.DEPENDENCIAS)} KB · zona ${kb(datos.ESEQUIBO)} KB · escarcha ${kb(datos.ESCARCHA)} KB (${capas.slice(1).reduce((a, c) => a + c.length, 0)} piezas)`);
console.log(`Sede (Maracay): ${datos.SEDE.x}, ${datos.SEDE.y}`);
