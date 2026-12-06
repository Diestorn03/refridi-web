// node --test tests/   · esquema del panel (src/data/panel/esquema.js): cada JSON actual vale contra su colección, y validar() atrapa lo que
// rompería el sitio o el deploy (npm test + gate de higiene) antes de que el Worker haga el commit.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { colecciones, coleccion, validar, archivosFoto, RANURAS, LINEAS, TIPOS } from '../src/data/panel/esquema.js';
import { VETOS } from '../tools/vetos.mjs';
import { fotos } from '../src/data/fotos.js';
import { lines } from '../src/data/site.js';

const leer = (c) => JSON.parse(readFileSync(new URL(`../${c.archivo}`, import.meta.url), 'utf8'));
const copia = (x) => structuredClone(x);
const rutas = (errores) => errores.map((e) => e.ruta);

test('cada JSON actual vale contra su colección (con y sin previo, con los vetos)', () => {
  assert.equal(new Set(colecciones.map((c) => c.id)).size, colecciones.length, 'ids únicos');
  for (const c of colecciones) {
    assert.match(c.archivo, /^src\/data\/[a-z-]+\.json$/, `${c.id}: archivo`);
    assert.ok(c.etiqueta && c.descripcion, `${c.id}: etiqueta y descripción`);
    const datos = leer(c);
    assert.deepEqual(validar(c, datos), [], c.id);
    assert.deepEqual(validar(c, datos, { previo: datos, vetos: VETOS }), [], `${c.id} con previo`);
  }
});

test('el esquema está bien formado: tipos conocidos, fijos solo donde no se mueven, resumen y opciones', () => {
  const recorrer = (campos, donde, dentroDeLista) => {
    for (const c of campos) {
      const ruta = `${donde}.${c.id}`;
      if (c.fijo) { assert.ok(!dentroDeLista, `${ruta}: un campo fijo en una lista que se reordena se compararía con otro ítem`); continue; }
      assert.ok(TIPOS.includes(c.tipo), `${ruta}: tipo ${c.tipo}`);
      assert.ok(c.etiqueta, `${ruta}: etiqueta`);
      if (c.patron) { assert.doesNotThrow(() => new RegExp(c.patron), ruta); assert.ok(c.aviso, `${ruta}: aviso del patrón`); }
      if (c.tipo === 'selección') assert.ok(c.opciones.length > 1, ruta);
      if (c.tipo === 'grupo') recorrer(c.campos, ruta, dentroDeLista);
      if (c.tipo === 'lista-de-grupos') {
        assert.ok(c.campos.some((x) => x.id === c.resumen && !x.fijo), `${ruta}: resumen`);
        recorrer(c.campos, ruta, !c.fija);
      }
    }
  };
  for (const c of colecciones) recorrer(c.campos, c.id, false);
  assert.deepEqual(LINEAS.map((l) => l.valor), Object.keys(lines), 'las líneas de site.js');
});

test('las ranuras de foto son las de fotos.js, con 3 anchos crecientes', () => {
  assert.deepEqual(RANURAS.map((r) => r.id).sort(), Object.keys(fotos).sort());
  for (const r of RANURAS) {
    assert.equal(r.anchos.length, 3, r.id);
    assert.ok(r.anchos.every((w, i) => i === 0 || w > r.anchos[i - 1]), `${r.id}: crecientes`);
  }
});

test('textos: obligatorio, largo, una línea, HTML, control, patrón y campo desconocido', () => {
  const c = coleccion('textos');
  const d = leer(c);
  const mal = copia(d);
  mal.hero.title = 'x'.repeat(61);
  mal.hero.cta = '   ';
  mal.hero.h1 = 'Dos\nlíneas';
  mal.nosotros.text = 'Hola <script>alert(1)</script>';
  mal.calidad.title = 'Con \u0007 campana';
  mal.contacto.rating = '4,5 · 48 opiniones';
  mal.contacto.email = 'refridi@';
  mal.contacto.extra = 'x';
  mal.promesa.losses = ['Una sola'];
  assert.deepEqual(rutas(validar(c, mal)).sort(), [
    'calidad.title', 'contacto.email', 'contacto.extra', 'contacto.rating', 'hero.cta', 'hero.h1', 'hero.title', 'nosotros.text', 'promesa.losses',
  ]);
  // "4 < 5" no es una etiqueta; el párrafo admite saltos; _fuente se conserva aunque no esté en el esquema
  const bien = copia(d);
  bien.nosotros.text = 'De 4 < 5 °C.\nSegunda línea.';
  bien.hero._nota = 'interna';
  assert.deepEqual(validar(c, bien), []);
});

test('servicios: el slug, la cita y el número de servicios no cambian; el mensaje de WhatsApp dice de dónde viene', () => {
  const c = coleccion('servicios');
  const d = leer(c);
  const mal = copia(d);
  mal.services[0].slug = 'proyectos';
  mal.services[1].clave.quote = true;
  mal.services[2].waText = 'Hola, quiero un mantenimiento';
  mal.services[3].trabajos = ['a', 'b'];
  assert.deepEqual(rutas(validar(c, mal, { previo: d })).sort(), ['services.0.slug', 'services.1.clave.quote', 'services.2.waText', 'services.3.trabajos']);
  // sin previo (la UI valida mientras se escribe) los fijos no se comparan
  assert.deepEqual(rutas(validar(c, mal)).sort(), ['services.2.waText', 'services.3.trabajos']);
  const menos = copia(d);
  menos.services.pop();
  assert.deepEqual(rutas(validar(c, menos, { previo: d })), ['services']);
});

test('academia: los programas se agregan y se quitan (1 a 6) y temas es opcional', () => {
  const c = coleccion('academia');
  const d = leer(c);
  const mas = copia(d);
  mas.programas.push({ nombre: 'Refrigeración Básica, Módulo 2', temas: '', detalle: 'La continuación del módulo 1.' });
  assert.deepEqual(validar(c, mas, { previo: d }), []);
  const nada = copia(d);
  nada.programas = [];
  assert.deepEqual(rutas(validar(c, nada)), ['programas']);
});

test('repuestos, galería, presencia: url, selección e interruptor', () => {
  const r = coleccion('repuestos');
  const rd = copia(leer(r));
  rd.tienda = 'https://refridi.mercadolibre.com.ve/';
  rd.families[0].ml = 'javascript:alert(1)';
  assert.deepEqual(rutas(validar(r, rd)), ['families.0.ml']);
  rd.tienda = 'https://otra-tienda.com/';
  rd.families[0].ml = 'https://listado.mercadolibre.com.ve/_CustId_1_motores';
  assert.deepEqual(rutas(validar(r, rd)), ['tienda']);

  const g = coleccion('galeria');
  const gd = copia(leer(g));
  gd.piezas[0].servicio = null;
  gd.piezas[1].servicio = 'refrigeracion';
  gd.piezas[2].ig = 'https://www.instagram.com/refridioficial_/';
  gd.piezas[3].texto = 'x'.repeat(141);
  assert.deepEqual(rutas(validar(g, gd)), ['piezas.1.servicio', 'piezas.2.ig', 'piezas.3.texto']);

  const p = coleccion('presencia');
  const pd = leer(p);
  const pm = copia(pd);
  pm.estados[0].presencia = 'si';
  pm.estados[1].linea = 'ventas';
  pm.estados[2].id = 'otro';
  pm.waTexto = 'Hola Refridi, escribo desde mi estado.';
  assert.deepEqual(rutas(validar(p, pm, { previo: pd })).sort(), ['estados.0.presencia', 'estados.1.linea', 'estados.2.id', 'waTexto']);
});

test('cotizador y despiece: solo los textos; reglas, ids, máximos y rótulos quedan fijos', () => {
  const c = coleccion('cotizador');
  const d = leer(c);
  const bien = copia(d);
  bien.equipos[2].nombre = 'Chiller (enfriador de agua)';
  bien.reglas[0].porque = 'Le confirmamos la disponibilidad por WhatsApp.';
  assert.deepEqual(validar(c, bien, { previo: d }), []);
  const mal = copia(d);
  mal.reglas[1].servicio = 'mantenimiento';
  mal.campos.capacidad.max = 400;
  mal.estados.push('Texas');
  assert.deepEqual(rutas(validar(c, mal, { previo: d })).sort(), ['campos.capacidad.max', 'estados', 'reglas.1.servicio']);

  const s = coleccion('despiece');
  const sd = leer(s);
  const sm = copia(sd);
  sm.actos[1].rotulos.vent = 'Abanicos';
  assert.deepEqual(rutas(validar(s, sm, { previo: sd })), ['actos.1.rotulos']);
});

test('fotos: ranura, carpeta, anchos, proporción y alt', () => {
  const c = coleccion('fotos');
  const foto = { base: 'img/panel/hero-m2k9x', w: 1500, h: 1875, anchos: [480, 800, 1500], alt: 'Técnico de Refridi en una azotea' };
  assert.deepEqual(validar(c, { _fuente: 'x', hero: foto, nosotros: null }), []);
  assert.deepEqual(archivosFoto(foto), ['public/img/panel/hero-m2k9x-480.webp', 'public/img/panel/hero-m2k9x-800.webp', 'public/img/panel/hero-m2k9x-1500.webp']);
  const casos = {
    otraRanura: { ...foto, base: 'img/panel/academia-m2k9x' },
    fuera: { ...foto, base: '../../worker/index' },
    anchos: { ...foto, anchos: [480, 960, 1500] },
    proporcion: { ...foto, h: 1500 },
    sinAlt: { ...foto, alt: '' },
    extra: { ...foto, src: 'x' },
  };
  for (const [caso, f] of Object.entries(casos)) assert.equal(validar(c, { hero: f }).length, 1, caso);
  assert.deepEqual(rutas(validar(c, { portada: foto })), ['portada']);
});

test('vetos: lo que el gate de higiene rechaza en el deploy, el panel no lo guarda', () => {
  const c = coleccion('servicios');
  const d = copia(leer(c));
  d.services[0].cta = 'Agende una visita';
  d.services[1].intro = 'Le ayudamos a dimensionar su sistema.';
  assert.deepEqual(rutas(validar(c, d)), [], 'sin vetos (la UI) no se revisan');
  assert.deepEqual(rutas(validar(c, d, { vetos: VETOS })), ['services.0.cta', 'services.1.intro']);
});
