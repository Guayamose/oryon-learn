/*
  Conjuntos de nivel y árbol de clusters de Hartigan para los interactivos de m12-l05.
  Modelo explícito: una densidad conocida (mezcla de gaussianas) evaluada en una malla. Para cada nivel lambda se etiquetan las
  componentes conexas (vecindad de 4) de {f >= lambda}; las componentes de un nivel están contenidas en las del nivel anterior,
  y eso da el árbol: cada componente tiene un único padre. Una rama es una cadena de componentes sin bifurcación.
*/

export interface Field {
  nx: number;
  ny: number;
  vals: Float64Array;
  x0: number;
  x1: number;
  y0: number;
  y1: number;
  /** 'x' dimensión: 1 o 2 */
  dim: 1 | 2;
}

interface Gauss1 {
  w: number;
  mu: number;
  s: number;
}
interface Gauss2 {
  w: number;
  mx: number;
  my: number;
  sx: number;
  sy: number;
}

export const MIX_1D: Gauss1[] = [
  { w: 0.3, mu: -3.0, s: 0.5 },
  { w: 0.22, mu: -0.4, s: 0.42 },
  { w: 0.22, mu: 0.9, s: 0.42 },
  { w: 0.26, mu: 3.6, s: 1.0 },
];

export const MIX_2D: Gauss2[] = [
  { w: 0.28, mx: -2.3, my: 1.0, sx: 0.45, sy: 0.45 },
  { w: 0.22, mx: 0.7, my: 0.9, sx: 0.55, sy: 0.38 },
  { w: 0.18, mx: 2.2, my: 0.4, sx: 0.5, sy: 0.45 },
  { w: 0.32, mx: -0.2, my: -1.9, sx: 0.95, sy: 0.75 },
];

export const pdf1 = (x: number) => MIX_1D.reduce((s, g) => s + (g.w / (g.s * Math.sqrt(2 * Math.PI))) * Math.exp(-0.5 * ((x - g.mu) / g.s) ** 2), 0);
export const pdf2 = (x: number, y: number) =>
  MIX_2D.reduce((s, g) => s + (g.w / (2 * Math.PI * g.sx * g.sy)) * Math.exp(-0.5 * (((x - g.mx) / g.sx) ** 2 + ((y - g.my) / g.sy) ** 2)), 0);

export function field1D(nx = 420): Field {
  const x0 = -6;
  const x1 = 7;
  const vals = new Float64Array(nx);
  for (let i = 0; i < nx; i++) vals[i] = pdf1(x0 + ((x1 - x0) * (i + 0.5)) / nx);
  return { nx, ny: 1, vals, x0, x1, y0: 0, y1: 1, dim: 1 };
}

export function field2D(nx = 64, ny = 44): Field {
  const x0 = -4.5;
  const x1 = 4.5;
  const y0 = -3.3;
  const y1 = 3.3;
  const vals = new Float64Array(nx * ny);
  for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) vals[j * nx + i] = pdf2(x0 + ((x1 - x0) * (i + 0.5)) / nx, y0 + ((y1 - y0) * (j + 0.5)) / ny);
  return { nx, ny, vals, x0, x1, y0, y1, dim: 2 };
}

export interface Branch {
  id: number;
  parent: number;
  children: number[];
  /** nivel (índice) en el que nace y último nivel en el que sigue siendo una sola componente */
  j0: number;
  j1: number;
  /** lambda en el que nace y lambda en el que muere o se divide (para las hojas, la altura de su moda) */
  lamBottom: number;
  lamTop: number;
  /** posición horizontal en el dibujo del árbol, en [0, 1] */
  x: number;
  /** abscisa de la moda (para ordenar) */
  peakX: number;
}

export interface LevelTree {
  levels: number[];
  /** para cada nivel, etiqueta de componente por celda (-1 fuera del conjunto) */
  comp: Int32Array[];
  /** para cada nivel, rama a la que pertenece cada componente */
  branchOf: number[][];
  /** para cada nivel, fracción de la masa total dentro de {f >= lambda} */
  mass: number[];
  branches: Branch[];
}

function label(F: Field, lam: number): { lab: Int32Array; n: number } {
  const { nx, ny, vals } = F;
  const lab = new Int32Array(nx * ny).fill(-1);
  let n = 0;
  const stack: number[] = [];
  for (let s = 0; s < nx * ny; s++) {
    if (lab[s] >= 0 || vals[s] < lam) continue;
    lab[s] = n;
    stack.push(s);
    while (stack.length) {
      const p = stack.pop()!;
      const i = p % nx;
      const j = (p - i) / nx;
      const nb = [i > 0 ? p - 1 : -1, i < nx - 1 ? p + 1 : -1, j > 0 ? p - nx : -1, j < ny - 1 ? p + nx : -1];
      for (const q of nb) if (q >= 0 && lab[q] < 0 && vals[q] >= lam) {
        lab[q] = n;
        stack.push(q);
      }
    }
    n++;
  }
  return { lab, n };
}

export function buildTree(F: Field, m = 120): LevelTree {
  const fmax = Math.max(...F.vals);
  const levels = Array.from({ length: m }, (_, j) => (fmax * j) / m);
  const total = F.vals.reduce((s, v) => s + v, 0);
  const comp: Int32Array[] = [];
  const counts: number[] = [];
  const mass: number[] = [];
  for (const lam of levels) {
    const { lab, n } = label(F, lam);
    comp.push(lab);
    counts.push(n);
    let s = 0;
    for (let k = 0; k < F.vals.length; k++) if (lab[k] >= 0) s += F.vals[k];
    mass.push(s / total);
  }
  // padre de cada componente del nivel j: la del nivel j - 1 que contiene a su primera celda
  const parentComp: number[][] = [[]];
  const kids: number[][][] = comp.map((_, j) => Array.from({ length: counts[j] }, () => [] as number[]));
  for (let j = 1; j < m; j++) {
    const seen = new Array<number>(counts[j]).fill(-1);
    parentComp.push(seen);
    for (let k = 0; k < comp[j].length; k++) {
      const c = comp[j][k];
      if (c >= 0 && seen[c] < 0) {
        seen[c] = comp[j - 1][k];
        kids[j - 1][seen[c]].push(c);
      }
    }
  }
  const branches: Branch[] = [];
  const branchOf: number[][] = comp.map((_, j) => new Array<number>(counts[j]).fill(-1));
  const cx = (k: number) => F.x0 + ((F.x1 - F.x0) * ((k % F.nx) + 0.5)) / F.nx;
  for (let j = 0; j < m; j++) {
    for (let c = 0; c < counts[j]; c++) {
      let b: number;
      if (j === 0) {
        b = branches.length;
        branches.push({ id: b, parent: -1, children: [], j0: 0, j1: 0, lamBottom: levels[0], lamTop: levels[0], x: 0, peakX: 0 });
      } else {
        const pc = parentComp[j][c];
        const pb = branchOf[j - 1][pc];
        if (kids[j - 1][pc].length === 1) b = pb;
        else {
          b = branches.length;
          branches.push({ id: b, parent: pb, children: [], j0: j, j1: j, lamBottom: levels[j], lamTop: levels[j], x: 0, peakX: 0 });
          branches[pb].children.push(b);
        }
      }
      branchOf[j][c] = b;
      branches[b].j1 = j;
    }
  }
  // altura de la moda y su abscisa para cada rama (máximo de f en su última componente)
  for (const br of branches) {
    const jl = br.j1;
    let best = -1;
    let bx = 0;
    const cIdx = branchOf[jl].indexOf(br.id);
    for (let k = 0; k < comp[jl].length; k++) if (comp[jl][k] === cIdx && F.vals[k] > best) {
      best = F.vals[k];
      bx = cx(k);
    }
    br.peakX = bx;
    br.lamTop = br.children.length ? levels[Math.min(m - 1, br.j1 + 1)] : best;
  }
  // posición horizontal: hojas equiespaciadas en orden de abscisa; internas, en la media de sus hijos
  const order: number[] = [];
  const peakMean = (id: number): number => (branches[id].children.length ? branches[id].children.reduce((s, c) => s + peakMean(c), 0) / branches[id].children.length : branches[id].peakX);
  const visit = (id: number) => {
    const ch = [...branches[id].children].sort((a, b) => peakMean(a) - peakMean(b));
    branches[id].children = ch;
    if (!ch.length) order.push(id);
    ch.forEach(visit);
  };
  visit(0);
  order.forEach((id, i) => (branches[id].x = (i + 0.5) / order.length));
  const place = (id: number): number => {
    const ch = branches[id].children;
    if (ch.length) branches[id].x = ch.map(place).reduce((s, v) => s + v, 0) / ch.length;
    return branches[id].x;
  };
  place(0);
  return { levels, comp, branchOf, mass, branches };
}
