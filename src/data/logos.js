// Logos del brochure de septiembre de 2026 (insumos/logos.py → public/img/logos/<id>.webp, recortados y a 280×140 como máximo).
// [cliente · brochure p11 "Nuestros clientes", p10 "Insumos de primer nivel" y p7 "Calidad que se puede certificar"]. Las marcas son de
// sus dueños. POR CONFIRMAR Q13: el brochure las muestra; falta que ese permiso valga también para la web. w/h: los del archivo (CLS 0).
// Orden: el del brochure, por filas. Ronda 1 (2026-12-07): fuera Multi Alimentos Cojedes y Quinta Gran Gala Royal, tachados por el
// cliente. Ronda 2 (2026-12-17): suman, al final, los 3 logos que mandó por WhatsApp.
const l = (id, name, w, h) => ({ id, name, src: `img/logos/${id}.webp`, w, h });

export const clientes = [
  l('empresas-polar', 'Empresas Polar', 265, 140),
  l('polar', 'Polar', 152, 140),
  l('bcv', 'Banco Central de Venezuela', 140, 140),
  l('lactuario-maracay', 'Lactuario de Maracay', 121, 140),
  l('euromercado', 'Euromercado', 259, 114),
  l('automercados-san-diego', 'Automercados San Diego', 193, 140),
  l('deliplaza', 'Deliplaza', 181, 140),
  l('plumrose', 'Plumrose', 163, 140),
  l('frio-carnes', 'Frío Carnes', 280, 131),
  l('la-montserratina', 'La Montserratina', 230, 119),
  l('merca-nova', 'Merca Nova', 204, 140),
  l('luxor', 'Supermercados Luxor', 223, 140),
  l('euroma', 'Euroma Supermercados', 280, 106),
  l('dudu-market', 'Dudu Market', 137, 140),
  l('punto-de-oro', 'Carnicería Punto de Oro', 140, 140),
  l('carnes', '¡Carnes!', 280, 92),
  l('cumbre-fresca', 'Cumbre Fresca', 176, 140),
  l('el-suino', 'El Suino', 266, 90), // ronda 1: sin la curva gris, que el recorte del brochure cortaba en el borde. Si insumos/logos.py lo regenera, vuelve cortada
  l('catania', 'Catania Automercado', 280, 64),
  l('del-monte', 'Del Monte', 188, 140),
  l('difresca', 'Alimentos Difresca', 221, 140),
  l('italguarico', 'Salumificio Italguarico', 155, 140),
  l('heloim', 'Heloim', 140, 140),
  l('don-aniello', 'Don Aniello', 280, 140),
  l('gran-combo', 'Pollos Gran Combo', 140, 140),
  l('galletas-puig', 'Galletas Puig', 144, 140),
  l('grupo-3pl', 'Grupo 3PL', 280, 107),
  l('cala', 'Cala', 280, 75),
  l('vida-pets', 'Vida Pets', 280, 66),
  l('delicias-mardo', 'Delicias Mardo', 205, 140),
  l('mocasa', 'Molinos Carabobo', 280, 117),
  l('bellagio', 'Bellagio Casino', 266, 140),
  l('grupo-dh', 'Grupo DH', 280, 78),
  l('pollos-la-caridad', 'Pollos La Caridad', 161, 140),
  l('hotel-pipo', 'Hotel Pipo', 260, 140),
  l('industrias-diana', 'Industrias Diana', 140, 140),
];

export const marcas = [
  l('hartland', 'Hartland Controls', 280, 38),
  l('kielmann', 'Kielmann', 280, 104),
  l('value', 'Value', 280, 63),
  l('wipcool', 'Wipcool', 280, 115),
  l('harris', 'Harris', 241, 140),
  l('gmcc', 'GMCC', 280, 69),
  l('degar', 'Degar Parts', 280, 74),
  l('rgc', 'RGC', 226, 140),
  l('appli-parts', 'Appli Parts', 100, 137),
  l('carel', 'Carel', 279, 140),
  l('xecom', 'Xecom', 280, 65),
  l('danfoss', 'Danfoss', 280, 110),
  l('superlon', 'Superlon', 280, 32),
  l('copeland', 'Copeland', 280, 51),
  l('general-electric', 'General Electric', 280, 121),
  l('maneurop', 'Maneurop', 232, 52),
  l('hongsen', 'Hongsen', 280, 73),
  l('tecumseh', 'Tecumseh', 280, 71),
  l('cubigel', 'Cubigel', 280, 94),
  l('mars', 'Mars', 280, 136),
  l('congrif', 'Congrif', 280, 85),
  l('full-gauge', 'Full Gauge', 224, 140),
  l('embraco', 'Embraco', 280, 59),
  l('secop', 'Secop', 280, 102),
  l('derrecom', 'Derrecom', 280, 37),
  l('ranco', 'Ranco', 280, 36),
];

export const sellos = {
  fondoin: l('fondoin', 'FONDOIN', 111, 139),
  arir: l('arir', 'Academia ARIR', 280, 131),
};
