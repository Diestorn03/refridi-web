/** El cuerpo como texto, o null si pasa de `max` bytes (Content-Length puede faltar: se cuenta al leer). */
export async function leer(req, max) {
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
