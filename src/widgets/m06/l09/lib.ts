/*
  Utilidades compartidas por los interactivos de m06-l09 (momentum y aceleración de Nesterov).
  Contiene: colores por método, raíces de la recurrencia 2×2 de cada autodirección, parámetros óptimos,
  simulación de GD, bola pesada y Nesterov en problemas 2D, la cuadrática en cadena de Nesterov y
  el integrador de la EDO de Su, Boyd y Candès.
*/
import { createElement, useEffect, useState, type CSSProperties } from 'react';
import { usePlot, type Vec2 } from '@/widgets/kit';

/** Redondeo a centésimas para atributos SVG (evita avisos de hidratación). */
export const px = (x: number) => Math.round(x * 100) / 100;
export const clamp = (x: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, x));

/** true tras el primer montaje en el cliente. */
export function useMounted(): boolean {
  const [m, setM] = useState(false);
  useEffect(() => setM(true), []);
  return m;
}

/** Notación científica compacta con exponente en superíndice (valores moderados se escriben con decimales). */
export function sci(v: number): string {
  if (!Number.isFinite(v)) return 'n/d';
  if (v === 0) return '0';
  const a = Math.abs(v);
  if (a >= 0.01 && a < 1000) return String(Number(v.toPrecision(3))).replace('-', '−');
  const e = Math.floor(Math.log10(a));
  const m = v / Math.pow(10, e);
  const sup = String(Math.abs(e)).replace(/\d/g, (d) => '⁰¹²³⁴⁵⁶⁷⁸⁹'[Number(d)]);
  return `${String(Number(m.toPrecision(3))).replace('-', '−')}·10${e < 0 ? '⁻' : ''}${sup}`;
}

/** Un color por método, el mismo en todas las figuras y en el texto de la lección. */
export const COL = {
  gd: 'var(--viz-2)', // descenso por gradiente: naranja
  hb: 'var(--viz-1)', // bola pesada: azul
  nag: 'var(--viz-3)', // Nesterov: aguamarina
  best: 'var(--viz-5)', // el mejor método posible: magenta
  restart: 'var(--viz-7)', // reinicio y cursores: violeta
  truth: 'var(--ink-2)', // EDO, cotas y soluciones exactas
};

/** Texto SVG en coordenadas matemáticas dentro de un <Plot>. */
export function PlotText({
  at,
  children,
  anchor = 'middle',
  offset = [0, 0],
  color,
  size = 12,
}: {
  at: Vec2;
  children: string;
  anchor?: 'start' | 'middle' | 'end';
  offset?: Vec2;
  color?: string;
  size?: number;
}) {
  const { sx, sy } = usePlot();
  const style: CSSProperties = {
    fill: color ?? 'var(--ink-2)',
    fontFamily: 'var(--font-sans)',
    fontSize: size,
    fontWeight: 600,
    fontVariantNumeric: 'tabular-nums',
    paintOrder: 'stroke',
    stroke: 'var(--viz-surface)',
    strokeWidth: 3,
    strokeLinejoin: 'round',
  };
  return createElement(
    'text',
    { x: px(sx(at[0]) + offset[0]), y: px(sy(at[1]) + offset[1]), textAnchor: anchor, dominantBaseline: 'middle', style },
    children,
  );
}

/* ------------------------------------------------------------------ */
/* Recurrencia 2×2 de una autodirección                                */
/* ------------------------------------------------------------------ */

export type Cx = [number, number];
export type Spec = 'gd' | 'hb' | 'nag';

/** Raíces de z² − τ z + d = 0 (reales o par conjugado). */
export function quadRoots(tau: number, d: number): [Cx, Cx] {
  const disc = tau * tau - 4 * d;
  if (disc >= 0) {
    const s = Math.sqrt(disc);
    return [
      [(tau + s) / 2, 0],
      [(tau - s) / 2, 0],
    ];
  }
  const s = Math.sqrt(-disc) / 2;
  return [
    [tau / 2, s],
    [tau / 2, -s],
  ];
}

/**
 * Raíces del polinomio característico del método en la autodirección de autovalor λ.
 *  bola pesada: z² − (1 + β − ηλ) z + β
 *  Nesterov:    z² − (1 + β)(1 − ηλ) z + β(1 − ηλ)
 *  GD:          z − (1 − ηλ)
 */
export function roots(method: Spec, eta: number, beta: number, lam: number): Cx[] {
  if (method === 'gd') return [[1 - eta * lam, 0]];
  if (method === 'hb') return quadRoots(1 + beta - eta * lam, beta);
  const c = 1 - eta * lam;
  return quadRoots((1 + beta) * c, beta * c);
}

export const mod = (z: Cx) => Math.hypot(z[0], z[1]);

export function rho(method: Spec, eta: number, beta: number, lam: number): number {
  return Math.max(...roots(method, eta, beta, lam).map(mod));
}

/** Radio espectral sobre el espectro [μ, L]. La bola pesada y GD alcanzan el máximo en un extremo. */
export function specRho(method: Spec, eta: number, beta: number, mu: number, L: number): number {
  if (method !== 'nag') return Math.max(rho(method, eta, beta, mu), rho(method, eta, beta, L));
  let r = Math.max(rho('nag', eta, beta, mu), rho('nag', eta, beta, L));
  const m = 14;
  for (let i = 1; i < m; i++) r = Math.max(r, rho('nag', eta, beta, mu * Math.pow(L / mu, i / m)));
  return r;
}

/** Iteraciones para reducir el error un factor ε con factor asintótico ρ (∞ si ρ ≥ 1). */
export function itersFor(r: number, eps = 1e-6): number {
  if (!(r < 1)) return Infinity;
  if (r <= 0) return 1;
  return Math.log(eps) / Math.log(r);
}

export type Regime = 'under' | 'critical' | 'over' | 'unstable';
/** Régimen de la bola pesada en la autodirección λ. */
export function hbRegime(eta: number, beta: number, lam: number): Regime {
  if (rho('hb', eta, beta, lam) >= 1) return 'unstable';
  const tau = 1 + beta - eta * lam;
  const disc = tau * tau - 4 * beta;
  if (Math.abs(disc) < 2e-3 * Math.max(1, tau * tau)) return 'critical';
  return disc < 0 ? 'under' : 'over';
}
export const REGIME_TEXT: Record<Regime, string> = {
  under: 'subamortiguado',
  critical: 'crítico',
  over: 'sobreamortiguado',
  unstable: 'inestable',
};

/** Parámetros de Polyak (bola pesada) para el espectro [μ, L]. */
export function polyak(mu: number, L: number) {
  const q = (Math.sqrt(L / mu) - 1) / (Math.sqrt(L / mu) + 1);
  return { eta: 4 / (Math.sqrt(L) + Math.sqrt(mu)) ** 2, beta: q * q, q };
}
/** Nesterov para fuertemente convexas: paso 1/L y β = (√κ − 1)/(√κ + 1). */
export function nesterovSC(mu: number, L: number) {
  const k = Math.sqrt(L / mu);
  return { eta: 1 / L, beta: (k - 1) / (k + 1) };
}
/** Ajuste de Nesterov específico de cuadráticas (Lessard, Recht y Packard): tasa 1 − 2/√(3κ + 1). */
export function nesterovQuadOpt(mu: number, L: number) {
  const s = Math.sqrt(3 * (L / mu) + 1);
  return { eta: 4 / (3 * L + mu), beta: (s - 2) / (s + 2) };
}

/* ------------------------------------------------------------------ */
/* Problemas 2D y simulación                                           */
/* ------------------------------------------------------------------ */

export interface Prob2 {
  f: (x: Vec2) => number;
  grad: (x: Vec2) => Vec2;
  xstar: Vec2;
  fstar: number;
}

/** f(x) = ½(μ x₁² + L x₂²). */
export function quadProb(mu: number, L: number): Prob2 {
  return {
    f: (x) => 0.5 * (mu * x[0] * x[0] + L * x[1] * x[1]),
    grad: (x) => [mu * x[0], L * x[1]],
    xstar: [0, 0],
    fstar: 0,
  };
}

/** Rosenbrock f = (1 − x)² + b (y − x²)², con mínimo en (1, 1). */
export function rosenProb(b: number): Prob2 {
  return {
    f: ([x, y]) => (1 - x) ** 2 + b * (y - x * x) ** 2,
    grad: ([x, y]) => [-2 * (1 - x) - 4 * b * x * (y - x * x), 2 * b * (y - x * x)],
    xstar: [1, 1],
    fstar: 0,
  };
}

export interface SimResult {
  pts: Vec2[];
  fs: number[]; // f(x_k) − f*, k = 0..keep
  iters: number | null; // primer k con f − f* ≤ tol
  diverged: boolean;
}

/**
 * Simula GD, bola pesada o Nesterov (momentum constante) con los mismos η y β.
 * Guarda las primeras `keep` iteraciones y sigue hasta `nMax` solo para contar las que hacen falta.
 */
export function simulate(prob: Prob2, method: Spec, x0: Vec2, eta: number, beta: number, keep: number, nMax: number, tol: number): SimResult {
  let x: Vec2 = [x0[0], x0[1]];
  let xp: Vec2 = [x0[0], x0[1]];
  const pts: Vec2[] = [[x[0], x[1]]];
  const fs: number[] = [prob.f(x) - prob.fstar];
  let iters: number | null = fs[0] <= tol ? 0 : null;
  let diverged = false;
  for (let k = 1; k <= nMax; k++) {
    let xn: Vec2;
    if (method === 'gd') {
      const g = prob.grad(x);
      xn = [x[0] - eta * g[0], x[1] - eta * g[1]];
    } else if (method === 'hb') {
      const g = prob.grad(x);
      xn = [x[0] - eta * g[0] + beta * (x[0] - xp[0]), x[1] - eta * g[1] + beta * (x[1] - xp[1])];
    } else {
      const y: Vec2 = [x[0] + beta * (x[0] - xp[0]), x[1] + beta * (x[1] - xp[1])];
      const g = prob.grad(y);
      xn = [y[0] - eta * g[0], y[1] - eta * g[1]];
    }
    xp = x;
    x = xn;
    const fv = prob.f(x) - prob.fstar;
    if (!Number.isFinite(fv) || fv > 1e4 * (fs[0] + 1)) {
      diverged = true;
      break;
    }
    if (k <= keep) {
      pts.push([x[0], x[1]]);
      fs.push(fv);
    }
    if (iters === null && fv <= tol) iters = k;
    if (k >= keep && iters !== null) break;
  }
  return { pts, fs, iters, diverged };
}

/* ------------------------------------------------------------------ */
/* La cuadrática en cadena de Nesterov                                 */
/* ------------------------------------------------------------------ */

export const CHAIN_N = 48;
export const CHAIN_K = 23; // (n − 1)/2: hasta aquí la cota 3LR²/(32(k + 1)²) es válida

export interface Chain {
  n: number;
  kind: 'convex' | 'sc';
  L: number;
  mu: number;
  c: number;
  f: (x: number[]) => number;
  grad: (x: number[]) => number[];
  xstar: number[];
  fstar: number;
}

const axTri = (x: number[], i: number) => 2 * x[i] - (i > 0 ? x[i - 1] : 0) - (i < x.length - 1 ? x[i + 1] : 0);

/** Resuelve (c·A_m + μ I) x = c e₁ con A_m tridiagonal (2, −1) de orden m (algoritmo de Thomas). */
export function solveChain(m: number, c: number, mu: number): number[] {
  if (m <= 0) return [];
  const d = 2 * c + mu;
  const off = -c;
  const cp = new Array(m).fill(0);
  const dp = new Array(m).fill(0);
  cp[0] = off / d;
  dp[0] = c / d;
  for (let i = 1; i < m; i++) {
    const den = d - off * cp[i - 1];
    cp[i] = off / den;
    dp[i] = (0 - off * dp[i - 1]) / den;
  }
  const x = new Array(m).fill(0);
  x[m - 1] = dp[m - 1];
  for (let i = m - 2; i >= 0; i--) x[i] = dp[i] - cp[i] * x[i + 1];
  return x;
}

/**
 * f(x) = (c/2)(xᵀAx − 2x₁) + (μ/2)‖x‖², con c = (L − μ)/4.
 * Con μ = 0 es la función convexa del peor caso; con μ > 0, la fuertemente convexa.
 */
export function makeChain(kind: 'convex' | 'sc', kappa: number, n: number = CHAIN_N): Chain {
  const L = 1;
  const mu = kind === 'sc' ? 1 / kappa : 0;
  const c = (L - mu) / 4;
  const f = (x: number[]) => {
    let q = 0;
    let nn = 0;
    for (let i = 0; i < n; i++) {
      q += x[i] * axTri(x, i);
      nn += x[i] * x[i];
    }
    return (c / 2) * (q - 2 * x[0]) + (mu / 2) * nn;
  };
  const grad = (x: number[]) => x.map((xi, i) => c * (axTri(x, i) - (i === 0 ? 1 : 0)) + mu * xi);
  const xstar = solveChain(n, c, mu);
  return { n, kind, L, mu, c, f, grad, xstar, fstar: f(xstar) };
}

export type ChainMethod = 'gd' | 'nag' | 'hb' | 'best';

/** Iterados x_0..x_K de cada método sobre la cadena, con x_0 = 0. */
export function runChain(ch: Chain, method: ChainMethod, K: number): number[][] {
  const n = ch.n;
  const zero = () => new Array(n).fill(0);
  const out: number[][] = [zero()];
  if (method === 'best') {
    // Mejor iterado posible en f tras k pasos: minimiza f sobre span{e₁..e_k}, que es lo que calcula el gradiente conjugado.
    for (let k = 1; k <= K; k++) {
      const x = zero();
      solveChain(k, ch.c, ch.mu).forEach((v, i) => (x[i] = v));
      out.push(x);
    }
    return out;
  }
  const L = ch.L;
  let x = zero();
  let xp = zero();
  if (method === 'gd') {
    for (let k = 1; k <= K; k++) {
      const g = ch.grad(x);
      x = x.map((v, i) => v - g[i] / L);
      out.push(x);
    }
    return out;
  }
  if (method === 'hb') {
    const { eta, beta } = polyak(ch.mu, ch.L);
    for (let k = 1; k <= K; k++) {
      const g = ch.grad(x);
      const xn = x.map((v, i) => v - eta * g[i] + beta * (v - xp[i]));
      xp = x;
      x = xn;
      out.push(x);
    }
    return out;
  }
  // Nesterov
  if (ch.kind === 'sc') {
    const { beta } = nesterovSC(ch.mu, ch.L);
    for (let k = 1; k <= K; k++) {
      const y = x.map((v, i) => v + beta * (v - xp[i]));
      const g = ch.grad(y);
      const xn = y.map((v, i) => v - g[i] / L);
      xp = x;
      x = xn;
      out.push(x);
    }
    return out;
  }
  let t = 1;
  let y = zero();
  for (let k = 1; k <= K; k++) {
    const g = ch.grad(y);
    const xn = y.map((v, i) => v - g[i] / L);
    const tn = (1 + Math.sqrt(1 + 4 * t * t)) / 2;
    y = xn.map((v, i) => v + ((t - 1) / tn) * (v - x[i]));
    x = xn;
    t = tn;
    out.push(x);
  }
  return out;
}

export const dist2 = (x: number[], xs: number[]) => x.reduce((s, v, i) => s + (v - xs[i]) ** 2, 0);

/* ------------------------------------------------------------------ */
/* Nesterov discreto y EDO ẍ + (r/t) ẋ + ∇f = 0                       */
/* ------------------------------------------------------------------ */

export type Restart = 'none' | 'function' | 'gradient';

export interface Quad2 {
  mu: number;
  L: number;
}
const gradQ = (q: Quad2, x: Vec2): Vec2 => [q.mu * x[0], q.L * x[1]];
export const fQ = (q: Quad2, x: Vec2) => 0.5 * (q.mu * x[0] * x[0] + q.L * x[1] * x[1]);

export interface NagRun {
  ts: number[];
  xs: Vec2[];
  fs: number[];
  restarts: number;
}

/**
 * Nesterov con paso s y coeficiente (m − 1)/(m + r − 1) (r = 3 es el de Su, Boyd y Candès).
 * El tiempo físico es t = k√s. El reinicio pone el contador m a 1 (momentum nulo).
 */
export function nagRun(q: Quad2, x0: Vec2, s: number, r: number, T: number, restart: Restart): NagRun {
  const n = Math.min(Math.ceil(T / Math.sqrt(s)), 60000);
  let x: Vec2 = [x0[0], x0[1]];
  let xp: Vec2 = [x0[0], x0[1]];
  let m = 1;
  let restarts = 0;
  const ts = [0];
  const xs: Vec2[] = [[x[0], x[1]]];
  const fs = [fQ(q, x)];
  for (let k = 1; k <= n; k++) {
    const c = (m - 1) / (m + r - 1);
    const y: Vec2 = [x[0] + c * (x[0] - xp[0]), x[1] + c * (x[1] - xp[1])];
    const g = gradQ(q, y);
    const xn: Vec2 = [y[0] - s * g[0], y[1] - s * g[1]];
    let reset = false;
    if (restart === 'function' && fQ(q, xn) > fQ(q, x)) reset = true;
    if (restart === 'gradient' && g[0] * (xn[0] - x[0]) + g[1] * (xn[1] - x[1]) > 0) reset = true;
    xp = x;
    x = xn;
    if (reset) {
      m = 1;
      xp = x;
      restarts++;
    } else m++;
    ts.push(k * Math.sqrt(s));
    xs.push([x[0], x[1]]);
    fs.push(fQ(q, x));
  }
  return { ts, xs, fs, restarts };
}

export interface OdeRun {
  ts: number[];
  xs: Vec2[];
  fs: number[];
  energy: number[]; // E(t) de Su, Boyd y Candès (solo sin reinicio y con r > 1, donde está definida)
  restarts: number;
}

/** Solución en serie cerca de un reinicio: x(τ) = x + a₂τ² + a₄τ⁴ con a₂ = −Ax/(2(r + 1)), a₄ = −A a₂/(4(r + 3)). */
function seriesStart(q: Quad2, x: Vec2, r: number, tau0: number): { x: Vec2; v: Vec2 } {
  const A = [q.mu, q.L];
  const xo: Vec2 = [0, 0];
  const vo: Vec2 = [0, 0];
  for (let i = 0; i < 2; i++) {
    const a2 = (-A[i] * x[i]) / (2 * (r + 1));
    const a4 = (-A[i] * a2) / (4 * (r + 3));
    xo[i] = x[i] + a2 * tau0 ** 2 + a4 * tau0 ** 4;
    vo[i] = 2 * a2 * tau0 + 4 * a4 * tau0 ** 3;
  }
  return { x: xo, v: vo };
}

/** Integra la EDO con Runge-Kutta de orden 4. Con reinicio, pone v = 0 y τ ≈ 0 cuando ∇f(x)ᵀẋ > 0. */
export function odeRun(q: Quad2, x0: Vec2, r: number, T: number, restart: Restart): OdeRun {
  const tau0 = 0.1;
  const dt = Math.max(0.02, T / 14000);
  let { x, v } = seriesStart(q, x0, r, tau0);
  let tau = tau0;
  let t = tau0;
  const ts = [0];
  const xs: Vec2[] = [[x0[0], x0[1]]];
  const fs = [fQ(q, x0)];
  const energy: number[] = [];
  const E = () => {
    const f = fQ(q, x);
    const z0 = x[0] + (tau / (r - 1)) * v[0];
    const z1 = x[1] + (tau / (r - 1)) * v[1];
    return ((2 * tau * tau) / (r - 1)) * f + (r - 1) * (z0 * z0 + z1 * z1);
  };
  const hasE = r > 1.01;
  energy.push(hasE ? (r - 1) * (x0[0] ** 2 + x0[1] ** 2) : NaN);
  let restarts = 0;
  const acc = (xx: Vec2, vv: Vec2, tt: number): Vec2 => {
    const g = gradQ(q, xx);
    return [-(r / tt) * vv[0] - g[0], -(r / tt) * vv[1] - g[1]];
  };
  const every = Math.max(1, Math.round(0.1 / dt));
  let step = 0;
  while (t < T) {
    const a1 = acc(x, v, tau);
    const x2: Vec2 = [x[0] + 0.5 * dt * v[0], x[1] + 0.5 * dt * v[1]];
    const v2: Vec2 = [v[0] + 0.5 * dt * a1[0], v[1] + 0.5 * dt * a1[1]];
    const a2 = acc(x2, v2, tau + 0.5 * dt);
    const x3: Vec2 = [x[0] + 0.5 * dt * v2[0], x[1] + 0.5 * dt * v2[1]];
    const v3: Vec2 = [v[0] + 0.5 * dt * a2[0], v[1] + 0.5 * dt * a2[1]];
    const a3 = acc(x3, v3, tau + 0.5 * dt);
    const x4: Vec2 = [x[0] + dt * v3[0], x[1] + dt * v3[1]];
    const v4: Vec2 = [v[0] + dt * a3[0], v[1] + dt * a3[1]];
    const a4 = acc(x4, v4, tau + dt);
    x = [x[0] + (dt / 6) * (v[0] + 2 * v2[0] + 2 * v3[0] + v4[0]), x[1] + (dt / 6) * (v[1] + 2 * v2[1] + 2 * v3[1] + v4[1])];
    v = [v[0] + (dt / 6) * (a1[0] + 2 * a2[0] + 2 * a3[0] + a4[0]), v[1] + (dt / 6) * (a1[1] + 2 * a2[1] + 2 * a3[1] + a4[1])];
    t += dt;
    tau += dt;
    if (restart !== 'none') {
      const g = gradQ(q, x);
      if (g[0] * v[0] + g[1] * v[1] > 0) {
        const s0 = seriesStart(q, x, r, tau0);
        x = s0.x;
        v = s0.v;
        tau = tau0;
        restarts++;
      }
    }
    step++;
    if (step % every === 0) {
      ts.push(t);
      xs.push([x[0], x[1]]);
      fs.push(fQ(q, x));
      energy.push(hasE ? E() : NaN);
    }
  }
  if (restart !== 'none') energy.fill(NaN);
  return { ts, xs, fs, energy, restarts };
}

/** Valor en el instante t de una trayectoria muestreada (el índice más cercano por la izquierda). */
export function indexAt(ts: number[], t: number): number {
  let lo = 0;
  let hi = ts.length - 1;
  while (lo < hi) {
    const mid = (lo + hi + 1) >> 1;
    if (ts[mid] <= t) lo = mid;
    else hi = mid - 1;
  }
  return lo;
}
