/*
  Utilidades de los interactivos de m09-l02 (errores de redondeo).
  - Redondeo exacto a formatos binarios de p bits (float16, bfloat16, float32) desde un double.
  - Bits de un float32, exponente binario exacto.
  - Formato científico con signo menos tipográfico.
  - Aritmética decimal de precisión fija con BigInt (para ver las cifras de cos x).
  - Varianza exacta de un conjunto de doubles (BigInt) como referencia.
*/
import { useEffect, useState } from 'react';

export type Fmt = 'f64' | 'f32' | 'f16' | 'bf16';

export const FMT_LABEL: Record<Fmt, string> = { f64: 'float64', f32: 'float32', f16: 'float16', bf16: 'bfloat16' };

/** Parámetros IEEE: p bits de significando (con el implícito), exponentes mínimo y máximo normales. */
export const FMT_SPEC: Record<Fmt, { p: number; emin: number; emax: number }> = {
  f64: { p: 53, emin: -1022, emax: 1023 },
  f32: { p: 24, emin: -126, emax: 127 },
  f16: { p: 11, emin: -14, emax: 15 },
  bf16: { p: 8, emin: -126, emax: 127 },
};

/** Unidad de redondeo u = 2^-p. */
export const unitRoundoff = (f: Fmt) => 2 ** -FMT_SPEC[f].p;

/** Mayor finito del formato: (2 − 2^(1−p)) · 2^emax. */
export const fmtMax = (f: Fmt) => {
  const { p, emax } = FMT_SPEC[f];
  return (2 - 2 ** (1 - p)) * 2 ** emax;
};

/** Exponente binario exacto e = ⌊log2 |x|⌋ (x finito y no nulo). */
export function exponent2(x: number): number {
  const a = Math.abs(x);
  let e = Math.floor(Math.log2(a));
  if (2 ** e > a) e -= 1;
  if (2 ** (e + 1) <= a) e += 1;
  return e;
}

/** Redondeo al par más cercano (half to even) de un double que es exactamente representable como y·2^k. */
function roundHalfEven(y: number): number {
  const r = Math.round(y);
  // Math.round redondea las mitades hacia +∞: corrige los empates a par
  if (Math.abs(y - Math.trunc(y)) === 0.5) {
    const lo = Math.floor(y);
    return lo % 2 === 0 ? lo : lo + 1;
  }
  return r;
}

/**
 * Redondea un double al formato f con redondeo al más cercano, empates a par, subnormales graduales y
 * desbordamiento a ±∞. Es exacto: x / 2^(e−p+1) es exacto en double porque solo cambia el exponente.
 * Para float32 coincide con Math.fround.
 */
export function roundTo(x: number, f: Fmt): number {
  if (f === 'f64' || !Number.isFinite(x) || x === 0) return x;
  if (f === 'f32') return Math.fround(x);
  const { p, emin, emax } = FMT_SPEC[f];
  const e = Math.max(exponent2(x), emin);
  const q = 2 ** (e - p + 1);
  const r = roundHalfEven(x / q) * q;
  if (Math.abs(r) >= 2 ** (emax + 1)) return x > 0 ? Infinity : -Infinity;
  return r === 0 ? (x < 0 ? -0 : 0) : r;
}

/** Operaciones redondeadas al formato: el modelo estándar fl(x ∘ y) = (x ∘ y)(1 + δ). */
export const opsFor = (f: Fmt) => ({
  r: (x: number) => roundTo(x, f),
  add: (a: number, b: number) => roundTo(a + b, f),
  sub: (a: number, b: number) => roundTo(a - b, f),
  mul: (a: number, b: number) => roundTo(a * b, f),
  div: (a: number, b: number) => roundTo(a / b, f),
  exp: (a: number) => roundTo(Math.exp(a), f),
  log: (a: number) => roundTo(Math.log(a), f),
  log1p: (a: number) => roundTo(Math.log1p(a), f),
});

/* ------------------------------------------------------------------ */
/* Bits de float32                                                     */
/* ------------------------------------------------------------------ */

const F32 = new Float32Array(1);
const U32 = new Uint32Array(F32.buffer);

/** Bits de un float32: signo, exponente sin sesgo y los 24 bits del significando (con el implícito). */
export function f32Parts(x: number): { sign: number; e: number; bits: number[] } | null {
  F32[0] = x;
  const b = U32[0];
  const sign = b >>> 31;
  const ebits = (b >>> 23) & 0xff;
  const frac = b & 0x7fffff;
  if (ebits === 0xff) return null;
  if (ebits === 0 && frac === 0) return { sign, e: 0, bits: [] };
  const lead = ebits === 0 ? 0 : 1;
  const e = ebits === 0 ? -126 : ebits - 127;
  const bits = [lead];
  for (let i = 22; i >= 0; i--) bits.push((frac >>> i) & 1);
  return { sign, e, bits };
}

/** Peso 2^k de cada bit puesto de un float32 (lista de exponentes k de los bits que valen 1). */
export function f32SetBits(x: number): number[] {
  const p = f32Parts(x);
  if (!p || !p.bits.length) return [];
  const out: number[] = [];
  p.bits.forEach((b, i) => {
    if (b) out.push(p.e - i);
  });
  return out;
}

/* ------------------------------------------------------------------ */
/* Formato                                                             */
/* ------------------------------------------------------------------ */

/** Científico compacto con signo menos tipográfico: 1.2e−8. */
export function sci(x: number, digits = 2): string {
  if (Number.isNaN(x)) return 'NaN';
  if (!Number.isFinite(x)) return x > 0 ? '∞' : '−∞';
  if (x === 0) return '0';
  const a = Math.abs(x);
  if (a >= 1e-3 && a < 1e5) {
    const s = Number(x.toPrecision(digits + 1)).toString();
    return s.replace('-', '−');
  }
  const [m, e] = x.toExponential(digits).split('e');
  return `${m.replace('-', '−')}e${e.replace('+', '').replace('-', '−')}`;
}

/** Número con muchas cifras significativas y signo menos tipográfico. */
export function sig(x: number, digits = 6): string {
  if (Number.isNaN(x)) return 'NaN';
  if (!Number.isFinite(x)) return x > 0 ? '∞' : '−∞';
  const a = Math.abs(x);
  const s = a !== 0 && (a < 1e-4 || a >= 1e7) ? x.toExponential(digits - 1) : x.toPrecision(digits);
  return s.replace('e+', 'e').replace(/-/g, '−');
}

/* ------------------------------------------------------------------ */
/* Decimales exactos con BigInt                                        */
/* ------------------------------------------------------------------ */

export const DEC = 60; // cifras decimales de la aritmética de precisión fija
const SCALE = 10n ** BigInt(DEC);

/** Valor exacto de un double finito como m · 2^e con m entero (BigInt). */
export function doubleToRational(x: number): { m: bigint; e: number } {
  if (x === 0) return { m: 0n, e: 0 };
  const e0 = exponent2(x);
  const e = Math.max(e0, -1022) - 52;
  const m = BigInt(Math.round(x / 2 ** e)); // exacto: x / 2^e es un entero de 53 bits
  return { m, e };
}

/** Double → entero escalado por 10^DEC (truncado hacia cero; el error es < 10^−DEC). */
export function toFixedBig(x: number): bigint {
  const { m, e } = doubleToRational(x);
  return e >= 0 ? m * (1n << BigInt(e)) * SCALE : (m * SCALE) / (1n << BigInt(-e));
}

/** cos x en precisión fija por su serie de Taylor (|x| ≤ 1): resultado escalado por 10^DEC. */
export function cosFixed(x: number): bigint {
  const X = toFixedBig(x);
  const X2 = (X * X) / SCALE;
  let term = SCALE;
  let sum = SCALE;
  for (let j = 1; j < 60; j++) {
    term = -(term * X2) / SCALE / BigInt((2 * j - 1) * (2 * j));
    if (term === 0n) break;
    sum += term;
  }
  return sum;
}

/** Cifras decimales de un número en [0, 2) escalado por 10^DEC: «d.dddd…» con nd cifras tras el punto. */
export function fixedDigits(v: bigint, nd: number): { int: string; frac: string } {
  const neg = v < 0n;
  const a = neg ? -v : v;
  const ip = a / SCALE;
  const fp = (a % SCALE).toString().padStart(DEC, '0').slice(0, nd);
  return { int: (neg ? '−' : '') + ip.toString(), frac: fp };
}

/* ------------------------------------------------------------------ */
/* Varianza exacta                                                     */
/* ------------------------------------------------------------------ */

/** Varianza poblacional exacta (S / n) de doubles finitos, calculada con enteros y redondeada al final. */
export function exactVariance(xs: ArrayLike<number>): number {
  const n = xs.length;
  const parts = Array.from({ length: n }, (_, i) => doubleToRational(xs[i]));
  const E = Math.min(...parts.map((p) => (p.m === 0n ? Infinity : p.e)));
  if (!Number.isFinite(E)) return 0;
  let s1 = 0n;
  let s2 = 0n;
  for (const p of parts) {
    const X = p.m << BigInt(p.e - E);
    s1 += X;
    s2 += X * X;
  }
  const num = BigInt(n) * s2 - s1 * s1; // n² · var · 2^(−2E)
  return bigToNumber(num) / (n * n) * 2 ** (2 * E);
}

/** BigInt → double sin desbordar el paso intermedio (num puede tener cientos de bits). */
function bigToNumber(v: bigint): number {
  if (v === 0n) return 0;
  const neg = v < 0n;
  let a = neg ? -v : v;
  let shift = 0;
  const bits = a.toString(2).length;
  if (bits > 1000) {
    shift = bits - 1000;
    a >>= BigInt(shift);
  }
  const r = Number(a) * 2 ** shift;
  return neg ? -r : r;
}

/* ------------------------------------------------------------------ */
/* Hidratación                                                         */
/* ------------------------------------------------------------------ */


/**
 * true solo en el navegador, tras montar. Las curvas de error de redondeo dependen del último bit de Math.cos,
 * Math.log...: Node (SSR) y el navegador pueden diferir en ese bit y React avisaría de una discrepancia de
 * hidratación. Lo que depende de ese bit se dibuja solo en el cliente.
 */
export function useMounted(): boolean {
  const [m, setM] = useState(false);
  useEffect(() => setM(true), []);
  return m;
}
