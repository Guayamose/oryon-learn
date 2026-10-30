/*
  Utilidades compartidas por los interactivos de m07-l11 (entropía diferencial, gaussianas y canal gaussiano).
  Sin dependencias: todo es aritmética pura (se puede probar fuera del navegador).
  Entropías e informaciones en bits (logaritmo en base 2), salvo la KL entre gaussianas, que se da en nats.
*/

/** Redondeo a centésimas para coordenadas SVG (evita avisos de hidratación). */
export const px = (x: number) => Math.round(x * 100) / 100;

/** Número con signo menos tipográfico, sin "−0" y con ∞ para los infinitos. */
export function num(x: number, digits = 2): string {
  if (Number.isNaN(x)) return 'n/d';
  if (!Number.isFinite(x)) return x > 0 ? '∞' : '−∞';
  const r = Number(x.toFixed(digits));
  const s = (Object.is(r, -0) || Math.abs(r) < 0.5 * 10 ** -digits ? 0 : r).toFixed(digits);
  return s.replace('-', '−');
}

export const log2 = (x: number) => Math.log(x) / Math.LN2;
export const LN2 = Math.LN2;
const SQ2PI = Math.sqrt(2 * Math.PI);

/** erfc con error relativo < 1.2e-7 (Numerical Recipes). */
function erfcc(x: number): number {
  const z = Math.abs(x);
  const t = 1 / (1 + 0.5 * z);
  const r =
    t *
    Math.exp(
      -z * z -
        1.26551223 +
        t * (1.00002368 + t * (0.37409196 + t * (0.09678418 + t * (-0.18628806 + t * (0.27886807 + t * (-1.13520398 + t * (1.48851587 + t * (-0.82215223 + t * 0.17087277))))))))
    );
  return x >= 0 ? r : 2 - r;
}

/** Función de distribución de la normal estándar. */
export const Phi = (x: number) => 0.5 * erfcc(-x / Math.SQRT2);
/** Densidad de la normal estándar. */
export const phi = (x: number) => Math.exp(-0.5 * x * x) / SQ2PI;

/* ------------------------------------------------------------------ */
/* Mezclas de componentes: normal 'n' (media m, desviación s), uniforme 'u' (centro m, semiancho s)
   y masa puntual 'd' (en m). Bastan para todos los ejemplos de la lección.                          */
/* ------------------------------------------------------------------ */

export type Comp = { w: number; kind: 'n' | 'u' | 'd'; m: number; s: number };
export type Dens = 'gauss' | 'mix' | 'unif';

export const DENS_LABEL: Record<Dens, string> = { gauss: 'Gaussiana', mix: 'Mezcla bimodal', unif: 'Uniforme' };

/** Densidad base de cada opción (la gaussiana y la uniforme tienen varianza 1). */
export function baseComps(d: Dens): Comp[] {
  if (d === 'gauss') return [{ w: 1, kind: 'n', m: 0, s: 1 }];
  if (d === 'mix')
    return [
      { w: 0.5, kind: 'n', m: -1.2, s: 0.55 },
      { w: 0.5, kind: 'n', m: 1.2, s: 0.55 },
    ];
  return [{ w: 1, kind: 'u', m: 0, s: Math.sqrt(3) }];
}

/** Componentes de aX (a > 0). */
export const scaleComps = (cs: Comp[], a: number): Comp[] => cs.map((c) => ({ ...c, m: c.m * a, s: c.s * a }));

export function pdfC(cs: Comp[], x: number): number {
  let f = 0;
  for (const c of cs) {
    if (c.kind === 'n') f += (c.w * phi((x - c.m) / c.s)) / c.s;
    else if (c.kind === 'u') f += Math.abs(x - c.m) <= c.s ? c.w / (2 * c.s) : 0;
  }
  return f;
}

export function cdfC(cs: Comp[], x: number): number {
  let F = 0;
  for (const c of cs) {
    if (c.kind === 'n') F += c.w * Phi((x - c.m) / c.s);
    else if (c.kind === 'u') F += c.w * Math.min(1, Math.max(0, (x - c.m + c.s) / (2 * c.s)));
    else F += x >= c.m ? c.w : 0;
  }
  return F;
}

/** Intervalo que contiene casi toda la masa. */
export function suppC(cs: Comp[], k = 6.5): [number, number] {
  let lo = Infinity;
  let hi = -Infinity;
  for (const c of cs) {
    const r = c.kind === 'n' ? k * c.s : c.kind === 'u' ? c.s : 0;
    lo = Math.min(lo, c.m - r);
    hi = Math.max(hi, c.m + r);
  }
  return [lo, hi];
}

/** Densidad de Y = X + N con N ~ N(0, sn²) independiente de X. */
export function pdfY(cs: Comp[], sn: number, y: number): number {
  let f = 0;
  for (const c of cs) {
    if (c.kind === 'n') {
      const s = Math.hypot(c.s, sn);
      f += (c.w * phi((y - c.m) / s)) / s;
    } else if (c.kind === 'd') f += (c.w * phi((y - c.m) / sn)) / sn;
    else f += (c.w * (Phi((y - c.m + c.s) / sn) - Phi((y - c.m - c.s) / sn))) / (2 * c.s);
  }
  return f;
}

/** ∫ −f log2 f por trapecios sobre [lo, hi]. */
function hGrid(f: (x: number) => number, lo: number, hi: number, n = 4000): number {
  const dx = (hi - lo) / n;
  let s = 0;
  for (let i = 0; i <= n; i++) {
    const v = f(lo + i * dx);
    const t = v > 1e-300 ? -v * log2(v) : 0;
    s += i === 0 || i === n ? t / 2 : t;
  }
  return s * dx;
}

/** Entropía diferencial h(X) en bits (cerrada para una gaussiana o una uniforme; numérica para una mezcla). */
export function hExact(cs: Comp[]): number {
  if (cs.length === 1 && cs[0].kind === 'n') return 0.5 * log2(2 * Math.PI * Math.E * cs[0].s ** 2);
  if (cs.length === 1 && cs[0].kind === 'u') return log2(2 * cs[0].s);
  const [lo, hi] = suppC(cs, 8);
  return hGrid((x) => pdfC(cs, x), lo, hi, 6000);
}

/** h(Y) para Y = X + N, en bits (X puede incluir masas puntuales). */
export function hOfY(cs: Comp[], sn: number, n = 4000): number {
  const [lo, hi] = suppC(cs, 8);
  return hGrid((y) => pdfY(cs, sn, y), lo - 8 * sn, hi + 8 * sn, n);
}

/** I(X;Y) = h(Y) − h(N) para Y = X + N, en bits. */
export function miAdditive(cs: Comp[], sn: number): number {
  return Math.max(0, hOfY(cs, sn) - 0.5 * log2(2 * Math.PI * Math.E * sn * sn));
}

/* ------------------------------------------------------------------ */
/* Cuantización                                                         */
/* ------------------------------------------------------------------ */

/** Probabilidades de las celdas [kΔ, (k+1)Δ) que cubren la masa de la mezcla, y el índice de la primera. */
export function quantProbs(cs: Comp[], D: number): { i0: number; p: number[] } {
  const [lo, hi] = suppC(cs, 7);
  const i0 = Math.floor(lo / D);
  const i1 = Math.ceil(hi / D);
  const p: number[] = [];
  let prev = cdfC(cs, i0 * D);
  for (let i = i0; i < i1; i++) {
    const nxt = cdfC(cs, (i + 1) * D);
    p.push(Math.max(0, nxt - prev));
    prev = nxt;
  }
  return { i0, p };
}

/** H(X_Δ) en bits. */
export function entQuant(cs: Comp[], D: number): number {
  const { p } = quantProbs(cs, D);
  const tot = p.reduce((s, v) => s + v, 0);
  let H = 0;
  for (const v of p) {
    const q = v / tot;
    if (q > 0) H -= q * log2(q);
  }
  return H;
}

/**
  I(X'_Δ ; Y_Δ) en bits, con X' = a X, Y = X + N, N ~ N(0, sn²) y las dos variables cuantizadas con celdas de ancho Δ.
  Cada celda de X' se integra con K nodos interiores; la celda de Y se integra exactamente.
*/
export function miQuant(base: Comp[], a: number, sn: number, D: number): number {
  const cx = scaleComps(base, a);
  // nodos interiores por celda: más si la celda es ancha frente a la escala de la densidad
  const minScale = Math.min(...cx.map((c) => (c.kind === 'n' ? c.s : c.kind === 'u' ? c.s * 0.8 : Infinity)));
  const K = Math.min(80, Math.max(3, Math.ceil(D / (0.4 * minScale))));
  const [xlo, xhi] = suppC(cx, 6.5);
  const i0 = Math.floor(xlo / D);
  const i1 = Math.ceil(xhi / D);
  const [blo, bhi] = suppC(base, 6.5);
  const j0 = Math.floor((blo - 7 * sn) / D);
  const j1 = Math.ceil((bhi + 7 * sn) / D);
  const Nx = i1 - i0;
  const Ny = j1 - j0;
  const joint = new Float64Array(Nx * Ny);
  let prevX = cdfC(cx, i0 * D);
  for (let i = i0; i < i1; i++) {
    const nxtX = cdfC(cx, (i + 1) * D);
    const pc = nxtX - prevX;
    prevX = nxtX;
    if (pc < 1e-13) continue;
    const xs: number[] = [];
    const ws: number[] = [];
    let sw = 0;
    for (let k = 0; k < K; k++) {
      const xk = i * D + ((k + 0.5) * D) / K;
      const w = pdfC(cx, xk);
      xs.push(xk);
      ws.push(w);
      sw += w;
    }
    for (let k = 0; k < K; k++) {
      const wk = sw > 0 ? ws[k] / sw : 1 / K;
      if (wk <= 0) continue;
      const xb = xs[k] / a;
      const ja = Math.max(j0, Math.floor((xb - 7 * sn) / D));
      const jb = Math.min(j1, Math.ceil((xb + 7 * sn) / D));
      let prev = Phi((ja * D - xb) / sn);
      for (let j = ja; j < jb; j++) {
        const nxt = Phi(((j + 1) * D - xb) / sn);
        joint[(i - i0) * Ny + (j - j0)] += pc * wk * (nxt - prev);
        prev = nxt;
      }
    }
  }
  let tot = 0;
  const pxm = new Float64Array(Nx);
  const pym = new Float64Array(Ny);
  for (let i = 0; i < Nx; i++)
    for (let j = 0; j < Ny; j++) {
      const v = joint[i * Ny + j];
      tot += v;
      pxm[i] += v;
      pym[j] += v;
    }
  if (tot <= 0) return 0;
  let I = 0;
  for (let i = 0; i < Nx; i++) {
    if (pxm[i] <= 0) continue;
    for (let j = 0; j < Ny; j++) {
      const v = joint[i * Ny + j];
      if (v > 0) I += (v / tot) * log2((v * tot) / (pxm[i] * pym[j]));
    }
  }
  return Math.max(0, I);
}

/* ------------------------------------------------------------------ */
/* Gaussianas en el plano                                               */
/* ------------------------------------------------------------------ */

export type Vec2 = [number, number];

/** Gaussiana 2D: media m, vector del semieje mayor u (su longitud es s1) y semieje menor s2 (perpendicular). */
export interface G2 {
  m: Vec2;
  u: Vec2;
  s2: number;
}

export function cov2(g: G2): [[number, number], [number, number]] {
  const s1 = Math.hypot(g.u[0], g.u[1]) || 1e-9;
  const e1: Vec2 = [g.u[0] / s1, g.u[1] / s1];
  const e2: Vec2 = [-e1[1], e1[0]];
  const a = s1 * s1 * e1[0] * e1[0] + g.s2 * g.s2 * e2[0] * e2[0];
  const b = s1 * s1 * e1[0] * e1[1] + g.s2 * g.s2 * e2[0] * e2[1];
  const c = s1 * s1 * e1[1] * e1[1] + g.s2 * g.s2 * e2[1] * e2[1];
  return [
    [a, b],
    [b, c],
  ];
}

export interface KL2 {
  total: number;
  trace: number;
  logdet: number;
  maha: number;
}

/** D(p ‖ q) en nats entre dos gaussianas 2D, descompuesta en traza, log-determinante y medias. */
export function kl2(p: G2, q: G2): KL2 {
  const Sp = cov2(p);
  const Sq = cov2(q);
  const detP = Sp[0][0] * Sp[1][1] - Sp[0][1] ** 2;
  const detQ = Sq[0][0] * Sq[1][1] - Sq[0][1] ** 2;
  const inv = [
    [Sq[1][1] / detQ, -Sq[0][1] / detQ],
    [-Sq[0][1] / detQ, Sq[0][0] / detQ],
  ];
  const tr = inv[0][0] * Sp[0][0] + inv[0][1] * Sp[1][0] + inv[1][0] * Sp[0][1] + inv[1][1] * Sp[1][1];
  const d: Vec2 = [q.m[0] - p.m[0], q.m[1] - p.m[1]];
  const maha = d[0] * (inv[0][0] * d[0] + inv[0][1] * d[1]) + d[1] * (inv[1][0] * d[0] + inv[1][1] * d[1]);
  const trace = 0.5 * (tr - 2);
  const logdet = 0.5 * Math.log(detQ / detP);
  const mean = 0.5 * maha;
  return { total: trace + logdet + mean, trace, logdet, maha: mean };
}

/** ln de la densidad de g en el punto x. */
export function logpdf2(g: G2, x: Vec2): number {
  const S = cov2(g);
  const det = S[0][0] * S[1][1] - S[0][1] ** 2;
  const d: Vec2 = [x[0] - g.m[0], x[1] - g.m[1]];
  const maha = (S[1][1] * d[0] * d[0] - 2 * S[0][1] * d[0] * d[1] + S[0][0] * d[1] * d[1]) / det;
  return -Math.log(2 * Math.PI) - 0.5 * Math.log(det) - 0.5 * maha;
}

/** Punto de la elipse de Mahalanobis de radio k de g, ángulo t. */
export function ellipsePoint(g: G2, k: number, t: number): Vec2 {
  const s1 = Math.hypot(g.u[0], g.u[1]) || 1e-9;
  const e1: Vec2 = [g.u[0] / s1, g.u[1] / s1];
  const e2: Vec2 = [-e1[1], e1[0]];
  const c = Math.cos(t) * k * s1;
  const s = Math.sin(t) * k * g.s2;
  return [g.m[0] + c * e1[0] + s * e2[0], g.m[1] + c * e1[1] + s * e2[1]];
}

/** Muestra de g a partir de una normal estándar (z1, z2). */
export function samplePoint(g: G2, z: Vec2): Vec2 {
  const s1 = Math.hypot(g.u[0], g.u[1]) || 1e-9;
  const e1: Vec2 = [g.u[0] / s1, g.u[1] / s1];
  const e2: Vec2 = [-e1[1], e1[0]];
  return [g.m[0] + s1 * z[0] * e1[0] + g.s2 * z[1] * e2[0], g.m[1] + s1 * z[0] * e1[1] + g.s2 * z[1] * e2[1]];
}

/* ------------------------------------------------------------------ */
/* Canales gaussianos                                                   */
/* ------------------------------------------------------------------ */

/** Capacidad del canal gaussiano, en bits por uso: ½ log2(1 + P/N). */
export const capGauss = (P: number, N: number) => 0.5 * log2(1 + P / N);

export interface WaterFill {
  nu: number;
  powers: number[];
  active: number;
  capacity: number;
}

/** Llenado de agua exacto: P_i = (ν − N_i)+ con Σ P_i = P. */
export function waterFill(noise: number[], P: number): WaterFill {
  const order = noise.map((n, i) => i).sort((i, j) => noise[i] - noise[j]);
  let nu = noise[order[0]];
  let active = 1;
  let acc = 0;
  for (let m = 1; m <= noise.length; m++) {
    acc += noise[order[m - 1]];
    const cand = (P + acc) / m;
    if (m === noise.length || cand <= noise[order[m]]) {
      nu = cand;
      active = m;
      break;
    }
  }
  const powers = noise.map((n) => Math.max(0, nu - n));
  const capacity = powers.reduce((s, p, i) => s + capGauss(p, noise[i]), 0);
  return { nu, powers, active, capacity };
}

/** Capacidad total con un reparto dado. */
export const capParallel = (powers: number[], noise: number[]) => powers.reduce((s, p, i) => s + capGauss(p, noise[i]), 0);

/** Constelación PAM de M puntos equiprobables con potencia media P. */
export function pamComps(M: number, P: number): Comp[] {
  const d = Math.sqrt((12 * P) / (M * M - 1));
  return Array.from({ length: M }, (_, k) => ({ w: 1 / M, kind: 'd' as const, m: (k - (M - 1) / 2) * d, s: 0 }));
}

/** I(X;Y) de un canal Y = X + N con N ~ N(0, 1) y entrada con potencia SNR (en veces), para cada tipo de entrada. */
export type InputKind = 'gauss' | 'unif' | 'pam2' | 'pam4' | 'pam8';

export function miInput(kind: InputKind, snr: number): number {
  if (kind === 'gauss') return capGauss(snr, 1);
  if (kind === 'unif') return miAdditive([{ w: 1, kind: 'u', m: 0, s: Math.sqrt(3 * snr) }], 1);
  const M = kind === 'pam2' ? 2 : kind === 'pam4' ? 4 : 8;
  return miAdditive(pamComps(M, snr), 1);
}

export const dbToLin = (db: number) => 10 ** (db / 10);
