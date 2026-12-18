// Worker del sitio en Cloudflare (wrangler.jsonc). Solo corre para /api/* (assets.run_worker_first): las páginas y archivos de dist/ se
// sirven sin pasar por aquí. POST /api/contacto recibe el formulario de #contacto (components/home/Contacto.astro), lo valida con las
// mismas reglas que el navegador (src/data/contacto.js) y lo manda por correo con Email Routing (binding CORREO: solo a direcciones
// verificadas; el destino es el secreto CONTACTO_PARA). Sin claves ni servicios externos.
// Dos clientes: con JS, el formulario manda `Accept: application/json` y recibe JSON; sin JS es un POST normal y la respuesta es un 303 a
// /contacto/recibido/ o /contacto/no-enviado/. El cuerpo es el mismo en los dos (application/x-www-form-urlencoded).
// /api/panel: el panel de edición (worker/panel.js).
// Prueba: npm test (tests/contacto.test.mjs) y `npx wrangler dev` (README, «Formulario de contacto»).
import { campos, correo, revisar, MIN_SEG } from '../src/data/contacto.js';
import { panel } from './panel.js';

const MAX = 10 * 1024; // bytes del cuerpo

// _headers no se aplica a lo que responde el Worker: sus cabeceras van aquí
const sinCache = { 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' };
const responder = (req, status, cuerpo, extra) =>
  (req.headers.get('accept') ?? '').includes('application/json')
    ? new Response(JSON.stringify(cuerpo), { status, headers: { 'Content-Type': 'application/json; charset=utf-8', ...sinCache, ...extra } })
    : new Response(null, { status: 303, headers: { Location: new URL(cuerpo.ok ? '/contacto/recibido/' : '/contacto/no-enviado/', req.url).href, ...sinCache } });

// el cuerpo como texto, o null si pasa de MAX bytes (Content-Length puede faltar: se cuenta al leer)
async function leer(req) {
  if (Number(req.headers.get('content-length')) > MAX) return null;
  const partes = [];
  let n = 0;
  for (const r = req.body?.getReader(); r; ) {
    const { done, value } = await r.read();
    if (done) break;
    if ((n += value.byteLength) > MAX) return null;
    partes.push(value);
  }
  return new TextDecoder().decode(await new Blob(partes).arrayBuffer());
}

export async function contacto(req, env) {
  if (req.method !== 'POST') return responder(req, 405, { ok: false, error: 'Use el formulario de la página.' }, { Allow: 'POST' });
  // mismo origen: un formulario de otro sitio no puede usar este envío
  let origen = '';
  try { origen = new URL(req.headers.get('origin') ?? req.headers.get('referer')).host; } catch {}
  if (origen !== new URL(req.url).host) return responder(req, 403, { ok: false, error: 'Envíe el formulario desde la página de Refridi.' });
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

export default {
  // otra ruta de /api/: la 404 del sitio (not_found_handling de los assets)
  fetch(req, env) {
    const { pathname } = new URL(req.url);
    if (pathname === '/api/contacto') return contacto(req, env);
    if (/^\/api\/panel(\/|$)/.test(pathname)) return panel(req, env);
    return env.ASSETS.fetch(req);
  },
};
