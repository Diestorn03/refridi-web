// node --test tests/   · presencia.json (lo editará el cliente desde el panel) contra la geometría de mapa-ve.js y las líneas de site.js
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { ESTADOS, ESCARCHA, MAPA, SEDE } from '../src/data/mapa-ve.js';
import { lines, wa } from '../src/data/site.js';

const presencia = JSON.parse(readFileSync(new URL('../src/data/presencia.json', import.meta.url), 'utf8'));

test('presencia.json: los 24 estados del mapa, una vez cada uno', () => {
  const ids = presencia.estados.map((e) => e.id);
  assert.equal(new Set(ids).size, ids.length, 'ids repetidos');
  assert.deepEqual([...ids].sort(), Object.keys(ESTADOS).sort());
  assert.equal(ids.length, 24); // 23 estados + Distrito Capital
});

test('presencia.json: cada estado con nombre, presencia booleana y una línea de site.js', () => {
  for (const e of presencia.estados) {
    assert.ok(e.nombre?.trim(), e.id);
    assert.equal(typeof e.presencia, 'boolean', e.id);
    assert.ok(lines[e.linea], `${e.id}: línea "${e.linea}"`);
    assert.equal(typeof e.nota, 'string', e.id);
  }
  assert.ok(ESTADOS[presencia.sede.estado], 'la sede apunta a un estado del mapa');
});

test('el texto de WhatsApp lleva el estado y se codifica', () => {
  assert.match(presencia.waTexto, /\{estado\}/);
  const u = new URL(wa('servicios', presencia.waTexto.replace('{estado}', 'Táchira')));
  assert.match(u.searchParams.get('text'), /desde Táchira/);
});

test('mapa-ve.js: sede dentro del cuadro y escarcha por tono', () => {
  assert.ok(SEDE.x > 0 && SEDE.x < MAPA.w && SEDE.y > 0 && SEDE.y < MAPA.h);
  assert.equal(ESCARCHA.length, 5);
  for (const d of ESCARCHA) assert.match(d, /^M/);
});
