// Cotizador de servicios: datos, reglas (equipo, necesidad) → servicio o línea, y el mensaje de WhatsApp. node --test tests/
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as c from '../src/data/cotizador.js';
import datos from '../src/data/cotizador.json' with { type: 'json' };
import { serviceBySlug, whatsapp, lines } from '../src/data/site.js';

const rec = (equipo, necesidad) => c.recomendar(c.leer({ equipo, necesidad }));

test('datos: ids únicos, 24 estados y reglas que apuntan a lo que existe', () => {
  for (const lista of [c.equipos, c.necesidades, c.urgencias, c.sectores]) assert.equal(new Set(lista.map((x) => x.id)).size, lista.length);
  assert.equal(new Set(c.estados).size, 24);
  for (const r of datos.reglas) {
    assert.ok(c.necesidades.some((n) => n.id === r.necesidad), r.necesidad);
    for (const e of r.equipos ?? []) assert.ok(c.equipos.some((x) => x.id === e), e);
    assert.ok(r.servicio ? serviceBySlug(r.servicio) : r.titulo && r.href, 'servicio de site.js o titulo + href');
    assert.ok(lines[r.linea ?? 'servicios'], `línea ${r.linea}`);
  }
  // cada combinación tiene recomendación con su porqué
  for (const e of c.equipos) for (const n of c.necesidades) {
    const r = rec(e.id, n.id);
    assert.ok(r?.titulo && r.porque && r.href, `${e.id} × ${n.id}`);
  }
});

test('reglas principales', () => {
  assert.equal(rec('chiller', 'proyecto').servicio.slug, 'instalacion');
  assert.equal(rec('rack', 'proyecto').servicio.slug, 'especializada');
  assert.equal(rec('glicol', 'mantenimiento').servicio.slug, 'especializada');
  assert.equal(rec('cava', 'mantenimiento').servicio.slug, 'mantenimiento');
  assert.equal(rec('chiller', 'falla').servicio.slug, 'mantenimiento');
  assert.equal(rec('rack', 'falla').servicio.slug, 'mantenimiento');
  assert.equal(rec('climatizacion', 'diagnostico').servicio.slug, 'diagnostico');
  assert.equal(rec('unidad', 'restauracion').servicio.slug, 'restauracion');
  // repuestos: sin servicio, a la línea de repuestos y a #repuestos
  const r = rec('chiller', 'repuestos');
  assert.equal(r.servicio, null);
  assert.equal(r.linea, 'repuestos');
  assert.equal(r.href, '/#repuestos');
  assert.match(c.enlace(c.leer({ equipo: 'chiller', necesidad: 'repuestos' })), new RegExp(`^https://wa\\.me/${whatsapp.repuestos}\\?text=Hola%20Refridi`));
  assert.match(c.enlace(c.leer({ equipo: 'chiller', necesidad: 'falla' })), new RegExp(`^https://wa\\.me/${whatsapp.servicios}\\?text=`));
  // desde una ficha (?servicio=slug): vale hasta que se elija la necesidad
  assert.equal(c.recomendar(c.leer({ servicio: 'restauracion' })).servicio.slug, 'restauracion');
  assert.equal(c.recomendar(c.leer({ servicio: 'restauracion', equipo: 'rack', necesidad: 'proyecto' })).servicio.slug, 'especializada');
  assert.equal(c.recomendar(c.leer({})), null);
});

test('leer() descarta lo desconocido y el mensaje sale ordenado', () => {
  const sel = c.leer(new URLSearchParams('equipo=nevera&necesidad=falla&servicio=x&estado=Texas&urgencia=ya&capacidad=' + 'a'.repeat(99)));
  assert.deepEqual([sel.equipo, sel.necesidad, sel.servicio, sel.estado, sel.urgencia], ['', 'falla', '', '', '']);
  assert.equal(sel.capacidad.length, c.campos.capacidad.max);

  // los nombres salen de los datos: el cliente los edita desde el panel y el deploy corre estos tests
  const nombre = (lista, id) => lista.find((x) => x.id === id).nombre;
  const [chiller, rack] = ['chiller', 'rack'].map((id) => c.equipos.find((x) => x.id === id));
  const m = c.mensaje(c.leer({ equipo: 'chiller', necesidad: 'falla', urgencia: 'hoy', estado: 'Aragua', sector: 'alimentaria', capacidad: ' 120   TR ', nombre: 'Ana Pérez', empresa: 'Lácteos del Centro' }));
  assert.equal(m, [
    `Hola Refridi, quiero cotizar un servicio para ${chiller.enFrase}. Le escribo desde el cotizador de la web.`,
    '',
    `Equipo: ${chiller.nombre}`,
    `Necesidad: ${nombre(c.necesidades, 'falla')}`,
    `Servicio recomendado: ${serviceBySlug('mantenimiento').name}`,
    'Capacidad: 120 TR',
    `Para cuándo: ${nombre(c.urgencias, 'hoy')}`,
    `Sector: ${nombre(c.sectores, 'alimentaria')}`,
    'Ubicación: Aragua',
    '',
    'Nombre: Ana Pérez',
    'Empresa: Lácteos del Centro',
  ].join('\n'));
  // repuestos: sin "Servicio recomendado"; sin datos: saludo genérico (el enlace sin JS)
  assert.equal(c.mensaje(c.leer({ equipo: 'rack', necesidad: 'repuestos' })), `Hola Refridi, quiero cotizar repuestos para ${rack.enFrase}. Le escribo desde el cotizador de la web.\n\nEquipo: ${rack.nombre}\nNecesidad: ${nombre(c.necesidades, 'repuestos')}`);
  assert.equal(c.mensaje(c.leer({})), 'Hola Refridi, quiero cotizar un servicio de refrigeración. Le escribo desde el cotizador de la web.');
});
