/*
  Utilidades compartidas por los interactivos de m02-l22 (regla de la cadena matricial y backpropagation).
*/
import { useEffect, useRef, useState } from 'react';

/** Ancho real de un elemento (para dibujar SVG a escala 1:1 y que el texto no encoja en móvil). */
export function useElementWidth<T extends HTMLElement>(initial = 560) {
  const ref = useRef<T>(null);
  const [w, setW] = useState(initial);
  useEffect(() => {
    if (!ref.current) return;
    const ro = new ResizeObserver((e) => {
      const nw = Math.round(e[0].contentRect.width);
      if (nw > 0) setW(nw);
    });
    ro.observe(ref.current);
    return () => ro.disconnect();
  }, []);
  return [ref, w] as const;
}

/** Redondeo a centésimas para coordenadas SVG (evita diferencias de hidratación). */
export const r2 = (x: number) => Math.round(x * 100) / 100;

/** Número con signo menos tipográfico. */
export function num(x: number, digits = 2): string {
  if (!Number.isFinite(x)) return '∞';
  const s = (Math.abs(x) < 0.5 * 10 ** -digits ? 0 : x).toFixed(digits);
  return s.startsWith('-') ? `−${s.slice(1)}` : s;
}

/** Entero con separador de miles fino. */
export function intFmt(n: number): string {
  return Math.round(n)
    .toString()
    .replace(/\B(?=(\d{3})+(?!\d))/g, ' ');
}

const BYTE_UNITS = ['B', 'kB', 'MB', 'GB', 'TB', 'PB', 'EB', 'ZB', 'YB'];

/** Bytes en unidades decimales del SI (1 TB = 10¹² bytes), con tres cifras significativas. */
export function fmtBytes(b: number): string {
  if (b < 1000) return `${Math.round(b)} B`;
  let k = Math.min(BYTE_UNITS.length - 1, Math.floor(Math.log10(b) / 3));
  let v = b / 10 ** (3 * k);
  if (v >= 999.5 && k < BYTE_UNITS.length - 1) {
    k += 1;
    v /= 1000;
  }
  const d = v >= 100 ? 0 : v >= 10 ? 1 : 2;
  return `${v.toFixed(d)} ${BYTE_UNITS[k]}`;
}

/** Cantidad grande en notación compacta: 2.1 mil millones, 3.4 · 10¹⁵... */
export function fmtCount(n: number): string {
  if (n < 1e4) return intFmt(n);
  if (n < 1e6) return `${(n / 1e3).toFixed(n < 1e5 ? 1 : 0)} mil`;
  if (n < 1e9) return `${(n / 1e6).toFixed(n < 1e7 ? 2 : n < 1e8 ? 1 : 0)} millones`;
  if (n < 1e12) return `${(n / 1e9).toFixed(n < 1e10 ? 2 : n < 1e11 ? 1 : 0)} mil millones`;
  const e = Math.floor(Math.log10(n));
  const m = n / 10 ** e;
  const sup = String(e)
    .split('')
    .map((c) => '⁰¹²³⁴⁵⁶⁷⁸⁹'[Number(c)])
    .join('');
  return `${m.toFixed(2)} · 10${sup}`;
}

/** Tiempo legible a partir de segundos. */
export function fmtTime(s: number): string {
  if (s < 1e-3) return `${(s * 1e6).toFixed(0)} µs`;
  if (s < 1) return `${(s * 1e3).toFixed(s < 0.01 ? 2 : s < 0.1 ? 1 : 0)} ms`;
  if (s < 120) return `${s.toFixed(s < 10 ? 2 : 0)} s`;
  if (s < 7200) return `${(s / 60).toFixed(0)} min`;
  if (s < 172800) return `${(s / 3600).toFixed(1)} h`;
  return `${(s / 86400).toFixed(s < 864000 ? 1 : 0)} días`;
}

/** softmax(z / tau), estable (resta el máximo). */
export function softmax(z: number[], tau = 1): number[] {
  const m = Math.max(...z);
  const e = z.map((v) => Math.exp((v - m) / tau));
  const s = e.reduce((a, b) => a + b, 0);
  return e.map((v) => v / s);
}

/** Jacobiano de softmax(z / tau) respecto a z: (diag(p) − p pᵀ) / tau. */
export function softmaxJacobian(p: number[], tau = 1): number[][] {
  return p.map((pi, i) => p.map((pj, j) => ((i === j ? pi : 0) - pi * pj) / tau));
}

/** Autovalores de una matriz simétrica pequeña por el método de Jacobi (ordenados de menor a mayor). */
export function symEig(A: number[][]): number[] {
  const n = A.length;
  const a = A.map((r) => [...r]);
  for (let sweep = 0; sweep < 50; sweep++) {
    let off = 0;
    for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) off += a[i][j] * a[i][j];
    if (off < 1e-24) break;
    for (let p = 0; p < n; p++)
      for (let q = p + 1; q < n; q++) {
        if (Math.abs(a[p][q]) < 1e-300) continue;
        const theta = (a[q][q] - a[p][p]) / (2 * a[p][q]);
        const t = Math.sign(theta || 1) / (Math.abs(theta) + Math.sqrt(theta * theta + 1));
        const c = 1 / Math.sqrt(t * t + 1);
        const s = t * c;
        for (let k = 0; k < n; k++) {
          const akp = a[k][p];
          const akq = a[k][q];
          a[k][p] = c * akp - s * akq;
          a[k][q] = s * akp + c * akq;
        }
        for (let k = 0; k < n; k++) {
          const apk = a[p][k];
          const aqk = a[q][k];
          a[p][k] = c * apk - s * aqk;
          a[q][k] = s * apk + c * aqk;
        }
      }
  }
  return a.map((r, i) => r[i]).sort((x, y) => x - y);
}

/**
 * Color divergente para un valor en [−vmax, vmax]: azul para negativos, rojo para positivos,
 * el tono neutro del tema en el centro. Devuelve una expresión CSS (funciona en claro y oscuro).
 */
export function divColor(v: number, vmax: number): string {
  const t = Math.max(-1, Math.min(1, vmax > 0 ? v / vmax : 0));
  const pct = Math.round(Math.sqrt(Math.abs(t)) * 100);
  const end = t >= 0 ? 'var(--div-pos)' : 'var(--div-neg)';
  return `color-mix(in srgb, ${end} ${pct}%, var(--div-mid))`;
}

/** Generador determinista de enteros en [lo, hi] (para gradientes legibles). */
export function intSeq(seed: number, count: number, lo: number, hi: number): number[] {
  let s = seed >>> 0 || 1;
  const out: number[] = [];
  for (let i = 0; i < count; i++) {
    s ^= s << 13;
    s >>>= 0;
    s ^= s >>> 17;
    s ^= s << 5;
    s >>>= 0;
    out.push(lo + (s % (hi - lo + 1)));
  }
  return out;
}
