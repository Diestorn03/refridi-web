// Formulario de #contacto (components/home/Contacto.astro): campos, validación y el correo que arma el Worker. Lo usan el formulario
// (el navegador avisa antes de enviar) y worker/index.js (el servidor valida igual y manda el correo). Sin DOM, sin Astro/Vite y sin
// APIs de Cloudflare: se prueba con `node --test` (tests/contacto.test.mjs). Textos [redactado].

/** En el orden del formulario y del correo. l = etiqueta, max = caracteres, req = obligatorio, err = aviso si no vale. */
export const campos = {
  nombre: { l: 'Nombre', max: 80, req: true, err: 'Escriba su nombre.' },
  telefono: { l: 'Teléfono', max: 30, req: true, err: 'Escriba un teléfono con el código de área.' },
  correo: { l: 'Correo', max: 254, req: true, err: 'Revise el correo (por ejemplo, nombre@empresa.com).' },
  empresa: { l: 'Empresa', max: 120 },
  mensaje: { l: 'Mensaje', max: 2000, req: true, err: 'Cuéntenos en pocas palabras qué necesita.' },
  acepta: { l: 'Privacidad', max: 2, req: true, err: 'Para enviarlo, acepte la política de privacidad.' },
};

/** Segundos mínimos entre que se abre la página y se envía: menos que eso lo llena un programa (filtro de spam, junto al campo trampa). */
export const MIN_SEG = 3;

const vale = {
  nombre: (v) => v.length >= 2,
  // 7 a 15 dígitos (E.164), con +, espacios, puntos, guiones o paréntesis
  telefono: (v) => /^\+?[\d\s().-]+$/.test(v) && /^\d{7,15}$/.test(v.replace(/\D/g, '')),
  // sin espacios, comas, <> ni puntos sueltos (a..b@, .a@): va tal cual en el Reply-To y Cloudflare rechaza el correo si no vale
  correo: (v) => /^[\w%+-]+(\.[\w%+-]+)*@[a-z\d-]+(\.[a-z\d-]+)*\.[a-z]{2,}$/i.test(v),
  mensaje: (v) => v.length >= 5,
  acepta: (v) => v === 'si', // la casilla manda value="si"
};

/** Normaliza (todo en una línea, salvo el mensaje) y valida. → { datos, errores: { campo: aviso } } */
export function revisar(entrada) {
  const e = Object(entrada), datos = {}, errores = {};
  for (const [k, c] of Object.entries(campos)) {
    const v = typeof e[k] === 'string' ? e[k] : ''; // solo texto: un objeto o un array cuenta como vacío
    datos[k] = k === 'mensaje'
      ? v.replace(/\r\n?/g, '\n').replace(/[\x00-\x08\x0b-\x1f\x7f]/g, '').trim()
      : v.replace(/[\s\x00-\x1f\x7f-\x9f]+/g, ' ').trim(); // sin CR/LF: nombre y empresa van al asunto
    if (datos[k].length > c.max || (c.req && !datos[k]) || (datos[k] && vale[k] && !vale[k](datos[k]))) errores[k] = c.err ?? `${c.l}: máximo ${c.max} caracteres.`;
  }
  return { datos, errores };
}

/** El mismo mensaje, para WhatsApp (si el envío falla o en la vista previa). Empieza como los waText de site.js: dice de dónde viene. */
export const mensajeWa = (d) =>
  // un solo punto después de «…, C.A.»
  [`Hola Refridi, vi en la web el formulario de contacto. Soy ${d.nombre}${d.empresa ? `, de ${d.empresa}` : ''}`.replace(/\.?$/, '.'), d.mensaje, `Teléfono: ${d.telefono} · Correo: ${d.correo}`]
    .filter(Boolean).join('\n');

const utf8 = new TextEncoder();
const b64 = (s) => { let b = ''; for (const x of utf8.encode(s)) b += String.fromCharCode(x); return btoa(b); };
const linea = (s) => String(s).replace(/[\r\n]+/g, ' '); // nada con CR/LF llega a una cabecera
// RFC 2047: palabras =?UTF-8?B?…?= de hasta 39 bytes, sin partir un carácter, una por línea: con «Subject: » delante, ninguna pasa de 76
const asunto = (s) => {
  const p = [''];
  for (const c of linea(s)) {
    if (utf8.encode(p.at(-1) + c).length > 39) p.push('');
    p[p.length - 1] += c;
  }
  return p.map((x) => `=?UTF-8?B?${b64(x)}?=`).join('\r\n ');
};

/** El correo (RFC 5322) que manda el Worker: texto plano UTF-8 en base64. `datos` = lo que devuelve revisar(). */
export function correo(datos, { de, nombre, para, id, fecha = new Date() }) {
  const texto = [
    'Mensaje del formulario de contacto de la web.',
    '',
    ...['nombre', 'empresa', 'telefono', 'correo'].filter((k) => datos[k]).map((k) => `${campos[k].l}: ${datos[k]}`),
    '',
    'Mensaje:',
    datos.mensaje,
    '',
    `Aceptó la política de privacidad de la web el ${fecha.toLocaleDateString('es-VE', { timeZone: 'America/Caracas', day: 'numeric', month: 'long', year: 'numeric' })}.`,
    'Al responder este correo, su respuesta va a la dirección que dejó esta persona.',
  ].join('\n').replace(/\n/g, '\r\n');
  return [
    `From: ${linea(nombre)} <${de}>`,
    `To: ${para}`,
    `Reply-To: ${linea(datos.correo)}`,
    `Subject: ${asunto(`Formulario web: ${datos.nombre}${datos.empresa ? ` (${datos.empresa})` : ''}`)}`,
    `Date: ${fecha.toUTCString().replace('GMT', '+0000')}`,
    `Message-ID: <${id}@${de.split('@')[1]}>`,
    'MIME-Version: 1.0',
    'Content-Type: text/plain; charset=UTF-8',
    'Content-Transfer-Encoding: base64',
    '',
    b64(texto).replace(/.{1,76}/g, '$&\r\n'), // líneas de 76, cada una con su CRLF
  ].join('\r\n');
}
