/*
  Utilidades de m03-l09 (hessiano, Taylor multivariable y geometría local).
  Superficies de prueba con gradiente y hessiano analíticos, modelos de Taylor de primer y segundo orden,
  radio de confianza por rayos, autovalores de una simétrica 2×2, formato y piezas SVG propias.
*/
import { createElement, useId, type CSSProperties, type ReactNode } from 'react';
import { usePlot, rng, type Mat2, type Vec2 } from '@/widgets/kit';

/* ------------------------------------------------------------------ */
/* Formato                                                             */
/* ------------------------------------------------------------------ */

/** Número con signo menos tipográfico y sin «−0». */
export function num(x: number, digits = 2): string {
  if (!Number.isFinite(x)) return x > 0 ? '∞' : x < 0 ? '−∞' : 'NaN';
  const r = Number(x.toFixed(digits));
  const s = (Object.is(r, -0) || Math.abs(r) < 0.5 * 10 ** -digits ? 0 : r).toFixed(digits);
  return s.replace('-', '−');
}

/** Número para LaTeX (con «-» normal). */
export function tn(x: number, digits = 2): string {
  const r = Number(x.toFixed(digits));
  return (Object.is(r, -0) ? 0 : r).toFixed(digits);
}

/** Coordenada de píxel a centésimas (evita avisos de hidratación). */
export const px = (x: number) => Math.round(x * 100) / 100;

/** Texto SVG en coordenadas matemáticas dentro de un <Plot>. */
export function PlotText({ at, children, anchor = 'middle', offset = [0, 0], style }: { at: Vec2; children: string; anchor?: 'start' | 'middle' | 'end'; offset?: Vec2; style?: CSSProperties }) {
  const { sx, sy } = usePlot();
  return createElement(
    'text',
    {
      x: px(sx(at[0]) + offset[0]),
      y: px(sy(at[1]) + offset[1]),
      textAnchor: anchor,
      dominantBaseline: 'middle',
      style: {
        fill: 'var(--ink-2)',
        fontFamily: 'var(--font-sans)',
        fontSize: 12,
        fontWeight: 600,
        fontVariantNumeric: 'tabular-nums',
        paintOrder: 'stroke',
        stroke: 'var(--viz-surface)',
        strokeWidth: 3,
        strokeLinejoin: 'round',
        pointerEvents: 'none',
        ...style,
      },
    },
    children,
  );
}

/** Recorta el contenido de un <Plot> a un disco (en coordenadas matemáticas). */
export function ClipDisk({ center, radius, children }: { center: Vec2; radius: number; children: ReactNode }) {
  const { sx, sy, unit } = usePlot();
  const id = 'cd' + useId().replace(/:/g, '');
  return createElement(
    'g',
    null,
    createElement('clipPath', { id }, createElement('circle', { cx: px(sx(center[0])), cy: px(sy(center[1])), r: px(Math.max(0, radius * unit)) })),
    createElement('g', { clipPath: `url(#${id})` }, children),
  );
}

/** Mezcla lineal de dos colores #rrggbb. */
export function mixHex(a: string, b: string, t: number): string {
  const pa = parseHex(a);
  const pb = parseHex(b);
  const c = pa.map((v, i) => Math.round(v + (pb[i] - v) * t));
  return `rgb(${c[0]}, ${c[1]}, ${c[2]})`;
}
function parseHex(h: string): number[] {
  const m = /^#?([0-9a-f]{6})$/i.exec(h.trim());
  if (!m) return [128, 128, 128];
  const n = parseInt(m[1], 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

/* ------------------------------------------------------------------ */
/* Simétricas 2×2                                                      */
/* ------------------------------------------------------------------ */

export interface EigSym {
  /** l1 ≥ l2 */
  l1: number;
  l2: number;
  /** autovectores unitarios; v1 para l1 */
  v1: Vec2;
  v2: Vec2;
  /** ángulo de v1 */
  phi: number;
}

export function eigSym(H: Mat2): EigSym {
  const a = H[0][0];
  const b = (H[0][1] + H[1][0]) / 2;
  const d = H[1][1];
  const m = (a + d) / 2;
  const r = Math.hypot((a - d) / 2, b);
  const phi = r < 1e-14 ? 0 : 0.5 * Math.atan2(2 * b, a - d);
  return { l1: m + r, l2: m - r, v1: [Math.cos(phi), Math.sin(phi)], v2: [-Math.sin(phi), Math.cos(phi)], phi };
}

/** H = R(φ) diag(l1, l2) R(φ)ᵀ */
export function hessFromEig(l1: number, l2: number, phi: number): Mat2 {
  const c = Math.cos(phi);
  const s = Math.sin(phi);
  return [
    [l1 * c * c + l2 * s * s, (l1 - l2) * c * s],
    [(l1 - l2) * c * s, l1 * s * s + l2 * c * c],
  ];
}

export const quadForm = (H: Mat2, h: Vec2) => h[0] * (H[0][0] * h[0] + H[0][1] * h[1]) + h[1] * (H[1][0] * h[0] + H[1][1] * h[1]);

/* ------------------------------------------------------------------ */
/* Superficies de prueba                                               */
/* ------------------------------------------------------------------ */

export type SurfKey = 'rosenbrock' | 'himmelblau' | 'perceptron';

export interface Surf {
  key: SurfKey;
  label: string;
  f: (x: number, y: number) => number;
  grad: (x: number, y: number) => Vec2;
  hess: (x: number, y: number) => Mat2;
  x: [number, number];
  y: [number, number];
  a0: Vec2;
  rho0: number;
  fmin: number;
  fmax: number;
  /** altura 3D por unidad de f */
  zk: number;
  levels: number[];
}

const rosenbrock = {
  f: (x: number, y: number) => (1 - x) ** 2 + 100 * (y - x * x) ** 2,
  grad: (x: number, y: number): Vec2 => [-2 * (1 - x) - 400 * x * (y - x * x), 200 * (y - x * x)],
  hess: (x: number, y: number): Mat2 => [
    [2 - 400 * (y - x * x) + 800 * x * x, -400 * x],
    [-400 * x, 200],
  ],
};

const himmelblau = {
  f: (x: number, y: number) => (x * x + y - 11) ** 2 + (x + y * y - 7) ** 2,
  grad: (x: number, y: number): Vec2 => [4 * x * (x * x + y - 11) + 2 * (x + y * y - 7), 2 * (x * x + y - 11) + 4 * y * (x + y * y - 7)],
  hess: (x: number, y: number): Mat2 => [
    [12 * x * x + 4 * y - 42, 4 * x + 4 * y],
    [4 * x + 4 * y, 4 * x + 12 * y * y - 26],
  ],
};

/** Datos sintéticos (semilla fija) de un perceptrón de dos pesos: 14 puntos con etiquetas ±1 y algo de ruido. */
const PERC = (() => {
  const r = rng(7);
  const pts: { x: Vec2; y: number }[] = [];
  for (let i = 0; i < 14; i++) {
    const x: Vec2 = [r.normal(), r.normal()];
    const y = 1.4 * x[0] - 1.0 * x[1] + 0.8 * r.normal() > 0 ? 1 : -1;
    pts.push({ x, y });
  }
  return pts;
})();

/** Pérdida cuadrática de una neurona tanh: L(w) = (1/n) Σ ½ (tanh(w·x_i) − y_i)². No convexa. */
const perceptron = {
  f: (w1: number, w2: number) => {
    let s = 0;
    for (const p of PERC) {
      const t = Math.tanh(w1 * p.x[0] + w2 * p.x[1]);
      s += 0.5 * (t - p.y) ** 2;
    }
    return s / PERC.length;
  },
  grad: (w1: number, w2: number): Vec2 => {
    let g0 = 0;
    let g1 = 0;
    for (const p of PERC) {
      const t = Math.tanh(w1 * p.x[0] + w2 * p.x[1]);
      const d = (t - p.y) * (1 - t * t);
      g0 += d * p.x[0];
      g1 += d * p.x[1];
    }
    return [g0 / PERC.length, g1 / PERC.length];
  },
  hess: (w1: number, w2: number): Mat2 => {
    let a = 0;
    let b = 0;
    let c = 0;
    for (const p of PERC) {
      const t = Math.tanh(w1 * p.x[0] + w2 * p.x[1]);
      const s = 1 - t * t;
      const d2 = s * (s - 2 * t * (t - p.y));
      a += d2 * p.x[0] * p.x[0];
      b += d2 * p.x[0] * p.x[1];
      c += d2 * p.x[1] * p.x[1];
    }
    const n = PERC.length;
    return [
      [a / n, b / n],
      [b / n, c / n],
    ];
  },
};

function build(key: SurfKey, label: string, base: { f: Surf['f']; grad: Surf['grad']; hess: Surf['hess'] }, x: [number, number], y: [number, number], a0: Vec2, rho0: number): Surf {
  let fmin = Infinity;
  let fmax = -Infinity;
  const N = 48;
  for (let i = 0; i <= N; i++)
    for (let j = 0; j <= N; j++) {
      const v = base.f(x[0] + ((x[1] - x[0]) * i) / N, y[0] + ((y[1] - y[0]) * j) / N);
      fmin = Math.min(fmin, v);
      fmax = Math.max(fmax, v);
    }
  const levels: number[] = [];
  for (let k = 1; k <= 12; k++) levels.push(Number((fmin + (fmax - fmin) * (k / 13) ** 2.2).toPrecision(4)));
  return { key, label, ...base, x, y, a0, rho0, fmin, fmax, zk: 3.1 / (fmax - fmin), levels };
}

export const SURFS: Record<SurfKey, Surf> = {
  rosenbrock: build('rosenbrock', 'Rosenbrock', rosenbrock, [-1.5, 1.5], [-0.5, 2.5], [-0.4, 0.1], 0.3),
  himmelblau: build('himmelblau', 'Himmelblau', himmelblau, [-5, 5], [-5, 5], [1, 1], 1),
  perceptron: build('perceptron', 'Perceptrón (2 pesos)', perceptron, [-3, 3], [-3, 3], [0.6, 0.4], 0.6),
};

/* ------------------------------------------------------------------ */
/* Modelos de Taylor y radio de confianza                              */
/* ------------------------------------------------------------------ */

export interface Models {
  f0: number;
  g: Vec2;
  H: Mat2;
  lin: (x: number, y: number) => number;
  quad: (x: number, y: number) => number;
}

export function taylorModels(S: Surf, a: Vec2): Models {
  const f0 = S.f(a[0], a[1]);
  const g = S.grad(a[0], a[1]);
  const H = S.hess(a[0], a[1]);
  const lin = (x: number, y: number) => f0 + g[0] * (x - a[0]) + g[1] * (y - a[1]);
  const quad = (x: number, y: number) => lin(x, y) + 0.5 * quadForm(H, [x - a[0], y - a[1]]);
  return { f0, g, H, lin, quad };
}

/**
 * Error relativo de un modelo en p = a + h:  |f(p) − m(p)| / (‖∇f(a)‖‖h‖ + ½ρ(H)‖h‖²),
 * con ρ(H) el mayor autovalor en módulo. El denominador es la escala de variación de f en la bola de radio ‖h‖
 * (lo máximo que pueden aportar el término lineal y el cuadrático), así que no se anula salvo en h = 0 y la región
 * de confianza resulta suave aunque la dirección sea tangente a un nivel o a una dirección de curvatura nula.
 */
export function relError(S: Surf, a: Vec2, M: Models, kind: 'lin' | 'quad', p: Vec2): number {
  const h: Vec2 = [p[0] - a[0], p[1] - a[1]];
  const hn = Math.hypot(h[0], h[1]);
  const gh = M.g[0] * h[0] + M.g[1] * h[1];
  const qh = 0.5 * quadForm(M.H, h);
  const e = eigSym(M.H);
  const den = Math.hypot(M.g[0], M.g[1]) * hn + 0.5 * Math.max(Math.abs(e.l1), Math.abs(e.l2)) * hn * hn;
  if (den < 1e-14) return 0;
  const m = M.f0 + gh + (kind === 'quad' ? qh : 0);
  return Math.abs(S.f(p[0], p[1]) - m) / den;
}

export const N_DIR = 90;

/** Para cada dirección, el primer radio donde el error relativo supera tau (o rCap si no llega a hacerlo). */
export function trustProfile(S: Surf, a: Vec2, M: Models, kind: 'lin' | 'quad', tau: number, rCap: number): number[] {
  const out: number[] = [];
  const nR = 90;
  for (let k = 0; k < N_DIR; k++) {
    const th = (2 * Math.PI * k) / N_DIR;
    const d: Vec2 = [Math.cos(th), Math.sin(th)];
    let prev = 0;
    let r = rCap;
    for (let i = 1; i <= nR; i++) {
      const rr = (rCap * i) / nR;
      if (relError(S, a, M, kind, [a[0] + rr * d[0], a[1] + rr * d[1]]) > tau) {
        // bisección entre prev y rr
        let lo = prev;
        let hi = rr;
        for (let it = 0; it < 14; it++) {
          const mid = (lo + hi) / 2;
          if (relError(S, a, M, kind, [a[0] + mid * d[0], a[1] + mid * d[1]]) > tau) hi = mid;
          else lo = mid;
        }
        r = lo;
        break;
      }
      prev = rr;
    }
    out.push(r);
  }
  return out;
}

/** Contorno cerrado de la región de confianza, como polígono. */
export function profilePolygon(a: Vec2, prof: number[]): Vec2[] {
  return prof.map((r, k) => {
    const th = (2 * Math.PI * k) / N_DIR;
    return [a[0] + r * Math.cos(th), a[1] + r * Math.sin(th)] as Vec2;
  });
}

/* ------------------------------------------------------------------ */
/* Clasificación local                                                 */
/* ------------------------------------------------------------------ */

export function classifyEigs(l1: number, l2: number, tol = 0.02): { kind: 'min' | 'max' | 'saddle' | 'flat' | 'zero'; text: string } {
  const z1 = Math.abs(l1) < tol;
  const z2 = Math.abs(l2) < tol;
  if (z1 && z2) return { kind: 'zero', text: 'hessiano nulo: la curvatura no decide' };
  if (z1 || z2) return { kind: 'flat', text: 'semidefinido (valle plano): el hessiano no decide' };
  if (l1 > 0 && l2 > 0) return { kind: 'min', text: 'definido positivo: mínimo local' };
  if (l1 < 0 && l2 < 0) return { kind: 'max', text: 'definido negativo: máximo local' };
  return { kind: 'saddle', text: 'indefinido: silla' };
}

/** Contorno discontinuo de un disco (en coordenadas del gráfico), para marcar la región donde se dibuja el modelo. */
export function DiskOutline({ center, radius, color }: { center: Vec2; radius: number; color: string }) {
  const { sx, sy, unit } = usePlot();
  return createElement('circle', {
    cx: px(sx(center[0])),
    cy: px(sy(center[1])),
    r: px(Math.max(0, radius * unit)),
    fill: 'none',
    stroke: color,
    strokeWidth: 1.5,
    strokeDasharray: '5 4',
    opacity: 0.9,
  });
}
