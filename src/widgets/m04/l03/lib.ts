/*
  Utilidades de m04-l03: subconjuntos de un Ω finito como máscaras de bits, enumeración de vértices del politopo de
  probabilidades que coinciden con una de referencia sobre una familia, y cobertura de racionales por intervalos.
*/

export const N_PTS = 4; // Ω = {1, 2, 3, 4}
export const FULL = (1 << N_PTS) - 1;

export const members = (m: number): number[] => [...Array(N_PTS).keys()].filter((i) => (m >> i) & 1);
export const setLabel = (m: number): string => (m === 0 ? '∅' : `{${members(m).map((i) => i + 1).join(',')}}`);
/** la misma etiqueta para usar dentro de $...$ (las llaves de TeX agrupan y no se ven si no se escapan) */
export const setTex = (m: number): string => (m === 0 ? '\\emptyset' : `\\{${members(m).map((i) => i + 1).join(',')}\\}`);
export const massOf = (p: number[], m: number): number => members(m).reduce((s, i) => s + p[i], 0);

/** subconjuntos propios y no vacíos de Ω, ordenados por tamaño */
export const PROPER = [...Array(FULL - 1).keys()]
  .map((i) => i + 1)
  .sort((a, b) => members(a).length - members(b).length || a - b);

/** ¿es un π-sistema? (cerrada por intersecciones; el vacío cuenta siempre) */
export function isPiSystem(fam: number[]): boolean {
  for (const a of fam) for (const b of fam) {
    const c = a & b;
    if (c !== 0 && !fam.includes(c)) return false;
  }
  return true;
}

/** intersecciones que faltan para cerrar la familia */
export function closeUnderIntersection(fam: number[]): number[] {
  const s = new Set(fam);
  let grew = true;
  while (grew) {
    grew = false;
    for (const a of [...s]) for (const b of [...s]) {
      const c = a & b;
      if (c !== 0 && c !== FULL && !s.has(c)) {
        s.add(c);
        grew = true;
      }
    }
  }
  return [...s];
}

/** átomos de σ(fam): clases de puntos con la misma pertenencia a todos los conjuntos de la familia */
export function atomMasks(fam: number[]): number[] {
  const groups = new Map<string, number>();
  for (let i = 0; i < N_PTS; i++) {
    const key = fam.map((m) => (m >> i) & 1).join('');
    groups.set(key, (groups.get(key) ?? 0) | (1 << i));
  }
  return [...groups.values()];
}

/** los sucesos de σ(fam): uniones de átomos (distintas del vacío y de Ω) */
export function sigmaSets(fam: number[]): Set<number> {
  const at = atomMasks(fam);
  const out = new Set<number>();
  for (let s = 1; s < 1 << at.length; s++) {
    let u = 0;
    at.forEach((a, j) => {
      if ((s >> j) & 1) u |= a;
    });
    if (u !== FULL) out.add(u);
  }
  return out;
}

/** resuelve E p = b con p_i = 0 para i en Z; devuelve el único p o null si no hay solución única */
function solveOnSupport(rows: number[][], rhs: number[], zero: number): number[] | null {
  const free = [...Array(N_PTS).keys()].filter((i) => !((zero >> i) & 1));
  const nv = free.length;
  if (nv === 0) return null;
  const A = rows.map((r, k) => [...free.map((i) => r[i]), rhs[k]]);
  let rank = 0;
  for (let c = 0; c < nv; c++) {
    let piv = -1;
    let best = 1e-9;
    for (let r = rank; r < A.length; r++) if (Math.abs(A[r][c]) > best) { best = Math.abs(A[r][c]); piv = r; }
    if (piv < 0) return null; // columna sin pivote: no es única
    [A[rank], A[piv]] = [A[piv], A[rank]];
    const d = A[rank][c];
    for (let j = c; j <= nv; j++) A[rank][j] /= d;
    for (let r = 0; r < A.length; r++) {
      if (r === rank) continue;
      const f = A[r][c];
      if (Math.abs(f) > 0) for (let j = c; j <= nv; j++) A[r][j] -= f * A[rank][j];
    }
    rank++;
  }
  for (let r = rank; r < A.length; r++) if (Math.abs(A[r][nv]) > 1e-7) return null; // inconsistente
  const p = [0, 0, 0, 0];
  free.forEach((i, c) => (p[i] = A[c][nv]));
  return p;
}

/** vértices del politopo {p ≥ 0 : Σp = 1, p(B) = pRef(B) para B en fam} */
export function vertices(fam: number[], pRef: number[]): number[][] {
  const rows: number[][] = [[1, 1, 1, 1]];
  const rhs: number[] = [1];
  for (const m of fam) {
    rows.push([...Array(N_PTS).keys()].map((i) => (m >> i) & 1));
    rhs.push(massOf(pRef, m));
  }
  const out: number[][] = [];
  for (let z = 0; z < FULL; z++) {
    const p = solveOnSupport(rows, rhs, z);
    if (!p || p.some((x) => x < -1e-9)) continue;
    const q = p.map((x) => Math.max(0, x));
    if (!out.some((o) => o.every((x, i) => Math.abs(x - q[i]) < 1e-7))) out.push(q);
  }
  return out;
}

/* ------------------------------------------------------------------ */
/* Racionales de [0, 1] ordenados por denominador                      */
/* ------------------------------------------------------------------ */

const gcd = (a: number, b: number): number => (b === 0 ? a : gcd(b, a % b));

/** 0, 1, 1/2, 1/3, 2/3, 1/4, 3/4, ...: los racionales de [0, 1] hasta denominador Q, cada uno una vez */
export function rationals(Q: number): { p: number; q: number; x: number }[] {
  const out = [{ p: 0, q: 1, x: 0 }, { p: 1, q: 1, x: 1 }];
  for (let q = 2; q <= Q; q++) for (let p = 1; p < q; p++) if (gcd(p, q) === 1) out.push({ p, q, x: p / q });
  return out;
}

/** unión de intervalos [a, b] como lista disjunta y ordenada */
export function mergeIntervals(iv: [number, number][]): [number, number][] {
  const s = [...iv].sort((u, v) => u[0] - v[0]);
  const out: [number, number][] = [];
  for (const [a, b] of s) {
    const last = out[out.length - 1];
    if (last && a <= last[1]) last[1] = Math.max(last[1], b);
    else out.push([a, b]);
  }
  return out;
}
