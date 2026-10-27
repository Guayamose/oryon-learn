// Formato de cantidades para lecturas y etiquetas de widgets: signo menos tipográfico, sin «−0», unidades legibles.

/** Número con `digits` decimales, signo menos tipográfico y sin «−0». */
export function num(x: number, digits = 2): string {
  if (!Number.isFinite(x)) return x > 0 ? '∞' : x < 0 ? '−∞' : 'NaN';
  const r = Number(x.toFixed(digits));
  const v = Object.is(r, -0) || Math.abs(r) < 0.5 * 10 ** -digits ? 0 : r;
  return v.toFixed(digits).replace('-', '−');
}

/** Porcentaje a partir de una fracción: 0.153 → «15.3 %». */
export const pct = (f: number, digits = 1) => `${num(100 * f, digits)} %`;

/** Tres cifras significativas como mucho: 123, 12.3, 1.23. */
const sig3 = (v: number) => num(v, Math.abs(v) >= 100 ? 0 : Math.abs(v) >= 10 ? 1 : 2);

/** Duración en segundos con la unidad más legible: ns, µs, ms o s. */
export function fmtTime(seconds: number): string {
  if (!Number.isFinite(seconds)) return '∞';
  const a = Math.abs(seconds);
  if (a < 1e-6) return `${sig3(seconds * 1e9)} ns`;
  if (a < 1e-3) return `${sig3(seconds * 1e6)} µs`;
  if (a < 1) return `${sig3(seconds * 1e3)} ms`;
  return `${sig3(seconds)} s`;
}

/** Bytes en unidades binarias: B, KiB, MiB, GiB, TiB. */
export function fmtBytes(b: number): string {
  const units = ['B', 'KiB', 'MiB', 'GiB', 'TiB'];
  let k = 0;
  let v = b;
  while (Math.abs(v) >= 1024 && k < units.length - 1) {
    v /= 1024;
    k++;
  }
  return k === 0 ? `${num(v, 0)} B` : `${sig3(v)} ${units[k]}`;
}

/** Recuento grande compacto: 950, 12.3 k, 124 M, 1.30 B (mil millones, como en «7B parámetros»). */
export function fmtCount(n: number): string {
  const a = Math.abs(n);
  if (a >= 1e9) return `${sig3(n / 1e9)} B`;
  if (a >= 1e6) return `${sig3(n / 1e6)} M`;
  if (a >= 1e4) return `${sig3(n / 1e3)} k`;
  return num(n, 0);
}
