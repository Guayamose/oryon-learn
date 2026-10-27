import { createElement, useLayoutEffect, useRef, useState, type ReactNode, type RefObject } from 'react';

/** Redondeo a centésimas para coordenadas SVG (evita diferencias de hidratación). */
export const r2 = (x: number) => Math.round(x * 100) / 100;

/** Entero con separador de millares fino, como en el texto (2 362 368). */
export function int(n: number): string {
  const s = Math.round(Math.abs(n))
    .toString()
    .replace(/\B(?=(\d{3})+(?!\d))/g, ' ');
  return n < 0 ? `−${s}` : s;
}

/** Número con signo menos tipográfico. */
export function num(x: number, digits = 3): string {
  if (!Number.isFinite(x)) return x > 0 ? '∞' : '−∞';
  const s = Math.abs(x) < 0.5 * 10 ** -digits ? (0).toFixed(digits) : x.toFixed(digits);
  return s.startsWith('-') ? `−${s.slice(1)}` : s;
}

/** Ancho del contenedor con ResizeObserver (estable en SSR: arranca con `initial`). */
export function useWidth<T extends HTMLElement>(initial = 640): [RefObject<T | null>, number] {
  const ref = useRef<T>(null);
  const [w, setW] = useState(initial);
  useLayoutEffect(() => {
    if (!ref.current || typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver((e) => setW(Math.max(260, Math.round(e[0].contentRect.width))));
    ro.observe(ref.current);
    return () => ro.disconnect();
  }, []);
  return [ref, w];
}

/* ------------------------------------------------------------------ */
/* Resaltado mínimo de Python para los paneles de código               */
/* ------------------------------------------------------------------ */

const KW = new Set(['class', 'def', 'return', 'for', 'in', 'if', 'else', 'with', 'import', 'from', 'as', 'not', 'and', 'or', 'None', 'True', 'False', 'lambda', 'pass']);
const TOKEN = /(#.*$)|("[^"]*"|'[^']*')|(\b\d+(?:\.\d+)?(?:e-?\d+)?\b)|(\b[A-Za-z_][A-Za-z0-9_]*\b)|(\s+)|(.)/g;

/** Devuelve los nodos coloreados de una línea de Python (comentarios, cadenas, números, palabras clave, llamadas). */
export function highlightPy(line: string): ReactNode[] {
  const out: ReactNode[] = [];
  let m: RegExpExecArray | null;
  let k = 0;
  TOKEN.lastIndex = 0;
  while ((m = TOKEN.exec(line)) !== null) {
    const [tok, com, str, numb, word] = m;
    let color: string | undefined;
    if (com) color = 'var(--syn-comment)';
    else if (str) color = 'var(--syn-string)';
    else if (numb) color = 'var(--syn-number)';
    else if (word) {
      if (KW.has(word)) color = 'var(--syn-keyword)';
      else if (/^[A-Z]/.test(word)) color = 'var(--syn-type)';
      else if (line[m.index + word.length] === '(') color = 'var(--syn-function)';
    }
    out.push(color ? createElement('span', { key: k++, style: { color } }, tok) : tok);
    if (m[0].length === 0) TOKEN.lastIndex++;
  }
  return out;
}

/* ------------------------------------------------------------------ */
/* Schedules de learning rate (los mismos que en el texto)             */
/* ------------------------------------------------------------------ */

export type ScheduleKind = 'const' | 'cosine' | 'multistep';

/**
 * Factor f(s) que LambdaLR multiplica por el lr base del grupo, con s el contador interno del scheduler.
 * Warmup lineal s/W (convención de Hugging Face: el primer paso usa lr 0 si W > 0) y coseno hasta T con suelo r.
 * multistep: ×0.1 en el 50 % y en el 75 % de T, como MultiStepLR con hitos en pasos.
 */
export function lambdaFactor(kind: ScheduleKind, s: number, W: number, T: number, floor = 0.1): number {
  if (kind === 'const') return 1;
  if (kind === 'multistep') return s < 0.5 * T ? 1 : s < 0.75 * T ? 0.1 : 0.01;
  if (s < W) return s / Math.max(1, W);
  const prog = Math.min(1, (s - W) / Math.max(1, T - W));
  return floor + (1 - floor) * 0.5 * (1 + Math.cos(Math.PI * prog));
}
