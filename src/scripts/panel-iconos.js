// Iconos del panel (/panel/): rejilla 24×24, trazo fino y currentColor, como ui/Icon.astro. Los usan la página (barra lateral, en el build)
// y src/scripts/panel.js (el editor). Solo dibujo propio y estático: nunca datos del cliente.
export const ICONOS = {
  inicio: '<path d="M3.5 11 12 4l8.5 7"/><path d="M6 9.5V20h12V9.5"/><path d="M10 20v-5.5h4V20"/>',
  textos: '<path d="M4 6h16M4 10.5h16M4 15h10M4 19.5h13"/>',
  servicios: '<path d="M12 3v18M4.2 7.5l15.6 9M4.2 16.5l15.6-9M9.5 4.5 12 7l2.5-2.5M9.5 19.5 12 17l2.5 2.5M4.4 10.9l3.4.9-.9-3.4M19.6 13.1l-3.4-.9.9 3.4M4.4 13.1l3.4-.9-.9 3.4M19.6 10.9l-3.4.9.9-3.4"/>',
  academia: '<path d="M2.5 9 12 4.5 21.5 9 12 13.5Z"/><path d="M6.5 11.2v4.9c1.5 1.6 3.4 2.4 5.5 2.4s4-.8 5.5-2.4v-4.9M21.5 9v6"/>',
  repuestos: '<path d="M12 3 20 7v10l-8 4-8-4V7Z"/><path d="M4 7l8 4 8-4M12 11v10M8 5l8 4v3"/>',
  fotos: '<rect x="3" y="4.5" width="18" height="15" rx="1.5"/><circle cx="8.5" cy="9.5" r="1.8"/><path d="m3.5 17.5 5.5-5.5 4 4 2.5-2.5 5 5"/>',
  galeria: '<rect x="3" y="3" width="18" height="18" rx="5"/><circle cx="12" cy="12" r="4"/><circle cx="17.5" cy="6.5" r=".6" fill="currentColor"/>',
  presencia: '<path d="M12 22s7-6.2 7-12a7 7 0 0 0-14 0c0 5.8 7 12 7 12Z"/><circle cx="12" cy="10" r="2.5"/>',
  cotizador: '<rect x="5" y="3" width="14" height="18" rx="1.5"/><path d="M8 7h8M8 11.5h2M12 11.5h2M8 15.5h2M12 15.5h2M16 11.5v4"/>',
  despiece: '<path d="M12 3 21 8l-9 5-9-5Z"/><path d="m3 12.5 9 5 9-5M3 16.5l9 5 9-5"/>',
  historial: '<path d="M3.5 12a8.5 8.5 0 1 0 2.5-6"/><path d="M3.5 4v4h4M12 7.5V12l3 2"/>',
  ayuda: '<circle cx="12" cy="12" r="9"/><path d="M9.6 9.4a2.5 2.5 0 1 1 3.4 2.3c-.6.3-1 .8-1 1.5v.6M12 16.8v.2"/>',
  externo: '<path d="M7 17 17 7M8 7h9v9"/>',
  salir: '<path d="M14 4h4.5A1.5 1.5 0 0 1 20 5.5v13a1.5 1.5 0 0 1-1.5 1.5H14M10 8l-4 4 4 4M6 12h10"/>',
  menu: '<path d="M3 7h18M3 12h18M3 17h18"/>',
  cerrar: '<path d="M6 6l12 12M18 6 6 18"/>',
  check: '<path d="m5 12.5 4.5 4.5L19 7"/>',
  subir: '<path d="M12 19V5M6 11l6-6 6 6"/>',
  bajar: '<path d="M12 5v14M6 13l6 6 6-6"/>',
  desplegar: '<path d="m6 9 6 6 6-6"/>',
  quitar: '<path d="M4.5 7h15M9.5 7V4.5h5V7M6.5 7l1 13h9l1-13M10 11v5.5M14 11v5.5"/>',
  mas: '<path d="M12 5v14M5 12h14"/>',
  flecha: '<path d="M4 12h16M14 6l6 6-6 6"/>',
  cargar: '<path d="M12 16V4M7 9l5-5 5 5M4 15v4.5h16V15"/>',
  aviso: '<path d="M12 3.5 22 20H2Z"/><path d="M12 10v4.5M12 17.2v.3"/>',
  deshacer: '<path d="M9 14 4 9l5-5"/><path d="M4 9h10.5a5.5 5.5 0 0 1 0 11H11"/>',
  reloj: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
};

/** <svg> en texto (decorativo): icono('fotos', 20) */
export const icono = (nombre, size = 20) =>
  `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">${ICONOS[nombre] ?? ''}</svg>`;
