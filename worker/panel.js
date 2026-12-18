// API del panel (/panel/, src/pages/panel/index.astro). Entra solo quien Cloudflare Access deja pasar (código por correo; README, «Panel»)
// y aquí se vuelve a comprobar su firma: sin ella, 403, aunque Access esté mal puesto. Lo que se guarda es un commit en el repo, con un
// token de GitHub que solo puede escribir en este repo; el push a `main` publica el sitio (deploy-cloudflare.yml).
//   GET  /api/panel                → { contenido, version }   lo último guardado (puede estar aún publicándose)
//   POST /api/panel/foto/<lugar>   cuerpo: el JPEG en base64 → { id }   la deja en GitHub sin publicar; se publica al guardar. lugar: una
//                                  de las fotos fijas o una foto nueva de la galería (su id)
//   POST /api/panel                { contenido, version, fotos: { lugar: id } } → { ok, version }
// Prueba: tests/panel.test.mjs.
import { revisar, rutaFoto, medidas, fotosPanel, nueva } from '../src/data/panel.js';

const RUTA = 'src/data/contenido.json';
const MAX_JSON = 100 * 1024;
const MAX_FOTO = 4 * 1024 * 1024; // en base64: unos 3 MB de JPEG
const SHA = /^[0-9a-f]{40}$/;

const json = (status, cuerpo) => new Response(JSON.stringify(cuerpo), { status, headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' } });
const falla = (status, error, extra) => json(status, { ok: false, error, ...extra });

const bytes = (b64url) => Uint8Array.from(atob(b64url.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0));
const parte = (p) => JSON.parse(new TextDecoder().decode(bytes(p)));

/** ¿El JWT de Cloudflare Access es de este equipo y de esta aplicación, está vigente y bien firmado? */
export async function autorizado(req, env, ahora = Date.now() / 1000) {
  try {
    const [h, p, f, sobra] = (req.headers.get('cf-access-jwt-assertion') ?? '').split('.');
    if (!h || !p || !f || sobra !== undefined) return false;
    const cab = parte(h), datos = parte(p), emisor = `https://${env.ACCESS_EQUIPO}.cloudflareaccess.com`;
    if (cab.alg !== 'RS256' || datos.iss !== emisor || ![datos.aud].flat().includes(env.ACCESS_AUD) || !(datos.exp > ahora) || datos.nbf > ahora + 60) return false;
    const r = await fetch(`${emisor}/cdn-cgi/access/certs`, { cf: { cacheTtl: 300 } });
    const jwk = (await r.json()).keys.find((k) => k.kid === cab.kid);
    const clave = await crypto.subtle.importKey('jwk', jwk, { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' }, false, ['verify']);
    return await crypto.subtle.verify('RSASSA-PKCS1-v1_5', clave, bytes(f), new TextEncoder().encode(`${h}.${p}`));
  } catch {
    return false;
  }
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

// version = el sha del contenido.json que se editó. Si cambió mientras tanto (otra persona, otra pestaña), no se pisa
async function actual(env) {
  const punta = (await github(env, 'git/ref/heads/main')).object.sha;
  const f = await github(env, `contents/${RUTA}?ref=${punta}`);
  return { punta, version: f.sha, contenido: JSON.parse(new TextDecoder().decode(bytes(f.content.replace(/\s/g, '')))) };
}

async function guardar(env, entrada) {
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

  const texto = `${JSON.stringify({ _fuente: hoy.contenido._fuente, ...contenido }, null, 2)}\n`;
  const { sha: arbol } = await github(env, 'git/trees', {
    base_tree: (await github(env, `git/commits/${hoy.punta}`)).tree.sha,
    tree: [{ path: RUTA, mode: '100644', type: 'blob', content: texto }, ...fotos.map(([l, sha]) => ({ path: rutaFoto(l), mode: '100644', type: 'blob', sha }))],
  });
  // el repo es público: en el mensaje no va quién lo guardó (queda en el registro de Cloudflare Access)
  const { sha: commit } = await github(env, 'git/commits', { message: `Panel: contenido${fotos.length ? ` y fotos (${fotos.map(([l]) => l).join(', ')})` : ''}`, tree: arbol, parents: [hoy.punta] });
  try {
    await github(env, 'git/refs/heads/main', { sha: commit, force: false }, 'PATCH');
  } catch (e) {
    if (e.status === 422) return choque(); // otro push entró entre la lectura y este
    throw e;
  }
  return json(200, { ok: true, version: (await github(env, `contents/${RUTA}?ref=${commit}`)).sha });
}

async function subirFoto(req, env, lugar) {
  if (!Object.hasOwn(fotosPanel, lugar) && !nueva(lugar)) return falla(404, 'Esa foto no existe.');
  const b64 = await req.text();
  if (b64.length > MAX_FOTO) return falla(413, 'La foto pesa demasiado.');
  const { w, h } = medidas(lugar);
  const t = /^[A-Za-z0-9+/]+={0,2}$/.test(b64) && b64.length % 4 === 0 ? tamanoJpeg(bytes(b64.slice(0, 64 * 1024))) : null;
  if (t?.w !== w || t?.h !== h) return falla(400, 'La foto no llegó bien. Vuelva a elegirla.');
  return json(200, { ok: true, id: (await github(env, 'git/blobs', { content: b64, encoding: 'base64' })).sha });
}

export async function panel(req, env) {
  // sin configurar (wrangler.jsonc y el secreto), cerrado
  if (!env.ACCESS_EQUIPO || !env.ACCESS_AUD || !env.GITHUB_REPO || !env.GITHUB_TOKEN) return falla(503, 'El panel todavía no está activado.');
  if (!(await autorizado(req, env))) return falla(403, 'Su sesión venció.');
  const url = new URL(req.url), lugar = url.pathname.match(/^\/api\/panel\/foto\/(\w+)$/)?.[1];
  if (!lugar && url.pathname !== '/api/panel') return falla(404, 'No existe.');
  if (Number(req.headers.get('content-length')) > (lugar ? MAX_FOTO : MAX_JSON)) return falla(413, 'Pesa demasiado.');
  try {
    if (req.method === 'GET' && !lugar) {
      const { version, contenido } = await actual(env);
      return json(200, { ok: true, version, contenido });
    }
    if (req.method !== 'POST') return falla(405, 'Use el panel.');
    if (req.headers.get('origin') !== url.origin) return falla(403, 'Guarde desde el panel.'); // la cookie de Access viaja sola: otro sitio no puede guardar
    if (lugar) return await subirFoto(req, env, lugar);
    let entrada;
    try { entrada = Object(await req.json()); } catch { return falla(400, 'No llegó bien.'); }
    return await guardar(env, entrada);
  } catch (e) {
    console.error('panel:', e?.message);
    return falla(502, 'No se pudo guardar en este momento. Espere un minuto y vuelva a intentarlo: lo que escribió sigue aquí.');
  }
}
