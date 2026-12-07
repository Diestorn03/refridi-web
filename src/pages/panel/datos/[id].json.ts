import type { APIRoute } from 'astro';
import { colecciones } from '../../../data/panel/esquema.js';
import { demo } from '../../../data/site.js';

// Modo demostración del panel (vista previa, sin Worker): cada colección tal como está en el build, en /panel/datos/<id>.json. Solo en los
// builds de vista previa (PUBLIC_DEMO o github.io); en producción el panel lee de GitHub por /panel/api/ y estas rutas no existen.
const archivos = import.meta.glob('../../../data/*.json', { eager: true, import: 'default' });
const json = (archivo: string) => archivos[`../../../${archivo.replace(/^src\//, '')}`];

export function getStaticPaths() {
  if (!demo && !/\.github\.io$/.test(new URL(import.meta.env.SITE ?? 'http://x').hostname)) return [];
  return colecciones.map((c) => ({ params: { id: c.id }, props: { datos: json(c.archivo) } }));
}

export const GET: APIRoute = ({ props }) =>
  new Response(JSON.stringify(props.datos), { headers: { 'Content-Type': 'application/json; charset=utf-8' } });
