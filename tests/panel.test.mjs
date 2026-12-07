// API del panel (/panel/api/* de worker/index.js): el JWT de Cloudflare Access (llaves RSA generadas aquí con WebCrypto), la lista blanca
// de rutas, la validación contra el esquema, las fotos y el flujo de commit de la Git Data API contra un GitHub simulado en memoria
// (incluidos los 409). node --test, sin red ni dependencias: fetch se reemplaza por las llaves de Access y el GitHub de mentira.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import worker, { webp } from '../worker/index.js';
import { colecciones } from '../src/data/panel/esquema.js';

const EQUIPO = 'refridi.cloudflareaccess.com';
const AUD = 'aud-de-la-aplicacion';
const REPO = 'dueno/refridi-web';
const ORIGEN = 'https://refridi.com.ve';
const ENV = { ACCESS_TEAM_DOMAIN: EQUIPO, ACCESS_AUD: AUD, GITHUB_TOKEN: 'token-falso', GITHUB_REPO: REPO };

/* ---------- Access: llaves y tokens ---------- */
const rsa = () => crypto.subtle.generateKey({ name: 'RSASSA-PKCS1-v1_5', modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]), hash: 'SHA-256' }, true, ['sign', 'verify']);
const buena = await rsa();
const otra = await rsa();
const jwk = { ...(await crypto.subtle.exportKey('jwk', buena.publicKey)), kid: 'k1', use: 'sig' };
const b64u = (x) => Buffer.from(typeof x === 'string' ? x : JSON.stringify(x)).toString('base64url');
async function firmar(claims = {}, { llave = buena.privateKey, alg = 'RS256', kid = 'k1' } = {}) {
  const ahora = Math.floor(Date.now() / 1000);
  const cuerpo = { iss: `https://${EQUIPO}`, aud: [AUD], email: 'ana@refridi.com.ve', iat: ahora, nbf: ahora, exp: ahora + 3600, ...claims };
  const datos = `${b64u({ alg, kid, typ: 'JWT' })}.${b64u(cuerpo)}`;
  const firma = await crypto.subtle.sign('RSASSA-PKCS1-v1_5', llave, new TextEncoder().encode(datos));
  return `${datos}.${Buffer.from(firma).toString('base64url')}`;
}

/* ---------- GitHub simulado: lo justo de REST y Git Data API ---------- */
const sha1 = (x) => createHash('sha1').update(x).digest('hex');
const archivo = (ruta) => readFileSync(new URL(`../${ruta}`, import.meta.url), 'utf8');
function github(extra = {}) {
  const g = { head: 'c0', tree: 't0', archivos: new Map(colecciones.map((c) => [c.archivo, archivo(c.archivo)])), blobs: new Map(), arboles: new Map(), commits: new Map(), llamadas: [], fallaRef: false, caido: false, runs: [], lista: [] };
  for (const [k, v] of Object.entries(extra)) g.archivos.set(k, v);
  const res = (cuerpo, status = 200) => Response.json(cuerpo, { status });
  g.atender = (url, init = {}) => {
    const u = new URL(url);
    const m = init.method ?? 'GET';
    const ruta = u.pathname.replace(`/repos/${REPO}`, '');
    const cuerpo = init.body && JSON.parse(init.body);
    g.llamadas.push(`${m} ${ruta}`);
    assert.equal(init.headers.Authorization, 'Bearer token-falso');
    assert.ok(init.headers['User-Agent'], 'GitHub exige User-Agent');
    if (g.caido) return res({ message: 'Server Error' }, 500);
    if (m === 'GET' && ruta === '/branches/main') return res({ commit: { sha: g.head, commit: { tree: { sha: g.tree } } } });
    if (m === 'GET' && ruta.startsWith('/contents/')) {
      const x = g.archivos.get(ruta.slice('/contents/'.length));
      // GitHub corta el base64 en líneas
      return x == null ? res({ message: 'Not Found' }, 404) : res({ sha: sha1(x), encoding: 'base64', content: Buffer.from(x).toString('base64').replace(/.{60}/g, '$&\n') });
    }
    if (m === 'POST' && ruta === '/git/blobs') {
      const x = cuerpo.encoding === 'base64' ? Buffer.from(cuerpo.content, 'base64') : cuerpo.content;
      g.blobs.set(sha1(x), { x, encoding: cuerpo.encoding });
      return res({ sha: sha1(x) }, 201);
    }
    if (m === 'POST' && ruta === '/git/trees') {
      assert.equal(cuerpo.base_tree, g.tree, 'sobre el árbol de main');
      g.arboles.set(`t${g.arboles.size + 1}`, cuerpo.tree);
      return res({ sha: `t${g.arboles.size}` }, 201);
    }
    if (m === 'POST' && ruta === '/git/commits') {
      g.commits.set(`c${g.commits.size + 1}`, cuerpo);
      return res({ sha: `c${g.commits.size}` }, 201);
    }
    if (m === 'PATCH' && ruta === '/git/refs/heads/main') {
      assert.equal(cuerpo.force, false, 'nunca a la fuerza');
      const c = g.commits.get(cuerpo.sha);
      if (g.fallaRef || c.parents[0] !== g.head) return res({ message: 'Update is not a fast forward' }, 422);
      for (const t of g.arboles.get(c.tree)) g.archivos.set(t.path, g.blobs.get(t.sha).x);
      Object.assign(g, { head: cuerpo.sha, tree: c.tree });
      return res({ object: { sha: cuerpo.sha } });
    }
    if (m === 'GET' && ruta === '/commits/main') return res(g.lista[0]);
    if (m === 'GET' && ruta === '/actions/workflows/deploy-cloudflare.yml/runs')
      return assert.equal(u.searchParams.get('branch'), 'main'), g.sinActions ? res({ message: 'Resource not accessible by personal access token' }, 403) : res({ workflow_runs: g.runs });
    if (m === 'GET' && ruta === '/commits') return res(g.lista);
    return res({ message: 'Not Found' }, 404);
  };
  return g;
}

let gh = github();
let certsPedidos = 0;
globalThis.fetch = async (url, init) => {
  const u = String(url);
  if (u === `https://${EQUIPO}/cdn-cgi/access/certs`) return certsPedidos++, Response.json({ keys: [jwk], public_cert: {}, public_certs: [] });
  if (u.startsWith('https://api.github.com/')) return gh.atender(u, init);
  throw new Error(`fetch inesperado: ${u}`);
};

async function api(ruta, { metodo = 'GET', cuerpo, jwt, origen = ORIGEN, tipo = 'application/json', env = ENV } = {}) {
  const headers = { ...(jwt !== null && { 'Cf-Access-Jwt-Assertion': jwt ?? (await firmar()) }), ...(origen && { Origin: origen }), ...(cuerpo !== undefined && { 'Content-Type': tipo }) };
  const body = cuerpo === undefined ? undefined : typeof cuerpo === 'string' ? cuerpo : JSON.stringify(cuerpo);
  const r = await worker.fetch(new Request(`${ORIGEN}/panel/api/${ruta}`, { method: metodo, headers, body }), env);
  assert.match(r.headers.get('content-type'), /^application\/json/);
  assert.equal(r.headers.get('cache-control'), 'no-store');
  return { status: r.status, ...(await r.json()), r };
}
const escrituras = () => gh.llamadas.filter((l) => !l.startsWith('GET'));
const formato = (x) => JSON.stringify(x, null, 2) + '\n';

/* ---------- tests ---------- */
test('JWT de Access: válido entra; vencido, aud/iss malos, firma mala, otro alg o sin correo: 401', async () => {
  const ok = await api('colecciones');
  assert.equal(ok.status, 200);
  assert.equal(ok.correo, 'ana@refridi.com.ve');
  assert.deepEqual(ok.colecciones.map((c) => c.id), colecciones.map((c) => c.id));
  assert.equal((await api('colecciones', { jwt: await firmar({ email: 'Ana@Refridi.com.ve', aud: AUD }) })).correo, 'ana@refridi.com.ve', 'aud como texto');
  assert.equal((await api('colecciones', { env: { ...ENV, ACCESS_TEAM_DOMAIN: `https://${EQUIPO}/` } })).status, 200, 'dominio con https:// y /');
  const ahora = Math.floor(Date.now() / 1000);
  const malos = {
    'sin token': null,
    basura: 'a.b.c',
    'dos partes': 'a.b',
    vencido: await firmar({ exp: ahora - 5 }),
    'todavía no vale': await firmar({ nbf: ahora + 600 }),
    'otra aplicación': await firmar({ aud: ['otra-aud'] }),
    'otro equipo': await firmar({ iss: 'https://otro.cloudflareaccess.com' }),
    'firma de otra llave': await firmar({}, { llave: otra.privateKey }),
    'kid desconocido': await firmar({}, { kid: 'k2' }),
    'alg HS256': await firmar({}, { alg: 'HS256' }),
    'alg none': `${b64u({ alg: 'none', kid: 'k1' })}.${b64u({ iss: `https://${EQUIPO}`, aud: [AUD], email: 'a@b.com', exp: ahora + 60 })}.`,
    'token de servicio (sin correo)': await firmar({ email: undefined, common_name: 'x.access' }),
    'datos cambiados con la firma de otros': (await firmar()).replace(/\.[^.]+\./, `.${b64u({ iss: `https://${EQUIPO}`, aud: [AUD], email: 'intruso@x.com', exp: ahora + 60 })}.`),
  };
  for (const [caso, jwt] of Object.entries(malos)) {
    const r = await api('colecciones', { jwt });
    assert.equal(r.status, 401, caso);
    assert.equal(r.colecciones, undefined, caso);
  }
  assert.equal(certsPedidos, 1, 'las llaves se piden una vez y quedan en memoria');
});

test('PANEL_CORREOS y configuración incompleta', async () => {
  assert.equal((await api('colecciones', { env: { ...ENV, PANEL_CORREOS: ' otro@refridi.com.ve , ANA@refridi.com.ve ' } })).status, 200);
  assert.equal((await api('colecciones', { env: { ...ENV, PANEL_CORREOS: 'otro@refridi.com.ve' } })).status, 401);
  assert.equal((await api('colecciones', { env: { ...ENV, ACCESS_AUD: '' } })).status, 503);
  assert.equal((await api('colecciones', { env: { ...ENV, GITHUB_TOKEN: '' } })).status, 200, 'el esquema no necesita GitHub');
  assert.equal((await api('coleccion/textos', { env: { ...ENV, GITHUB_TOKEN: '' } })).status, 503);
  assert.equal((await api('coleccion/textos', { env: { ...ENV, GITHUB_REPO: '../otro' } })).status, 503);
});

test('lista blanca: solo las colecciones del esquema, métodos y los vetos no viajan', async () => {
  gh = github();
  for (const ruta of ['coleccion/inventada', 'coleccion/..%2F..%2Fwrangler.jsonc', 'coleccion/textos/../../wrangler.jsonc', 'coleccion/TEXTOS', 'otra', 'coleccion/'])
    assert.equal((await api(ruta)).status, 404, ruta);
  assert.equal((await api('coleccion/textos', { metodo: 'DELETE' })).r.headers.get('allow'), 'GET, PUT');
  assert.equal((await api('colecciones', { metodo: 'POST', cuerpo: {} })).status, 405);
  assert.equal((await api('foto')).status, 405);
  assert.equal(gh.llamadas.length, 0, 'nada llegó a GitHub');
  const esquema = JSON.stringify((await api('colecciones')).colecciones);
  assert.ok(!/expertsddt|visual ?dental|polanco/i.test(esquema), 'la lista de vetos nunca va al navegador');
});

test('GET colección: los datos de main y el sha del archivo', async () => {
  gh = github();
  const r = await api('coleccion/servicios');
  assert.equal(r.status, 200);
  assert.deepEqual(r.datos, JSON.parse(archivo('src/data/servicios.json')));
  assert.equal(r.sha, sha1(archivo('src/data/servicios.json')));
  assert.deepEqual(gh.llamadas, ['GET /contents/src/data/servicios.json']);
});

test('PUT: UN commit con solo ese archivo; las notas y el orden de claves se conservan', async () => {
  gh = github();
  const { datos, sha } = await api('coleccion/textos');
  const original = structuredClone(datos);
  datos.hero.h1 = 'Refrigeración industrial y comercial: 30 años en Maracay';
  delete datos._fuente; // la UI puede no devolver las notas…
  datos.nosotros._fuente = 'nota cambiada desde el navegador'; // …o mandarlas cambiadas: van las guardadas
  const r = await api('coleccion/textos', { metodo: 'PUT', cuerpo: { datos, base: sha } });
  assert.equal(r.status, 200, JSON.stringify(r.errores));
  assert.deepEqual(escrituras(), ['POST /git/blobs', 'POST /git/trees', 'POST /git/commits', 'PATCH /git/refs/heads/main']);
  const c = gh.commits.get(r.commit);
  assert.equal(c.message, 'Panel: Textos de la página (ana@refridi.com.ve)');
  assert.deepEqual(c.parents, ['c0']);
  assert.deepEqual(gh.arboles.get(c.tree).map((t) => [t.path, t.mode, t.type]), [['src/data/textos.json', '100644', 'blob']]);
  original.hero.h1 = datos.hero.h1;
  assert.equal(gh.archivos.get('src/data/textos.json'), formato(original), 'mismo archivo con el h1 nuevo, sin otro cambio');
  assert.equal(r.sha, sha1(formato(original)));
  assert.equal((await api('coleccion/textos')).sha, r.sha, 'con el sha devuelto se sigue editando sin recargar');
});

test('PUT: concurrencia optimista (409) y guardar sin cambios no hace commit', async () => {
  gh = github();
  const { datos, sha } = await api('coleccion/academia');
  datos.cta = 'Inscríbase por WhatsApp';
  assert.equal((await api('coleccion/academia', { metodo: 'PUT', cuerpo: { datos, base: sha } })).status, 200);
  // otra pestaña con la versión vieja
  datos.seat = 'Formación técnica';
  const viejo = await api('coleccion/academia', { metodo: 'PUT', cuerpo: { datos, base: sha } });
  assert.equal(viejo.status, 409);
  assert.equal(viejo.sha, sha1(gh.archivos.get('src/data/academia.json')), 'el sha actual, para recargar');
  assert.equal(gh.commits.size, 1);
  // main avanza entre la lectura y el ref (otro guardado ganó): 409 y main no cambia
  const actual = await api('coleccion/academia');
  gh.fallaRef = true;
  assert.equal((await api('coleccion/academia', { metodo: 'PUT', cuerpo: { datos, base: actual.sha } })).status, 409);
  assert.equal(gh.head, 'c1');
  gh.fallaRef = false;
  // sin cambios: 200, commit null y nada escrito
  const antes = gh.llamadas.length;
  const igual = await api('coleccion/academia', { metodo: 'PUT', cuerpo: { datos: actual.datos, base: actual.sha } });
  assert.deepEqual([igual.status, igual.commit, igual.sha], [200, null, actual.sha]);
  assert.ok(gh.llamadas.slice(antes).every((l) => l.startsWith('GET')));
});

test('PUT: lo que el esquema o la entrada rechazan no llega a escribirse', async () => {
  gh = github();
  const { datos, sha } = await api('coleccion/servicios');
  const put = (d, extra) => api('coleccion/servicios', { metodo: 'PUT', cuerpo: { datos: d, base: sha }, ...extra });
  const con = (f) => { const d = structuredClone(datos); f(d); return d; };
  const casos = {
    'services.0.h1': con((d) => (d.services[0].h1 = 'Refrigeración <script>alert(1)</script>')),
    'services.1.cta': con((d) => (d.services[1].cta = 'Cotizar por WhatsApp')), // vetado por el gate de higiene
    'services.2.slug': con((d) => (d.services[2].slug = 'otro')), // fijo
    services: con((d) => d.services.pop()), // lista fija
    'solutions.title': con((d) => (d.solutions.title = '')),
    archivo: con((d) => (d.archivo = 'wrangler.jsonc')),
  };
  for (const [ruta, d] of Object.entries(casos)) {
    const r = await put(d);
    assert.equal(r.status, 400, ruta);
    assert.ok(r.errores.some((e) => e.ruta === ruta), `${ruta}: ${JSON.stringify(r.errores)}`);
  }
  assert.match((await put(casos['services.1.cta'])).errores[0].mensaje, /no se puede publicar/);
  assert.equal((await put(datos, { origen: 'https://otro-sitio.com' })).status, 403);
  assert.equal((await put(datos, { origen: null })).status, 403);
  assert.equal((await put(datos, { tipo: 'text/plain' })).status, 415);
  assert.equal((await api('coleccion/servicios', { metodo: 'PUT', cuerpo: '{"datos": ' })).status, 400);
  assert.equal((await api('coleccion/servicios', { metodo: 'PUT', cuerpo: '[1]' })).status, 400);
  assert.equal((await api('coleccion/servicios', { metodo: 'PUT', cuerpo: JSON.stringify({ datos, base: sha, x: 'a'.repeat(256 * 1024) }) })).status, 413);
  assert.deepEqual(escrituras(), [], 'nada escrito en GitHub');
});

test('PUT fotos: solo se cambia el alt o se quita la foto (los archivos van por /foto)', async () => {
  const hero = { base: 'img/panel/hero-abc', w: 1500, h: 1875, anchos: [480, 800, 1500], alt: 'Técnico de Refridi en una azotea' };
  gh = github({ 'src/data/fotos-panel.json': formato({ _fuente: 'nota', hero }) });
  const leer = () => api('coleccion/fotos');
  let { datos, sha } = await leer();
  const put = (d) => api('coleccion/fotos', { metodo: 'PUT', cuerpo: { datos: d, base: sha } });
  assert.equal((await put({ ...datos, hero: { ...hero, base: 'img/panel/hero-otra' } })).status, 400, 'otro archivo');
  assert.equal((await put({ ...datos, calidad: { ...hero, base: 'img/panel/calidad-x', w: 1080, h: 1350, anchos: [480, 800, 1080] } })).status, 400, 'una foto nueva');
  assert.equal((await put({ ...datos, hero: { ...hero, alt: 'Técnico revisando una condensadora' } })).status, 200);
  ({ datos, sha } = await leer());
  assert.equal(datos.hero.alt, 'Técnico revisando una condensadora');
  delete datos.hero;
  assert.equal((await put(datos)).status, 200);
  assert.equal(gh.archivos.get('src/data/fotos-panel.json'), formato({ _fuente: 'nota' }), 'vuelve la foto de la propuesta');
});

// WebP mínimos: el Worker solo lee la cabecera
const u32 = (n) => { const b = Buffer.alloc(4); b.writeUInt32LE(n); return b; };
const riff = (tag, datos) => Buffer.concat([Buffer.from('RIFF'), u32(12 + datos.length), Buffer.from('WEBP'), Buffer.from(tag), u32(datos.length), datos]);
function vp8(w, h, relleno = 32) {
  const d = Buffer.alloc(10 + relleno);
  d.set([0x9d, 0x01, 0x2a], 3);
  d.writeUInt16LE(w, 6);
  d.writeUInt16LE(h, 8);
  return riff('VP8 ', d);
}
const b64 = (b) => b.toString('base64');

test('webp(): medidas de VP8, VP8L y VP8X; lo que no es WebP o viene cortado, null', () => {
  assert.deepEqual(webp(vp8(800, 1000)), { w: 800, h: 1000 });
  const l = Buffer.alloc(10); l[0] = 0x2f; l.writeUInt32LE((1500 - 1) | ((1875 - 1) << 14), 1);
  assert.deepEqual(webp(riff('VP8L', l)), { w: 1500, h: 1875 });
  const x = Buffer.alloc(10); x.writeUIntLE(2160 - 1, 4, 3); x.writeUIntLE(1215 - 1, 7, 3);
  assert.deepEqual(webp(riff('VP8X', x)), { w: 2160, h: 1215 });
  const png = Buffer.from('89504e470d0a1a0a0000000d49484452000003200000032008060000', 'hex');
  for (const [caso, b] of [['png', png], ['cortado', vp8(800, 1000).subarray(0, 40)], ['con bytes de más', Buffer.concat([vp8(800, 1000), Buffer.alloc(8)])], ['vacío', Buffer.alloc(0)]])
    assert.equal(webp(b), null, caso);
});

test('POST foto: los 3 WebP y fotos-panel.json en UN commit, con nombre puesto por el Worker', async () => {
  gh = github();
  const archivos = [vp8(480, 600), vp8(800, 1000), vp8(1500, 1875)];
  const r = await api('foto', { metodo: 'POST', cuerpo: { ranura: 'hero', alt: '  Técnico de Refridi en una azotea  ', archivos: archivos.map(b64), base: '../../wrangler' } });
  assert.equal(r.status, 200, r.error);
  assert.match(r.foto.base, /^img\/panel\/hero-[a-z0-9]+$/);
  assert.deepEqual({ ...r.foto, base: '' }, { base: '', w: 1500, h: 1875, anchos: [480, 800, 1500], alt: 'Técnico de Refridi en una azotea' });
  assert.equal(gh.commits.size, 1);
  const c = gh.commits.get(r.commit);
  assert.equal(c.message, 'Panel: Fotos, Portada (ana@refridi.com.ve)');
  const rutas = [480, 800, 1500].map((w) => `public/${r.foto.base}-${w}.webp`);
  assert.deepEqual(gh.arboles.get(c.tree).map((t) => t.path), [...rutas, 'src/data/fotos-panel.json']);
  rutas.forEach((ruta, i) => assert.deepEqual(gh.archivos.get(ruta), archivos[i], ruta));
  assert.ok(gh.arboles.get(c.tree).slice(0, 3).every((t) => gh.blobs.get(t.sha).encoding === 'base64'));
  const json = JSON.parse(gh.archivos.get('src/data/fotos-panel.json'));
  assert.deepEqual(Object.keys(json), ['_fuente', 'hero'], 'la nota se conserva');
  assert.deepEqual(json.hero, r.foto);
  assert.equal(r.sha, sha1(gh.archivos.get('src/data/fotos-panel.json')));
});

test('POST foto: lo malo se rechaza antes de tocar GitHub', async () => {
  gh = github();
  const bien = [vp8(480, 600), vp8(800, 1000), vp8(1500, 1875)].map(b64);
  const post = (cuerpo) => api('foto', { metodo: 'POST', cuerpo: { ranura: 'hero', alt: 'Técnico de Refridi', archivos: bien, ...cuerpo } });
  const casos = {
    'ranura desconocida': [{ ranura: 'logo' }, 400],
    'ranura con ruta': [{ ranura: '../hero' }, 400],
    'solo 2': [{ archivos: bien.slice(1) }, 400],
    'no es WebP': [{ archivos: [b64(Buffer.from('89504e470d0a1a0a', 'hex')), ...bien.slice(1)] }, 400],
    'no es base64': [{ archivos: ['¡hola!', ...bien.slice(1)] }, 400],
    'base64 incompleto': [{ archivos: [bien[0].slice(0, -1), ...bien.slice(1)] }, 400],
    'WebP cortado': [{ archivos: [b64(vp8(480, 600).subarray(0, 48)), ...bien.slice(1)] }, 400],
    'WebP con bytes de más': [{ archivos: [b64(Buffer.concat([vp8(480, 600), Buffer.alloc(3)])), ...bien.slice(1)] }, 400],
    'ancho equivocado': [{ archivos: [b64(vp8(500, 625)), ...bien.slice(1)] }, 400],
    'proporción equivocada': [{ archivos: [...bien.slice(0, 2), b64(vp8(1500, 1500))] }, 400],
    'versiones dispares': [{ archivos: [b64(vp8(480, 480)), ...bien.slice(1)] }, 400],
    'más de 600 KB': [{ archivos: [...bien.slice(0, 2), b64(vp8(1500, 1875, 600 * 1024))] }, 413],
    'sin alt': [{ alt: ' ' }, 400],
    'alt con HTML': [{ alt: 'Foto <img src=x onerror=alert(1)>' }, 400],
    'alt vetado': [{ alt: 'Técnico de ExpertsDDT' }, 400],
  };
  for (const [caso, [cuerpo, status]] of Object.entries(casos)) assert.equal((await post(cuerpo)).status, status, caso);
  assert.equal((await api('foto', { metodo: 'POST', cuerpo: JSON.stringify({ ranura: 'hero', archivos: ['A'.repeat(2.5 * 1024 * 1024)] }) })).status, 413);
  assert.equal((await api('foto', { metodo: 'POST', origen: 'https://otro-sitio.com', cuerpo: { ranura: 'hero', alt: 'Técnico', archivos: bien } })).status, 403);
  assert.deepEqual(gh.llamadas, [], 'nada llegó a GitHub');
  assert.equal((await post({})).status, 200, 'control: la buena sí pasa');
});

test('estado: último commit de main y su publicación', async () => {
  gh = github();
  const fecha = '2026-12-06T15:00:00Z';
  gh.lista = [{ sha: 'c9', html_url: 'u', commit: { message: 'Panel: Servicios (ana@refridi.com.ve)\n\nCuerpo', committer: { date: fecha } } }];
  const run = (head_sha, status, conclusion) => ({ head_sha, status, conclusion, updated_at: fecha, html_url: 'https://github.com/run' });
  const casos = [[[], null], [[run('c8', 'completed', 'success')], 'publicando'], [[run('c9', 'in_progress', null)], 'publicando'], [[run('c9', 'completed', 'success')], 'publicado'], [[run('c9', 'completed', 'failure')], 'fallo']];
  for (const [runs, esperado] of casos) {
    gh.runs = runs;
    const r = await api('estado');
    assert.deepEqual(r.commit, { sha: 'c9', mensaje: 'Panel: Servicios (ana@refridi.com.ve)', fecha });
    assert.equal(r.deploy?.estado ?? null, esperado, JSON.stringify(runs));
  }
  gh.sinActions = true; // token sin Actions read: el commit igual, el deploy sin datos
  const sin = await api('estado');
  assert.deepEqual([sin.status, sin.commit.sha, sin.deploy], [200, 'c9', null]);
});

test('historial: solo los guardados del panel, con qué cambió y quién', async () => {
  gh = github();
  const commit = (sha, message) => ({ sha, html_url: `https://github.com/c/${sha}`, commit: { message, committer: { date: '2026-12-06T15:00:00Z' } } });
  gh.lista = [
    commit('a', 'Panel: Fotos, Nosotros (a todo el ancho) (luis@refridi.com.ve)'),
    commit('b', 'Panel (modelo): textos a JSON\n\nCo-Authored-By: …'),
    commit('c', 'Panel: Textos de la página (ana@refridi.com.ve)\n\ncuerpo'),
    commit('d', 'Arreglo del menú'),
  ];
  const r = await api('historial');
  assert.deepEqual(r.cambios.map((c) => [c.sha, c.cambio, c.correo]), [['a', 'Fotos, Nosotros (a todo el ancho)', 'luis@refridi.com.ve'], ['c', 'Textos de la página', 'ana@refridi.com.ve']]);
});

test('GitHub caído o el token sin permiso: 502 con un mensaje para el cliente', async () => {
  gh = github();
  gh.caido = true;
  const r = await api('coleccion/textos');
  assert.equal(r.status, 502);
  assert.match(r.error, /GitHub/);
});
