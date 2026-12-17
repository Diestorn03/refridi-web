// Fotos de Refridi en la propuesta: las de su IG (permiso de Diego, 2026-10-07) y las del brochure de septiembre de 2026 (2026-10-21)
// y las que mandó por WhatsApp en la ronda 2 (2026-12-17).
// Recortes de insumos/fotos.py, copiados a public/img/fotos/<lugar>-<ancho>.{avif,webp,jpg} + <lugar>-niebla.avif (tools/niebla.mjs); se
// pintan con ui/Vidrio.astro (o ui/Picture.astro).
// w/h: el recorte de origen (CLS 0). widths: escalones por debajo del 90 % del recorte + el nativo (fotos.py).
// sizes (opcional): el de la entrada si quien la pinta no pasa otro. Con tope de caja: por encima del tope el navegador no baja más píxeles.
// POR CONFIRMAR Q25: dos fotos del brochure (hero, instalacion/sostenibilidad) traían la marca de agua de Gemini (recortada): ¿reales o
// generadas/editadas con IA?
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
  // [cliente · IG DalcKh8KM2k] · sin la cara del técnico. Ronda 2: era la de restauración; la del brochure p7 mostraba la gorra hacia atrás
  especializada: foto('especializada', 850, 1062, [480, 850], 'Soldadura con soplete de una unión de cobre en un equipo de refrigeración'),
  // [cliente · IG DYQZ9Y3u2-B] · POR CONFIRMAR Q21: técnico de perfil, con casco y tapabocas
  mantenimiento: foto('mantenimiento', 1215, 1519, [480, 800, 1215], 'Técnico de Refridi lavando el serpentín de un condensador en una azotea'),
  // [cliente · IG CU7v2SUAElR]
  diagnostico: foto('diagnostico', 819, 1024, [480, 819], 'Compresor con sondas de presión y temperatura y una pinza amperimétrica durante un diagnóstico'),
  // [cliente · WhatsApp 2026-12-17, ronda 2] cuadro de su video del tratamiento fenólico
  restauracion: foto('restauracion', 576, 720, [480, 576], 'Compresor y tuberías con recubrimiento azul durante el armado de una unidad condensadora'),
  // [cliente · IG DZ43wAWOvVA]
  repuestos: foto('repuestos', 720, 900, [480, 720], 'Motor ventilador Kielmann KM42-515 de 1/4 HP recién desempacado'),
  // [cliente · WhatsApp 2026-12-17, ronda 2] #academia: la clase y, debajo, la demostración y la práctica · POR CONFIRMAR Q21
  academia: foto('academia', 960, 720, [480, 800, 960], 'Clase de la Academia ARIR: participantes tomando nota en el aula'),
  academiaSoplete: foto('academia-soplete', 576, 720, [480, 576], 'Demostración con soplete en el taller, con casco, lentes y guantes'),
  academiaSoldadura: foto('academia-soldadura', 810, 1012, [480, 810], 'Participante con casco rojo soldando una tubería de cobre'),
  // [cliente · WhatsApp 2026-12-17, ronda 2] el equipo de administración: solo al pie del llamado de #contacto · POR CONFIRMAR Q21
  administracionA: foto('administracion-a', 810, 608, [480, 810], 'Tres integrantes de administración frente al letrero de Refridi, C.A.'),
  administracionB: foto('administracion-b', 700, 608, [480, 700], 'Dos integrantes de administración frente al letrero de Refridi, C.A.'),
  // [cliente · IG CYb6yk2rnoK] · POR CONFIRMAR Q21 (de espaldas). #calidad, primer bloque
  calidad: foto('calidad', 864, 1080, [480, 864], 'Técnicos de Refridi resolviendo una tabla de presión y temperatura en la pizarra'),
  // [cliente · brochure p8, la misma foto que instalación en otro recorte] · POR CONFIRMAR Q25. #calidad, bloque de sostenibilidad
  sostenibilidad: foto('sostenibilidad', 1536, 1920, [480, 800, 1200, 1536], 'Tubería aislada y chillers en una azotea industrial'),
};

// Foto de la ficha de servicio (/servicios/[slug]/): ancho de .ficha__fig desde 1024 px, 4/5 del alto libre (80vh − 202px) sin pasar de la
// columna (36vw) ni de la caja máxima (487 px). Por debajo no se pinta: <Vidrio … desde={1024}>.
export const sizesFicha = '(min-width: 1024px) min(calc(80vh - 202px), 36vw, 487px), 100vw';
