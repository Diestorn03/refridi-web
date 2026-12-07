// Escarcha de triángulos (manual p17, la de los cristales de #nosotros): celdas partidas por la diagonal, densas en la esquina superior
// derecha y ralas hacia dentro, en los tonos del manual. Semilla fija: el mismo dibujo en cada build. La usan el cotizador y el panel.
// escarcha(semilla, columnas, filas, celda) → { tris: [{ p: puntos del <polygon>, t: tono, o: opacidad }], vb: viewBox }
const TONOS = ['#00a7c9', '#7dddf3', '#40a5c7', '#0072a3', '#124e92', '#b8eaf5'];
export function escarcha(semilla, cols, filas, C = 24) {
  const azar = () => ((semilla = (semilla * 16807) % 2147483647) / 2147483647);
  const tris = [];
  for (let f = 0; f < filas; f++) for (let c = 0; c < cols; c++) {
    const d = Math.hypot((cols - 1 - c) / cols, f / filas) / Math.SQRT2 * 1.5; // 0 en la esquina, ~1 en la diagonal opuesta
    const [x0, y0, x1, y1] = [c * C, f * C, c * C + C, f * C + C];
    const mitades = (c + f) % 2
      ? [`${x0},${y0} ${x1},${y0} ${x0},${y1}`, `${x1},${y0} ${x1},${y1} ${x0},${y1}`]
      : [`${x0},${y0} ${x1},${y0} ${x1},${y1}`, `${x0},${y0} ${x1},${y1} ${x0},${y1}`];
    for (const p of mitades) if (azar() > d) tris.push({ p, t: TONOS[Math.floor(azar() * TONOS.length)], o: (Math.max(0.15, 1 - d) * (0.45 + azar() * 0.55)).toFixed(2) });
  }
  return { tris, vb: `0 0 ${cols * C} ${filas * C}` };
}
