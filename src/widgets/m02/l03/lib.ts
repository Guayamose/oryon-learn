// Utilidades compartidas por los interactivos de m02-l03 (transformaciones lineales).
// Geometría 2D, catálogo de transformaciones con trayectorias de animación, coordenadas homogéneas
// y una interpolación de matrices que no deforma las rotaciones.
import { createElement, useEffect, useRef, useState } from 'react';
import { matMul2, matVec2, usePlot, type Mat2, type Vec2 } from '@/widgets/kit';

/* ------------------------------------------------------------------ */
/* Figuras                                                             */
/* ------------------------------------------------------------------ */

/** Letra F (asimétrica: delata reflexiones y giros), apoyada cerca del origen en el primer cuadrante. */
export const F_SHAPE: Vec2[] = (
  [
    [0, 0],
    [0.36, 0],
    [0.36, 0.62],
    [0.86, 0.62],
    [0.86, 0.92],
    [0.36, 0.92],
    [0.36, 1.28],
    [1.12, 1.28],
    [1.12, 1.6],
    [0, 1.6],
  ] as Vec2[]
).map(([x, y]) => [x + 0.3, y + 0.2] as Vec2);

/** Puntos del círculo unidad (cerrado). */
export const CIRCLE: Vec2[] = Array.from({ length: 97 }, (_, i) => {
  const t = (2 * Math.PI * i) / 96;
  return [Math.cos(t), Math.sin(t)] as Vec2;
});

export const applyPts = (m: Mat2, pts: Vec2[]): Vec2[] => pts.map((p) => matVec2(m, p));

/* ------------------------------------------------------------------ */
/* Matrices 2x2                                                        */
/* ------------------------------------------------------------------ */

export const I2: Mat2 = [
  [1, 0],
  [0, 1],
];

export const col = (m: Mat2, j: 0 | 1): Vec2 => [m[0][j], m[1][j]];
export const fromCols = (c1: Vec2, c2: Vec2): Mat2 => [
  [c1[0], c2[0]],
  [c1[1], c2[1]],
];
export const sub2m = (a: Mat2, b: Mat2): Mat2 => [
  [a[0][0] - b[0][0], a[0][1] - b[0][1]],
  [a[1][0] - b[1][0], a[1][1] - b[1][1]],
];
export const fro2 = (m: Mat2) => Math.hypot(m[0][0], m[0][1], m[1][0], m[1][1]);
export const tr2 = (m: Mat2) => m[0][0] + m[1][1];
export const mul2 = (...ms: Mat2[]): Mat2 => ms.reduce((acc, m) => matMul2(acc, m), I2);

const wrapAngle = (d: number) => {
  let x = d;
  while (x > Math.PI) x -= 2 * Math.PI;
  while (x < -Math.PI) x += 2 * Math.PI;
  return x;
};

/** Interpola un vector en polares (ángulo por el camino corto y longitud lineal): las rotaciones no encogen. */
export function lerpPolar(a: Vec2, b: Vec2, t: number): Vec2 {
  const ra = Math.hypot(a[0], a[1]);
  const rb = Math.hypot(b[0], b[1]);
  if (ra < 1e-9 && rb < 1e-9) return [0, 0];
  const aa = ra < 1e-9 ? Math.atan2(b[1], b[0]) : Math.atan2(a[1], a[0]);
  const ab = rb < 1e-9 ? aa : Math.atan2(b[1], b[0]);
  const d = wrapAngle(ab - aa);
  // giro de casi 180 grados: mejor en línea recta (un "volteo" se ve como tal)
  if (Math.abs(Math.abs(d) - Math.PI) < 0.02) return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
  const r = ra + (rb - ra) * t;
  const ang = aa + d * t;
  return [r * Math.cos(ang), r * Math.sin(ang)];
}

/** Interpolación de matrices columna a columna en polares. */
export const lerpMatPolar = (a: Mat2, b: Mat2, t: number): Mat2 => fromCols(lerpPolar(col(a, 0), col(b, 0), t), lerpPolar(col(a, 1), col(b, 1), t));

const prefersReducedMotion = () => typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

const easeInOut = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2);

/**
 * Transición suave de una matriz a otra (interpolación polar por columnas).
 * Devuelve la matriz que hay que dibujar en cada fotograma.
 */
export function useMatTween(target: Mat2, duration = 520, interp: (a: Mat2, b: Mat2, t: number) => Mat2 = lerpMatPolar): Mat2 {
  const [shown, setShown] = useState<Mat2>(target);
  const cur = useRef<Mat2>(target);
  const key = target.flat().join(',');
  useEffect(() => {
    const from = cur.current;
    if (prefersReducedMotion() || duration <= 0) {
      cur.current = target;
      setShown(target);
      return;
    }
    const start = performance.now();
    let raf = 0;
    const tick = (now: number) => {
      const t = Math.min(1, (now - start) / duration);
      const m = interp(from, target, easeInOut(t));
      cur.current = m;
      setShown(m);
      if (t < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [key, duration]); // eslint-disable-line react-hooks/exhaustive-deps
  return shown;
}

/* ------------------------------------------------------------------ */
/* Catálogo de transformaciones del plano                              */
/* ------------------------------------------------------------------ */

export type Kind = 'rotation' | 'shear' | 'shearV' | 'scale' | 'uniform' | 'reflection' | 'projection';

export const KIND_ORDER: Kind[] = ['rotation', 'shear', 'shearV', 'scale', 'uniform', 'reflection', 'projection'];

export interface KindSpec {
  label: string;
  /** símbolo del parámetro (TeX) */
  param: string;
  min: number;
  max: number;
  step: number;
  def: number;
  /** formato del parámetro para el deslizador */
  fmt: (v: number) => string;
  /** matriz final */
  mat: (p: number) => Mat2;
  /** trayectoria de animación de la identidad (s = 0) a la matriz (s = 1) */
  path: (p: number, s: number) => Mat2;
}

const deg = (d: number) => (d * Math.PI) / 180;
export const rot = (theta: number): Mat2 => [
  [Math.cos(theta), -Math.sin(theta)],
  [Math.sin(theta), Math.cos(theta)],
];
/** Reflexión respecto a la recta que forma un ángulo phi con el eje x: H = 2uuᵀ − I. */
export const reflect = (phi: number): Mat2 => [
  [Math.cos(2 * phi), Math.sin(2 * phi)],
  [Math.sin(2 * phi), -Math.cos(2 * phi)],
];
/** Proyección ortogonal sobre la recta de ángulo phi: P = uuᵀ. */
export const project = (phi: number): Mat2 => {
  const c = Math.cos(phi);
  const s = Math.sin(phi);
  return [
    [c * c, c * s],
    [c * s, s * s],
  ];
};
/** I − s·k·nnᵀ con n normal a la recta de ángulo phi: s = 1 proyecta (k = 1) o refleja (k = 2). */
const towardsLine = (phi: number, k: number, s: number): Mat2 => {
  const n: Vec2 = [-Math.sin(phi), Math.cos(phi)];
  return [
    [1 - s * k * n[0] * n[0], -s * k * n[0] * n[1]],
    [-s * k * n[0] * n[1], 1 - s * k * n[1] * n[1]],
  ];
};

const fmtDeg = (v: number) => `${Math.round(v)}°`;
const fmt2 = (v: number) => (Math.abs(v) < 0.005 ? '0.00' : v.toFixed(2).replace('-', '−'));

export const KINDS: Record<Kind, KindSpec> = {
  rotation: {
    label: 'Rotación',
    param: '\\theta',
    min: -180,
    max: 180,
    step: 5,
    def: 30,
    fmt: fmtDeg,
    mat: (p) => rot(deg(p)),
    path: (p, s) => rot(deg(p) * s),
  },
  shear: {
    label: 'Cizalla horizontal',
    param: 'k',
    min: -2,
    max: 2,
    step: 0.1,
    def: 1,
    fmt: fmt2,
    mat: (p) => [
      [1, p],
      [0, 1],
    ],
    path: (p, s) => [
      [1, p * s],
      [0, 1],
    ],
  },
  shearV: {
    label: 'Cizalla vertical',
    param: 'k',
    min: -2,
    max: 2,
    step: 0.1,
    def: 0.5,
    fmt: fmt2,
    mat: (p) => [
      [1, 0],
      [p, 1],
    ],
    path: (p, s) => [
      [1, 0],
      [p * s, 1],
    ],
  },
  scale: {
    label: 'Escalado horizontal',
    param: 'a',
    min: -2,
    max: 2.5,
    step: 0.1,
    def: 2,
    fmt: fmt2,
    mat: (p) => [
      [p, 0],
      [0, 1],
    ],
    path: (p, s) => [
      [1 + (p - 1) * s, 0],
      [0, 1],
    ],
  },
  uniform: {
    label: 'Escalado uniforme',
    param: 'c',
    min: -2,
    max: 2,
    step: 0.1,
    def: 1.5,
    fmt: fmt2,
    mat: (p) => [
      [p, 0],
      [0, p],
    ],
    path: (p, s) => [
      [1 + (p - 1) * s, 0],
      [0, 1 + (p - 1) * s],
    ],
  },
  reflection: {
    label: 'Reflexión',
    param: '\\varphi',
    min: -90,
    max: 90,
    step: 5,
    def: 0,
    fmt: fmtDeg,
    mat: (p) => reflect(deg(p)),
    path: (p, s) => towardsLine(deg(p), 2, s),
  },
  projection: {
    label: 'Proyección',
    param: '\\varphi',
    min: -90,
    max: 90,
    step: 5,
    // 30°: con 0° las fibras serían verticales y se confundirían con los bordes de la F
    def: 30,
    fmt: fmtDeg,
    mat: (p) => project(deg(p)),
    path: (p, s) => towardsLine(deg(p), 1, s),
  },
};

/* ------------------------------------------------------------------ */
/* Formato                                                             */
/* ------------------------------------------------------------------ */

/** Número para TeX: fijo a `digits` decimales, sin "−0.00". */
export function tn(x: number, digits = 2): string {
  if (!Number.isFinite(x)) return '\\infty';
  const s = Math.abs(x) < 0.5 * 10 ** -digits ? (0).toFixed(digits) : x.toFixed(digits);
  return s;
}

/** Matriz en TeX (bmatrix) con un número fijo de decimales. */
export function texM(m: number[][], digits = 2): string {
  return `\\begin{bmatrix} ${m.map((r) => r.map((v) => tn(v, digits)).join(' & ')).join(' \\\\ ')} \\end{bmatrix}`;
}

/** Vector (x, y) para lecturas de texto con el signo menos tipográfico. */
export function pair(v: Vec2, digits = 2): string {
  const f = (x: number) => (Math.abs(x) < 0.5 * 10 ** -digits ? (0).toFixed(digits) : x.toFixed(digits)).replace('-', '−');
  return `(${f(v[0])}, ${f(v[1])})`;
}

/* ------------------------------------------------------------------ */
/* Coordenadas homogéneas (3x3)                                        */
/* ------------------------------------------------------------------ */

export type Mat3 = [[number, number, number], [number, number, number], [number, number, number]];

export const mul3 = (a: Mat3, b: Mat3): Mat3 =>
  [0, 1, 2].map((i) => [0, 1, 2].map((j) => a[i][0] * b[0][j] + a[i][1] * b[1][j] + a[i][2] * b[2][j])) as Mat3;

/** Aplica una matriz homogénea a un punto (w = 1) o a una dirección (w = 0). */
export const apply3 = (m: Mat3, p: Vec2, w = 1): Vec2 => [m[0][0] * p[0] + m[0][1] * p[1] + m[0][2] * w, m[1][0] * p[0] + m[1][1] * p[1] + m[1][2] * w];

/** Articulación de un brazo plano: girar theta y avanzar L a lo largo del eslabón girado, [R(θ)  R(θ)(L,0)ᵀ; 0 0 1]. */
export const joint = (theta: number, L: number): Mat3 => {
  const c = Math.cos(theta);
  const s = Math.sin(theta);
  return [
    [c, -s, L * c],
    [s, c, L * s],
    [0, 0, 1],
  ];
};

/* ------------------------------------------------------------------ */
/* Autovectores reales de una 2x2 (para el panel de cambio de base)    */
/* ------------------------------------------------------------------ */

/** Direcciones reales que la matriz solo estira (ángulos en [0, π)), con su factor; vacío si no hay. */
export function invariantDirections(m: Mat2): { angle: number; lambda: number }[] {
  const a = m[0][0];
  const b = m[0][1];
  const c = m[1][0];
  const d = m[1][1];
  const tr = a + d;
  const det = a * d - b * c;
  const disc = tr * tr - 4 * det;
  if (disc < -1e-12) return [];
  const s = Math.sqrt(Math.max(0, disc));
  const lams = s < 1e-9 ? [tr / 2] : [(tr + s) / 2, (tr - s) / 2];
  const out: { angle: number; lambda: number }[] = [];
  for (const l of lams) {
    // núcleo de (A − λI): filas (a−λ, b) y (c, d−λ)
    const r1: Vec2 = [a - l, b];
    const r2: Vec2 = [c, d - l];
    const r = Math.hypot(...r1) >= Math.hypot(...r2) ? r1 : r2;
    if (Math.hypot(...r) < 1e-9) {
      // A = λI: toda dirección es invariante; se devuelven los ejes
      out.push({ angle: 0, lambda: l }, { angle: Math.PI / 2, lambda: l });
      continue;
    }
    let ang = Math.atan2(r[0], -r[1]); // ángulo de (−r1, r0), ortogonal a la fila r
    ang = ((ang % Math.PI) + Math.PI) % Math.PI;
    out.push({ angle: ang, lambda: l });
  }
  return out;
}

/** Desplazamiento en píxeles para colocar la etiqueta de un vector más allá de su punta (no tapa el trazo). */
export function tipOffset(v: Vec2, px = 20): Vec2 {
  const n = Math.hypot(v[0], v[1]);
  if (n < 1e-9) return [12, -12];
  return [(v[0] / n) * px, (-v[1] / n) * px];
}

/**
 * Desplazamiento en píxeles perpendicular a un vector, junto a su punta: k > 0 a su izquierda (sentido antihorario),
 * k < 0 a su derecha. La componente horizontal se alarga un poco porque las etiquetas son más anchas que altas.
 */
export function sideOffset(v: Vec2, k: number, widthPad = 10): Vec2 {
  const n = Math.hypot(v[0], v[1]);
  if (n < 1e-9) return [12, -12];
  // normal izquierda (−v₂, v₁) en coordenadas matemáticas; en píxeles el eje y apunta hacia abajo
  const px = -v[1] / n;
  const py = -v[0] / n;
  return [px * (k + Math.sign(k) * widthPad * Math.abs(px)), py * k];
}

/**
 * Etiquetas de dos columnas que pueden quedar casi paralelas: si apuntan hacia lados distintos, cada una va más allá de
 * su punta; si son casi paralelas y del mismo sentido, se separan a lados opuestos para no taparse.
 */
export function pairOffsets(c1: Vec2, c2: Vec2, px = 22): [Vec2, Vec2] {
  const n1 = Math.hypot(c1[0], c1[1]);
  const n2 = Math.hypot(c2[0], c2[1]);
  if (n1 < 1e-9 || n2 < 1e-9) return [tipOffset(c1, px), tipOffset(c2, px)];
  const cr = c1[0] * c2[1] - c1[1] * c2[0];
  const dt = c1[0] * c2[0] + c1[1] * c2[1];
  if (Math.abs(cr) / (n1 * n2) > 0.35 || dt < 0) return [tipOffset(c1, px), tipOffset(c2, px)];
  const s = Math.sign(cr) || 1;
  // c₂ está en sentido antihorario respecto a c₁ (s > 0): c₁ a su derecha y c₂ a su izquierda
  return [sideOffset(c1, -s * px), sideOffset(c2, s * px)];
}

/** true en pantallas estrechas (móvil): los planos acercan el dominio y quitan rótulos secundarios. */
export function useNarrow(query = '(max-width: 560px)'): boolean {
  const [narrow, setNarrow] = useState(false);
  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return;
    const mq = window.matchMedia(query);
    const f = () => setNarrow(mq.matches);
    f();
    mq.addEventListener?.('change', f);
    return () => mq.removeEventListener?.('change', f);
  }, [query]);
  return narrow;
}

/**
 * Imagen de la cuadrícula del plano bajo una matriz 2×2 (como TransformedGrid del kit), dibujada con dos trazados
 * y stroke-opacity en lugar de una línea con opacidad propia por cada recta: menos elementos que pintar y sin las
 * franjas oscuras que la composición de decenas de grupos translúcidos producía en el tema oscuro.
 */
export function LinearGrid({ matrix, step = 1, extent = 12, color = 'var(--viz-1)', opacity = 0.35, width = 1 }: { matrix: Mat2; step?: number; extent?: number; color?: string; opacity?: number; width?: number }) {
  const { sx, sy } = usePlot();
  const lines: string[] = [];
  const axes: string[] = [];
  const seg = (p: Vec2, q: Vec2) => {
    const a = matVec2(matrix, p);
    const b = matVec2(matrix, q);
    return `M${sx(a[0]).toFixed(1)},${sy(a[1]).toFixed(1)}L${sx(b[0]).toFixed(1)},${sy(b[1]).toFixed(1)}`;
  };
  for (let k = -extent; k <= extent + 1e-9; k += step) {
    const out = Math.abs(k) < 1e-9 ? axes : lines;
    out.push(seg([k, -extent], [k, extent]), seg([-extent, k], [extent, k]));
  }
  return createElement(
    'g',
    { 'aria-hidden': 'true', fill: 'none', stroke: color },
    createElement('path', { d: lines.join(''), strokeWidth: width, strokeOpacity: opacity }),
    createElement('path', { d: axes.join(''), strokeWidth: width * 2, strokeOpacity: Math.min(1, opacity * 2) }),
  );
}
