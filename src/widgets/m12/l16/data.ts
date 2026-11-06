/*
  Conjuntos de datos de los interactivos de m12-l16, todos generados con semilla (rng del kit). Las fórmulas del Swiss
  roll, la S y las lunas son las de sklearn.datasets (make_swiss_roll, make_s_curve, make_moons); los dígitos son el
  subconjunto de load_digits de digits.ts.
*/
import { rng } from '@/widgets/kit';
import { DIGITS, DIGIT_LABELS } from './digits';

export interface Dataset {
  X: number[][];
  /** parámetro intrínseco para colorear (o clase, si `classes`) */
  color: number[];
  classes: boolean;
  /** vista 2D de los datos originales (proyección oblicua si son 3D) */
  view: [number, number][];
  /** coordenadas intrínsecas verdaderas (abscisa de arco y altura), si se conocen */
  chart?: number[][];
}

/** Proyección oblicua fija de un punto 3D, para la vista previa. */
function oblique(p: number[], az = 0.6, el = 0.35): [number, number] {
  const [x, y, z] = p;
  const xr = Math.cos(az) * x + Math.sin(az) * z;
  const zr = -Math.sin(az) * x + Math.cos(az) * z;
  return [xr, Math.cos(el) * y - Math.sin(el) * zr];
}

/**
  Swiss roll de una vuelta: t uniforme en [π, 3π] y altura uniforme en [0, 8]. Es más corto y más bajo que el de
  sklearn (t en [1.5π, 4.5π], altura 21) para que unos 260 puntos lo muestreen sin atajos entre capas con k ≤ 15.
*/
export function swissRoll(n: number, seed = 1): Dataset {
  const r = rng(seed);
  const X: number[][] = [];
  const color: number[] = [];
  for (let i = 0; i < n; i++) {
    const t = Math.PI * (1 + 2 * r.uniform());
    const y = 8 * r.uniform();
    X.push([t * Math.cos(t), y, t * Math.sin(t)]);
    color.push(t);
  }
  // abscisa de arco de la espiral (t cos t, t sin t): ∫ √(1 + t²) dt
  const arc = (t: number) => 0.5 * (t * Math.sqrt(1 + t * t) + Math.asinh(t));
  return { X, color, classes: false, view: X.map((p) => [p[0] + 0.45 * (p[1] - 4), p[2] + 0.3 * (p[1] - 4)] as [number, number]), chart: X.map((p, i) => [arc(color[i]), p[1]]) };
}

export function sCurve(n: number, seed = 2): Dataset {
  const r = rng(seed);
  const X: number[][] = [];
  const color: number[] = [];
  for (let i = 0; i < n; i++) {
    const t = 3 * Math.PI * (r.uniform() - 0.5);
    X.push([Math.sin(t), 2 * r.uniform(), Math.sign(t) * (Math.cos(t) - 1)]);
    color.push(t);
  }
  // la curva (sin t, ±(cos t − 1)) tiene velocidad 1: t ya es la abscisa de arco
  return { X, color, classes: false, view: X.map((p) => [p[0] + 0.45 * (p[1] - 1), p[2] + 0.3 * (p[1] - 1)] as [number, number]), chart: X.map((p, i) => [color[i], p[1]]) };
}

export function moons(n: number, noise = 0.06, seed = 3): Dataset {
  const r = rng(seed);
  const X: number[][] = [];
  const color: number[] = [];
  const m = Math.floor(n / 2);
  for (let i = 0; i < n; i++) {
    const outer = i < m;
    const th = Math.PI * (outer ? i / (m - 1) : (i - m) / (n - m - 1));
    const p = outer ? [Math.cos(th), Math.sin(th)] : [1 - Math.cos(th), 1 - Math.sin(th) - 0.5];
    X.push([p[0] + noise * r.normal(), p[1] + noise * r.normal()]);
    color.push(outer ? 0 : 1);
  }
  return { X, color, classes: true, view: X.map((p) => [p[0], p[1]]) };
}

export function sphere(n: number, seed = 4): Dataset {
  const r = rng(seed);
  const X: number[][] = [];
  for (let i = 0; i < n; i++) {
    const v = [r.normal(), r.normal(), r.normal()];
    const s = Math.hypot(v[0], v[1], v[2]);
    X.push(v.map((c) => c / s));
  }
  return { X, color: X.map((p) => p[2]), classes: false, view: X.map((p) => oblique(p, 0.4, 0.5)) };
}

export function digits(): Dataset {
  const X = DIGITS.map((s) => Array.from(s, (c) => parseInt(c, 17)));
  const color = Array.from(DIGIT_LABELS, (c) => Number(c));
  return { X, color, classes: true, view: [] };
}

/** Rectángulo [0, L] × [0, 1] muestreado con una rejilla perturbada de unos n puntos. */
export function strip(L: number, n: number, seed = 5): number[][] {
  const r = rng(seed);
  const h = Math.sqrt(L / n);
  const nx = Math.max(2, Math.round(L / h));
  const ny = Math.max(2, Math.round(1 / h));
  const out: number[][] = [];
  for (let a = 0; a < nx; a++)
    for (let b = 0; b < ny; b++)
      out.push([((a + 0.5 + 0.6 * (r.uniform() - 0.5)) / nx) * L, (b + 0.5 + 0.6 * (r.uniform() - 0.5)) / ny]);
  return out;
}

/** Sector de corona 1 ≤ r ≤ 3, 0 ≤ θ ≤ π/2, uniforme en área. Devuelve puntos, ángulo y radio. */
export function sector(n: number, seed: number): { X: number[][]; ang: number[]; rad: number[] } {
  const r = rng(seed);
  const X: number[][] = [];
  const ang: number[] = [];
  const rad: number[] = [];
  for (let i = 0; i < n; i++) {
    const rr = Math.sqrt(1 + 8 * r.uniform());
    const a = (Math.PI / 2) * r.uniform();
    X.push([rr * Math.cos(a), rr * Math.sin(a)]);
    ang.push(a);
    rad.push(rr);
  }
  return { X, ang, rad };
}

/**
  Datos multiescala: 3 grupos en los vértices de un triángulo de lado `big`, cada uno con 3 subgrupos en los vértices
  de un triángulo de lado `small`, y m puntos gaussianos (desviación sig) por subgrupo.
*/
export function multiscale(big = 5, small = 2.2, sig = 0.3, m = 10, seed = 7): { X: number[][]; group: number[]; sub: number[] } {
  const r = rng(seed);
  const X: number[][] = [];
  const group: number[] = [];
  const sub: number[] = [];
  for (let g = 0; g < 3; g++) {
    const a = Math.PI / 2 + (2 * Math.PI * g) / 3;
    const C = [(big / Math.sqrt(3)) * Math.cos(a), (big / Math.sqrt(3)) * Math.sin(a)];
    for (let s = 0; s < 3; s++) {
      const b = -Math.PI / 2 + (2 * Math.PI * s) / 3 + a;
      const c = [C[0] + (small / Math.sqrt(3)) * Math.cos(b), C[1] + (small / Math.sqrt(3)) * Math.sin(b)];
      for (let i = 0; i < m; i++) {
        X.push([c[0] + sig * r.normal(), c[1] + sig * r.normal()]);
        group.push(g);
        sub.push(3 * g + s);
      }
    }
  }
  return { X, group, sub };
}

/**
  Arco de circunferencia (radio 1, 200°) con n puntos cuya abscisa de arco normalizada s ∈ [0, 1] sigue la densidad
  p(s) ∝ exp(−β s). Se toman los cuantiles (i + 1/2)/n, sin azar, para que se vea solo el efecto de la densidad.
*/
export function skewedArc(n: number, beta: number): { X: number[][]; s: number[] } {
  const s: number[] = [];
  for (let i = 0; i < n; i++) {
    const u = (i + 0.5) / n;
    s.push(beta < 1e-9 ? u : -Math.log(1 - u * (1 - Math.exp(-beta))) / beta);
  }
  const span = (200 * Math.PI) / 180;
  const X = s.map((v) => {
    const a = Math.PI / 2 + span / 2 - v * span;
    return [Math.cos(a), Math.sin(a)];
  });
  return { X, s };
}
