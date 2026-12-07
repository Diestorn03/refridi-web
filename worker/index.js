// Worker del sitio en Cloudflare (wrangler.jsonc). Solo corre para /api/* y /panel/api/* (assets.run_worker_first): las páginas y archivos
// de dist/ se sirven sin pasar por aquí. Dos cosas:
// · POST /api/contacto recibe el formulario de #contacto (components/home/Contacto.astro), lo valida con las mismas reglas que el navegador
//   (src/data/contacto.js) y lo manda por correo con Email Routing (binding CORREO, restringido al destino verificado). Sin claves.
//   Dos clientes: con JS, el formulario manda `Accept: application/json` y recibe JSON; sin JS es un POST normal y la respuesta es un 303 a
//   /contacto/recibido/ o /contacto/no-enviado/. El cuerpo es el mismo en los dos (application/x-www-form-urlencoded).
// · /panel/api/*: la API del panel (refridi.com.ve/panel/), más abajo.
// Prueba: npm test (tests/contacto.test.mjs, tests/panel.test.mjs) y `npx wrangler dev` (README, «Formulario de contacto»).
import { campos, correo, revisar, MIN_SEG } from '../src/data/contacto.js';
import { colecciones, coleccion, validar, archivosFoto, RANURAS } from '../src/data/panel/esquema.js';
import { VETOS } from '../tools/vetos.mjs';

const MAX = 10 * 1024; // bytes del cuerpo del formulario

// _headers no se aplica a lo que responde el Worker: sus cabeceras van aquí
const sinCache = { 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' };
const json = (status, cuerpo, extra) =>
  new Response(JSON.stringify(cuerpo), { status, headers: { 'Content-Type': 'application/json; charset=utf-8', ...sinCache, ...extra } });
const responder = (req, status, cuerpo, extra) =>
  (req.headers.get('accept') ?? '').includes('application/json')
    ? json(status, cuerpo, extra)
    : new Response(null, { status: 303, headers: { Location: new URL(cuerpo.ok ? '/contacto/recibido/' : '/contacto/no-enviado/', req.url).href, ...sinCache } });

// el cuerpo como texto, o null si pasa de max bytes (Content-Length puede faltar: se cuenta al leer)
async function leer(req, max = MAX) {
  if (Number(req.headers.get('content-length')) > max) return null;
  const partes = [];
  let n = 0;
  for (const r = req.body?.getReader(); r; ) {
    const { done, value } = await r.read();
    if (done) break;
    if ((n += value.byteLength) > max) return null;
    partes.push(value);
  }
  return new TextDecoder().decode(await new Blob(partes).arrayBuffer());
}

// mismo origen: un formulario o un script de otro sitio no puede usar estos envíos
function mismoOrigen(req) {
  try { return new URL(req.headers.get('origin') ?? req.headers.get('referer')).host === new URL(req.url).host; } catch { return false; }
}

export async function contacto(req, env) {
  if (req.method !== 'POST') return responder(req, 405, { ok: false, error: 'Use el formulario de la página.' }, { Allow: 'POST' });
  if (!mismoOrigen(req)) return responder(req, 403, { ok: false, error: 'Envíe el formulario desde la página de Refridi.' });
  const texto = await leer(req);
  if (texto === null) return responder(req, 413, { ok: false, error: 'El mensaje es demasiado largo.' });
  const entrada = Object.fromEntries(new URLSearchParams(texto));
  // filtros de spam: el campo trampa (invisible para las personas) lleno, o enviado antes de MIN_SEG desde que se abrió la página. Se le
  // responde como si se hubiera enviado. `t` lo pone el JS del formulario; sin JS no viene y no se mira.
  // ponytail: sin JS el único filtro es la trampa (más el Origin y la regla de rate limiting de la zona); si llega spam por ahí, un token
  // firmado por el Worker en la página.
  if (entrada.sitio_web || (entrada.t && !(Number(entrada.t) >= MIN_SEG))) return responder(req, 200, { ok: true });
  const { datos, errores } = revisar(entrada);
  const malos = Object.keys(errores).map((k) => campos[k].l);
  if (malos.length) return responder(req, 400, { ok: false, error: `Revise: ${malos.join(', ')}.` });
  // ponytail: el Worker no limita por IP. El límite es la regla de rate limiting de la zona para /api/contacto (README, paso 6 del
  // deploy). Si no basta: binding "ratelimits" en wrangler.jsonc con la clave cf-connecting-ip.
  // Sin binding o sin variables (wrangler mal configurado) o si falla el envío: 5xx y el formulario ofrece WhatsApp con el mismo mensaje
  if (!env.CORREO || !env.CONTACTO_DE || !env.CONTACTO_PARA) return responder(req, 503, { ok: false, error: 'El envío por correo no está disponible.' });
  try {
    const { EmailMessage } = await import('cloudflare:email'); // dinámico: así node:test importa este archivo
    const raw = correo(datos, { de: env.CONTACTO_DE, nombre: 'Web de Refridi', para: env.CONTACTO_PARA, id: crypto.randomUUID() });
    await env.CORREO.send(new EmailMessage(env.CONTACTO_DE, env.CONTACTO_PARA, raw));
  } catch (e) {
    console.error('contacto: no se pudo enviar el correo', e?.message);
    return responder(req, 502, { ok: false, error: 'No pudimos enviar su mensaje.' });
  }
  return responder(req, 200, { ok: true });
}

/* ---------- Panel ----------
   La API que usa la UI del panel para leer y guardar el contenido en GitHub. Cada guardado es un commit en main y el workflow
   deploy-cloudflare.yml reconstruye y publica la web (~2 min). Todas las respuestas son JSON { ok, … } sin caché; si ok es false, `error`
   es un mensaje para el cliente (usted).
     GET  /panel/api/colecciones      { correo, colecciones }: el esquema (src/data/panel/esquema.js) sin datos y el correo de la sesión
     GET  /panel/api/coleccion/:id    { datos, sha }: el JSON en main y su sha de blob (la versión que se está editando)
     PUT  /panel/api/coleccion/:id    { datos, base } → validar() contra el esquema y lo guardado → commit → { sha, commit }. base = el sha
                                      que se leyó: si el archivo cambió desde entonces, 409 con el sha actual (la UI ofrece recargar). 400 =
                                      { errores: [{ ruta, mensaje }] }. Las notas (_fuente, _nota) se conservan las guardadas. En "fotos"
                                      solo se cambia el alt o se quita una foto (vuelve la de la propuesta): las nuevas van por /foto.
     POST /panel/api/foto             { ranura, alt, archivos: los 3 WebP en base64, del ancho menor al mayor (RANURAS[].anchos) } → los 3
                                      archivos + fotos-panel.json en UN commit → { foto, sha, commit }. El nombre lo pone el Worker.
     GET  /panel/api/estado           { commit, deploy }: último commit de main y su publicación (publicando | publicado | fallo)
     GET  /panel/api/historial        { cambios }: los últimos 20 guardados del panel (commits "Panel: <qué> (<correo>)")
   Seguridad: Cloudflare Access protege /panel/* en el borde (código por correo) y el Worker IGUAL verifica su JWT (Cf-Access-Jwt-Assertion:
   RS256 contra las llaves del equipo, aud, iss, exp) y, si existe PANEL_CORREOS, que el correo esté en la lista. Escrituras: mismo
   origen, Content-Type JSON y tamaño máximo. Solo se escriben las rutas del esquema (colección.archivo y archivosFoto()), nunca una que
   mande el navegador. Los vetos (tools/vetos.mjs) se aplican aquí y no viajan al navegador.
   Secretos con `wrangler secret put` (no en "vars": `wrangler deploy` borra las vars que no están en wrangler.jsonc): GITHUB_TOKEN
   (fine-grained, solo este repo: Contents read/write y Actions read), GITHUB_REPO (dueño/repo), ACCESS_TEAM_DOMAIN
   (<equipo>.cloudflareaccess.com), ACCESS_AUD (Application Audience de la aplicación de Access) y PANEL_CORREOS (opcional, con comas). */

const RAMA = 'main';
const DEPLOY = 'deploy-cloudflare.yml';
const MAX_JSON = 256 * 1024; // un PUT (el JSON más grande hoy: 9 KB)
const MAX_WEBP = 600 * 1024; // cada WebP
const MAX_FOTO = 3 * Math.ceil(MAX_WEBP / 3) * 4 + 16 * 1024; // los 3 en base64 + el resto

const fallo = (status, error, extra) => json(status, { ok: false, error, ...extra });
const conflicto = (sha) =>
  fallo(409, 'Alguien guardó cambios en esta sección mientras usted editaba. Recargue para ver la versión actual.', sha && { sha });
const bytes = (b64) => Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
const b64url = (s) => bytes(s.replace(/-/g, '+').replace(/_/g, '/'));
const objeto = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
const igual = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const formato = (x) => JSON.stringify(x, null, 2) + '\n';

// Llaves públicas de Access (JWKS del equipo), en memoria del isolate: 1 h, o 1 min si llega un kid que no está (rotación de llaves)
let certs = { url: '', t: 0, llaves: new Map() };
async function llave(url, kid) {
  const edad = Date.now() - certs.t;
  if (certs.url !== url || edad > 3600e3 || (!certs.llaves.has(kid) && edad > 60e3)) {
    const r = await fetch(url);
    if (!r.ok) throw new Error(`panel: llaves de Access ${r.status}`);
    const llaves = new Map();
    for (const k of (await r.json()).keys ?? [])
      if (k.kty === 'RSA' && k.kid) llaves.set(k.kid, await crypto.subtle.importKey('jwk', k, { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' }, false, ['verify']));
    certs = { url, t: Date.now(), llaves };
  }
  return certs.llaves.get(kid);
}

/** El JWT de Access de la petición → el correo de la sesión (en minúsculas), o null si no hay sesión válida. */
export async function sesion(req, env) {
  const partes = (req.headers.get('cf-access-jwt-assertion') ?? '').split('.');
  if (partes.length !== 3) return null;
  try {
    const [cab, datos] = partes.slice(0, 2).map((p) => JSON.parse(new TextDecoder().decode(b64url(p))));
    if (cab.alg !== 'RS256' || typeof cab.kid !== 'string') return null; // nunca "none" ni HS256 con la llave pública como secreto
    const equipo = `https://${env.ACCESS_TEAM_DOMAIN.replace(/^https?:\/\//, '').replace(/\/+$/, '')}`;
    const k = await llave(`${equipo}/cdn-cgi/access/certs`, cab.kid);
    const firmado = new TextEncoder().encode(`${partes[0]}.${partes[1]}`);
    if (!k || !(await crypto.subtle.verify('RSASSA-PKCS1-v1_5', k, b64url(partes[2]), firmado))) return null;
    const ahora = Date.now() / 1000;
    if (datos.iss !== equipo || ![].concat(datos.aud).includes(env.ACCESS_AUD) || !(datos.exp > ahora) || datos.nbf > ahora) return null;
    if (typeof datos.email !== 'string' || !/^[^\s()@]+@[^\s()@]+$/.test(datos.email)) return null; // un token de servicio no trae correo
    const correo = datos.email.toLowerCase();
    const lista = (env.PANEL_CORREOS ?? '').split(',').map((c) => c.trim().toLowerCase()).filter(Boolean);
    return !lista.length || lista.includes(correo) ? correo : null;
  } catch (e) {
    if (e.message?.startsWith('panel:')) console.error(e.message);
    return null;
  }
}

/** Medidas de un WebP (RIFF/WEBP con VP8, VP8L o VP8X), o null si no lo es. b: al menos los 30 bytes de la cabecera; largo: el del
 *  archivo entero, que debe ser el que declara el RIFF (ni cortado ni con bytes de más). */
export function webp(b, largo = b.length) {
  const tag = (o) => String.fromCharCode(...b.subarray(o, o + 4));
  const u16 = (o) => b[o] | (b[o + 1] << 8);
  const u24 = (o) => u16(o) | (b[o + 2] << 16);
  const u32 = (o) => (u24(o) | (b[o + 3] << 24)) >>> 0;
  if (b.length < 30 || tag(0) !== 'RIFF' || tag(8) !== 'WEBP' || u32(4) + 8 !== largo) return null;
  switch (tag(12)) {
    case 'VP8 ': return b[23] === 0x9d && b[24] === 0x01 && b[25] === 0x2a ? { w: u16(26) & 0x3fff, h: u16(28) & 0x3fff } : null;
    case 'VP8L': return b[20] === 0x2f ? { w: (u32(21) & 0x3fff) + 1, h: ((u32(21) >>> 14) & 0x3fff) + 1 } : null;
    case 'VP8X': return { w: u24(24) + 1, h: u24(27) + 1 };
    default: return null;
  }
}

// Las notas internas (_fuente, _nota) no las edita el cliente: van las guardadas, en su lugar y con el orden de claves del archivo (diffs
// limpios). ponytail: en las listas, por posición; hoy solo las listas fijas llevan notas en sus ítems (si una que se reordena las lleva, por id).
function conNotas(v, prev) {
  if (Array.isArray(v)) return v.map((x, i) => conNotas(x, Array.isArray(prev) ? prev[i] : undefined));
  if (!objeto(v)) return v;
  const p = objeto(prev) ? prev : {};
  const out = {};
  for (const k of Object.keys(p)) if (k.startsWith('_')) out[k] = p[k]; else if (Object.hasOwn(v, k)) out[k] = conNotas(v[k], p[k]);
  for (const k of Object.keys(v)) if (!k.startsWith('_') && !Object.hasOwn(out, k)) out[k] = conNotas(v[k], undefined);
  return out;
}

// GitHub REST con el token del Worker. cuerpo: objeto, o texto JSON ya armado. Un error lleva .status (422 en el ref = main avanzó)
async function gh(env, metodo, ruta, cuerpo) {
  const r = await fetch(`https://api.github.com/repos/${env.GITHUB_REPO}${ruta}`, {
    method: metodo,
    headers: {
      Authorization: `Bearer ${env.GITHUB_TOKEN}`,
      Accept: 'application/vnd.github+json',
      'X-GitHub-Api-Version': '2022-11-28',
      'User-Agent': 'refridi-panel', // GitHub rechaza las peticiones sin User-Agent
      ...(cuerpo && { 'Content-Type': 'application/json' }),
    },
    body: typeof cuerpo === 'string' ? cuerpo : cuerpo && JSON.stringify(cuerpo),
  });
  if (!r.ok) throw Object.assign(new Error(`GitHub ${metodo} ${ruta.split('?')[0]}: ${r.status}`), { status: r.status });
  return r.json();
}

const cabeza = async (env) => {
  const b = await gh(env, 'GET', `/branches/${RAMA}`);
  return { sha: b.commit.sha, tree: b.commit.commit.tree.sha };
};
const leerArchivo = async (env, ruta, ref) => {
  const f = await gh(env, 'GET', `/contents/${ruta}?ref=${ref}`);
  return { sha: f.sha, texto: new TextDecoder().decode(bytes(f.content.replace(/\s/g, ''))) };
};

// Git Data API: blobs → tree → commit → ref sin force, para que varios archivos vayan en UN commit. null = main avanzó entre la lectura y
// el guardado (otro guardado ganó): 409. Uno por uno: GitHub pide no crear contenido en paralelo con el mismo token.
async function guardar(env, head, archivos, mensaje) {
  const tree = [];
  for (const { ruta, texto, base64 } of archivos) {
    // el base64 ya validado no lleva nada que escapar en JSON: concatenado, sin JSON.stringify de cientos de KB (CPU)
    const blob = base64 ? `{"encoding":"base64","content":"${base64}"}` : { content: texto, encoding: 'utf-8' };
    const { sha } = await gh(env, 'POST', '/git/blobs', blob);
    tree.push({ path: ruta, mode: '100644', type: 'blob', sha });
  }
  const arbol = await gh(env, 'POST', '/git/trees', { base_tree: head.tree, tree });
  const commit = await gh(env, 'POST', '/git/commits', { message: mensaje, tree: arbol.sha, parents: [head.sha] });
  try {
    await gh(env, 'PATCH', `/git/refs/heads/${RAMA}`, { sha: commit.sha, force: false });
  } catch (e) {
    if (e.status === 422) return null;
    throw e;
  }
  return { commit: commit.sha, shas: Object.fromEntries(tree.map((t) => [t.path, t.sha])) };
}

// cuerpo de una escritura: mismo origen, JSON, tamaño. Lo que no cumple se lanza como Response (la atrapa panel())
async function entrada(req, max) {
  if (!mismoOrigen(req)) throw fallo(403, 'Use el panel desde la página de Refridi.');
  if (!/^application\/json\s*(;|$)/i.test(req.headers.get('content-type') ?? '')) throw fallo(415, 'Se esperaba JSON.');
  const texto = await leer(req, max);
  if (texto === null) throw fallo(413, 'Los datos pasan del tamaño permitido.');
  let x;
  try { x = JSON.parse(texto); } catch {}
  if (!objeto(x)) throw fallo(400, 'Datos no válidos.');
  return x;
}

async function leerColeccion(env, col) {
  const f = await leerArchivo(env, col.archivo, RAMA);
  return json(200, { ok: true, datos: JSON.parse(f.texto), sha: f.sha });
}

async function ponerColeccion(req, env, col, correo) {
  const { datos, base } = await entrada(req, MAX_JSON);
  const head = await cabeza(env);
  const actual = await leerArchivo(env, col.archivo, head.sha);
  if (base !== actual.sha) return conflicto(actual.sha);
  const previo = JSON.parse(actual.texto);
  const errores = validar(col, datos, { previo, vetos: VETOS });
  if (!errores.length && col.id === 'fotos')
    for (const r of RANURAS)
      if (datos[r.id] != null && !['base', 'w', 'h', 'anchos'].every((k) => igual(datos[r.id][k], previo[r.id]?.[k])))
        errores.push({ ruta: r.id, mensaje: 'Para cambiar la foto, súbala desde su campo de foto.' });
  if (errores.length) return fallo(400, 'Revise los campos marcados.', { errores });
  const texto = formato(conNotas(datos, previo));
  if (texto === formato(previo)) return json(200, { ok: true, sha: actual.sha, commit: null }); // sin cambios: sin commit
  const r = await guardar(env, head, [{ ruta: col.archivo, texto }], `Panel: ${col.etiqueta} (${correo})`);
  return r ? json(200, { ok: true, sha: r.shas[col.archivo], commit: r.commit }) : conflicto();
}

async function subirFoto(req, env, correo) {
  const { ranura, alt, archivos } = await entrada(req, MAX_FOTO);
  const r = RANURAS.find((x) => x.id === ranura);
  if (!r) return fallo(400, 'Esa foto no existe en la página.');
  if (!Array.isArray(archivos) || archivos.length !== r.anchos.length) return fallo(400, `Se esperan ${r.anchos.length} archivos WebP.`);
  // CPU: el plan Free de Workers da 10 ms por petición y decodificar los 3 WebP enteros cuesta 60-230 ms. Se decodifica solo la cabecera
  // (40 caracteres = 30 bytes), el peso sale del largo del base64 y el base64 va a GitHub tal cual llegó (validado con la regex).
  const medidas = [];
  for (const [i, b64] of archivos.entries()) {
    const ok = typeof b64 === 'string' && b64.length % 4 === 0 && /^[A-Za-z0-9+/]+={0,2}$/.test(b64);
    const peso = ok && (b64.length / 4) * 3 - (b64.endsWith('==') ? 2 : b64.endsWith('=') ? 1 : 0);
    const m = ok && webp(bytes(b64.slice(0, 40)), peso);
    if (!m) return fallo(400, 'La foto no se pudo preparar en WebP. Pruebe con Chrome, Edge o Firefox.');
    if (peso > MAX_WEBP) return fallo(413, `La versión de ${r.anchos[i]} px pesa más de 600 KB. Pruebe con otra foto.`);
    if (m.w !== r.anchos[i]) return fallo(400, `La versión ${i + 1} debe medir ${r.anchos[i]} px de ancho (mide ${m.w}).`);
    medidas.push(m);
  }
  // el mayor da w y h (validar() mira la proporción); los otros, la misma proporción con ±1 px de redondeo
  const { w, h } = medidas.at(-1);
  if (medidas.some((m) => Math.abs(m.h - Math.round((m.w * h) / w)) > 1)) return fallo(400, 'Las 3 versiones deben tener la misma proporción.');
  const foto = { base: `img/panel/${r.id}-${Date.now().toString(36)}`, w, h, anchos: r.anchos, alt: typeof alt === 'string' ? alt.trim() : alt };
  const col = coleccion('fotos');
  const errores = validar(col, { [r.id]: foto }, { vetos: VETOS });
  if (errores.length) return fallo(400, errores.map((e) => e.mensaje).join(' '), { errores });
  const head = await cabeza(env);
  const actual = await leerArchivo(env, col.archivo, head.sha);
  const texto = formato({ ...JSON.parse(actual.texto), [r.id]: foto });
  const subidos = archivosFoto(foto).map((ruta, i) => ({ ruta, base64: archivos[i] }));
  // ponytail: los WebP de la foto anterior quedan en public/img/panel/ (unos cientos de KB por cambio); si estorban, se borran a mano
  const g = await guardar(env, head, [...subidos, { ruta: col.archivo, texto }], `Panel: Fotos, ${r.etiqueta} (${correo})`);
  return g ? json(200, { ok: true, foto, sha: g.shas[col.archivo], commit: g.commit }) : conflicto();
}

async function estado(env) {
  // sin el permiso Actions read (o sin el workflow) igual se muestra el último commit: deploy null
  const runs = gh(env, 'GET', `/actions/workflows/${DEPLOY}/runs?branch=${RAMA}&per_page=1`).catch((e) => (console.error('panel:', e.message), {}));
  const [c, { workflow_runs }] = await Promise.all([gh(env, 'GET', `/commits/${RAMA}`), runs]);
  const run = workflow_runs?.[0];
  const commit = { sha: c.sha, mensaje: c.commit.message.split('\n')[0], fecha: c.commit.committer.date };
  // publicando: el run del último commit todavía no aparece o no ha terminado
  const deploy = run && {
    sha: run.head_sha,
    estado: run.head_sha !== c.sha || run.status !== 'completed' ? 'publicando' : run.conclusion === 'success' ? 'publicado' : 'fallo',
    fecha: run.updated_at,
    url: run.html_url,
  };
  return json(200, { ok: true, commit, deploy: deploy ?? null });
}

async function historial(env) {
  const cambios = [];
  for (const c of await gh(env, 'GET', `/commits?sha=${RAMA}&per_page=100`)) {
    const m = c.commit.message.split('\n')[0].match(/^Panel: (.+) \(([^\s()@]+@[^\s()@]+)\)$/);
    if (m) cambios.push({ sha: c.sha, fecha: c.commit.committer.date, cambio: m[1], correo: m[2], url: c.html_url });
  }
  return json(200, { ok: true, cambios: cambios.slice(0, 20) });
}

const metodo = (permitidos) => json(405, { ok: false, error: 'Método no permitido.' }, { Allow: permitidos });

export async function panel(req, env) {
  if (!env.ACCESS_TEAM_DOMAIN || !env.ACCESS_AUD) return fallo(503, 'El panel todavía no está configurado.');
  const correo = await sesion(req, env);
  if (!correo) return fallo(401, 'Su sesión no es válida o venció. Vuelva a entrar al panel.');
  const ruta = new URL(req.url).pathname.slice('/panel/api/'.length).replace(/\/$/, '');
  const m = req.method;
  try {
    if (ruta === 'colecciones') return m === 'GET' ? json(200, { ok: true, correo, colecciones }) : metodo('GET');
    if (!env.GITHUB_TOKEN || !/^[\w-]+\/(?!\.\.?$)[\w.-]+$/.test(env.GITHUB_REPO ?? '')) return fallo(503, 'El panel no tiene acceso a GitHub.');
    const id = ruta.match(/^coleccion\/([a-z-]+)$/)?.[1];
    const col = id && coleccion(id); // solo las colecciones del esquema: su archivo es la única ruta que se escribe
    if (col) return m === 'GET' ? await leerColeccion(env, col) : m === 'PUT' ? await ponerColeccion(req, env, col, correo) : metodo('GET, PUT');
    if (ruta === 'foto') return m === 'POST' ? await subirFoto(req, env, correo) : metodo('POST');
    if (ruta === 'estado') return m === 'GET' ? await estado(env) : metodo('GET');
    if (ruta === 'historial') return m === 'GET' ? await historial(env) : metodo('GET');
    return fallo(404, 'Esa sección del panel no existe.');
  } catch (e) {
    if (e instanceof Response) return e;
    console.error('panel:', e?.message);
    return fallo(502, 'No pudimos conectar con GitHub. Intente de nuevo en un momento.');
  }
}

export default {
  // otra ruta de /api/: la 404 del sitio (not_found_handling de los assets)
  fetch(req, env) {
    const ruta = new URL(req.url).pathname;
    if (ruta === '/api/contacto') return contacto(req, env);
    if (ruta.startsWith('/panel/api/')) return panel(req, env);
    return env.ASSETS.fetch(req);
  },
};
