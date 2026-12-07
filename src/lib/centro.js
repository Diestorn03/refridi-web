// Centro visual de un estado del mapa (#presencia): el punto de adentro más lejos del borde ("polo de inaccesibilidad"), para que el
// punto de cobertura caiga dentro del estado aunque sea cóncavo (Falcón con Paraguaná) o angosto. Se calcula en el build, sin azar.
// Los paths de mapa-ve.js (tools/mapa.mjs) solo usan M, l y z: un anillo por subpath. Se usa el anillo de mayor área (las islas no cuentan).

/** 'M352 118l0 6 3 3…z' → [[[x, y], …], …] (un anillo por subpath, en coordenadas absolutas) */
export function anillos(d) {
  const out = [];
  for (const sub of d.split(/(?=M)/)) {
    const n = sub.match(/-?\d+(?:\.\d+)?/g)?.map(Number) ?? [];
    if (n.length < 6) continue;
    let x = n[0], y = n[1];
    const ring = [[x, y]];
    for (let i = 2; i + 1 < n.length; i += 2) ring.push([(x += n[i]), (y += n[i + 1])]);
    out.push(ring);
  }
  return out;
}

const area = (r) => Math.abs(r.reduce((s, [x1, y1], i) => { const [x2, y2] = r[(i + 1) % r.length]; return s + x1 * y2 - x2 * y1; }, 0)) / 2;

/** ¿(x, y) dentro del anillo? (par-impar) */
export function dentro(r, x, y) {
  let c = false;
  for (let i = 0, j = r.length - 1; i < r.length; j = i++) {
    const [xi, yi] = r[i], [xj, yj] = r[j];
    if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) c = !c;
  }
  return c;
}

function distBorde(r, x, y) {
  let m = Infinity;
  for (let i = 0, j = r.length - 1; i < r.length; j = i++) {
    const [ax, ay] = r[j], [bx, by] = r[i];
    const dx = bx - ax, dy = by - ay, l2 = dx * dx + dy * dy;
    const t = l2 ? Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / l2)) : 0;
    m = Math.min(m, Math.hypot(x - (ax + t * dx), y - (ay + t * dy)));
  }
  return m;
}

/**
 * centroVisual(path, lejos?) → { x, y } dentro del anillo mayor: rejilla de 40 × 40 sobre su caja y dos refinamientos alrededor del mejor.
 * lejos = { x, y, min }: descarta los puntos a menos de min de (x, y) (el punto de la sede, para que dos estados vecinos no se encimen);
 * si ninguno cumple, se ignora.
 */
export function centroVisual(d, lejos = null) {
  if (lejos) {
    try { return buscar(d, lejos); } catch { /* ningún punto lo bastante lejos: el centro sin condición */ }
  }
  return buscar(d, null);
}

function buscar(d, lejos) {
  const r = anillos(d).sort((a, b) => area(b) - area(a))[0];
  if (!r) throw new Error('centroVisual(): path sin anillos');
  const xs = r.map((p) => p[0]), ys = r.map((p) => p[1]);
  let [x0, x1, y0, y1] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
  let best = null;
  for (let pasada = 0; pasada < 3; pasada++) {
    const sx = (x1 - x0) / 40, sy = (y1 - y0) / 40;
    for (let i = 0; i <= 40; i++) for (let j = 0; j <= 40; j++) {
      const x = x0 + i * sx, y = y0 + j * sy;
      if (!dentro(r, x, y)) continue;
      if (lejos && Math.hypot(x - lejos.x, y - lejos.y) < lejos.min) continue;
      const dist = distBorde(r, x, y);
      if (!best || dist > best.dist) best = { x, y, dist };
    }
    if (!best) break;
    [x0, x1, y0, y1] = [best.x - 2 * sx, best.x + 2 * sx, best.y - 2 * sy, best.y + 2 * sy];
  }
  if (!best) throw new Error('centroVisual(): ningún punto dentro del anillo');
  return { x: Math.round(best.x * 10) / 10, y: Math.round(best.y * 10) / 10 };
}
