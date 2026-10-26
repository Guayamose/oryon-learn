// Utilidades numéricas ligeras para los widgets (en JS, sin dependencias).
// Para cálculo serio el usuario usa NumPy en las celdas; esto solo alimenta las visualizaciones.

export type Vec2 = [number, number];
export type Vec3 = [number, number, number];
export type Mat2 = [[number, number], [number, number]];

export const clamp = (x: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, x));
export const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
export const range = (n: number) => Array.from({ length: n }, (_, i) => i);
export const linspace = (a: number, b: number, n: number) => range(n).map((i) => (n === 1 ? a : a + ((b - a) * i) / (n - 1)));

export const add2 = (a: Vec2, b: Vec2): Vec2 => [a[0] + b[0], a[1] + b[1]];
export const sub2 = (a: Vec2, b: Vec2): Vec2 => [a[0] - b[0], a[1] - b[1]];
export const scale2 = (a: Vec2, s: number): Vec2 => [a[0] * s, a[1] * s];
export const dot2 = (a: Vec2, b: Vec2) => a[0] * b[0] + a[1] * b[1];
export const norm2 = (a: Vec2) => Math.hypot(a[0], a[1]);
export const cross2 = (a: Vec2, b: Vec2) => a[0] * b[1] - a[1] * b[0];
export const angle2 = (a: Vec2) => Math.atan2(a[1], a[0]);

export const matVec2 = (m: Mat2, v: Vec2): Vec2 => [m[0][0] * v[0] + m[0][1] * v[1], m[1][0] * v[0] + m[1][1] * v[1]];
export const matMul2 = (a: Mat2, b: Mat2): Mat2 => [
  [a[0][0] * b[0][0] + a[0][1] * b[1][0], a[0][0] * b[0][1] + a[0][1] * b[1][1]],
  [a[1][0] * b[0][0] + a[1][1] * b[1][0], a[1][0] * b[0][1] + a[1][1] * b[1][1]],
];
export const det2 = (m: Mat2) => m[0][0] * m[1][1] - m[0][1] * m[1][0];
export const transpose2 = (m: Mat2): Mat2 => [
  [m[0][0], m[1][0]],
  [m[0][1], m[1][1]],
];
export const inv2 = (m: Mat2): Mat2 | null => {
  const d = det2(m);
  if (Math.abs(d) < 1e-12) return null;
  return [
    [m[1][1] / d, -m[0][1] / d],
    [-m[1][0] / d, m[0][0] / d],
  ];
};
export const identity2 = (): Mat2 => [
  [1, 0],
  [0, 1],
];
export const rotation2 = (theta: number): Mat2 => [
  [Math.cos(theta), -Math.sin(theta)],
  [Math.sin(theta), Math.cos(theta)],
];
/** Interpolación lineal entre la identidad y m (para animar una transformación). */
export const lerpMat2 = (a: Mat2, b: Mat2, t: number): Mat2 => [
  [lerp(a[0][0], b[0][0], t), lerp(a[0][1], b[0][1], t)],
  [lerp(a[1][0], b[1][0], t), lerp(a[1][1], b[1][1], t)],
];

/** Autovalores de una 2x2 (pueden ser complejos). */
export function eig2(m: Mat2): { real: boolean; values: [number, number]; imag: number; vectors: [Vec2, Vec2] | null } {
  const tr = m[0][0] + m[1][1];
  const d = det2(m);
  const disc = tr * tr - 4 * d;
  if (disc < 0) return { real: false, values: [tr / 2, tr / 2], imag: Math.sqrt(-disc) / 2, vectors: null };
  const s = Math.sqrt(disc);
  const l1 = (tr + s) / 2;
  const l2 = (tr - s) / 2;
  const scale = Math.max(1, Math.abs(m[0][0]), Math.abs(m[0][1]), Math.abs(m[1][0]), Math.abs(m[1][1]));
  if (Math.abs(l1 - l2) < 1e-9 * scale) {
    // autovalor doble: si A = λI todo vector es propio (se devuelve la base canónica);
    // si no, A es defectiva y hay una sola dirección propia (se devuelve repetida)
    const a = m[0][0] - l1;
    const d = m[1][1] - l1;
    if (Math.abs(a) + Math.abs(m[0][1]) + Math.abs(m[1][0]) + Math.abs(d) < 1e-9 * scale)
      return { real: true, values: [l1, l2], imag: 0, vectors: [[1, 0], [0, 1]] };
    let v: Vec2 = Math.abs(m[0][1]) > Math.abs(m[1][0]) || Math.abs(a) > 1e-12 ? [-m[0][1], a] : [-d, m[1][0]];
    if (norm2(v) < 1e-12) v = [m[0][1] !== 0 ? 1 : 0, m[0][1] !== 0 ? 0 : 1];
    v = scale2(v, 1 / norm2(v));
    return { real: true, values: [l1, l2], imag: 0, vectors: [v, v] };
  }
  const vec = (l: number): Vec2 => {
    const a = m[0][0] - l;
    const b = m[0][1];
    const c = m[1][0];
    const dd = m[1][1] - l;
    let v: Vec2 = Math.abs(b) > 1e-12 || Math.abs(a) > 1e-12 ? [-b, a] : [-dd, c];
    if (norm2(v) < 1e-12) v = [1, 0];
    return scale2(v, 1 / norm2(v));
  };
  return { real: true, values: [l1, l2], imag: 0, vectors: [vec(l1), vec(l2)] };
}

/** SVD de una 2x2: m = U diag(s) Vᵀ con s1 >= s2 >= 0 y U, V ortogonales. */
export function svd2(m: Mat2): { U: Mat2; s: [number, number]; V: Mat2 } {
  const ata = matMul2(transpose2(m), m);
  const { values, vectors } = eig2(ata);
  const s1 = Math.sqrt(Math.max(values[0], 0));
  const s2 = Math.sqrt(Math.max(values[1], 0));
  const [v1, v2raw] = vectors ?? [
    [1, 0],
    [0, 1],
  ];
  const v2: Vec2 = cross2(v1, v2raw) < 0 ? [-v2raw[0], -v2raw[1]] : v2raw;
  const V: Mat2 = [
    [v1[0], v2[0]],
    [v1[1], v2[1]],
  ];
  const u1 = s1 > 1e-12 ? scale2(matVec2(m, v1), 1 / s1) : ([1, 0] as Vec2);
  let u2: Vec2 = s2 > 1e-12 ? scale2(matVec2(m, v2), 1 / s2) : ([-u1[1], u1[0]] as Vec2);
  if (s2 <= 1e-12) u2 = [-u1[1], u1[0]];
  const U: Mat2 = [
    [u1[0], u2[0]],
    [u1[1], u2[1]],
  ];
  return { U, s: [s1, s2], V };
}

/** Generador pseudoaleatorio con semilla (mulberry32): las visualizaciones deben ser reproducibles. */
export function rng(seed = 42) {
  let a = seed >>> 0;
  const next = () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  let spare: number | null = null;
  const normal = (mu = 0, sigma = 1) => {
    if (spare !== null) {
      const s = spare;
      spare = null;
      return mu + sigma * s;
    }
    let u = 0;
    let v = 0;
    while (u === 0) u = next();
    while (v === 0) v = next();
    const r = Math.sqrt(-2 * Math.log(u));
    spare = r * Math.sin(2 * Math.PI * v);
    return mu + sigma * r * Math.cos(2 * Math.PI * v);
  };
  return { uniform: next, normal, int: (lo: number, hi: number) => lo + Math.floor(next() * (hi - lo + 1)) };
}

/** Formato numérico compacto y estable para lecturas (punto decimal, como en el código). */
export function fmt(x: number, digits = 2): string {
  if (!Number.isFinite(x)) return x > 0 ? '∞' : x < 0 ? '−∞' : 'NaN';
  if (Math.abs(x) < 0.5 * 10 ** -digits) return (0).toFixed(digits);
  const s = x.toFixed(digits);
  return s.startsWith('-') ? `−${s.slice(1)}` : s;
}

/** Igual que fmt pero en sintaxis LaTeX (signo menos correcto). */
export function texNum(x: number, digits = 2): string {
  return fmt(x, digits).replace('−', '-');
}
