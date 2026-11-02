/*
  Utilidades de m09-l16 (diferenciación automática III). Todo lo que dibujan los interactivos sale de estos
  modelos explícitos, calculados en vivo: ninguna cifra está escrita a mano.
  - Números hiperduales (ε₁² = ε₂² = 0): f(x + ε₁u + ε₂w) da ∇f·u en ε₁ y uᵀHw en ε₁ε₂ (HVP exacto).
  - La capa de punto fijo z = tanh(Wz + θx + b): iterados, derivada desenrollada y gradiente implícito.
  - Tres EDOs con RK4: adjunto discreto (VJP de cada paso), adjunto continuo con z reconstruida hacia atrás
    y adjunto continuo con la trayectoria guardada.
  - Coloreado de columnas de un patrón de dispersión.
  - El esquema binomial de checkpointing (programación dinámica de Griewank) como lista de acciones.
*/
import { rng } from '@/widgets/kit';

/* ------------------------------------------------------------------ */
/* Hiperduales                                                          */
/* ------------------------------------------------------------------ */

export interface HD {
  a: number; // valor
  b: number; // coeficiente de ε₁
  c: number; // coeficiente de ε₂
  d: number; // coeficiente de ε₁ε₂
}
export const hd = (a: number, b = 0, c = 0, d = 0): HD => ({ a, b, c, d });
export const hadd = (x: HD, y: HD): HD => ({ a: x.a + y.a, b: x.b + y.b, c: x.c + y.c, d: x.d + y.d });
export const hsub = (x: HD, y: HD): HD => ({ a: x.a - y.a, b: x.b - y.b, c: x.c - y.c, d: x.d - y.d });
export const hmul = (x: HD, y: HD): HD => ({ a: x.a * y.a, b: x.b * y.a + x.a * y.b, c: x.c * y.a + x.a * y.c, d: x.d * y.a + x.b * y.c + x.c * y.b + x.a * y.d });
export const hscale = (x: HD, s: number): HD => ({ a: x.a * s, b: x.b * s, c: x.c * s, d: x.d * s });
export const hconst = (s: number): HD => hd(s);
/** extensión de φ con φ', φ'': φ(a + ...) = φ(a) + φ'(a)(bε₁ + cε₂) + (φ'(a)d + φ''(a)bc)ε₁ε₂ */
const hlift = (f: (t: number) => number, f1: (t: number) => number, f2: (t: number) => number) => (x: HD): HD => {
  const p1 = f1(x.a);
  return { a: f(x.a), b: p1 * x.b, c: p1 * x.c, d: p1 * x.d + f2(x.a) * x.b * x.c };
};
export const hexp = hlift(Math.exp, Math.exp, Math.exp);
export const hsin = hlift(Math.sin, Math.cos, (t) => -Math.sin(t));
export const hcos = hlift(Math.cos, (t) => -Math.sin(t), (t) => -Math.cos(t));

export type SurfKey = 'valle' | 'elipse' | 'silla' | 'ondas';
export interface Surface {
  label: string;
  tex: string;
  f: (x: HD, y: HD) => HD;
  x: [number, number];
  y: [number, number];
  p0: [number, number];
  levels: number[];
}
const sq = (u: HD) => hmul(u, u);
export const SURFACES: Record<SurfKey, Surface> = {
  valle: {
    label: 'Valle curvado',
    tex: String.raw`f(x, y) = (1 - x)^2 + 4\,(y - x^2)^2`,
    f: (x, y) => hadd(sq(hsub(hconst(1), x)), hscale(sq(hsub(y, sq(x))), 4)),
    x: [-1.6, 1.6],
    y: [-0.9, 2.1],
    p0: [-0.6, 0.9],
    levels: [0.05, 0.2, 0.5, 1, 2, 3.5, 5.5, 8, 12, 17, 24],
  },
  elipse: {
    label: 'Cuadrática girada',
    tex: String.raw`f = \tfrac12\,\vb{x}\T\mat{A}\vb{x},\ \ \lambda(\mat{A}) = 4,\ 0.5`,
    // A = R diag(4, 0.5) Rᵀ con giro de 30°
    f: (x, y) => {
      const c = Math.cos(Math.PI / 6), s = Math.sin(Math.PI / 6);
      const u = hadd(hscale(x, c), hscale(y, s));
      const w = hsub(hscale(y, c), hscale(x, s));
      return hadd(hscale(sq(u), 2), hscale(sq(w), 0.25));
    },
    x: [-1.6, 1.6],
    y: [-1.5, 1.5],
    p0: [-0.9, 0.7],
    levels: [0.05, 0.15, 0.35, 0.6, 1, 1.5, 2.2, 3, 4],
  },
  silla: {
    label: 'Silla',
    tex: String.raw`f(x, y) = x^2 - y^2 + 0.5\,xy`,
    f: (x, y) => hadd(hsub(sq(x), sq(y)), hscale(hmul(x, y), 0.5)),
    x: [-1.6, 1.6],
    y: [-1.5, 1.5],
    p0: [0.7, 0.5],
    levels: [-2, -1.4, -0.9, -0.5, -0.2, 0, 0.2, 0.5, 0.9, 1.4, 2],
  },
  ondas: {
    label: 'Ondulada',
    tex: String.raw`f(x, y) = \sin(2x)\cos(y) + 0.3\,(x^2 + y^2)`,
    f: (x, y) => hadd(hmul(hsin(hscale(x, 2)), hcos(y)), hscale(hadd(sq(x), sq(y)), 0.3)),
    x: [-1.6, 1.6],
    y: [-1.5, 1.5],
    p0: [0.25, 0.3],
    levels: [-0.8, -0.6, -0.4, -0.2, 0, 0.2, 0.4, 0.6, 0.8, 1, 1.3],
  },
};

export const fval = (k: SurfKey, p: [number, number]) => SURFACES[k].f(hd(p[0]), hd(p[1])).a;
/** gradiente y H v con dos evaluaciones hiperduales (semillas e₁, e₂ en ε₁ y v en ε₂) */
export function gradHv(k: SurfKey, p: [number, number], v: [number, number]) {
  const f = SURFACES[k].f;
  const r1 = f(hd(p[0], 1, v[0]), hd(p[1], 0, v[1]));
  const r2 = f(hd(p[0], 0, v[0]), hd(p[1], 1, v[1]));
  return { f: r1.a, g: [r1.b, r2.b] as [number, number], Hv: [r1.d, r2.d] as [number, number] };
}
/** hessiano 2×2 (tres evaluaciones; solo para comparar con la iteración de potencia) */
export function hessian(k: SurfKey, p: [number, number]): [[number, number], [number, number]] {
  const a = gradHv(k, p, [1, 0]).Hv;
  const b = gradHv(k, p, [0, 1]).Hv;
  return [
    [a[0], b[0]],
    [a[1], b[1]],
  ];
}
/** autovalores y autovectores de una 2×2 simétrica */
export function eigSym2(H: [[number, number], [number, number]]) {
  const [[a, b], [, d]] = H;
  const m = (a + d) / 2;
  const r = Math.hypot((a - d) / 2, b);
  const l1 = m + r, l2 = m - r;
  const ang = 0.5 * Math.atan2(2 * b, a - d);
  const v1: [number, number] = [Math.cos(ang), Math.sin(ang)];
  const v2: [number, number] = [-Math.sin(ang), Math.cos(ang)];
  return { l1, l2, v1, v2 };
}

/* ------------------------------------------------------------------ */
/* Capa de punto fijo z = tanh(Wz + θx + b)                             */
/* ------------------------------------------------------------------ */

export const FP_N = 8;
export interface FPModel {
  W: number[][];
  x: number[];
  b: number[];
  y: number[];
  theta: number;
}
const matvec = (A: number[][], v: number[]) => A.map((row) => row.reduce((s, a, j) => s + a * v[j], 0));
const dotv = (a: number[], b: number[]) => a.reduce((s, ai, i) => s + ai * b[i], 0);
const normv = (a: number[]) => Math.sqrt(dotv(a, a));

/** W simétrica con norma espectral exactamente ρ (para W simétrica, norma = radio espectral) */
export function makeFP(rho: number, seed = 11): FPModel {
  const r = rng(seed);
  const n = FP_N;
  const gauss = () => r.normal();
  const G = Array.from({ length: n }, () => Array.from({ length: n }, gauss));
  const S = G.map((row, i) => row.map((g, j) => g + G[j][i]));
  // norma espectral de S por potencia sobre S² (evita la oscilación de ±λ)
  let v = Array.from({ length: n }, (_, i) => 1 + 0.1 * i);
  for (let it = 0; it < 500; it++) {
    const w = matvec(S, matvec(S, v));
    const nw = normv(w);
    v = w.map((t) => t / nw);
  }
  const lam = Math.sqrt(normv(matvec(S, matvec(S, v))));
  const W = S.map((row) => row.map((s) => (rho * s) / lam));
  return {
    W,
    x: Array.from({ length: n }, () => 0.5 * gauss()),
    b: Array.from({ length: n }, () => 0.1 * gauss()),
    y: Array.from({ length: n }, () => 0.5 * gauss()),
    theta: 0.7,
  };
}
const pre = (M: FPModel, z: number[]) => matvec(M.W, z).map((s, i) => s + M.theta * M.x[i] + M.b[i]);

/** iterados z_k y derivadas desenrolladas dz_k/dθ para k = 0..K */
export function unroll(M: FPModel, K: number) {
  const n = FP_N;
  let z = new Array(n).fill(0), dz = new Array(n).fill(0);
  const zs = [z], grads = [0];
  for (let k = 1; k <= K; k++) {
    const p = pre(M, z);
    const D = p.map((t) => 1 - Math.tanh(t) ** 2);
    const Wdz = matvec(M.W, dz);
    dz = D.map((d, i) => d * (Wdz[i] + M.x[i]));
    z = p.map(Math.tanh);
    zs.push(z);
    grads.push(dotv(z.map((zi, i) => zi - M.y[i]), dz));
  }
  return { zs, grads };
}
export function fixedPoint(M: FPModel) {
  let z = new Array(FP_N).fill(0);
  for (let k = 0; k < 20000; k++) {
    const zn = pre(M, z).map(Math.tanh);
    const d = normv(zn.map((t, i) => t - z[i]));
    z = zn;
    if (d < 1e-16) break;
  }
  return z;
}
function solve(A: number[][], rhs: number[]) {
  const n = rhs.length;
  const M = A.map((row, i) => [...row, rhs[i]]);
  for (let c = 0; c < n; c++) {
    let p = c;
    for (let r = c + 1; r < n; r++) if (Math.abs(M[r][c]) > Math.abs(M[p][c])) p = r;
    [M[c], M[p]] = [M[p], M[c]];
    for (let r = c + 1; r < n; r++) {
      const f = M[r][c] / M[c][c];
      for (let k = c; k <= n; k++) M[r][k] -= f * M[c][k];
    }
  }
  const x = new Array(n).fill(0);
  for (let r = n - 1; r >= 0; r--) {
    let s = M[r][n];
    for (let k = r + 1; k < n; k++) s -= M[r][k] * x[k];
    x[r] = s / M[r][r];
  }
  return x;
}
/** gradiente implícito evaluado en z: (I − J_zᵀ) u = z − y resuelto exacto (m = ∞) o con m iteraciones de punto fijo */
export function implicitGrad(M: FPModel, z: number[], m = Infinity) {
  const n = FP_N;
  const D = pre(M, z).map((t) => 1 - Math.tanh(t) ** 2);
  const gL = z.map((zi, i) => zi - M.y[i]);
  let u: number[];
  if (!Number.isFinite(m)) {
    const A = Array.from({ length: n }, (_, i) => Array.from({ length: n }, (_, j) => (i === j ? 1 : 0) - D[j] * M.W[j][i]));
    u = solve(A, gL);
  } else {
    u = new Array(n).fill(0);
    for (let it = 0; it < m; it++) {
      const Du = u.map((ui, j) => D[j] * ui);
      // J_zᵀ u = Wᵀ (D ∘ u), W simétrica
      const WtDu = M.W.map((_, i) => M.W.reduce((s, row, j) => s + row[i] * Du[j], 0));
      u = WtDu.map((t, i) => t + gL[i]);
    }
  }
  return dotv(u, D.map((d, i) => d * M.x[i]));
}

/* ------------------------------------------------------------------ */
/* EDOs: RK4, adjunto discreto y adjunto continuo                       */
/* ------------------------------------------------------------------ */

export type OdeKey = 'rigido' | 'lv' | 'lorenz';
type V = number[];
export interface Ode {
  label: string;
  tex: string;
  dim: number;
  theta: number;
  thetaTex: string;
  z0: V;
  target: V;
  f: (z: V, th: number) => V;
  fz: (z: V, th: number) => number[][];
  fth: (z: V, th: number) => V;
  Ndefault: number;
  Nrange: [number, number];
  T: number;
  names: string[];
}
const KAPPA = 10;
export const ODES: Record<OdeKey, Ode> = {
  rigido: {
    label: 'Rígido (disipativo)',
    tex: String.raw`z_1' = -\theta z_1 + z_2,\ \ z_2' = 10\,(z_1^2 - z_2)`,
    dim: 2,
    theta: 2,
    thetaTex: String.raw`\theta = 2`,
    z0: [1, 0],
    target: [0, 0],
    f: (z, th) => [-th * z[0] + z[1], KAPPA * (z[0] * z[0] - z[1])],
    fz: (z, th) => [
      [-th, 1],
      [2 * KAPPA * z[0], -KAPPA],
    ],
    fth: (z) => [-z[0], 0],
    Ndefault: 50,
    Nrange: [20, 200],
    T: 2,
    names: ['z_1', 'z_2'],
  },
  lv: {
    label: 'Oscilante (Lotka-Volterra)',
    tex: String.raw`x' = \theta x - 0.4xy,\ \ y' = 0.1xy - 0.4y`,
    dim: 2,
    theta: 1.1,
    thetaTex: String.raw`\theta = \alpha = 1.1`,
    z0: [10, 5],
    target: [5, 5],
    f: (z, th) => [th * z[0] - 0.4 * z[0] * z[1], 0.1 * z[0] * z[1] - 0.4 * z[1]],
    fz: (z, th) => [
      [th - 0.4 * z[1], -0.4 * z[0]],
      [0.1 * z[1], 0.1 * z[0] - 0.4],
    ],
    fth: (z) => [z[0], 0],
    Ndefault: 300,
    Nrange: [60, 1000],
    T: 15,
    names: ['x', 'y'],
  },
  lorenz: {
    label: 'Caótico (Lorenz)',
    tex: String.raw`x' = 10(y - x),\ y' = x(\theta - z) - y,\ z' = xy - \tfrac83 z`,
    dim: 3,
    theta: 28,
    thetaTex: String.raw`\theta = \rho = 28`,
    z0: [1, 1, 20],
    target: [0, 0, 0],
    f: (z, th) => [10 * (z[1] - z[0]), z[0] * (th - z[2]) - z[1], z[0] * z[1] - (8 / 3) * z[2]],
    fz: (z, th) => [
      [-10, 10, 0],
      [th - z[2], -1, -z[0]],
      [z[1], z[0], -8 / 3],
    ],
    fth: (z) => [0, z[0], 0],
    Ndefault: 150,
    Nrange: [50, 400],
    T: 1.5,
    names: ['x', 'y', 'z'],
  },
};

const axpy = (a: number, x: V, y: V) => y.map((yi, i) => yi + a * x[i]);
const mtv = (A: number[][], v: V) => A[0].map((_, j) => A.reduce((s, row, i) => s + row[j] * v[i], 0)); // Aᵀ v

function rk4(f: (z: V) => V, z: V, h: number) {
  const k1 = f(z), k2 = f(axpy(h / 2, k1, z)), k3 = f(axpy(h / 2, k2, z)), k4 = f(axpy(h, k3, z));
  return z.map((zi, i) => zi + (h / 6) * (k1[i] + 2 * k2[i] + 2 * k3[i] + k4[i]));
}
export function forward(o: Ode, th: number, T: number, N: number) {
  const h = T / N;
  const zs = [o.z0.slice()];
  for (let n = 0; n < N; n++) zs.push(rk4((z) => o.f(z, th), zs[n], h));
  return zs;
}
const lossGrad = (o: Ode, z: V) => z.map((zi, i) => zi - o.target[i]);
export const loss = (o: Ode, z: V) => 0.5 * z.reduce((s, zi, i) => s + (zi - o.target[i]) ** 2, 0);

/** adjunto discreto del programa RK4: a_n = ∂L/∂z_n para n = N..0 y dL/dθ exacto del programa */
export function discreteAdjoint(o: Ode, th: number, T: number, N: number) {
  const h = T / N;
  const zs = forward(o, th, T, N);
  const as: V[] = new Array(N + 1);
  let a = lossGrad(o, zs[N]);
  as[N] = a;
  let g = 0;
  for (let n = N - 1; n >= 0; n--) {
    const z = zs[n];
    const k1 = o.f(z, th), y2 = axpy(h / 2, k1, z), k2 = o.f(y2, th), y3 = axpy(h / 2, k2, z), k3 = o.f(y3, th), y4 = axpy(h, k3, z);
    let kb4 = a.map((t) => (h / 6) * t), kb3 = a.map((t) => (h / 3) * t), kb2 = a.map((t) => (h / 3) * t), kb1 = a.map((t) => (h / 6) * t);
    let nz = a.slice();
    let r = mtv(o.fz(y4, th), kb4);
    nz = nz.map((t, i) => t + r[i]);
    kb3 = kb3.map((t, i) => t + h * r[i]);
    g += dotv(o.fth(y4, th), kb4);
    r = mtv(o.fz(y3, th), kb3);
    nz = nz.map((t, i) => t + r[i]);
    kb2 = kb2.map((t, i) => t + (h / 2) * r[i]);
    g += dotv(o.fth(y3, th), kb3);
    r = mtv(o.fz(y2, th), kb2);
    nz = nz.map((t, i) => t + r[i]);
    kb1 = kb1.map((t, i) => t + (h / 2) * r[i]);
    g += dotv(o.fth(y2, th), kb2);
    r = mtv(o.fz(z, th), kb1);
    nz = nz.map((t, i) => t + r[i]);
    g += dotv(o.fth(z, th), kb1);
    a = nz;
    as[n] = a;
  }
  return { zs, as, g };
}
/** adjunto continuo integrado hacia atrás con RK4: reconstruyendo z (stored = false) o con z guardada a paso h/2 */
export function continuousAdjoint(o: Ode, th: number, T: number, N: number, stored: boolean) {
  const h = T / N;
  const d = o.dim;
  const zT = forward(o, th, T, N)[N];
  const zFine = stored ? forward(o, th, T, 2 * N) : null;
  const F = (s: V, zz?: V): V => {
    const z = zz ?? s.slice(0, d);
    const a = s.slice(d, 2 * d);
    const fz = o.fz(z, th);
    return [...o.f(z, th), ...mtv(fz, a).map((t) => -t), -dotv(o.fth(z, th), a)];
  };
  let s = [...zT, ...lossGrad(o, zT), 0];
  const zr: V[] = new Array(N + 1), as: V[] = new Array(N + 1);
  zr[N] = zT.slice();
  as[N] = s.slice(d, 2 * d);
  for (let n = N; n > 0; n--) {
    let k1: V, k2: V, k3: V, k4: V;
    if (zFine) {
      const zi = zFine[2 * n], zm = zFine[2 * n - 1], zp = zFine[2 * n - 2];
      k1 = F(s, zi);
      k2 = F(axpy(-h / 2, k1, s), zm);
      k3 = F(axpy(-h / 2, k2, s), zm);
      k4 = F(axpy(-h, k3, s), zp);
    } else {
      k1 = F(s);
      k2 = F(axpy(-h / 2, k1, s));
      k3 = F(axpy(-h / 2, k2, s));
      k4 = F(axpy(-h, k3, s));
    }
    s = s.map((si, i) => si - (h / 6) * (k1[i] + 2 * k2[i] + 2 * k3[i] + k4[i]));
    zr[n - 1] = zFine ? zFine[2 * (n - 1)] : s.slice(0, d);
    as[n - 1] = s.slice(d, 2 * d);
  }
  return { zr, as, g: s[2 * d] };
}
/** diferencia central del programa (para comprobar el adjunto discreto) */
export function fdProgram(o: Ode, th: number, T: number, N: number) {
  const e = 1e-6 * Math.max(1, Math.abs(th));
  const Lp = loss(o, forward(o, th + e, T, N)[N]);
  const Lm = loss(o, forward(o, th - e, T, N)[N]);
  return (Lp - Lm) / (2 * e);
}

/* ------------------------------------------------------------------ */
/* Coloreado de jacobianos                                              */
/* ------------------------------------------------------------------ */

export type PatKey = 'tri' | 'penta' | 'flecha' | 'aleatorio';
export const PAT_N = 12;
export function pattern(k: PatKey): boolean[][] {
  const n = PAT_N;
  const P = Array.from({ length: n }, () => new Array(n).fill(false));
  if (k === 'tri' || k === 'penta') {
    const w = k === 'tri' ? 1 : 2;
    for (let i = 0; i < n; i++) for (let j = Math.max(0, i - w); j <= Math.min(n - 1, i + w); j++) P[i][j] = true;
  } else if (k === 'flecha') {
    for (let i = 0; i < n; i++) {
      P[i][i] = true;
      P[i][n - 1] = true;
      P[n - 1][i] = true;
    }
  } else {
    const r = rng(5);
    for (let i = 0; i < n; i++) {
      P[i][i] = true;
      for (let t = 0; t < 2; t++) P[i][r.int(0, n - 1)] = true;
    }
  }
  return P;
}
/** filas en conflicto: una fila (no excluida) con dos no nulos en columnas del mismo color */
export function conflicts(P: boolean[][], color: number[], skipRow: number | null) {
  const rows: number[] = [];
  P.forEach((row, i) => {
    if (i === skipRow) return;
    const seen = new Set<number>();
    for (let j = 0; j < row.length; j++)
      if (row[j]) {
        if (seen.has(color[j])) {
          rows.push(i);
          return;
        }
        seen.add(color[j]);
      }
  });
  return rows;
}
export function greedyColor(P: boolean[][], skipRow: number | null) {
  const n = P[0].length;
  const color = new Array(n).fill(-1);
  for (let j = 0; j < n; j++) {
    const used = new Set<number>();
    for (let k = 0; k < j; k++) {
      const share = P.some((row, i) => i !== skipRow && row[j] && row[k]);
      if (share) used.add(color[k]);
    }
    let c = 0;
    while (used.has(c)) c++;
    color[j] = c;
  }
  return color;
}

/* ------------------------------------------------------------------ */
/* Checkpointing binomial                                               */
/* ------------------------------------------------------------------ */

export function binom(n: number, k: number) {
  if (k < 0 || k > n) return 0;
  let r = 1;
  for (let i = 1; i <= k; i++) r = (r * (n - k + i)) / i;
  return Math.round(r);
}
/** coste mínimo T(l, s) y la división óptima m (programación dinámica de la lección) */
export function revolveTable(L: number, S: number) {
  const T: number[][] = Array.from({ length: L + 1 }, () => new Array(S + 1).fill(0));
  const M: number[][] = Array.from({ length: L + 1 }, () => new Array(S + 1).fill(0));
  for (let l = 2; l <= L; l++) {
    T[l][1] = (l * (l - 1)) / 2;
    for (let s = 2; s <= S; s++) {
      let best = Infinity, bm = 1;
      for (let m = 1; m < l; m++) {
        const c = m + T[l - m][s - 1] + T[m][s];
        if (c < best) {
          best = c;
          bm = m;
        }
      }
      T[l][s] = best;
      M[l][s] = bm;
    }
  }
  return { T, M };
}
export type Act =
  | { kind: 'adv'; from: number; to: number } // un paso hacia delante sin grabar
  | { kind: 'store'; at: number }
  | { kind: 'free'; at: number }
  | { kind: 'rev'; step: number }; // invertir el paso step (de x_(step−1) a x_step)
export function revolveSchedule(L: number, S: number): Act[] {
  const { M } = revolveTable(L, S);
  const acts: Act[] = [{ kind: 'store', at: 0 }];
  const adv = (i: number, k: number) => {
    for (let t = 0; t < k; t++) acts.push({ kind: 'adv', from: i + t, to: i + t + 1 });
  };
  const go = (i: number, l: number, s: number) => {
    if (l === 1) {
      acts.push({ kind: 'rev', step: i + 1 });
    } else if (s === 1) {
      for (let j = l; j >= 1; j--) {
        adv(i, j - 1);
        acts.push({ kind: 'rev', step: i + j });
      }
    } else {
      const m = M[l][s];
      adv(i, m);
      acts.push({ kind: 'store', at: i + m });
      go(i + m, l - m, s - 1);
      acts.push({ kind: 'free', at: i + m });
      go(i, m, s);
    }
  };
  go(0, L, S);
  acts.push({ kind: 'free', at: 0 });
  return acts;
}
/** coste del esquema equiespaciado de un nivel (como torch.utils.checkpoint_sequential con c segmentos) */
export function equispaced(L: number, c: number) {
  const seg = Math.ceil(L / c);
  const lens: number[] = [];
  for (let i = 0; i < L; i += seg) lens.push(Math.min(seg, L - i));
  const advances = L - 1 + lens.reduce((s, x) => s + (x - 1), 0);
  return { advances, memory: lens.length + seg - 1, segments: lens.length };
}
