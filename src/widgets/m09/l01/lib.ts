// Utilidades de m09-l01: formatos de coma flotante binarios genéricos (hasta 32 bits), redondeo al más
// cercano con empate al par, vecinos, ulp y desarrollo decimal exacto de un double con BigInt.
// Todo es exacto: los valores de formatos de hasta 32 bits caben sin error en un double de JavaScript.

export interface FloatFormat {
  key: string;
  label: string;
  /** bits del campo de exponente */
  ebits: number;
  /** bits de la fracción (mantisa almacenada, sin el bit implícito) */
  mbits: number;
  /** 'ieee': exponente todo a unos = ∞ o NaN. 'fn': sin infinitos y un único NaN (FP8 E4M3 de NVIDIA, Arm e Intel) */
  kind: 'ieee' | 'fn';
}

export const FMT: Record<string, FloatFormat> = {
  fp32: { key: 'fp32', label: 'binary32 (FP32)', ebits: 8, mbits: 23, kind: 'ieee' },
  fp16: { key: 'fp16', label: 'binary16 (FP16)', ebits: 5, mbits: 10, kind: 'ieee' },
  bf16: { key: 'bf16', label: 'bfloat16 (BF16)', ebits: 8, mbits: 7, kind: 'ieee' },
  e5m2: { key: 'e5m2', label: 'FP8 E5M2', ebits: 5, mbits: 2, kind: 'ieee' },
  e4m3: { key: 'e4m3', label: 'FP8 E4M3', ebits: 4, mbits: 3, kind: 'fn' },
};

export const bias = (f: FloatFormat) => 2 ** (f.ebits - 1) - 1;
export const nbits = (f: FloatFormat) => 1 + f.ebits + f.mbits;
export const emin = (f: FloatFormat) => 1 - bias(f);
export const emax = (f: FloatFormat) => (f.kind === 'ieee' ? 2 ** f.ebits - 2 : 2 ** f.ebits - 1) - bias(f);
/** mayor finito: en IEEE, (2 − 2^−m)·2^emax; en E4M3 el patrón de mantisa todo a unos con exponente máximo es NaN */
export const maxFinite = (f: FloatFormat) => (f.kind === 'ieee' ? (2 - 2 ** -f.mbits) : 2 - 2 ** (1 - f.mbits)) * 2 ** emax(f);
export const minNormal = (f: FloatFormat) => 2 ** emin(f);
export const minSub = (f: FloatFormat) => 2 ** (emin(f) - f.mbits);

export type FloatClass = 'zero' | 'subnormal' | 'normal' | 'inf' | 'nan';

export interface Decoded {
  sign: number;
  E: number;
  F: number;
  cls: FloatClass;
  value: number;
}

export function decode(bits: number, f: FloatFormat): Decoded {
  const m = f.mbits;
  const Emask = 2 ** f.ebits - 1;
  const sign = Math.floor(bits / 2 ** (f.ebits + m)) & 1;
  const E = Math.floor(bits / 2 ** m) & Emask;
  const F = bits % 2 ** m;
  const s = sign ? -1 : 1;
  if (E === Emask) {
    if (f.kind === 'ieee') return { sign, E, F, cls: F === 0 ? 'inf' : 'nan', value: F === 0 ? s * Infinity : NaN };
    if (F === 2 ** m - 1) return { sign, E, F, cls: 'nan', value: NaN };
  }
  if (E === 0) {
    if (F === 0) return { sign, E, F, cls: 'zero', value: sign ? -0 : 0 };
    return { sign, E, F, cls: 'subnormal', value: s * F * 2 ** (emin(f) - m) };
  }
  return { sign, E, F, cls: 'normal', value: s * (1 + F / 2 ** m) * 2 ** (E - bias(f)) };
}

/** exponente e con 2^e ≤ |x| < 2^(e+1), corrigiendo el posible error de Math.log2 */
export function exponentOf(x: number): number {
  const a = Math.abs(x);
  let e = Math.floor(Math.log2(a));
  if (2 ** e > a) e -= 1;
  else if (2 ** (e + 1) <= a) e += 1;
  return e;
}

/**
 * Redondeo al más cercano con empate al par. Se redondea con exponente ilimitado por arriba (y con el cuanto de los
 * subnormales por abajo); si el resultado supera el mayor finito, desborda: ±∞ en IEEE, NaN en E4M3 (como la
 * conversión sin saturación de PyTorch a float8_e4m3fn).
 */
export function roundTo(x: number, f: FloatFormat): number {
  if (Number.isNaN(x)) return NaN;
  if (!Number.isFinite(x)) return f.kind === 'ieee' ? x : NaN;
  if (x === 0) return x;
  const a = Math.abs(x);
  const e = Math.max(exponentOf(a), emin(f));
  const q = 2 ** (e - f.mbits);
  const n = a / q;
  let k = Math.floor(n);
  const r = n - k;
  if (r > 0.5 || (r === 0.5 && k % 2 === 1)) k += 1;
  const v = k * q;
  if (v > maxFinite(f)) return f.kind === 'ieee' ? Math.sign(x) * Infinity : NaN;
  return v === 0 ? (x < 0 ? -0 : 0) : Math.sign(x) * v;
}

/** patrón de bits (entero sin signo) de un valor representable en f */
export function bitsOf(v: number, f: FloatFormat): number {
  const m = f.mbits;
  const Emask = 2 ** f.ebits - 1;
  const signBit = v < 0 || Object.is(v, -0) ? 2 ** (f.ebits + m) : 0;
  if (Number.isNaN(v)) return f.kind === 'ieee' ? Emask * 2 ** m + 2 ** (m - 1) : Emask * 2 ** m + 2 ** m - 1;
  if (!Number.isFinite(v)) return signBit + Emask * 2 ** m;
  const a = Math.abs(v);
  if (a === 0) return signBit;
  const e = exponentOf(a);
  if (e < emin(f)) return signBit + Math.round(a / 2 ** (emin(f) - m));
  return signBit + (e + bias(f)) * 2 ** m + Math.round(a / 2 ** (e - m) - 2 ** m);
}

/** espaciado entre flotantes en la binada de x: ulp(x) = 2^(max(e, emin) − m) */
export function ulp(x: number, f: FloatFormat): number {
  if (!Number.isFinite(x)) return NaN;
  if (x === 0) return minSub(f);
  return 2 ** (Math.max(exponentOf(x), emin(f)) - f.mbits);
}

/** siguiente flotante hacia +∞ (null si no existe) */
export function nextUp(v: number, f: FloatFormat): number | null {
  if (Number.isNaN(v) || v === Infinity) return null;
  if (v === 0) return minSub(f);
  const b = bitsOf(v, f);
  const signMask = 2 ** (f.ebits + f.mbits);
  const nb = v > 0 ? b + 1 : b - 1;
  if (v < 0 && nb === signMask) return -0;
  const d = decode(nb, f);
  return d.cls === 'nan' ? null : d.value;
}

export function nextDown(v: number, f: FloatFormat): number | null {
  const u = nextUp(-v, f);
  return u === null ? null : -u;
}

/** binario de bits con relleno */
export function toBin(x: number, width: number): string {
  return x.toString(2).padStart(width, '0');
}

export function toHex(x: number, width: number): string {
  return '0x' + x.toString(16).toUpperCase().padStart(Math.ceil(width / 4), '0');
}

/* ------------------------------------------------------------------ */
/* Desarrollo decimal exacto con BigInt                                */
/* ------------------------------------------------------------------ */

/** descompone un double finito no nulo en M·2^E con M entero impar (o M = 0) */
export function doubleParts(x: number): { neg: boolean; M: bigint; E: number } {
  const buf = new DataView(new ArrayBuffer(8));
  buf.setFloat64(0, x);
  const hi = buf.getUint32(0);
  const lo = buf.getUint32(4);
  const neg = hi >>> 31 === 1;
  const Eb = (hi >>> 20) & 0x7ff;
  let M = (BigInt(hi & 0xfffff) << 32n) | BigInt(lo);
  let E: number;
  if (Eb === 0) E = -1074;
  else {
    M |= 1n << 52n;
    E = Eb - 1075;
  }
  if (M === 0n) return { neg, M, E: 0 };
  while ((M & 1n) === 0n) {
    M >>= 1n;
    E += 1;
  }
  return { neg, M, E };
}

/** cadena decimal exacta de M·2^E (M ≥ 0) */
export function exactDecimalMB(M: bigint, E: number): string {
  if (M === 0n) return '0';
  if (E >= 0) return (M << BigInt(E)).toString();
  const k = -E;
  const digits = (M * 5n ** BigInt(k)).toString().padStart(k + 1, '0');
  const ip = digits.slice(0, digits.length - k);
  const fp = digits.slice(digits.length - k).replace(/0+$/, '');
  return fp ? `${ip}.${fp}` : ip;
}

/** todas las cifras decimales del double x (finito) */
export function exactDecimal(x: number): string {
  if (!Number.isFinite(x)) return Number.isNaN(x) ? 'NaN' : x > 0 ? '∞' : '−∞';
  if (x === 0) return Object.is(x, -0) ? '−0' : '0';
  const { neg, M, E } = doubleParts(x);
  return (neg ? '−' : '') + exactDecimalMB(M, E);
}

/** abrevia una cadena decimal larga: primeras cifras … últimas, con el número total de cifras decimales */
export function abbrevDecimal(s: string, keep = 40): string {
  if (s.length <= keep + 6) return s;
  return `${s.slice(0, keep - 12)}…${s.slice(-10)}`;
}

/** formato compacto: científico si hace falta, con signo menos tipográfico */
export function sci(x: number, digits = 3): string {
  if (Number.isNaN(x)) return 'NaN';
  if (!Number.isFinite(x)) return x > 0 ? '∞' : '−∞';
  if (x === 0) return Object.is(x, -0) ? '−0' : '0';
  const a = Math.abs(x);
  if (a >= 1e-3 && a < 1e5) {
    const s = Number(x.toPrecision(digits + 1)).toString();
    return s.replace('-', '−');
  }
  const [m, e] = x.toExponential(digits).split('e');
  return `${m.replace('-', '−')}·10^${e.replace('+', '').replace('-', '−')}`;
}

/** potencia de dos como texto TeX: 2^{k} */
export const pow2tex = (k: number) => `2^{${k}}`;

/* ------------------------------------------------------------------ */
/* Racionales decimales exactos                                        */
/* ------------------------------------------------------------------ */

export interface Rational {
  num: bigint;
  den: bigint;
}

/** analiza un decimal positivo («0.1», «12.375», «1e-8», «3.5E2»); null si no es válido */
export function parseDecimal(s: string): Rational | null {
  const t = s.trim().replace(',', '.');
  const m = /^(\d*)(?:\.(\d*))?(?:[eE]([+-]?\d+))?$/.exec(t);
  if (!m || (m[1] === '' && (m[2] === undefined || m[2] === ''))) return null;
  const ip = m[1] || '0';
  const fp = m[2] ?? '';
  const ex = m[3] ? parseInt(m[3], 10) : 0;
  if (Math.abs(ex) > 40) return null;
  let num = BigInt(ip + fp);
  let den = 10n ** BigInt(fp.length);
  if (ex > 0) num *= 10n ** BigInt(ex);
  else if (ex < 0) den *= 10n ** BigInt(-ex);
  const g = gcd(num, den);
  return { num: num / g, den: den / g };
}

export function gcd(a: bigint, b: bigint): bigint {
  a = a < 0n ? -a : a;
  b = b < 0n ? -b : b;
  while (b) [a, b] = [b, a % b];
  return a || 1n;
}

/** redondeo al más cercano par de num/den a p bits significativos: M·2^E con 2^(p−1) ≤ M < 2^p (o M = 0) */
export function roundRational(r: Rational, p: number): { M: bigint; E: number; tie: boolean; up: boolean } {
  if (r.num === 0n) return { M: 0n, E: 0, tie: false, up: false };
  // e = floor(log2(num/den))
  let e = r.num.toString(2).length - r.den.toString(2).length;
  const ge = (k: number) => (k >= 0 ? r.num >= r.den << BigInt(k) : r.num << BigInt(-k) >= r.den);
  if (!ge(e)) e -= 1;
  const E = e - (p - 1);
  // M0 = floor(num/den · 2^−E), rem
  let N = r.num;
  let D = r.den;
  if (E < 0) N <<= BigInt(-E);
  else D <<= BigInt(E);
  let M = N / D;
  const rem = N - M * D;
  const twice = 2n * rem;
  const tie = twice === D;
  const up = twice > D || (tie && (M & 1n) === 1n);
  if (up) M += 1n;
  if (M === 1n << BigInt(p)) return { M: M >> 1n, E: E + 1, tie, up };
  return { M, E, tie, up };
}

/** convierte M·2^E a double (exacto si M < 2^53) */
export const mbToNumber = (M: bigint, E: number) => Number(M) * 2 ** E;

/** valor aproximado (double) de un racional con numerador y denominador grandes */
export function ratToNumber(num: bigint, den: bigint): number {
  if (num === 0n) return 0;
  const neg = num < 0n !== den < 0n;
  let a = num < 0n ? -num : num;
  let b = den < 0n ? -den : den;
  const sh = a.toString(2).length - b.toString(2).length - 60;
  if (sh > 0) b <<= BigInt(sh);
  else a <<= BigInt(-sh);
  const v = (Number(a / b) + Number(a % b) / Number(b)) * 2 ** sh;
  return neg ? -v : v;
}
