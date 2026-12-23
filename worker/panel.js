// API del panel (/panel/, src/pages/panel/index.astro). Entra quien tenga la clave del panel, el secreto PANEL_CLAVE (README, «Panel»): el
// Worker firma con ella una sesión y la deja en una cookie. No guarda sesiones: al cambiar la clave, dejan de valer todas. Lo que se guarda
// es un commit en el repo, con un token de GitHub que solo puede escribir en este repo; el push a `main` publica el sitio
// (deploy-cloudflare.yml).
//   POST /api/panel/entrar         cuerpo: la clave → { ok } y la cookie de la sesión
//   POST /api/panel/salir          borra la cookie
//   GET  /api/panel                → { contenido, version }   lo último guardado (puede estar aún publicándose)
//   POST /api/panel/foto/<lugar>   cuerpo: el JPEG en base64 → { id }   la deja en GitHub sin publicar; se publica al guardar. lugar: una
//                                  de las fotos fijas o una foto nueva de la galería (su id)
//   POST /api/panel                { contenido, version, fotos: { lugar: id } } → { ok, version }
// Prueba: tests/panel.test.mjs.
import { revisar, rutaFoto, medidas, fotosPanel, nueva } from '../src/data/panel.js';
import { leer } from './leer.js';

const RUTA = 'src/data/contenido.json';
const MAX_JSON = 100 * 1024;
const MAX_FOTO = 4 * 1024 * 1024; // en base64: unos 3 MB de JPEG
const SHA = /^[0-9a-f]{40}$/;
const SESION = 7 * 24 * 3600; // segundos
// ponytail: no hay límite de intentos para entrar; lo suple una clave que no se puede adivinar (la genera el comando del README: 64 bits).
// Más corta que esto, el panel no abre. Si algún día se elige una a mano: binding "ratelimits" en wrangler.jsonc
const MIN_CLAVE = 16;

const json = (status, cuerpo, cabeceras) => new Response(JSON.stringify(cuerpo), { status, headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff', ...cabeceras } });
const falla = (status, error, extra) => json(status, { ok: false, error, ...extra });

const bytes = (b64) => Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
const utf8 = new TextEncoder();

/* ---------- entrada: la sesión es «<vence>.<HMAC de vence con la clave>» ---------- */
const llave = (clave, uso) => crypto.subtle.importKey('raw', utf8.encode(clave), { name: 'HMAC', hash: 'SHA-256' }, false, [uso]);
const cookie = (sesion, dura) => ({ 'Set-Cookie': `panel=${sesion}; Max-Age=${dura}; Path=/api/panel; HttpOnly; Secure; SameSite=Strict` });

/** ¿La sesión está vigente y la firmó la clave del panel? */
async function vale(sesion, env) {
  const [, vence, firma] = /^(\d{10})\.([A-Za-z\d+/]{43}=)$/.exec(sesion ?? '') ?? [];
  return vence > Date.now() / 1000 && crypto.subtle.verify('HMAC', await llave(env.PANEL_CLAVE, 'verify'), bytes(firma), utf8.encode(vence));
}

async function entrar(req, env) {
  const clave = (await leer(req, 1024))?.trim();
  if (!clave) return falla(400, 'Escriba la clave.');
  // la firma la clave que escribieron: si no es la del panel, la sesión no vale (y verify() compara en tiempo constante)
  const vence = String(Math.floor(Date.now() / 1000) + SESION);
  const firma = new Uint8Array(await crypto.subtle.sign('HMAC', await llave(clave, 'sign'), utf8.encode(vence)));
  const sesion = `${vence}.${btoa(String.fromCharCode(...firma))}`;
  return (await vale(sesion, env)) ? json(200, { ok: true }, cookie(sesion, SESION)) : falla(403, 'Esa no es la clave. Revísela y vuelva a escribirla.');
}

/** Ancho y alto de un JPEG (marcador SOF), o null. `b`: el principio del archivo. */
export function tamanoJpeg(b) {
  if (b[0] !== 0xff || b[1] !== 0xd8) return null;
  for (let i = 2; i + 9 < b.length && b[i] === 0xff; i += 2 + (b[i + 2] << 8 | b[i + 3])) {
    const m = b[i + 1];
    if (m >= 0xc0 && m <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(m)) return { h: b[i + 5] << 8 | b[i + 6], w: b[i + 7] << 8 | b[i + 8] };
  }
  return null;
}

// GitHub responde con error → excepción con su estado: guardar() distingue el choque de versiones
async function github(env, ruta, cuerpo, method = cuerpo ? 'POST' : 'GET') {
  const r = await fetch(`https://api.github.com/repos/${env.GITHUB_REPO}/${ruta}`, {
    method,
    headers: { Authorization: `Bearer ${env.GITHUB_TOKEN}`, Accept: 'application/vnd.github+json', 'X-GitHub-Api-Version': '2022-11-28', 'User-Agent': 'panel-web' },
    body: cuerpo && JSON.stringify(cuerpo),
  });
  if (!r.ok) throw Object.assign(new Error(`GitHub ${r.status} en ${method} ${ruta}`), { status: r.status });
  return r.json();
}

// version = el sha del contenido.json que se editó. Si cambió mientras tanto (otra persona, otra pestaña), no se pisa. Las fotos no cuentan:
// de dos para el mismo lugar queda la última, y la otra en el historial de git
async function actual(env) {
  const punta = (await github(env, 'git/ref/heads/main')).object.sha;
  const f = await github(env, `contents/${RUTA}?ref=${punta}`);
  return { punta, version: f.sha, contenido: JSON.parse(new TextDecoder().decode(bytes(f.content.replace(/\s/g, '')))) };
}

async function guardar(env, entrada, otra) {
  const { contenido, errores } = revisar(entrada.contenido);
  if (Object.keys(errores).length) return falla(400, 'Revise los campos marcados.', { errores });
  const fotos = Object.entries(Object(entrada.fotos)), subidas = Object.fromEntries(fotos);
  const nuevas = contenido.galeria.map((g) => g.id).filter(nueva), malaFoto = () => falla(400, 'Una de las fotos no llegó bien. Vuelva a elegirla.');
  if (fotos.some(([l, id]) => !(Object.hasOwn(fotosPanel, l) || nuevas.includes(l)) || !SHA.test(id))) return malaFoto();
  const choque = () => falla(409, 'Alguien más guardó cambios mientras usted editaba. Copie lo que escribió, recargue la página y vuelva a ponerlo.');
  const hoy = await actual(env);
  if (hoy.version !== entrada.version) return choque();
  // una foto nueva de la galería llega con este guardado o ya estaba guardada: si no, el build no tendría su archivo
  const antes = new Set((hoy.contenido.galeria ?? []).map((g) => g.id));
  if (nuevas.some((i) => !antes.has(i) && !Object.hasOwn(subidas, i))) return malaFoto();

  // el blob se crea aparte porque su sha es la versión nueva: después de mover main no queda nada que pueda fallar
  const { sha: version } = await github(env, 'git/blobs', { content: `${JSON.stringify(contenido, null, 2)}\n`, encoding: 'utf-8' });
  const { sha: arbol } = await github(env, 'git/trees', {
    base_tree: (await github(env, `git/commits/${hoy.punta}`)).tree.sha,
    tree: [[RUTA, version], ...fotos.map(([l, sha]) => [rutaFoto(l), sha])].map(([path, sha]) => ({ path, mode: '100644', type: 'blob', sha })),
  });
  const { sha: commit } = await github(env, 'git/commits', { message: `Panel: contenido${fotos.length ? ` y fotos (${fotos.map(([l]) => l).join(', ')})` : ''}`, tree: arbol, parents: [hoy.punta] });
  try {
    await github(env, 'git/refs/heads/main', { sha: commit, force: false }, 'PATCH');
  } catch (e) {
    // otro push entró entre la lectura y este: una vez más sobre el main nuevo (si lo que cambió fue el contenido, responde el choque)
    if (e.status === 422) return otra ? choque() : guardar(env, entrada, true);
    throw e;
  }
  return json(200, { ok: true, version });
}

async function subirFoto(req, env, lugar) {
  if (!Object.hasOwn(fotosPanel, lugar) && !nueva(lugar)) return falla(404, 'Esa foto no existe.');
  const b64 = await req.text();
  if (b64.length > MAX_FOTO) return falla(413, 'La foto pesa demasiado.');
  const { w, h } = medidas(lugar);
  // solo el principio, donde va el tamaño: revisar la foto entera pasa de los 10 ms de CPU del plan gratis. El base64 lo valida GitHub
  let t;
  try { t = tamanoJpeg(bytes(b64.slice(0, 16 * 1024))); } catch {}
  if (t?.w !== w || t?.h !== h) return falla(400, 'La foto no llegó bien. Vuelva a elegirla.');
  return json(200, { ok: true, id: (await github(env, 'git/blobs', { content: b64, encoding: 'base64' })).sha });
}

export async function panel(req, env) {
  // sin configurar (los dos secretos: README, «Panel»), cerrado
  if (!(env.PANEL_CLAVE?.length >= MIN_CLAVE) || !env.GITHUB_REPO || !env.GITHUB_TOKEN) return falla(503, 'El panel todavía no está activado.');
  const url = new URL(req.url), post = req.method === 'POST';
  if (post && req.headers.get('origin') !== url.origin) return falla(403, 'Use el panel desde la página de Refridi.'); // otro sitio no puede entrar ni guardar
  if (post && url.pathname === '/api/panel/entrar') return entrar(req, env);
  if (post && url.pathname === '/api/panel/salir') return json(200, { ok: true }, cookie('', 0));
  if (!(await vale(/(?:^|;\s*)panel=([^;]*)/.exec(req.headers.get('cookie'))?.[1], env))) return falla(401, 'Entre con la clave del panel.');
  const lugar = url.pathname.match(/^\/api\/panel\/foto\/(\w+)$/)?.[1];
  if (!lugar && url.pathname !== '/api/panel') return falla(404, 'No existe.');
  if (Number(req.headers.get('content-length')) > (lugar ? MAX_FOTO : MAX_JSON)) return falla(413, 'Pesa demasiado.');
  try {
    if (req.method === 'GET' && !lugar) {
      const { version, contenido } = await actual(env);
      return json(200, { ok: true, version, contenido });
    }
    if (!post) return falla(405, 'Use el panel.');
    if (lugar) return await subirFoto(req, env, lugar);
    let entrada;
    try { entrada = Object(await req.json()); } catch { return falla(400, 'No llegó bien.'); }
    return await guardar(env, entrada);
  } catch (e) {
    console.error('panel:', e?.message);
    return falla(502, post ? 'No se pudo guardar en este momento. Espere un minuto y vuelva a intentarlo: lo que escribió sigue aquí.' : 'El panel no pudo abrirse. Recargue la página en un minuto; si sigue igual, avísele a Kindra.');
  }
}
