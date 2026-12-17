// Qué se edita en /panel/ y con qué topes. Lo usan la página (src/pages/panel/index.astro), que pinta el formulario y avisa; el Worker
// (worker/panel.js), que valida igual antes de guardar; y tests/panel.test.mjs. Los valores viven en contenido.json y los leen site.js y
// fotos.js. Los topes (caracteres) son lo que aguanta cada hueco del diseño, con margen sobre el texto de hoy. Sin DOM ni Astro.
import { fotos } from './fotos.js';

export const textos = {
  portada: { l: 'Portada: la frase grande', max: 80, ayuda: 'Va después de «Refrigeración industrial y comercial».' },
  nosotros: { l: 'Quiénes somos', max: 380 },
  pilares: { l: 'Nuestros pilares', max: 200 },
  falla: { l: 'Qué pasa cuando un equipo falla', max: 140 },
  promesa: { l: 'Nuestra promesa', max: 240, ayuda: 'Justo después la página dice «Constante y permanente».' },
  clientes: { l: 'Clientes', max: 180 },
  calidad: { l: 'Calidad', max: 340 },
  insumos: { l: 'Insumos y marcas', max: 220 },
  sostenibilidad: { l: 'Sostenibilidad', max: 340 },
  ambiental: { l: 'Cumplimiento ambiental', max: 340 },
  cierre: { l: 'Contacto: el título', max: 45 },
};

export const servicios = {
  instalacion: 'Proyectos llave en mano',
  especializada: 'Refrigeración especializada',
  mantenimiento: 'Mantenimiento 24/7',
  diagnostico: 'Diagnóstico avanzado',
  restauracion: 'Tratamiento fenólico y restauración',
};
export const servicio = { intro: { l: 'Presentación', max: 220 }, trabajos: { l: 'Trabajos que incluye', max: 90, min: 3, tope: 8, ayuda: 'Uno por línea. En la portada salen los 4 primeros.' } };

// listas a las que se les puede agregar y quitar filas. iconos: los dibujos de home/Repuestos.astro
export const listas = {
  productos: {
    l: 'Productos', uno: 'producto', min: 2, tope: 12, ayuda: 'El primero sale en grande, con la foto «Repuestos».',
    campos: { nombre: { l: 'Nombre', max: 40 }, detalle: { l: 'Marcas o modelos', max: 90, opc: true }, icono: { l: 'Dibujo', opciones: { motores: 'Motor', valvulas: 'Válvula', filtros: 'Filtro', compresores: 'Compresor', instrumentos: 'Instrumento', otro: 'Caja' } } },
  },
  cursos: {
    l: 'Cursos', uno: 'curso', min: 1, tope: 8, ayuda: 'Salen en la sección de la Academia ARIR.',
    campos: { nombre: { l: 'Nombre', max: 70 }, texto: { l: 'De qué trata', max: 140 } },
  },
};

export const fotosPanel = {
  hero: 'Portada', nosotros: 'Quiénes somos', ...servicios, repuestos: 'Repuestos', calidad: 'Calidad', sostenibilidad: 'Sostenibilidad',
  academia: 'Academia: la clase', academiaSoplete: 'Academia: demostración', academiaSoldadura: 'Academia: práctica',
  administracionA: 'Equipo de administración, izquierda', administracionB: 'Equipo de administración, derecha',
};
export const ALT = { l: 'Qué se ve en la foto', max: 140, ayuda: 'Lo leen Google y las personas que no pueden ver la imagen.' };
/** Dónde queda en el repo la foto que sube el panel (la recorta al tamaño exacto del hueco); tools/fotos-panel.mjs saca de ahí los tamaños. */
export const rutaFoto = (lugar) => `src/data/fotos-panel/${lugar}.jpg`;
export const medidas = (lugar) => ({ w: fotos[lugar].w, h: fotos[lugar].h });

/** Una línea, sin caracteres de control ni espacios dobles. Lo que no es texto queda vacío. */
const limpio = (v) => (typeof v === 'string' ? v.normalize('NFC').replace(/[\s\p{Cc}]+/gu, ' ').trim() : '');

/**
 * Normaliza y valida lo que manda el panel. → { contenido, errores: { 'textos.portada': aviso } }. Se arma de cero con los campos de aquí:
 * una clave que no esté en el esquema no pasa. Las claves de errores son los `name` del formulario.
 */
export function revisar(entrada) {
  const e = Object(entrada), errores = {};
  const campo = (id, v, c) => {
    const t = limpio(v);
    if (c.opciones) { if (!Object.hasOwn(c.opciones, t)) errores[id] = 'Elija uno de la lista.'; }
    else if (!t && !c.opc) errores[id] = 'No puede quedar vacío.';
    else if (t.length > c.max) errores[id] = `Tiene ${t.length} caracteres y caben ${c.max}.`;
    return t;
  };
  const cada = (o, fn) => Object.fromEntries(Object.entries(o).map(([k, c]) => [k, fn(k, c)]));
  const contenido = {
    textos: cada(textos, (k, c) => campo(`textos.${k}`, e.textos?.[k], c)),
    servicios: cada(servicios, (s) => {
      const id = `servicios.${s}`, { min, tope, max } = servicio.trabajos, v = e.servicios?.[s];
      const trabajos = (Array.isArray(v?.trabajos) ? v.trabajos : []).map(limpio).filter(Boolean);
      if (trabajos.length < min || trabajos.length > tope) errores[`${id}.trabajos`] = `Deje entre ${min} y ${tope} líneas (hay ${trabajos.length}).`;
      else if (trabajos.some((t) => t.length > max)) errores[`${id}.trabajos`] = `Cada línea puede tener hasta ${max} caracteres.`;
      return { intro: campo(`${id}.intro`, v?.intro, servicio.intro), trabajos };
    }),
    ...cada(listas, (k, { campos, min, tope, uno }) => {
      const filas = Array.isArray(e[k]) ? e[k] : [];
      if (filas.length < min || filas.length > tope) { errores[k] = `Puede haber de ${min} a ${tope} ${uno}s (hay ${filas.length}).`; return []; }
      return filas.map((f, i) => cada(campos, (n, c) => campo(`${k}.${i}.${n}`, f?.[n], c)));
    }),
    fotos: cada(fotosPanel, (k) => campo(`fotos.${k}`, e.fotos?.[k], ALT)),
  };
  return { contenido, errores };
}
