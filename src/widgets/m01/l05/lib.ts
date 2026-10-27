/*
  Utilidades compartidas por los interactivos de m01-l05 (inducción y buen orden).
  - Teselado recursivo con triominós, registrado en el orden en que lo construye la demostración.
  - Sumas parciales de 1/k² y familias de cotas candidatas para el laboratorio de hipótesis reforzadas.
  - Representabilidad con dos sellos (problema de Frobenius) y la cadena de la inducción fuerte.
*/
import { useEffect, useState } from 'react';

/* ------------------------------------------------------------------ */
/* Movimiento reducido                                                 */
/* ------------------------------------------------------------------ */

export function useReducedMotion(): boolean {
  const [reduced, setReduced] = useState(false);
  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return;
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    const f = () => setReduced(mq.matches);
    f();
    mq.addEventListener?.('change', f);
    return () => mq.removeEventListener?.('change', f);
  }, []);
  return reduced;
}

/* ------------------------------------------------------------------ */
/* Triominós                                                           */
/* ------------------------------------------------------------------ */

/** [fila, columna], con la fila 0 arriba. */
export type Cell = [number, number];

export interface Frame {
  r0: number;
  c0: number;
  size: number;
  /** cuadrante del padre en el que está este subtablero (0 NO, 1 NE, 2 SO, 3 SE); −1 en la raíz */
  q: number;
}

export interface Piece {
  /** esquina superior izquierda del bloque 2×2 central que contiene el triominó */
  r: number;
  c: number;
  /** cuadrante del bloque 2×2 que queda libre (el del hueco): 0 NO, 1 NE, 2 SO, 3 SE */
  missing: number;
  /** pila de llamadas: de la raíz al subtablero que coloca esta pieza */
  path: Frame[];
  /** hueco del subtablero que coloca la pieza */
  hole: Cell;
  /** true si ese hueco no es el original sino una casilla de un triominó central colocado antes */
  fake: boolean;
  depth: number;
}

/**
 * Sigue la demostración por inducción: en un tablero 2^k × 2^k con un hueco, coloca un triominó en el centro que
 * cubre una casilla de cada cuadrante sin hueco y resuelve los cuatro cuadrantes (cada uno con exactamente un hueco).
 * Devuelve las piezas en el orden de colocación (recorrido en profundidad).
 */
export function tileTrominoes(k: number, hole: Cell): Piece[] {
  const pieces: Piece[] = [];
  const rec = (r0: number, c0: number, size: number, h: Cell, fake: boolean, path: Frame[]) => {
    if (size === 1) return;
    const half = size / 2;
    const qh = (h[0] >= r0 + half ? 2 : 0) + (h[1] >= c0 + half ? 1 : 0);
    const center = (q: number): Cell => [r0 + half - 1 + (q >> 1), c0 + half - 1 + (q & 1)];
    pieces.push({ r: r0 + half - 1, c: c0 + half - 1, missing: qh, path, hole: h, fake, depth: path.length - 1 });
    for (let q = 0; q < 4; q++) {
      const rq = r0 + (q >> 1) * half;
      const cq = c0 + (q & 1) * half;
      rec(rq, cq, half, q === qh ? h : center(q), q === qh ? fake : true, [...path, { r0: rq, c0: cq, size: half, q }]);
    }
  };
  const n = 2 ** k;
  rec(0, 0, n, hole, false, [{ r0: 0, c0: 0, size: n, q: -1 }]);
  return pieces;
}

/** Casillas de un triominó. */
export function pieceCells(p: Piece): Cell[] {
  const out: Cell[] = [];
  for (let q = 0; q < 4; q++) if (q !== p.missing) out.push([p.r + (q >> 1), p.c + (q & 1)]);
  return out;
}

/**
 * Contorno de un triominó en unidades de casilla, relativo a la esquina de su bloque 2×2.
 * Se recorre en sentido horario empezando junto a la esquina que falta.
 */
export const L_OUTLINE: Record<number, [number, number][]> = {
  0: [[1, 0], [2, 0], [2, 2], [0, 2], [0, 1], [1, 1]],
  1: [[0, 0], [1, 0], [1, 1], [2, 1], [2, 2], [0, 2]],
  2: [[0, 0], [2, 0], [2, 2], [1, 2], [1, 1], [0, 1]],
  3: [[0, 0], [2, 0], [2, 1], [1, 1], [1, 2], [0, 2]],
};

export const QUAD_NAME = ['NO', 'NE', 'SO', 'SE'];

/* ------------------------------------------------------------------ */
/* Sumas de 1/k² y cotas candidatas                                    */
/* ------------------------------------------------------------------ */

/** S[n] = Σ_{k=1}^{n} 1/k², con S[0] = 0. */
export function partialSums(N: number): number[] {
  const S = [0];
  for (let k = 1; k <= N + 1; k++) S.push(S[k - 1] + 1 / (k * k));
  return S;
}

export const ZETA2 = (Math.PI * Math.PI) / 6;

/* ------------------------------------------------------------------ */
/* Sellos                                                              */
/* ------------------------------------------------------------------ */

export const gcd = (a: number, b: number): number => (b === 0 ? Math.abs(a) : gcd(b, a % b));

/** rep[n] = [x, y] con a·x + b·y = n y x máximo... o null si n no es representable. */
export function representations(a: number, b: number, N: number): ([number, number] | null)[] {
  const rep: ([number, number] | null)[] = [];
  for (let n = 0; n <= N; n++) {
    let found: [number, number] | null = null;
    for (let y = 0; y * b <= n; y++) {
      if ((n - y * b) % a === 0) {
        found = [(n - y * b) / a, y];
        break;
      }
    }
    rep.push(found);
  }
  return rep;
}
