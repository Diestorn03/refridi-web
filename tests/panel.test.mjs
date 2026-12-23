// Panel (/panel/): el esquema, quién entra (la clave y la sesión que firma) y qué se guarda (el commit en GitHub, aquí simulado).
import { test, mock } from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import contenido from '../src/data/contenido.json' with { type: 'json' };
import { revisar, servicios, listas, fotosPanel, medidas, rutaFoto } from '../src/data/panel.js';
import { fotos } from '../src/data/fotos.js';
import { services } from '../src/data/site.js';
import { panel, tamanoJpeg } from '../worker/panel.js';

const hoy = contenido;
// con 6 trabajos: hoy es lo que publicó el cliente, y con la galería llena no cabría el que agregan estas pruebas
const copia = (fn) => { const c = structuredClone(hoy); c.galeria.length = 6; fn(c); return c; };
const sha = (s) => createHash('sha1').update(s).digest('hex');

test('esquema: lo publicado vale tal cual, y cubre los servicios y las fotos del sitio', () => {
  assert.deepEqual(revisar(hoy), { contenido: hoy, errores: {} });
  assert.deepEqual(servicios, Object.fromEntries(services.map((s) => [s.slug, s.name])));
  assert.deepEqual(Object.keys(fotosPanel).sort(), Object.keys(fotos).sort());
  const dibujos = readFileSync(new URL('../src/components/home/Repuestos.astro', import.meta.url), 'utf8');
  for (const i of Object.keys(listas.productos.campos.icono.opciones)) assert.match(dibujos, new RegExp(`(^  |glyph\\.)${i}(:| =)`, 'm'), `dibujo ${i}`);
});

test('revisar(): limpia, avisa por campo y no deja pasar claves de más', () => {
  const r = revisar({ ...copia((c) => { c.textos.portada = '  dos \n líneas\u0000 '; c.cursos[0].extra = 'x'; c.productos[0].detalle = ''; }), otra: 1 });
  assert.deepEqual(r.errores, {});
  assert.equal(r.contenido.textos.portada, 'dos líneas');
  assert.equal(revisar(copia((c) => { c.textos.portada = 'Frío \ud83e siempre'; })).contenido.textos.portada, 'Frío siempre', 'medio emoji rompe el build');
  assert.ok(!('otra' in r.contenido) && !('extra' in r.contenido.cursos[0]));
  const malo = (fn) => Object.keys(revisar(copia(fn)).errores);
  assert.deepEqual(malo((c) => { c.textos.cierre = ' '; }), ['textos.cierre']);
  assert.deepEqual(malo((c) => { c.textos.cierre = 'a'.repeat(46); }), ['textos.cierre']);
  assert.deepEqual(malo((c) => { c.textos.cierre = { a: 1 }; }), ['textos.cierre']);
  assert.deepEqual(malo((c) => { c.servicios.instalacion.trabajos = ['a', 'b', ' ']; }), ['servicios.instalacion.trabajos']);
  assert.deepEqual(malo((c) => { c.productos[1].icono = 'constructor'; }), ['productos.1.icono']);
  assert.deepEqual(malo((c) => { c.cursos = []; }), ['cursos']);
  assert.deepEqual(malo((c) => { c.galeria[0].servicio = 'otro'; }), ['galeria.0.servicio']);
  assert.deepEqual(malo((c) => { c.galeria[1].id = 'no-existe'; }), ['galeria']);
  assert.deepEqual(malo((c) => { c.galeria[1].id = c.galeria[0].id; }), ['galeria'], 'repetida');
  assert.deepEqual(malo((c) => { c.galeria[1].id = '../x'; }), ['galeria']);
  assert.deepEqual(malo((c) => { c.galeria.length = 5; }), ['galeria']);
  assert.deepEqual(malo((c) => { c.galeria.push({ id: 'n0000000000001', texto: 'Nueva', alt: 'Una cava', servicio: '' }); }), []);
  assert.ok(Object.keys(revisar(null).errores).length > 20);
});

test('tamanoJpeg(): lee el ancho y el alto, y rechaza lo que no es JPEG', () => {
  const f = fotos.academia;
  assert.deepEqual(tamanoJpeg(readFileSync(new URL(`../public/${f.base}-${f.w}.jpg`, import.meta.url))), { w: f.w, h: f.h });
  assert.equal(tamanoJpeg(new Uint8Array([0x89, 0x50, 0x4e, 0x47])), null);
  assert.equal(tamanoJpeg(new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0, 0])), null);
});

/* ---------- la entrada y GitHub simulado ---------- */
const CLAVE = '3f9a-77c1-0be2-9d4e'; // de prueba
const env = { PANEL_CLAVE: CLAVE, GITHUB_REPO: 'x/y', GITHUB_TOKEN: 't' };
const URL_ = 'https://refridi.com.ve/api/panel';
const pedir = (sesion, { ruta = '', body, origin = 'https://refridi.com.ve', e = env } = {}) =>
  panel(new Request(URL_ + ruta, { method: body === undefined ? 'GET' : 'POST', body, headers: { ...(sesion && { Cookie: `otra=1; ${sesion}` }), ...(origin && { Origin: origin }) } }), e);
const entrar = async (e = env) => (await pedir(null, { ruta: '/entrar', body: e.PANEL_CLAVE, e })).headers.get('set-cookie').split(';')[0];

function simular({ choca = 0 } = {}) { // choca: cuántas veces entra otro push justo antes de mover main
  const git = { texto: JSON.stringify(contenido), punta: sha('c0'), arbol: null, mensaje: '', llamadas: [], blobs: {} };
  mock.method(globalThis, 'fetch', async (u, o = {}) => {
    u = String(u);
    assert.ok(u.startsWith('https://api.github.com/repos/x/y/'), u);
    assert.equal(o.headers.Authorization, 'Bearer t');
    const r = u.slice(33), m = o.method, c = o.body && JSON.parse(o.body);
    git.llamadas.push(`${m} ${r.split('?')[0]}`);
    if (r === 'git/ref/heads/main') return Response.json({ object: { sha: git.punta } });
    if (r.startsWith('contents/')) return Response.json({ sha: sha(git.texto), content: Buffer.from(git.texto).toString('base64').replace(/(.{60})/g, '$1\n') });
    if (r.startsWith('git/commits/')) return Response.json({ tree: { sha: sha('t0') } });
    if (r === 'git/blobs') { git.blobs[sha(c.content)] = c.content; return Response.json({ sha: sha(c.content) }); }
    if (r === 'git/trees') { git.arbol = c; return Response.json({ sha: sha('t1') }); }
    if (r === 'git/commits') { git.mensaje = c.message; assert.deepEqual(c.parents, [git.punta]); return Response.json({ sha: sha('c1') }); }
    if (r === 'git/refs/heads/main' && m === 'PATCH') {
      assert.equal(c.force, false);
      if (choca-- > 0) { git.punta = sha(`otro ${choca}`); return Response.json({}, { status: 422 }); }
      git.punta = c.sha; git.texto = git.blobs[git.arbol.tree[0].sha];
      return Response.json({});
    }
    return Response.json({}, { status: 404 });
  });
  return git;
}

test('sin la clave no entra nadie', async (t) => {
  const git = simular();
  t.after(() => mock.restoreAll());
  const r = await pedir(null, { ruta: '/entrar', body: ` ${CLAVE}\n` });
  assert.equal(r.status, 200);
  assert.match(r.headers.get('set-cookie'), /^panel=\d{10}\.[\w+/]{43}=; Max-Age=604800; Path=\/api\/panel; HttpOnly; Secure; SameSite=Strict$/);
  const ok = r.headers.get('set-cookie').split(';')[0], [vence, firma] = ok.slice('panel='.length).split('.');

  for (const [clave, status] of [['', 400], [' ', 400], ['x'.repeat(2000), 400], ['otra', 403], [CLAVE.toUpperCase(), 403], [`${CLAVE}0`, 403], [CLAVE.slice(0, -1), 403]]) {
    const no = await pedir(null, { ruta: '/entrar', body: clave });
    assert.equal(no.status, status, clave);
    assert.equal(no.headers.get('set-cookie'), null);
  }
  for (const origin of ['https://otro.example', null]) assert.equal((await pedir(null, { ruta: '/entrar', body: CLAVE, origin })).status, 403);

  const reloj = Date.now;
  Date.now = () => reloj() - 8 * 864e5;
  const vencida = await entrar();
  Date.now = reloj;
  const malas = {
    'sin sesión': null, vacía: 'panel=', basura: 'panel=x.y', 'sin firma': `panel=${vence}.`, 'firma de otro vencimiento': `panel=${+vence + 1}.${firma}`,
    vencida, 'de otra clave': await entrar({ ...env, PANEL_CLAVE: '0000-0000-0000-0000' }),
  };
  for (const [k, sesion] of Object.entries(malas)) {
    for (const o of [{}, { body: '{}' }, { ruta: '/foto/academia', body: 'x' }, { ruta: '/entrar' }]) assert.equal((await pedir(sesion, o)).status, 401, k);
  }
  for (const falta of ['PANEL_CLAVE', 'GITHUB_TOKEN']) assert.equal((await pedir(ok, { e: { ...env, [falta]: undefined } })).status, 503, `sin ${falta}`);
  assert.equal((await pedir(null, { ruta: '/entrar', body: 'refridi2026', e: { ...env, PANEL_CLAVE: 'refridi2026' } })).status, 503, 'una clave corta no abre');
  assert.deepEqual(git.llamadas, [], 'GitHub no se toca');

  assert.equal((await pedir(ok)).status, 200);
  assert.match((await pedir(ok, { ruta: '/salir', body: '' })).headers.get('set-cookie'), /^panel=; Max-Age=0; Path=\/api\/panel;/);
});

test('guardar: un solo commit con el texto y las fotos, sin pisar a otra persona', async (t) => {
  let git = simular();
  t.after(() => mock.restoreAll());
  const token = await entrar();
  const { version, contenido: leido } = await (await pedir(token)).json();
  assert.deepEqual(leido, contenido);

  // una foto del tamaño del hueco pasa; otra, no
  const jpg = (l) => readFileSync(new URL(`../public/${fotos[l].base}-${fotos[l].w}.jpg`, import.meta.url)).toString('base64');
  assert.equal((await pedir(token, { ruta: '/foto/academia', body: jpg('repuestos') })).status, 400);
  assert.equal((await pedir(token, { ruta: '/foto/academia', body: '<svg onload=alert(1)>' })).status, 400);
  assert.equal((await pedir(token, { ruta: '/foto/otra', body: jpg('academia') })).status, 404);
  const { id } = await (await pedir(token, { ruta: '/foto/academia', body: jpg('academia') })).json();
  assert.equal(id, sha(jpg('academia')));

  // una foto nueva de la galería: 1200 × 1500 (aquí, solo la cabecera de un JPEG de ese tamaño)
  const nid = 'n0000000000001', cab = Buffer.from([0xff, 0xd8, 0xff, 0xc0, 0, 17, 8, 1500 >> 8, 1500 & 255, 1200 >> 8, 1200 & 255, 3, 0, 0, 0, 0, 0, 0]).toString('base64');
  assert.equal((await pedir(token, { ruta: `/foto/${nid}`, body: jpg('academia') })).status, 400);
  assert.equal((await pedir(token, { ruta: '/foto/n123', body: cab })).status, 404);
  const gid = (await (await pedir(token, { ruta: `/foto/${nid}`, body: cab })).json()).id;

  const nuevo = copia((c) => { c.textos.cierre = 'Hablemos hoy.'; c.galeria.unshift({ id: nid, texto: 'Cava nueva', alt: 'Una cava recién instalada', servicio: 'instalacion' }); });
  const guardar = (o, mas) => pedir(token, { body: JSON.stringify({ contenido: nuevo, version, fotos: { academia: id, [nid]: gid }, ...o }), ...mas });
  assert.equal((await guardar({}, { origin: 'https://otro.example' })).status, 403);
  assert.equal((await guardar({}, { origin: null })).status, 403);
  assert.equal((await pedir(token, { body: 'x' })).status, 400);
  assert.equal((await pedir(token, { body: 'null' })).status, 400);
  assert.equal((await guardar({ fotos: { '../x': id } })).status, 400);
  assert.equal((await guardar({ fotos: { academia: 'x' } })).status, 400);
  assert.equal((await guardar({ fotos: { academia: id } })).status, 400, 'una pieza nueva sin su foto');
  assert.equal((await guardar({ fotos: { [nid]: gid, n0000000000002: gid } })).status, 400, 'una foto sin su pieza');
  const malo = await guardar({ contenido: copia((c) => { c.textos.cierre = ''; }) });
  assert.equal(malo.status, 400);
  assert.deepEqual(Object.keys((await malo.json()).errores), ['textos.cierre']);
  assert.equal((await guardar({ version: sha('vieja') })).status, 409);
  assert.equal(git.arbol, null, 'nada de lo anterior escribió');

  const bien = await guardar();
  assert.equal(bien.status, 200);
  assert.deepEqual(git.arbol.tree.map((a) => a.path), ['src/data/contenido.json', rutaFoto('academia'), `src/data/galeria-panel/${nid}.jpg`]);
  assert.deepEqual(JSON.parse(git.texto), nuevo);
  assert.equal(git.mensaje, `Panel: contenido y fotos (academia, ${nid})`);
  const v2 = (await bien.json()).version;
  assert.equal(v2, sha(git.texto), 'la versión nueva sirve para volver a guardar');
  assert.equal((await guardar({ version: v2, fotos: {} })).status, 200, 'ya guardada, la foto nueva no se vuelve a subir');
  assert.equal((await guardar()).status, 409, 'la vieja, ya no');

  mock.restoreAll();
  git = simular({ choca: 2 });
  assert.equal((await guardar()).status, 409, 'dos push seguidos en medio');
  assert.equal(git.texto, JSON.stringify(contenido));
  mock.restoreAll();
  git = simular({ choca: 1 });
  assert.equal((await guardar()).status, 200, 'un push en medio: se reintenta solo');
  assert.deepEqual(JSON.parse(git.texto), nuevo);
});

test('medidas() y rutaFoto(): el hueco y el archivo de cada foto, fija o nueva de la galería', () => {
  assert.deepEqual(medidas('academia'), { w: 960, h: 720 });
  assert.deepEqual(medidas('n0000000000001'), { w: 1200, h: 1500 });
  assert.equal(rutaFoto('academia'), 'src/data/fotos-panel/academia.jpg');
  assert.equal(rutaFoto('n0000000000001'), 'src/data/galeria-panel/n0000000000001.jpg');
});
