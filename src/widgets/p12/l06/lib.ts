// Utilidades de p12-l06: reproducción de partidas, colores con significado y formato.

export const COLS = 7;
export const ROWS = 6;

/** Colores: primer jugador azul, segundo naranja; valores exactos en los tonos de estado. */
export const PLAYER_COLOR = ['var(--viz-1)', 'var(--viz-2)'] as const;
export const VALUE_COLOR: Record<number, string> = {
  1: 'var(--status-good)',
  0: 'var(--ink-3)',
  [-1]: 'var(--status-critical)',
};
export const VALUE_WORD: Record<number, string> = { 1: 'gana', 0: 'tablas', [-1]: 'pierde' };
export const VALUE_SHORT: Record<number, string> = { 1: 'G', 0: 'T', [-1]: 'P' };

export interface Cell {
  player: 0 | 1;
  index: number; // número de jugada desde 0
}

/** Rejilla [columna][fila desde abajo] tras jugar `moves` (columnas desde 0). */
export function replay(moves: number[]): (Cell | null)[][] {
  const g: (Cell | null)[][] = Array.from({ length: COLS }, () => Array(ROWS).fill(null));
  const h = Array(COLS).fill(0);
  moves.forEach((c, i) => {
    if (c < 0 || c >= COLS || h[c] >= ROWS) return;
    g[c][h[c]] = { player: (i % 2) as 0 | 1, index: i };
    h[c] += 1;
  });
  return g;
}

/** Casillas de un cuatro en línea en la rejilla (vacío si no hay). */
export function winningLine(g: (Cell | null)[][]): [number, number][] {
  const dirs: [number, number][] = [[1, 0], [0, 1], [1, 1], [1, -1]];
  for (let c = 0; c < COLS; c++)
    for (let r = 0; r < ROWS; r++) {
      const a = g[c][r];
      if (!a) continue;
      for (const [dc, dr] of dirs) {
        const line: [number, number][] = [[c, r]];
        for (let k = 1; k < 4; k++) {
          const cc = c + dc * k;
          const rr = r + dr * k;
          if (cc < 0 || cc >= COLS || rr < 0 || rr >= ROWS || g[cc][rr]?.player !== a.player) break;
          line.push([cc, rr]);
        }
        if (line.length === 4) return line;
      }
    }
  return [];
}

/** Signo menos tipográfico y punto decimal. */
export function fx(v: number | null | undefined, digits = 2): string {
  if (v === null || v === undefined || Number.isNaN(v)) return 'sin dato';
  if (v === Infinity) return '+∞';
  if (v === -Infinity) return '−∞';
  const s = v.toFixed(digits);
  return s.startsWith('-') ? `−${s.slice(1)}` : s;
}

export const pc = (v: number | null | undefined, digits = 1) => (v === null || v === undefined ? 'sin dato' : `${fx(100 * v, digits)} %`);

/** Intervalo de Wilson al 95 %. */
export function wilson(k: number, n: number, z = 1.959964): [number, number] {
  if (n === 0) return [NaN, NaN];
  const p = k / n;
  const c = (p + (z * z) / (2 * n)) / (1 + (z * z) / n);
  const h = (z / (1 + (z * z) / n)) * Math.sqrt((p * (1 - p)) / n + (z * z) / (4 * n * n));
  return [c - h, c + h];
}

export const r2 = (x: number) => Math.round(x * 100) / 100;

/* Tipos de los datos exportados por el laboratorio (runData.ts y errorData.ts, generados). */
export interface GenRow {
  g: number;
  pl: number | null; // pérdida de política
  te: number | null; // entropía de los objetivos de visitas (cota inferior de pl)
  vl: number | null; // pérdida de valor
  zv: number | null; // Var(z) de las posiciones nuevas: MSE del mejor predictor constante
  en: number | null; // entropía normalizada de la red en los lotes de entrenamiento
  ep: number | null; // entropía normalizada del prior en la raíz durante el autojuego
  ev: number | null; // entropía normalizada de las visitas en la raíz
  len: number | null;
  fw: number | null;
  dr: number | null;
  sw: number | null;
  kl: number | null;
  vn: number; // acierto de la red sola en validación
  vs: number; // acierto con búsqueda en validación
  pos: number | null;
  sec: number | null;
  game: number[] | null; // partida de autojuego de muestra, jugada después con el punto de control g − 1 y los ajustes de la fase
  res: number | null; // +1 gana el primero, 0 tablas, −1 gana el segundo
}

export interface EloRow {
  g: number;
  elo: number;
  lo: number;
  hi: number;
  prev: number | null; // generación evaluada anterior
  prevScore: number | null; // puntuación media contra ella
}

export interface ErrorRow {
  m: number[]; // jugadas hasta la posición
  ph: 'temprana' | 'media' | 'final';
  v: (number | null)[]; // valor exacto de cada columna para el que mueve
  pol: number[]; // política de la red
  vis: number[]; // visitas con la búsqueda
  ch: number; // elección con búsqueda
  nc: number; // elección de la red sola
  ok: boolean;
  nok: boolean;
}
