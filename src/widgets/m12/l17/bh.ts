/*
  Cuadrárbol de Barnes-Hut para la fuerza repulsiva de t-SNE (núcleo de Cauchy, ν = 1) sobre puntos 2D.
  Para el punto i, sustituye cada celda lo bastante lejana (lado / distancia al centro de masa < θ) por su centro de
  masa con peso N_celda:
    F_i ≈ Σ_celdas N u² (y_i − com),   Z_i ≈ Σ_celdas N u,   con u = 1 / (1 + ‖y_i − com‖²).
  Es la aproximación de van der Maaten (2014) al término repulsivo del gradiente (sin la normalización global).
*/

export interface Cell {
  cx: number;
  cy: number;
  half: number;
  n: number;
  mx: number;
  my: number;
  kids: (Cell | null)[] | null;
  /** índice del punto si la celda es una hoja con un solo punto */
  idx: number;
}

export function buildTree(Y: ArrayLike<number>[]): Cell {
  let x0 = Infinity;
  let x1 = -Infinity;
  let y0 = Infinity;
  let y1 = -Infinity;
  for (const p of Y) {
    x0 = Math.min(x0, p[0]);
    x1 = Math.max(x1, p[0]);
    y0 = Math.min(y0, p[1]);
    y1 = Math.max(y1, p[1]);
  }
  const half = Math.max(x1 - x0, y1 - y0) / 2 + 1e-9;
  const root: Cell = { cx: (x0 + x1) / 2, cy: (y0 + y1) / 2, half, n: 0, mx: 0, my: 0, kids: null, idx: -1 };
  const insert = (c: Cell, i: number, depth: number) => {
    const p = Y[i];
    // actualizar el centro de masa
    c.mx = (c.mx * c.n + p[0]) / (c.n + 1);
    c.my = (c.my * c.n + p[1]) / (c.n + 1);
    c.n += 1;
    if (c.n === 1) {
      c.idx = i;
      return;
    }
    if (!c.kids) {
      c.kids = [null, null, null, null];
      const j = c.idx;
      c.idx = -1;
      if (depth < 40) place(c, j, depth);
    }
    if (depth < 40) place(c, i, depth);
  };
  const place = (c: Cell, i: number, depth: number) => {
    const p = Y[i];
    const q = (p[0] >= c.cx ? 1 : 0) + (p[1] >= c.cy ? 2 : 0);
    let k = c.kids![q];
    if (!k) {
      const h = c.half / 2;
      k = { cx: c.cx + (q & 1 ? h : -h), cy: c.cy + (q & 2 ? h : -h), half: h, n: 0, mx: 0, my: 0, kids: null, idx: -1 };
      c.kids![q] = k;
    }
    insert(k, i, depth + 1);
  };
  for (let i = 0; i < Y.length; i++) insert(root, i, 0);
  return root;
}

export interface Query {
  /** fuerza repulsiva (numerador) aproximada */
  fx: number;
  fy: number;
  /** suma aproximada de similitudes con los demás puntos */
  Z: number;
  /** número de interacciones (celdas o puntos sumados) */
  count: number;
  cells: Cell[];
}

export function query(root: Cell, Y: ArrayLike<number>[], i: number, theta: number, keep = false): Query {
  const out: Query = { fx: 0, fy: 0, Z: 0, count: 0, cells: [] };
  const yi = Y[i];
  const visit = (c: Cell) => {
    if (c.n === 0) return;
    if (c.kids === null && c.idx === i) return;
    const dx = yi[0] - c.mx;
    const dy = yi[1] - c.my;
    const d2 = dx * dx + dy * dy;
    const leaf = c.kids === null;
    if (leaf || (2 * c.half) * (2 * c.half) < theta * theta * d2) {
      const u = 1 / (1 + d2);
      out.fx += c.n * u * u * dx;
      out.fy += c.n * u * u * dy;
      out.Z += c.n * u;
      out.count += 1;
      if (keep) out.cells.push(c);
      return;
    }
    for (const k of c.kids!) if (k) visit(k);
  };
  visit(root);
  return out;
}

/** Valor exacto (suma sobre los n − 1 puntos). */
export function exact(Y: ArrayLike<number>[], i: number): { fx: number; fy: number; Z: number } {
  let fx = 0;
  let fy = 0;
  let Z = 0;
  for (let j = 0; j < Y.length; j++) {
    if (j === i) continue;
    const dx = Y[i][0] - Y[j][0];
    const dy = Y[i][1] - Y[j][1];
    const u = 1 / (1 + dx * dx + dy * dy);
    fx += u * u * dx;
    fy += u * u * dy;
    Z += u;
  }
  return { fx, fy, Z };
}
