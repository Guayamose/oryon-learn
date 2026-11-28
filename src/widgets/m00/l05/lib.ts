import type { Locale } from '@/lib/i18n';
import { useEffect, useLayoutEffect, useRef, useState } from 'react';

/* Utilidades compartidas por los interactivos de m00-l05 (broadcasting y vectorización). */

export type Shape = number[];

/** Formatea una forma como la imprime NumPy en sus mensajes de error: (3,), (8,1,6,1), (). */
export const npShape = (s: Shape) => (s.length === 1 ? `(${s[0]},)` : `(${s.join(',')})`);

/** Forma como en el texto de la lección, con espacios: (8, 1, 6, 1). */
export const shapeStr = (s: Shape) => (s.length === 1 ? `(${s[0]},)` : `(${s.join(', ')})`);

/**
 * Lee una forma escrita a mano: "(8, 1, 6, 1)", "8,1,6,1", "8 1 6 1", "()" o "".
 * Devuelve null si no es válida (enteros no negativos, como mucho maxNdim ejes).
 */
export function parseShape(text: string, maxNdim = 6, maxDim = 99999): Shape | null {
  const t = text.trim().replace(/^\(|\)$/g, '').trim();
  if (t === '') return [];
  const parts = t.split(/[\s,]+/).filter((p) => p !== '');
  if (parts.length > maxNdim) return null;
  const out: number[] = [];
  for (const p of parts) {
    if (!/^\d+$/.test(p)) return null;
    const v = Number(p);
    if (v > maxDim) return null;
    out.push(v);
  }
  return out;
}

/** Rellena por la izquierda con unos hasta n ejes (la regla 1). */
export const padLeft = (s: Shape, n: number): Shape => [...Array(Math.max(0, n - s.length)).fill(1), ...s];

export type AxisStatus = 'igual' | 'estira' | 'error';

/**
 * Broadcasting de dos formas. Por eje (alineadas por la derecha): iguales, o una de las dos vale 1.
 * El tamaño resultante es el que no es 1 (ojo: con un eje de tamaño 0 el resultado es 0, no el máximo).
 */
export function broadcastPair(a: Shape, b: Shape): { ok: boolean; shape: (number | null)[]; status: AxisStatus[] } {
  const n = Math.max(a.length, b.length);
  const A = padLeft(a, n);
  const B = padLeft(b, n);
  const shape: (number | null)[] = [];
  const status: AxisStatus[] = [];
  let ok = true;
  for (let k = 0; k < n; k++) {
    if (A[k] === B[k]) {
      shape.push(A[k]);
      status.push('igual');
    } else if (A[k] === 1) {
      shape.push(B[k]);
      status.push('estira');
    } else if (B[k] === 1) {
      shape.push(A[k]);
      status.push('estira');
    } else {
      shape.push(null);
      status.push('error');
      ok = false;
    }
  }
  return { ok, shape, status };
}

/** Broadcasting de varias formas a la vez (como np.broadcast_shapes). */
export function broadcastMany(shapes: Shape[]): { ok: boolean; shape: (number | null)[]; status: AxisStatus[] } {
  const n = Math.max(0, ...shapes.map((s) => s.length));
  const P = shapes.map((s) => padLeft(s, n));
  const shape: (number | null)[] = [];
  const status: AxisStatus[] = [];
  let ok = true;
  for (let k = 0; k < n; k++) {
    const vals = P.map((p) => p[k]);
    const big = [...new Set(vals.filter((v) => v !== 1))];
    if (big.length > 1) {
      shape.push(null);
      status.push('error');
      ok = false;
    } else {
      shape.push(big.length ? big[0] : 1);
      status.push(vals.every((v) => v === vals[0]) ? 'igual' : 'estira');
    }
  }
  return { ok, shape, status };
}

/**
 * Mensaje exacto de NumPy (2.x) al evaluar a + b (+ c) de izquierda a derecha.
 * Con tres operandos, si a + b funciona, el error menciona la forma intermedia de a + b.
 */
export function numpyError(shapes: Shape[]): string | null {
  let acc = shapes[0];
  for (let i = 1; i < shapes.length; i++) {
    const r = broadcastPair(acc, shapes[i]);
    if (!r.ok) return `ValueError: operands could not be broadcast together with shapes ${npShape(acc)} ${npShape(shapes[i])} `;
    acc = r.shape as number[];
  }
  return null;
}

/** Strides en bytes de un array contiguo en orden C (como np.zeros(shape).strides). */
export function cStrides(s: Shape, itemsize = 8): number[] {
  const out = new Array(s.length).fill(0);
  let acc = itemsize;
  for (let k = s.length - 1; k >= 0; k--) {
    out[k] = acc;
    acc *= Math.max(1, s[k]);
  }
  return out;
}

/** Strides de np.broadcast_to(a, target): 0 en los ejes añadidos o estirados, los originales en el resto. */
export function broadcastStrides(s: Shape, target: Shape, itemsize = 8): number[] {
  const st = cStrides(s, itemsize);
  const n = target.length;
  const off = n - s.length;
  return target.map((t, k) => {
    if (k < off) return 0;
    const sk = s[k - off];
    return sk === 1 && t !== 1 ? 0 : st[k - off];
  });
}

export const prod = (s: number[]) => s.reduce((a, b) => a * b, 1);

/** Bytes legibles en unidades decimales (1 GB = 10⁹ bytes), como en el texto. */
export function fmtBytes(b: number): string {
  if (!Number.isFinite(b)) return '∞';
  const u = ['B', 'kB', 'MB', 'GB', 'TB', 'PB', 'EB'];
  let i = 0;
  let v = b;
  while (v >= 1000 && i < u.length - 1) {
    v /= 1000;
    i++;
  }
  return `${v >= 100 || i === 0 ? Math.round(v) : v.toFixed(1)} ${u[i]}`;
}

/** GiB con dos decimales, como en el MemoryError de NumPy. */
export function fmtGiB(b: number): string {
  const u = ['B', 'KiB', 'MiB', 'GiB', 'TiB', 'PiB', 'EiB'];
  let i = 0;
  let v = b;
  while (v >= 1024 && i < u.length - 1) {
    v /= 1024;
    i++;
  }
  return `${v.toFixed(2)} ${u[i]}`;
}

/** Tiempos legibles: µs, ms, s, min, h, días, años. */
export function fmtTime(s: number, locale: Locale = 'es'): string {
  if (!Number.isFinite(s)) return '∞';
  if (s < 1e-3) return `${(s * 1e6).toFixed(s < 1e-5 ? 1 : 0)} µs`;
  if (s < 1) return `${(s * 1e3).toFixed(s < 1e-2 ? 1 : 0)} ms`;
  if (s < 60) return `${s.toFixed(s < 10 ? 1 : 0)} s`;
  if (s < 3600) return `${(s / 60).toFixed(s < 600 ? 1 : 0)} min`;
  if (s < 86400) return `${(s / 3600).toFixed(s < 36000 ? 1 : 0)} h`;
  if (s < 86400 * 365) return `${(s / 86400).toFixed(s < 864000 ? 1 : 0)} ${locale === 'en' ? 'days' : 'días'}`;
  return `${(s / (86400 * 365)).toFixed(1)} ${locale === 'en' ? 'years' : 'años'}`;
}

/** Número con separador de miles fino y signo menos tipográfico. */
export function fmtInt(n: number): string {
  const s = Math.round(Math.abs(n))
    .toString()
    .replace(/\B(?=(\d{3})+(?!\d))/g, ' ');
  return n < 0 ? `−${s}` : s;
}

/** Ancho de un elemento (para adaptar la disposición en móvil). */
export function useElementWidth<T extends HTMLElement>(initial = 640) {
  const ref = useRef<T>(null);
  const [w, setW] = useState(initial);
  useLayoutEffect(() => {
    if (!ref.current) return;
    const ro = new ResizeObserver((e) => setW(Math.round(e[0].contentRect.width)));
    ro.observe(ref.current);
    return () => ro.disconnect();
  }, []);
  return [ref, w] as const;
}

/** Interpolación temporal suave de un número (para animaciones discretas). */
export function useAnimatedValue(target: number, duration = 700) {
  const [v, setV] = useState(target);
  const from = useRef(target);
  const cur = useRef(target);
  useEffect(() => {
    from.current = cur.current;
    if (duration <= 0) {
      cur.current = target;
      setV(target);
      return;
    }
    const t0 = performance.now();
    let id = 0;
    const step = (now: number) => {
      const u = Math.min(1, (now - t0) / duration);
      const e = u < 0.5 ? 4 * u * u * u : 1 - (-2 * u + 2) ** 3 / 2;
      const x = from.current + (target - from.current) * e;
      cur.current = x;
      setV(x);
      if (u < 1) id = requestAnimationFrame(step);
    };
    id = requestAnimationFrame(step);
    return () => cancelAnimationFrame(id);
  }, [target, duration]);
  return v;
}

/** Generador pseudoaleatorio determinista de enteros en [lo, hi]. */
export function intGrid(n: number, seed: number, lo = 0, hi = 9): number[] {
  let s = seed >>> 0;
  const out: number[] = [];
  for (let i = 0; i < n; i++) {
    s = (s * 1664525 + 1013904223) >>> 0;
    out.push(lo + ((s >>> 16) % (hi - lo + 1)));
  }
  return out;
}
