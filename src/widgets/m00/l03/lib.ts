import { createElement as h, useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react';

/* Utilidades compartidas por los interactivos de m00-l03 (Python científico moderno). */

/** true en pantallas estrechas (móvil). */
export function useNarrow(query = '(max-width: 560px)'): boolean {
  const [narrow, setNarrow] = useState(false);
  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return;
    const mq = window.matchMedia(query);
    const f = () => setNarrow(mq.matches);
    f();
    mq.addEventListener?.('change', f);
    return () => mq.removeEventListener?.('change', f);
  }, [query]);
  return narrow;
}

const useIso = typeof window === 'undefined' ? useEffect : useLayoutEffect;

/** Ancho real en píxeles de un contenedor: los SVG se dibujan a escala 1:1 para que el texto no encoja en móvil. */
export function useWidth<T extends HTMLElement = HTMLDivElement>(initial = 640) {
  const ref = useRef<T>(null);
  const [w, setW] = useState(initial);
  useIso(() => {
    if (!ref.current || typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver((e) => setW(Math.max(240, Math.round(e[0].contentRect.width))));
    ro.observe(ref.current);
    return () => ro.disconnect();
  }, []);
  return [ref, w] as const;
}

/** Redondeo a centésimas para coordenadas SVG calculadas a mano (evita avisos de hidratación). */
export const r2 = (x: number) => Math.round(x * 100) / 100;

/* ------------------------------------------------------------------ */
/* Resaltado de Python                                                 */
/* ------------------------------------------------------------------ */

const KEYWORDS = new Set([
  'def', 'return', 'if', 'else', 'elif', 'for', 'in', 'while', 'with', 'as', 'class', 'import', 'from', 'yield',
  'lambda', 'not', 'and', 'or', 'is', 'None', 'True', 'False', 'try', 'except', 'finally', 'raise', 'pass', 'del',
]);
const BUILTINS = new Set([
  'print', 'len', 'sum', 'max', 'min', 'open', 'int', 'float', 'str', 'list', 'dict', 'tuple', 'range', 'iter', 'next',
  'sorted', 'type', 'isinstance', 'field', 'replace', 'dataclass',
]);

const TOKEN = /(#.*$)|("(?:[^"\\]|\\.)*"|'(?:[^'\\]|\\.)*')|(@[\w.]+)|(\b\d+(?:\.\d+)?(?:e-?\d+)?\b)|([A-Za-z_]\w*)|(\s+)|([^\sA-Za-z_\d"'#]+)|(.)/g;

/** Trocea una línea de Python en fragmentos coloreados con los tokens de sintaxis del tema. */
export function highlight(line: string): ReactNode[] {
  const out: ReactNode[] = [];
  let m: RegExpExecArray | null;
  let k = 0;
  TOKEN.lastIndex = 0;
  while ((m = TOKEN.exec(line))) {
    const [tok, com, str, deco, num, word] = m;
    let color: string | undefined;
    if (com) color = 'var(--syn-comment)';
    else if (str) color = 'var(--syn-string)';
    else if (deco) color = 'var(--syn-function)';
    else if (num) color = 'var(--syn-number)';
    else if (word) {
      if (KEYWORDS.has(word)) color = 'var(--syn-keyword)';
      else if (BUILTINS.has(word)) color = 'var(--syn-function)';
      else if (/^[A-Z]/.test(word)) color = 'var(--syn-type)';
    }
    out.push(color ? h('span', { key: k++, style: { color, fontStyle: com ? 'italic' : undefined } }, tok) : tok);
    if (m[0].length === 0) TOKEN.lastIndex++;
  }
  return out;
}

export interface CodeLine {
  text: string;
  /** resalta la línea: fondo tenue del color dado */
  tint?: string;
  /** barra lateral de color (por ejemplo, la etapa del pipeline a la que pertenece) */
  bar?: string;
  /** atenúa la línea */
  dim?: boolean;
  /** subraya la línea con una marca ondulada (error) */
  squiggle?: string;
  /** nota breve a la derecha */
  note?: ReactNode;
}

/** Bloque de código de solo lectura con resaltado, barras de color por línea y desplazamiento horizontal en móvil. */
export function CodeView({ lines, fontSize = '0.8rem', style, numbered = false }: { lines: CodeLine[]; fontSize?: string; style?: CSSProperties; numbered?: boolean }) {
  return h(
    'div',
    {
      style: {
        fontFamily: 'var(--font-mono)',
        fontVariantLigatures: 'none',
        fontSize,
        lineHeight: 1.6,
        background: 'var(--surface-sunken)',
        border: '1px solid var(--line)',
        borderRadius: 'var(--r-md)',
        padding: '0.45rem 0',
        overflowX: 'auto',
        overflowY: 'hidden',
        userSelect: 'text',
        WebkitUserSelect: 'text',
        ...style,
      } as CSSProperties,
    },
    h(
      'div',
      { style: { width: 'max-content', minWidth: '100%' } },
      lines.map((ln, i) =>
        h(
          'div',
          {
            key: i,
            style: {
              display: 'flex',
              alignItems: 'baseline',
              gap: '0.75rem',
              padding: '0 0.75rem 0 0.6rem',
              borderLeft: `3px solid ${ln.bar ?? 'transparent'}`,
              background: ln.tint ? `color-mix(in srgb, ${ln.tint} 14%, transparent)` : undefined,
              opacity: ln.dim ? 0.45 : 1,
              transition: 'background 200ms, opacity 200ms',
              whiteSpace: 'pre',
            } as CSSProperties,
          },
          numbered ? h('span', { style: { color: 'var(--ink-3)', minWidth: '1.4em', textAlign: 'right', userSelect: 'none' } }, String(i + 1)) : null,
          h(
            'span',
            {
              style: ln.squiggle
                ? { textDecoration: `underline wavy ${ln.squiggle}`, textUnderlineOffset: '4px', textDecorationThickness: '1.5px' }
                : undefined,
            },
            ln.text.length ? highlight(ln.text) : ' ',
          ),
          ln.note ? h('span', { style: { color: 'var(--ink-3)', fontFamily: 'var(--font-sans)', fontSize: '0.92em', whiteSpace: 'nowrap' } }, ln.note) : null,
        ),
      ),
    ),
  );
}

/** Pequeña etiqueta redondeada (estado de un verificador, tipo de etapa...). */
export function Pill({ children, color, solid = false }: { children: ReactNode; color: string; solid?: boolean }) {
  return h(
    'span',
    {
      style: {
        display: 'inline-flex',
        alignItems: 'center',
        gap: '0.3em',
        padding: '0.05em 0.55em',
        borderRadius: 'var(--r-pill)',
        fontSize: '0.78rem',
        fontWeight: 600,
        lineHeight: 1.5,
        whiteSpace: 'nowrap',
        color: solid ? 'var(--on-accent)' : color,
        background: solid ? color : `color-mix(in srgb, ${color} 13%, transparent)`,
        border: `1px solid color-mix(in srgb, ${color} 45%, transparent)`,
      } as CSSProperties,
    },
    children,
  );
}

/* ------------------------------------------------------------------ */
/* Pipeline perezoso frente a ansioso                                  */
/* ------------------------------------------------------------------ */

export type StageMode = 'gen' | 'list';
export type SinkMode = 'sum' | 'sorted';
export interface PipeEvent {
  stage: number;
  item: number;
}
export interface PipeResult {
  events: PipeEvent[];
  /** memoria (elementos retenidos en listas) como función escalonada: [t, valor] con t en pasos (puede ser fraccionario) */
  mem: [number, number][];
  peak: number;
  /** paso en que el agregador recibe su primer elemento */
  firstOut: number;
  passed: number;
}

/**
 * Simula con generadores de JavaScript, que tienen la misma semántica de extracción que los de Python, un pipeline
 * leer → parsear → filtrar → agregar. Cada etapa es perezosa (generador) o ansiosa (lista). Una lista se construye entera
 * en cuanto se evalúa y, como está ligada a un nombre, vive hasta el final del pipeline.
 */
export function simulatePipeline(modes: [StageMode, StageMode, StageMode], sink: SinkMode, n: number, pass: (i: number) => boolean): PipeResult {
  const events: PipeEvent[] = [];
  const sizes = [0, 0, 0, 0];
  const mem: [number, number][] = [[0, 0]];
  const total = () => sizes.reduce((a, b) => a + b, 0);
  const note = (dt = 0) => {
    const t = events.length + dt;
    const v = total();
    const last = mem[mem.length - 1];
    if (last[0] === t) last[1] = v;
    else mem.push([t, v]);
  };
  const log = (stage: number, item: number) => {
    events.push({ stage, item });
    note();
  };
  function* read() {
    for (let i = 0; i < n; i++) {
      log(0, i);
      yield i;
    }
  }
  function* parse(up: Iterable<number>) {
    for (const i of up) {
      log(1, i);
      yield i;
    }
  }
  function* filt(up: Iterable<number>) {
    for (const i of up) {
      log(2, i);
      if (pass(i)) yield i;
    }
  }
  // cada lista tiene nombre (lines, records, valid): sigue referenciada, y viva, hasta el final del pipeline
  const materialize = (k: number, g: Iterable<number>) => {
    const arr: number[] = [];
    for (const x of g) {
      arr.push(x);
      sizes[k] = arr.length;
      note();
    }
    return arr;
  };
  let up: Iterable<number> = [];
  for (let k = 0; k < 3; k++) {
    const g = k === 0 ? read() : k === 1 ? parse(up) : filt(up);
    up = modes[k] === 'list' ? materialize(k, g) : g;
  }
  let firstOut = -1;
  for (const x of up) {
    log(3, x);
    if (firstOut < 0) firstOut = events.length - 1;
    if (sink === 'sorted') {
      sizes[3]++;
      note();
    }
  }
  const passed = sizes[3];
  // al terminar, todo se libera
  for (let j = 0; j < 4; j++) sizes[j] = 0;
  note(0.5);
  const peak = Math.max(...mem.map((p) => p[1]));
  return { events, mem, peak, firstOut, passed: sink === 'sorted' ? passed : events.filter((e) => e.stage === 3).length };
}
