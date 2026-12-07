// Fotos de Refridi en la propuesta: las de su IG (permiso de Diego, 2026-10-07) y las del brochure de septiembre de 2026 (2026-10-21).
// Recortes de insumos/fotos.py, copiados a public/img/fotos/<lugar>-<ancho>.{avif,webp,jpg} + <lugar>-niebla.avif (tools/niebla.mjs); se
// pintan con ui/Vidrio.astro (o ui/Picture.astro).
// w/h: el recorte de origen (CLS 0). widths: escalones por debajo del 90 % del recorte + el nativo (fotos.py).
// sizes (opcional): el de la entrada si quien la pinta no pasa otro. Con tope de caja: por encima del tope el navegador no baja más píxeles.
// POR CONFIRMAR Q25: dos fotos del brochure (hero, instalacion/sostenibilidad) traían la marca de agua de Gemini (recortada): ¿reales o
// generadas/editadas con IA?
import panel from './fotos-panel.json' with { type: 'json' };

const foto = (lugar, w, h, widths, alt, sizes) => ({ base: `img/fotos/${lugar}`, w, h, widths, alt, ...(sizes && { sizes }) });

export const fotos = {
  // [cliente · brochure p1, portada] · POR CONFIRMAR Q21 (persona) y Q25
  // sizes = ancho real de .hero__foto: a sangre; desde 960 px, del 40 % del ancho al borde (60vw)
  hero: foto('hero', 1500, 1875, [480, 800, 1200, 1500], 'Técnico de Refridi trabajando en una unidad condensadora en una azotea',
    '(min-width: 960px) 60vw, 100vw'),
  // [cliente · brochure p2] · POR CONFIRMAR Q21. Escena "Apertura" de #nosotros: a sangre
  nosotros: foto('nosotros', 2160, 1215, [800, 1200, 1600, 2160], 'Cinco técnicos de Refridi con casco en la azotea de una instalación con chillers Carrier', '100vw'),
  // [cliente · brochure p8] · POR CONFIRMAR Q18 y Q25
  instalacion: foto('instalacion', 1536, 1920, [480, 800, 1200, 1536], 'Chillers Carrier con su tubería aislada en la azotea de una planta'),
  // [cliente · brochure p7] · POR CONFIRMAR Q21 (de espaldas)
  especializada: foto('especializada', 960, 1200, [480, 800, 960], 'Técnico de Refridi conectando un juego de manómetros a un rack de refrigeración'),
  // [cliente · IG DYQZ9Y3u2-B] · POR CONFIRMAR Q21: técnico de perfil, con casco y tapabocas
  mantenimiento: foto('mantenimiento', 1215, 1519, [480, 800, 1215], 'Técnico de Refridi lavando el serpentín de un condensador en una azotea'),
  // [cliente · IG CU7v2SUAElR]
  diagnostico: foto('diagnostico', 819, 1024, [480, 819], 'Compresor con sondas de presión y temperatura y una pinza amperimétrica durante un diagnóstico'),
  // [cliente · IG DalcKh8KM2k] · el recorte deja fuera la cara del técnico
  restauracion: foto('restauracion', 850, 1062, [480, 850], 'Soldadura con soplete de una unión de cobre en un equipo de refrigeración'),
  // [cliente · IG DZ43wAWOvVA]
  repuestos: foto('repuestos', 720, 900, [480, 720], 'Motor ventilador Kielmann KM42-515 de 1/4 HP recién desempacado'),
  // [cliente · IG DXE-G0FjnyB] · POR CONFIRMAR Q21: instructores y participantes reconocibles
  academia: foto('academia', 1202, 901, [480, 800, 1202], 'Clase de la Academia ARIR con instructores frente a los participantes'),
  // [cliente · IG CYb6yk2rnoK] · POR CONFIRMAR Q21 (de espaldas). #calidad, primer bloque
  calidad: foto('calidad', 864, 1080, [480, 864], 'Técnicos de Refridi resolviendo una tabla de presión y temperatura en la pizarra'),
  // [cliente · brochure p8, la misma foto que instalación en otro recorte] · POR CONFIRMAR Q25. #calidad, bloque de sostenibilidad
  sostenibilidad: foto('sostenibilidad', 1536, 1920, [480, 800, 1200, 1536], 'Tubería aislada y chillers en una azotea industrial'),
};

// Las de la propuesta, antes del reemplazo: el panel las muestra en cada ranura y vuelve a ellas con "Volver a la original"
export const originales = { ...fotos };

// Fotos que el cliente reemplazó desde el panel (fotos-panel.json, colección "fotos" de panel/esquema.js): misma ranura, otro archivo.
// Solo WebP en 3 anchos (public/<base>-<ancho>.webp) y sin niebla: panel: true se lo dice a Picture y Vidrio. Conserva el sizes de la ranura.
for (const [lugar, f] of Object.entries(panel)) {
  if (fotos[lugar] && f?.base) fotos[lugar] = { base: f.base, w: f.w, h: f.h, widths: f.anchos, alt: f.alt, ...(fotos[lugar].sizes && { sizes: fotos[lugar].sizes }), panel: true };
}

// Foto de la ficha de servicio (/servicios/[slug]/): ancho de .ficha__fig desde 1024 px, 4/5 del alto libre (80vh − 202px) sin pasar de la
// columna (36vw) ni de la caja máxima (487 px). Por debajo no se pinta: <Vidrio … desde={1024}>.
export const sizesFicha = '(min-width: 1024px) min(calc(80vh - 202px), 36vw, 487px), 100vw';
