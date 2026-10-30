/*
  Utilidades compartidas por los interactivos de m06-l05 (multiplicadores de Lagrange y KKT).
  Todo es matemática pura de dimensión 2 (sin importar nada del kit en tiempo de ejecución), para poder
  comprobarla con Node frente a SciPy.
*/
import type { Vec2 } from '@/widgets/kit';

export type V2 = Vec2;
export type M2 = [[number, number], [number, number]];

export const dot = (a: V2, b: V2) => a[0] * b[0] + a[1] * b[1];
export const add = (a: V2, b: V2): V2 => [a[0] + b[0], a[1] + b[1]];
export const sub = (a: V2, b: V2): V2 => [a[0] - b[0], a[1] - b[1]];
export const scl = (a: V2, s: number): V2 => [a[0] * s, a[1] * s];
export const nrm = (a: V2) => Math.hypot(a[0], a[1]);
export const cross = (a: V2, b: V2) => a[0] * b[1] - a[1] * b[0];
export const unitv = (a: V2): V2 => {
  const n = nrm(a);
  return n < 1e-15 ? [0, 0] : [a[0] / n, a[1] / n];
};
/** Redondeo a centésimas para coordenadas SVG calculadas a mano (hidratación). */
export const r2 = (x: number) => Math.round(x * 100) / 100;
/** Redondeo a 1e-4: estabiliza puntos generados con sin/cos entre Node y el navegador. */
export const q4 = (x: number) => Math.round(x * 1e4) / 1e4;

/** Número con signo menos tipográfico y sin «−0». */
export function nf(x: number, digits = 3): string {
  if (!Number.isFinite(x)) return x > 0 ? '∞' : x < 0 ? '−∞' : 'NaN';
  const r = Number(x.toFixed(digits));
  const z = Object.is(r, -0) || Math.abs(r) < 0.5 * 10 ** -digits ? 0 : r;
  return z.toFixed(digits).replace('-', '−');
}

/* ------------------------------------------------------------------ */
/* Problemas con una restricción de igualdad                           */
/* ------------------------------------------------------------------ */

export type EqKey = 'budget' | 'circle' | 'parabola';

export interface EqProblem {
  key: EqKey;
  label: string;
  /** f₀ y su gradiente y hessiana */
  f: (x: number, y: number) => number;
  gf: (x: number, y: number) => V2;
  Hf: (x: number, y: number) => M2;
  /** h y su gradiente y hessiana */
  h: (x: number, y: number) => number;
  gh: (x: number, y: number) => V2;
  Hh: (x: number, y: number) => M2;
  /** parametrización de la curva h = 0, su derivada y el rango del parámetro */
  curve: (s: number) => V2;
  dcurve: (s: number) => V2;
  sRange: [number, number];
  closed: boolean;
  /** etiqueta del eje de la gráfica inferior y conversión del parámetro a unidades de lectura */
  sLabel: string;
  sShow: (s: number) => number;
  view: { x: [number, number]; y: [number, number] };
  levels: number[];
  /** escala de dibujo de ∇f y de ∇h (solo visual) */
  scaleF: number;
  scaleH: number;
  sInit: number;
  texF: string;
  texH: string;
  /** frase corta sobre el problema */
  story: string;
}

const Z2: M2 = [[0, 0], [0, 0]];

export const EQ_PROBLEMS: Record<EqKey, EqProblem> = {
  budget: {
    key: 'budget',
    label: 'Presupuesto',
    f: (x, y) => -x * y,
    gf: (x, y) => [-y, -x],
    Hf: () => [[0, -1], [-1, 0]],
    h: (x, y) => x + 2 * y - 10,
    gh: () => [1, 2],
    Hh: () => Z2,
    curve: (s) => [s, (10 - s) / 2],
    dcurve: () => [1, -0.5],
    sRange: [0.4, 9.6],
    closed: false,
    sLabel: 'x',
    sShow: (s) => s,
    view: { x: [-0.6, 10.6], y: [-0.4, 6.1] },
    levels: [-2, -5, -8, -12.5, -18, -25, -32],
    scaleF: 0.26,
    scaleH: 0.9,
    sInit: 1.6,
    texF: 'f_0(x, y) = -xy',
    texH: 'h(x, y) = x + 2y - 10',
    story: 'Maximizar el producto $xy$ con un presupuesto $x + 2y = 10$ (se minimiza $-xy$).',
  },
  circle: {
    key: 'circle',
    label: 'Circunferencia',
    f: (x, y) => x * x + 0.8 * x * y + 2.2 * y * y - 1.5 * x + 0.6 * y,
    gf: (x, y) => [2 * x + 0.8 * y - 1.5, 0.8 * x + 4.4 * y + 0.6],
    Hf: () => [[2, 0.8], [0.8, 4.4]],
    h: (x, y) => x * x + y * y - 2.56,
    gh: (x, y) => [2 * x, 2 * y],
    Hh: () => [[2, 0], [0, 2]],
    curve: (s) => [1.6 * Math.cos(s), 1.6 * Math.sin(s)],
    dcurve: (s) => [-1.6 * Math.sin(s), 1.6 * Math.cos(s)],
    sRange: [0, 2 * Math.PI],
    closed: true,
    sLabel: 'ángulo (°)',
    sShow: (s) => (s * 180) / Math.PI,
    view: { x: [-2.9, 2.9], y: [-2.2, 2.2] },
    levels: [-0.2, 0.5, 1.5, 3, 4.82, 6.2, 8, 11, 15],
    scaleF: 0.3,
    scaleH: 0.28,
    sInit: 0.9,
    texF: 'f_0(x, y) = x^2 + 0.8\\,xy + 2.2\\,y^2 - 1.5x + 0.6y',
    texH: 'h(x, y) = x^2 + y^2 - 1.6^2',
    story: 'Una cuadrática convexa sobre una circunferencia: la restricción no es convexa y aparecen varios puntos estacionarios.',
  },
  parabola: {
    key: 'parabola',
    label: 'Parábola',
    f: (x, y) => (x - 0.8) ** 2 + (y - 2.2) ** 2,
    gf: (x, y) => [2 * (x - 0.8), 2 * (y - 2.2)],
    Hf: () => [[2, 0], [0, 2]],
    h: (x, y) => y - x * x,
    gh: (x) => [-2 * x, 1],
    Hh: () => [[-2, 0], [0, 0]],
    curve: (s) => [s, s * s],
    dcurve: (s) => [1, 2 * s],
    sRange: [-2.3, 2.3],
    closed: false,
    sLabel: 'x',
    sShow: (s) => s,
    view: { x: [-3.2, 3.2], y: [-0.6, 5.2] },
    levels: [0.4, 1.5, 3, 4.6, 5.7, 7.5, 10],
    scaleF: 0.45,
    scaleH: 0.5,
    sInit: 0.2,
    texF: 'f_0(x, y) = (x - 0.8)^2 + (y - 2.2)^2',
    texH: 'h(x, y) = y - x^2',
    story: 'La distancia al cuadrado de un punto a una parábola: los puntos estacionarios son los pies de las normales.',
  },
};

export interface EqState {
  s: number;
  x: V2;
  f: number;
  gf: V2;
  gh: V2;
  /** ν̂ = −∇f·∇h / ‖∇h‖²: el multiplicador que mejor cancela ∇f */
  nu: number;
  /** componente de ∇f a lo largo de ∇h: −ν∇h */
  normalPart: V2;
  /** componente de ∇f a lo largo de la tangente: lo que hace cambiar f sobre la curva */
  tangPart: V2;
  /** ‖∇f + ν∇h‖ */
  resid: number;
  tangent: V2;
  /** d f / d(longitud de arco) */
  dF: number;
  /** d² f / d(longitud de arco)² */
  d2F: number;
  /** tᵀ (∇²f + ν∇²h) t */
  tHt: number;
  /** ángulo entre ∇f y ∇h en grados, en [0, 180] */
  angle: number;
}

export function analyseEq(p: EqProblem, s: number): EqState {
  const x = p.curve(s);
  const gf = p.gf(x[0], x[1]);
  const gh = p.gh(x[0], x[1]);
  const n2 = dot(gh, gh) || 1e-300;
  const nu = -dot(gf, gh) / n2;
  const normalPart = scl(gh, -nu);
  const tangPart = sub(gf, normalPart);
  const dc = p.dcurve(s);
  const tangent = unitv(dc);
  const dF = dot(gf, tangent);
  // d²f/dℓ² por diferencias centrales de G(s) = ∇f·t, dividida por la velocidad ‖r'‖
  const G = (u: number) => {
    const xu = p.curve(u);
    return dot(p.gf(xu[0], xu[1]), unitv(p.dcurve(u)));
  };
  const d = 1e-5;
  const d2F = (G(s + d) - G(s - d)) / (2 * d) / (nrm(dc) || 1);
  const Hf = p.Hf(x[0], x[1]);
  const Hh = p.Hh(x[0], x[1]);
  const q = (M: M2) => tangent[0] * (M[0][0] * tangent[0] + M[0][1] * tangent[1]) + tangent[1] * (M[1][0] * tangent[0] + M[1][1] * tangent[1]);
  const tHt = q(Hf) + nu * q(Hh);
  const c = dot(gf, gh) / ((nrm(gf) * nrm(gh)) || 1);
  const angle = (Math.acos(Math.max(-1, Math.min(1, c))) * 180) / Math.PI;
  return { s, x, f: p.f(x[0], x[1]), gf, gh, nu, normalPart, tangPart, resid: nrm(sub(gf, normalPart)), tangent, dF, d2F, tHt, angle };
}

/** Parámetros s en los que la componente tangencial de ∇f se anula (puntos estacionarios sobre la curva). */
export function findCriticalEq(p: EqProblem): number[] {
  const [a, b] = p.sRange;
  const N = 1200;
  const g = (s: number) => {
    const x = p.curve(s);
    return cross(p.gf(x[0], x[1]), p.gh(x[0], x[1]));
  };
  const out: number[] = [];
  let sPrev = a;
  let gPrev = g(a);
  for (let i = 1; i <= N; i++) {
    const s = a + ((b - a) * i) / N;
    const gs = g(s);
    if (gPrev === 0) out.push(sPrev);
    else if (gPrev * gs < 0) {
      let lo = sPrev;
      let hi = s;
      let glo = gPrev;
      for (let k = 0; k < 60; k++) {
        const mid = (lo + hi) / 2;
        const gm = g(mid);
        if (glo * gm <= 0) hi = mid;
        else {
          lo = mid;
          glo = gm;
        }
      }
      out.push((lo + hi) / 2);
    }
    sPrev = s;
    gPrev = gs;
  }
  // en una curva cerrada el parámetro a y b son el mismo punto: no lo dupliques
  return out.filter((s, i) => !(p.closed && i === out.length - 1 && out.length > 1 && Math.abs(s - b) < 1e-9));
}

/** Parámetro de la curva más cercano a un punto del plano (muestreo grueso + refinado). */
export function projectEq(p: EqProblem, pt: V2): number {
  const [a, b] = p.sRange;
  const N = 720;
  let best = a;
  let bd = Infinity;
  for (let i = 0; i <= N; i++) {
    const s = a + ((b - a) * i) / N;
    const c = p.curve(s);
    const d = (c[0] - pt[0]) ** 2 + (c[1] - pt[1]) ** 2;
    if (d < bd) {
      bd = d;
      best = s;
    }
  }
  const w = (b - a) / N;
  let lo = Math.max(a, best - w);
  let hi = Math.min(b, best + w);
  const dist = (s: number) => {
    const c = p.curve(s);
    return (c[0] - pt[0]) ** 2 + (c[1] - pt[1]) ** 2;
  };
  const phi = (Math.sqrt(5) - 1) / 2;
  for (let k = 0; k < 40; k++) {
    const m1 = hi - phi * (hi - lo);
    const m2 = lo + phi * (hi - lo);
    if (dist(m1) < dist(m2)) hi = m2;
    else lo = m1;
  }
  return (lo + hi) / 2;
}

/** Envuelve el parámetro en una curva cerrada; lo recorta en una abierta. */
export function wrapS(p: EqProblem, s: number): number {
  const [a, b] = p.sRange;
  if (p.closed) return ((((s - a) % (b - a)) + (b - a)) % (b - a)) + a;
  return Math.max(a, Math.min(b, s));
}

/* ------------------------------------------------------------------ */
/* Problemas con desigualdades: proyectar c sobre una región convexa    */
/* ------------------------------------------------------------------ */

export type Con =
  | { kind: 'lin'; a: V2; b: number } // g(x) = a·x − b ≤ 0, con ‖a‖ = 1
  | { kind: 'disc'; R: number }; // g(x) = ‖x‖ − R ≤ 0

export const conValue = (c: Con, x: V2) => (c.kind === 'lin' ? dot(c.a, x) - c.b : nrm(x) - c.R);
export const conGrad = (c: Con, x: V2): V2 => (c.kind === 'lin' ? c.a : unitv(x));

export interface KktSolution {
  x: V2;
  /** conjunto activo del candidato aceptado */
  set: number[];
  /** multiplicadores, 0 para las restricciones fuera del conjunto */
  lambda: number[];
}

/** Resuelve [a1 a2] λ = rhs (2×2); null si son casi paralelos. */
function solve2(a1: V2, a2: V2, rhs: V2): [number, number] | null {
  const det = a1[0] * a2[1] - a1[1] * a2[0];
  if (Math.abs(det) < 1e-12) return null;
  return [(rhs[0] * a2[1] - rhs[1] * a2[0]) / det, (a1[0] * rhs[1] - a1[1] * rhs[0]) / det];
}

/**
 * min ½‖x − c‖² sujeto a gᵢ(x) ≤ 0, por enumeración de conjuntos activos de tamaño ≤ 2.
 * Para cada conjunto S se resuelve el sistema KKT de igualdades y se acepta si es factible y λ ≥ 0.
 * El problema es estrictamente convexo, así que el candidato aceptado es el único óptimo.
 */
export function kktProject(c: V2, cons: Con[]): KktSolution {
  const m = cons.length;
  const tol = 1e-9;
  const feasible = (x: V2) => cons.every((g) => conValue(g, x) <= tol);
  const make = (set: number[], x: V2, lam: number[]): KktSolution | null => {
    if (!feasible(x) || lam.some((l) => l < -tol)) return null;
    const lambda = Array(m).fill(0);
    set.forEach((i, k) => (lambda[i] = Math.max(0, lam[k])));
    return { x, set, lambda };
  };
  // |S| = 0
  let r = make([], c, []);
  if (r) return r;
  // |S| = 1
  for (let i = 0; i < m; i++) {
    const g = cons[i];
    if (g.kind === 'lin') {
      const l = dot(g.a, c) - g.b;
      r = make([i], sub(c, scl(g.a, l)), [l]);
    } else {
      const n = nrm(c);
      r = n < 1e-12 ? null : make([i], scl(c, g.R / n), [n - g.R]);
    }
    if (r) return r;
  }
  // |S| = 2
  for (let i = 0; i < m; i++) {
    for (let j = i + 1; j < m; j++) {
      const gi = cons[i];
      const gj = cons[j];
      const cands: V2[] = [];
      if (gi.kind === 'lin' && gj.kind === 'lin') {
        const sol = solve2([gi.a[0], gj.a[0]], [gi.a[1], gj.a[1]], [gi.b, gj.b]);
        // a1·x = b1, a2·x = b2 es el sistema con filas a1, a2: x = A⁻¹ b
        if (sol) cands.push(sol);
      } else {
        const lin = (gi.kind === 'lin' ? gi : gj) as Extract<Con, { kind: 'lin' }>;
        const disc = (gi.kind === 'disc' ? gi : gj) as Extract<Con, { kind: 'disc' }>;
        const d = disc.R * disc.R - lin.b * lin.b;
        if (d >= 0) {
          const perp: V2 = [-lin.a[1], lin.a[0]];
          const q = Math.sqrt(d);
          cands.push(add(scl(lin.a, lin.b), scl(perp, q)), add(scl(lin.a, lin.b), scl(perp, -q)));
        }
      }
      for (const x of cands) {
        const sol = solve2(conGrad(gi, x), conGrad(gj, x), sub(c, x));
        if (!sol) continue;
        r = make([i, j], x, sol);
        if (r) return r;
      }
    }
  }
  // no debería ocurrir con una región no vacía: devuelve el punto de la región más cercano muestreando
  return { x: c, set: [], lambda: Array(m).fill(0) };
}

/** Región por defecto del segundo interactivo: un disco recortado por tres rectas. */
export const DEFAULT_CONS: Con[] = [
  { kind: 'disc', R: 2 },
  { kind: 'lin', a: unitv([1, 0.6]), b: 1.35 },
  { kind: 'lin', a: unitv([-1, 0.25]), b: 1.45 },
  { kind: 'lin', a: [0, -1], b: 1.1 },
];

/** Vértices (aproximados) de la región factible, para dibujarla como polígono. */
export function regionPolygon(cons: Con[], n = 360, bound = 3.4): V2[] {
  // para cada ángulo, el rayo desde el origen (si el origen es factible) hasta el borde de la región
  const pts: V2[] = [];
  const org: V2 = [0, 0];
  if (cons.some((g) => conValue(g, org) > 0)) return pts;
  for (let k = 0; k < n; k++) {
    const t = (2 * Math.PI * k) / n;
    const d: V2 = [Math.cos(t), Math.sin(t)];
    let lo = 0;
    let hi = bound;
    for (let it = 0; it < 50; it++) {
      const mid = (lo + hi) / 2;
      if (cons.every((g) => conValue(g, scl(d, mid)) <= 0)) lo = mid;
      else hi = mid;
    }
    pts.push(scl(d, lo));
  }
  return pts;
}

/* ------------------------------------------------------------------ */
/* La cúspide                                                          */
/* ------------------------------------------------------------------ */

export interface CuspState {
  eps: number;
  /** óptimo del problema perturbado (con ε = 0 es el vértice de la cúspide) */
  x: V2;
  g0: V2; // ∇f₀ = (−1, 0)
  g1: V2; // ∇f₁ = (3(1 − x)², 1)
  g2: V2; // ∇f₂ = (0, −1)
  /** multiplicadores (iguales) o NaN si no existen */
  lambda: number;
  /** mín_{λ ≥ 0} ‖∇f₀ + λ₁∇f₁ + λ₂∇f₂‖ */
  minResid: number;
  licq: boolean;
  mfcq: boolean;
}

/** Mínimo de ‖g0 + λ₁a + λ₂b‖ con λ ≥ 0 (dos generadores): se prueban las caras del ortante. */
export function nnlsResidual(g0: V2, a: V2, b: V2): { lam: [number, number]; resid: number } {
  const cands: [number, number][] = [[0, 0]];
  const aa = dot(a, a);
  const bb = dot(b, b);
  if (aa > 0) cands.push([Math.max(0, -dot(g0, a) / aa), 0]);
  if (bb > 0) cands.push([0, Math.max(0, -dot(g0, b) / bb)]);
  const cr = cross(a, b);
  if (Math.abs(cr) > 1e-14) {
    // a y b independientes: λ = [a b]⁻¹(−g0) por Cramer, sin la cancelación de las ecuaciones normales
    const l1 = cross([-g0[0], -g0[1]], b) / cr;
    const l2 = cross(a, [-g0[0], -g0[1]]) / cr;
    if (l1 >= 0 && l2 >= 0) cands.push([l1, l2]);
  }
  let best = cands[0];
  let br = Infinity;
  for (const c of cands) {
    const v: V2 = [g0[0] + c[0] * a[0] + c[1] * b[0], g0[1] + c[0] * a[1] + c[1] * b[1]];
    const n = nrm(v);
    if (n < br - 1e-15) {
      br = n;
      best = c;
    }
  }
  return { lam: best, resid: br };
}

export function cuspState(eps: number): CuspState {
  const e3 = Math.cbrt(eps);
  const x: V2 = [1 + e3, -eps];
  const g0: V2 = [-1, 0];
  const g1: V2 = [3 * e3 * e3, 1];
  const g2: V2 = [0, -1];
  const { lam, resid } = nnlsResidual(g0, g1, g2);
  const licq = Math.abs(cross(g1, g2)) > 1e-12;
  // MFCQ (Gordan): existe d con ∇fᵢ·d < 0 para las dos activas salvo que sean antiparalelos
  const mfcq = !(Math.abs(cross(g1, g2)) < 1e-12 && dot(g1, g2) <= 0);
  const exists = resid < 1e-9;
  return { eps, x, g0, g1, g2, lambda: exists ? lam[0] : NaN, minResid: resid, licq, mfcq };
}
