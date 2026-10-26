// Utilidades compartidas por los interactivos de m00-l02 (Jupyter como laboratorio).
import { createElement, type CSSProperties, type ReactNode } from 'react';

/* ------------------------------------------------------------------ */
/* Resaltado mínimo de Python (tokens del tema: --syn-*)               */
/* ------------------------------------------------------------------ */

export type TokKind = 'kw' | 'str' | 'num' | 'com' | 'fn' | 'op' | 'id' | 'ws' | 'mag';
export interface Tok {
  kind: TokKind;
  text: string;
}

const KEYWORDS = new Set(['for', 'in', 'if', 'else', 'import', 'from', 'as', 'def', 'return', 'class', 'with', 'while', 'not', 'and', 'or', 'None', 'True', 'False', 'lambda', 'try', 'except']);
const BUILTINS = new Set(['print', 'len', 'sum', 'range', 'input', 'int', 'float', 'abs', 'min', 'max']);

const TOKEN_RE = /(#.*)|([fFrRbB]?"(?:[^"\\\n]|\\.)*"|[fFrRbB]?'(?:[^'\\\n]|\\.)*')|(\b\d+(?:\.\d+)?\b)|(%{1,2}[A-Za-z_]+)|([A-Za-z_][A-Za-z_0-9]*)|(\s+)|([^\sA-Za-z_0-9])/g;

/** Divide una línea de Python en tokens coloreables. No pretende ser un analizador completo. */
export function tokenizePython(src: string): Tok[] {
  const out: Tok[] = [];
  for (const m of src.matchAll(TOKEN_RE)) {
    if (m[1]) out.push({ kind: 'com', text: m[1] });
    else if (m[2]) out.push({ kind: 'str', text: m[2] });
    else if (m[3]) out.push({ kind: 'num', text: m[3] });
    else if (m[4]) out.push({ kind: 'mag', text: m[4] });
    else if (m[5]) out.push({ kind: KEYWORDS.has(m[5]) ? 'kw' : BUILTINS.has(m[5]) ? 'fn' : 'id', text: m[5] });
    else if (m[6]) out.push({ kind: 'ws', text: m[6] });
    else out.push({ kind: 'op', text: m[7] });
  }
  return out;
}

export const TOK_COLOR: Record<TokKind, string | undefined> = {
  kw: 'var(--syn-keyword)',
  str: 'var(--syn-string)',
  num: 'var(--syn-number)',
  com: 'var(--syn-comment)',
  fn: 'var(--syn-function)',
  mag: 'var(--syn-type)',
  op: 'var(--syn-operator)',
  id: undefined,
  ws: undefined,
};

/** Código Python resaltado, en una fuente monoespaciada (sin JSX para que viva en lib.ts). */
export function PyCode({ src, style }: { src: string; style?: CSSProperties }): ReactNode {
  return createElement(
    'code',
    {
      // anula el estilo de código en línea de la prosa (.prose :not(pre) > code), que pinta cada línea como una píldora
      style: {
        display: 'block',
        fontFamily: 'var(--font-mono)',
        fontSize: 'inherit',
        whiteSpace: 'pre',
        overflowWrap: 'normal',
        color: 'var(--ink)',
        background: 'transparent',
        border: 'none',
        borderRadius: 0,
        padding: 0,
        ...style,
      },
    },
    ...tokenizePython(src).map((t, i) => (TOK_COLOR[t.kind] ? createElement('span', { key: i, style: { color: TOK_COLOR[t.kind] } }, t.text) : t.text)),
  );
}

/* ------------------------------------------------------------------ */
/* Valores con el aspecto que les da Python                            */
/* ------------------------------------------------------------------ */

export type PyVal = number | number[];

/** repr de un float de Python: el mismo algoritmo de dígitos mínimos que JavaScript, con «.0» en los enteros. */
export function pyFloat(x: number): string {
  if (Number.isInteger(x)) return `${x}.0`;
  const s = String(x);
  // JavaScript escribe 1e-7 y Python 1e-07
  return s.replace(/e([+-])(\d)$/, 'e$10$2');
}

export function pyRepr(v: PyVal | undefined): string {
  if (v === undefined) return '';
  if (Array.isArray(v)) return `[${v.map(pyFloat).join(', ')}]`;
  return Number.isInteger(v) ? String(v) : pyFloat(v);
}

/* ------------------------------------------------------------------ */
/* Modelo de procedencia: ¿qué salidas reproduciría una ejecución limpia? */
/* ------------------------------------------------------------------ */

/**
 * Una ejecución registrada en el historial del kernel. `cellId` identifica la celda (estable aunque se borre),
 * `version` qué texto tenía al ejecutarse, `reads` los nombres que leyó y `writes` los que escribió de verdad
 * (vacío si falló). `restart` marca un reinicio del kernel: el estado se vacía en ese punto.
 */
export interface ExecRecord {
  cellId: string;
  version: number;
  reads: string[];
  writes: string[];
  restart?: false;
}
export type HistoryItem = ExecRecord | { restart: true };

/**
 * Procedencia en la ejecución limpia: para la celda en la posición `pos` del documento y cada nombre que lee,
 * qué celda (por id) lo escribió por última vez antes que ella, o null si nadie lo había escrito.
 */
export type CleanProvenance = Record<string, Record<string, string | null>>;

/**
 * Marca cada ejecución del historial como fresca o no (definición de la lección).
 * Una ejecución es fresca si su celda sigue en el documento con el mismo texto y, para cada nombre leído,
 * el último escritor en el kernel es una ejecución fresca de la misma celda que lo escribiría en la ejecución
 * limpia (o nadie lo había escrito, si en la ejecución limpia tampoco).
 */
export function freshness(history: HistoryItem[], currentVersion: Record<string, number | undefined>, clean: CleanProvenance): boolean[] {
  const fresh: boolean[] = history.map(() => false);
  let lastWriter: Record<string, number> = {};
  history.forEach((h, t) => {
    if (h.restart) {
      lastWriter = {};
      return;
    }
    const cur = currentVersion[h.cellId];
    const rec = clean[h.cellId];
    // la celda debe seguir en el documento, con el texto que se ejecutó, y ejecutarse también en la ejecución limpia
    let ok = cur !== undefined && cur === h.version && rec !== undefined;
    if (ok) {
      for (const x of h.reads) {
        if (!(x in rec)) {
          ok = false;
          break;
        }
        const want = rec[x];
        const w = lastWriter[x];
        if (want === null) {
          if (w !== undefined) ok = false;
        } else if (w === undefined || (history[w] as ExecRecord).cellId !== want || !fresh[w]) ok = false;
        if (!ok) break;
      }
    }
    fresh[t] = ok;
    for (const x of h.writes) lastWriter[x] = t;
  });
  return fresh;
}

/* ------------------------------------------------------------------ */
/* Pequeñas utilidades de presentación                                  */
/* ------------------------------------------------------------------ */

export const r2 = (x: number) => Math.round(x * 100) / 100;

/** Une una lista en español: «a, b y c». */
export function joinEs(items: string[]): string {
  if (items.length === 0) return 'ninguna';
  if (items.length === 1) return items[0];
  return `${items.slice(0, -1).join(', ')} y ${items[items.length - 1]}`;
}
