import type { CSSProperties, ReactNode } from 'react';

/*
  Utilidades comunes de los interactivos de m09-l21: una vista de código C++ con resaltado ligero
  y una vista de ensamblador x86-64 (sintaxis Intel de gcc) que distingue las instrucciones
  vectoriales de las escalares.
*/

const KEYWORDS = new Set([
  'for', 'if', 'else', 'return', 'const', 'auto', 'int', 'float', 'double', 'bool', 'void', 'char', 'struct', 'class',
  'template', 'typename', 'extern', 'namespace', 'using', 'true', 'false', 'nullptr', 'new', 'delete', 'static',
  'unsigned', 'while', 'break', 'continue', 'reinterpret_cast', 'static_cast', 'noexcept', 'constexpr', 'inline',
  '__restrict', '__attribute__', 'noinline',
]);

type Tok = { t: string; c?: string };

/** Trocea una línea de C++ en fragmentos con color (comentarios, cadenas, números, palabras clave, tipos std). */
export function tokenizeCpp(line: string): Tok[] {
  const out: Tok[] = [];
  const re = /(\/\/.*$)|("(?:[^"\\]|\\.)*")|(#\s*\w+)|(\b\d+(?:\.\d+)?(?:e[+-]?\d+)?[fu]?\b)|(\bstd::\w+)|([A-Za-z_]\w*)|(\s+)|(.)/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(line))) {
    if (m[1]) out.push({ t: m[1], c: 'var(--syn-comment)' });
    else if (m[2]) out.push({ t: m[2], c: 'var(--syn-string)' });
    else if (m[3]) out.push({ t: m[3], c: 'var(--syn-keyword)' });
    else if (m[4]) out.push({ t: m[4], c: 'var(--syn-number)' });
    else if (m[5]) out.push({ t: m[5], c: 'var(--syn-type)' });
    else if (m[6]) out.push({ t: m[6], c: KEYWORDS.has(m[6]) ? 'var(--syn-keyword)' : undefined });
    else out.push({ t: m[0] });
  }
  return out;
}

const mono: CSSProperties = {
  fontFamily: 'var(--font-mono)',
  fontSize: '0.74rem',
  lineHeight: 1.55,
  whiteSpace: 'pre',
};

export interface CodeViewProps {
  lines: string[];
  /** índice (desde 0) de la línea resaltada como «actual» */
  current?: number;
  /** color del resaltado de la línea actual */
  currentColor?: string;
  /** otras líneas marcadas (por ejemplo, la que contiene el error) */
  marked?: number[];
  markColor?: string;
  maxHeight?: number;
  numbers?: boolean;
  fontSize?: string;
}

/** Bloque de código C++ con números de línea y una línea actual resaltada. Se desplaza en horizontal por dentro. */
export function CodeView({ lines, current, currentColor = 'var(--accent)', marked = [], markColor = 'var(--status-critical)', maxHeight, numbers = true, fontSize }: CodeViewProps) {
  return (
    <div
      style={{
        background: 'var(--surface-sunken)',
        border: '1px solid var(--line)',
        borderRadius: 'var(--r-md)',
        overflow: 'auto',
        maxHeight,
        minWidth: 0,
        padding: '0.35rem 0',
      }}
    >
      <div style={{ display: 'inline-block', minWidth: '100%' }}>
        {lines.map((l, i) => {
          const isCur = i === current;
          const isMark = marked.includes(i);
          const bar = isCur ? currentColor : isMark ? markColor : 'transparent';
          return (
            <div
              key={i}
              style={{
                ...mono,
                ...(fontSize ? { fontSize } : {}),
                display: 'flex',
                borderLeft: `3px solid ${bar}`,
                background: isCur ? `color-mix(in srgb, ${currentColor} 14%, transparent)` : isMark ? `color-mix(in srgb, ${markColor} 10%, transparent)` : undefined,
                paddingRight: '0.75rem',
              }}
            >
              {numbers && (
                <span style={{ color: 'var(--ink-3)', width: '2.1em', textAlign: 'right', paddingRight: '0.7em', flex: 'none', userSelect: 'none' }}>{i + 1}</span>
              )}
              <span style={{ paddingLeft: numbers ? 0 : '0.6rem' }}>
                {tokenizeCpp(l).map((tk, k) => (
                  <span key={k} style={tk.c ? { color: tk.c } : undefined}>
                    {tk.t}
                  </span>
                ))}
                {l.length === 0 ? ' ' : null}
              </span>
            </div>
          );
        })}
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Ensamblador                                                         */
/* ------------------------------------------------------------------ */

export type AsmKind = 'ymm' | 'xmmPacked' | 'scalarFp' | 'label' | 'branch' | 'other';

const PACKED = /\bv?(add|sub|mul|div|max|min|blendv|cmp\w*|f\w*madd\w*|f\w*msub\w*|and|andn|or|xor|sqrt|rsqrt|rcp|broadcast\w*|movu|mova|shuf|hadd|perm\w*|extract\w*|insert\w*|movhl|movlh|unpck\w*)p[sd]\b/;
const SCALAR = /\bv?(add|sub|mul|div|max|min|sqrt|f\w*madd\w*|f\w*msub\w*|comi|ucomi|cvt\w*)s[sd]\b/;

export function asmKind(line: string): AsmKind {
  const t = line.trim();
  if (t.endsWith(':')) return 'label';
  if (/\bymm\d+/.test(t)) return 'ymm';
  if (PACKED.test(t) && /\bxmm\d+/.test(t) && !/^v?mov(a|u)p[sd] xmm\d+, xmm\d+$/.test(t) && !/^v?xorp[sd] (xmm\d+), \1/.test(t)) return 'xmmPacked';
  if (SCALAR.test(t) || /^v?movs[sd]\b/.test(t)) return 'scalarFp';
  if (/^j\w+/.test(t) || t === 'ret') return 'branch';
  return 'other';
}

export const ASM_COLOR: Record<AsmKind, string> = {
  ymm: 'var(--viz-1)',
  xmmPacked: 'var(--viz-3)',
  scalarFp: 'var(--viz-2)',
  label: 'var(--ink-3)',
  branch: 'var(--syn-keyword)',
  other: 'var(--ink-2)',
};

export interface AsmViewProps {
  lines: string[];
  /** [inicio, fin] del bucle caliente, índices inclusivos */
  loop: [number, number] | null;
  /** muestra solo el bucle caliente (y una línea de contexto) */
  onlyLoop: boolean;
  maxHeight?: number;
}

export function AsmView({ lines, loop, onlyLoop, maxHeight }: AsmViewProps) {
  const lo = loop && onlyLoop ? loop[0] : 0;
  const hi = loop && onlyLoop ? loop[1] : lines.length - 1;
  const rows: ReactNode[] = [];
  for (let i = lo; i <= hi; i++) {
    const l = lines[i];
    const k = asmKind(l);
    const inLoop = !!loop && i >= loop[0] && i <= loop[1];
    rows.push(
      <div
        key={i}
        style={{
          ...mono,
          fontSize: '0.71rem',
          lineHeight: 1.5,
          display: 'flex',
          borderLeft: `3px solid ${inLoop ? 'var(--accent)' : 'transparent'}`,
          background: inLoop && !onlyLoop ? 'color-mix(in srgb, var(--accent) 9%, transparent)' : undefined,
          paddingRight: '0.75rem',
          color: ASM_COLOR[k],
          fontWeight: k === 'ymm' || k === 'xmmPacked' ? 600 : 400,
        }}
      >
        <span style={{ color: 'var(--ink-3)', width: '2.4em', textAlign: 'right', paddingRight: '0.7em', flex: 'none', userSelect: 'none', fontWeight: 400 }}>{i + 1}</span>
        <span>{k === 'label' ? l : l.replace(/^\s+/, '  ')}</span>
      </div>,
    );
  }
  return (
    <div
      style={{
        background: 'var(--surface-sunken)',
        border: '1px solid var(--line)',
        borderRadius: 'var(--r-md)',
        overflow: 'auto',
        maxHeight,
        minWidth: 0,
        padding: '0.35rem 0',
      }}
    >
      <div style={{ display: 'inline-block', minWidth: '100%' }}>{rows}</div>
    </div>
  );
}

/** Pastilla de texto pequeña (etiqueta de estado). */
export function Pill({ children, color }: { children: ReactNode; color: string }) {
  return (
    <span
      style={{
        display: 'inline-block',
        font: '600 0.7rem var(--font-sans)',
        color,
        border: `1px solid ${color}`,
        background: `color-mix(in srgb, ${color} 12%, transparent)`,
        borderRadius: 'var(--r-pill)',
        padding: '0.05rem 0.5rem',
        whiteSpace: 'nowrap',
      }}
    >
      {children}
    </span>
  );
}
