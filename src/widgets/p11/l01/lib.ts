/* Utilidades de los interactivos de p11-l01. */

/** Signo menos tipográfico y número fijo de decimales. */
export function fmt(x: number, digits = 2): string {
  if (!Number.isFinite(x)) return 'n/d';
  const s = x.toFixed(digits);
  return (s.startsWith('-') && Number(s) !== 0 ? '−' + s.slice(1) : s.replace(/^-/, ''));
}

/** Con signo explícito: +1.20 o −0.35. */
export function signed(x: number, digits = 2): string {
  const s = fmt(x, digits);
  return s.startsWith('−') || Number(x.toFixed(digits)) === 0 ? s : '+' + s;
}

/** Token visible: espacio inicial como ·, salto de línea como ↵. */
export const visible = (s: string) => s.replace(/ /g, '·').replace(/\n/g, '↵').replace(/\t/g, '⇥');

/** Decodifica base64 a bytes (en SSR y en el navegador). */
export function b64bytes(b64: string): Uint8Array {
  if (typeof atob === 'function') {
    const bin = atob(b64);
    const out = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
    return out;
  }
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const B = (globalThis as any).Buffer;
  return new Uint8Array(B.from(b64, 'base64'));
}

/** Índice del triángulo inferior (fila i, columna j ≤ i) en el orden de torch.tril_indices. */
export const triIndex = (i: number, j: number) => (i * (i + 1)) / 2 + j;

/** Interpolación lineal en una rampa de colores hexadecimales o rgb(). */
function parse(c: string): [number, number, number] {
  const s = c.trim();
  if (s.startsWith('#')) {
    const h = s.length === 4 ? s.slice(1).split('').map((x) => x + x).join('') : s.slice(1, 7);
    return [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16)];
  }
  const m = s.match(/[\d.]+/g);
  return m ? [Number(m[0]), Number(m[1]), Number(m[2])] : [128, 128, 128];
}
export function ramp(stops: string[], t: number): string {
  const x = Math.min(1, Math.max(0, t)) * (stops.length - 1);
  const i = Math.min(stops.length - 2, Math.floor(x));
  const f = x - i;
  const a = parse(stops[i]);
  const b = parse(stops[i + 1]);
  const c = a.map((v, k) => Math.round(v + (b[k] - v) * f));
  return `rgb(${c[0]},${c[1]},${c[2]})`;
}

/** Color divergente: negativo, neutro, positivo, con saturación según |v|/max. */
export function diverging(neg: string, mid: string, pos: string, v: number, max: number): string {
  const t = max > 0 ? Math.max(-1, Math.min(1, v / max)) : 0;
  return t < 0 ? ramp([mid, neg], -t) : ramp([mid, pos], t);
}
