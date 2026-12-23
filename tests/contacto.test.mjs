// Formulario de contacto: la validación (src/data/contacto.js), el correo que arma y el Worker que lo recibe (worker/index.js) hasta
// antes de enviar (el envío real se prueba con `npx wrangler dev`). node --test, sin dependencias.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { campos, revisar, correo, mensajeWa } from '../src/data/contacto.js';
import worker, { contacto } from '../worker/index.js';

const bueno = { nombre: ' Ana  Pérez ', telefono: '+58 (424) 133-8650', correo: 'ana@empresa.com', empresa: 'Alimentos Ñandú, C.A.', mensaje: 'La cava\r\nno baja de 8 °C.', acepta: 'si' };

test('revisar(): normaliza y acepta un envío bueno', () => {
  const { datos, errores } = revisar(bueno);
  assert.deepEqual(errores, {});
  assert.equal(datos.nombre, 'Ana Pérez');
  assert.equal(datos.mensaje, 'La cava\nno baja de 8 °C.');
  assert.deepEqual(revisar({ ...bueno, empresa: '' }).errores, {}, 'empresa es opcional');
});

test('revisar(): obligatorios, límites y solo texto', () => {
  const req = Object.keys(campos).filter((k) => campos[k].req);
  assert.deepEqual(Object.keys(revisar({}).errores), req);
  assert.deepEqual(Object.keys(revisar(null).errores), req);
  assert.deepEqual(Object.keys(revisar('x').errores), req);
  for (const k of ['nombre', 'empresa', 'mensaje']) assert.ok(revisar({ ...bueno, [k]: 'a'.repeat(campos[k].max + 1) }).errores[k], k);
  assert.ok(!revisar({ ...bueno, mensaje: 'a'.repeat(2000) }).errores.mensaje);
  // un objeto (aunque traiga toString) o un array cuenta como vacío, sin excepción
  for (const x of [{ toString: 1 }, ['Ana', 'Pérez'], {}]) assert.ok(revisar({ ...bueno, nombre: x }).errores.nombre);
  assert.ok(revisar({ ...bueno, acepta: 'on' }).errores.acepta, 'la casilla manda "si"');
  assert.ok(revisar({ ...bueno, acepta: '' }).errores.acepta);
});

test('revisar(): teléfono y correo', () => {
  for (const t of ['04241338650', '0424-1338650', '+58 424.133.86.50', '2431234']) assert.ok(!revisar({ ...bueno, telefono: t }).errores.telefono, t);
  for (const t of ['123456', '1234567890123456', 'abc4241338650', '0424/1338650', '']) assert.ok(revisar({ ...bueno, telefono: t }).errores.telefono, t);
  for (const c of ['ana@empresa.com', 'ana.p+web@mail.empresa.com.ve']) assert.ok(!revisar({ ...bueno, correo: c }).errores.correo, c);
  for (const c of ['', 'ana@empresa', 'ana empresa.com', 'a@b.com, c@d.com', '<a@b.com>', 'a@b.com\r\nBcc: x@y.com']) assert.ok(revisar({ ...bueno, correo: c }).errores.correo, c);
});

test('correo(): CRLF, sin inyección de cabeceras, asunto RFC 2047 y cuerpo base64 de 76', () => {
  const decode = (b) => Buffer.from(b, 'base64').toString('utf8');
  const leer = (raw) => {
    const [cab, cuerpo] = raw.split('\r\n\r\n');
    assert.ok(!/\r(?!\n)|(?<!\r)\n/.test(raw), 'solo CRLF');
    const h = {};
    for (const l of cab.replace(/\r\n /g, ' ').split('\r\n')) { const i = l.indexOf(':'); h[l.slice(0, i)] = l.slice(i + 2); }
    for (const p of h.Subject.split(' ')) assert.match(p, /^=\?UTF-8\?B\?[A-Za-z0-9+/=]+\?=$/), assert.ok(p.length <= 75);
    for (const l of cuerpo.trimEnd().split('\r\n')) assert.ok(l.length <= 76);
    return { h, asunto: h.Subject.split(' ').map((p) => decode(p.slice(10, -2))).join(''), texto: decode(cuerpo.replace(/\r\n/g, '')) };
  };
  const env = { de: 'formulario@refridi.com.ve', nombre: 'Web de Refridi', para: 'destino@example.com', id: 'abc', fecha: new Date(Date.UTC(2026, 11, 5, 21, 7)) };
  const m = leer(correo(revisar(bueno).datos, env));
  assert.deepEqual(Object.keys(m.h), ['From', 'To', 'Reply-To', 'Subject', 'Date', 'Message-ID', 'MIME-Version', 'Content-Type', 'Content-Transfer-Encoding']);
  assert.equal(m.h.From, 'Web de Refridi <formulario@refridi.com.ve>');
  assert.equal(m.h['Reply-To'], 'ana@empresa.com');
  assert.equal(m.h.Date, 'Sat, 05 Dec 2026 21:07:00 +0000');
  assert.equal(m.h['Message-ID'], '<abc@refridi.com.ve>');
  assert.equal(m.asunto, 'Formulario web: Ana Pérez (Alimentos Ñandú, C.A.)');
  assert.match(m.texto, /Nombre: Ana Pérez\r\nEmpresa: Alimentos Ñandú, C\.A\.\r\nTeléfono: \+58 \(424\) 133-8650\r\nCorreo: ana@empresa\.com\r\n\r\nMensaje:\r\nLa cava\r\nno baja de 8 °C\.\r\n/);
  assert.match(m.texto, /Aceptó la política de privacidad de la web el 5 de diciembre de 2026\./);
  // CR/LF en el nombre: una sola línea en el asunto y ninguna cabecera nueva
  const raro = revisar({ ...bueno, nombre: 'Ana\r\nBcc: x@y.com', empresa: 'Ñ'.repeat(100) + ' 🙂' });
  assert.deepEqual(raro.errores, {});
  const r = leer(correo(raro.datos, env));
  assert.equal(r.asunto, `Formulario web: Ana Bcc: x@y.com (${'Ñ'.repeat(100)} 🙂)`);
  assert.ok(!('Bcc' in r.h));
});

test('mensajeWa(): dice de dónde viene y lleva los datos', () => {
  const t = mensajeWa(revisar(bueno).datos);
  assert.match(t, /^Hola Refridi, vi en la web el formulario de contacto\. Soy Ana Pérez, de Alimentos Ñandú, C\.A\.\n/);
  assert.match(t, /Teléfono: \+58 \(424\) 133-8650 · Correo: ana@empresa\.com$/);
});

test('Worker: método, origen, tamaño, filtros de spam y validación (JSON con JS, 303 sin JS)', async () => {
  const URL_ = 'https://refridi.com.ve/api/contacto';
  const enviados = [];
  const env = { CONTACTO_DE: 'formulario@refridi.com.ve', CONTACTO_PARA: 'destino@example.com', CORREO: { send: async (m) => enviados.push(m) } };
  const post = (datos, { json = true, origin = 'https://refridi.com.ve', body } = {}) =>
    contacto(new Request(URL_, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded', ...(json ? { Accept: 'application/json' } : {}), ...(origin ? { Origin: origin } : {}) },
      body: body ?? new URLSearchParams(datos),
    }), env);
  const ok = { ...bueno, t: '12' };

  assert.equal((await contacto(new Request(URL_, { headers: { Accept: 'application/json' } }), env)).status, 405);
  assert.equal((await contacto(new Request(URL_), env)).headers.get('location'), 'https://refridi.com.ve/contacto/no-enviado/');
  assert.equal((await post(ok, { origin: 'https://otro.example' })).status, 403);
  assert.equal((await post(ok, { origin: null })).status, 403);
  assert.equal((await post(null, { body: 'mensaje=' + 'a'.repeat(25 * 1024) })).status, 413);
  // trampa llena o demasiado rápido: "ok" sin enviar nada
  for (const d of [{ ...ok, sitio_web: 'http://spam.example' }, { ...ok, t: '1' }, { ...ok, t: 'x' }]) {
    const r = await post(d);
    assert.equal(r.status, 200);
    assert.deepEqual(await r.json(), { ok: true });
  }
  assert.equal(enviados.length, 0);
  // inválido: 400 con los campos que faltan (JSON) o 303 a la página de error (sin JS)
  const malo = await post({ ...ok, correo: 'x', acepta: '' });
  assert.equal(malo.status, 400);
  assert.equal((await malo.json()).error, 'Revise: Correo, Privacidad.');
  const sinJs = await post({ ...ok, correo: 'x' }, { json: false });
  assert.equal(sinJs.status, 303);
  assert.equal(sinJs.headers.get('location'), 'https://refridi.com.ve/contacto/no-enviado/');
  // sin el binding (wrangler mal configurado): 503, y el formulario ofrece WhatsApp
  assert.equal((await contacto(new Request(URL_, { method: 'POST', headers: { Origin: 'https://refridi.com.ve', Accept: 'application/json' }, body: new URLSearchParams(ok) }), {})).status, 503);
  // sin `t` (envío sin JS) no se filtra por tiempo: llega a enviar (aquí falla al importar cloudflare:email → 502; en wrangler dev, 303 a recibido)
  const sinT = { ...bueno };
  assert.equal((await post(sinT)).status, 502);
});

test('videos por partes, como los pide iOS', async () => {
  const env = { ASSETS: { fetch: async (q) => (new URL(q.url).pathname === '/video/a.mp4' ? new Response('0123456789', { headers: { ETag: '"x"', 'Content-Length': '10' } }) : new Response('no', { status: 404 })) } };
  const pedir = async (range, ruta = '/video/a.mp4', tenia) => {
    const r = await worker.fetch(new Request(`https://refridi.com.ve${ruta}`, { headers: { ...(range && { Range: range }), ...(tenia && { 'If-Range': tenia }) } }), env);
    return [r.status, r.headers.get('content-range'), await r.text()];
  };
  assert.deepEqual(await pedir('bytes=0-1'), [206, 'bytes 0-1/10', '01']);
  assert.deepEqual(await pedir('bytes=4-'), [206, 'bytes 4-9/10', '456789']);
  assert.deepEqual(await pedir('bytes=8-99'), [206, 'bytes 8-9/10', '89']);
  assert.deepEqual(await pedir('bytes=-3'), [206, 'bytes 7-9/10', '789']);
  assert.deepEqual(await pedir('bytes=10-'), [416, 'bytes */10', '']);
  for (const x of [null, 'bytes=-', 'bytes=0-1,4-5', 'x']) assert.deepEqual(await pedir(x), [200, null, '0123456789'], String(x));
  assert.deepEqual(await pedir('bytes=0-1', '/video/no.mp4'), [404, null, 'no']);
  assert.deepEqual(await pedir('bytes=4-', undefined, '"x"'), [206, 'bytes 4-9/10', '456789']);
  assert.deepEqual(await pedir('bytes=4-', undefined, '"viejo"'), [200, null, '0123456789'], 'el video cambió: entero, no un trozo del nuevo');
});
