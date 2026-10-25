import katex from 'katex';
import { KATEX_MACROS } from './macros.mjs';

export type InlineToken = { kind: 'text' | 'math' | 'display' | 'code' | 'bold' | 'italic'; value: string };

/** Tokeniza texto con $...$, $$...$$, `código`, **negrita** y *cursiva*. */
export function tokenizeInline(src: string): InlineToken[] {
  const out: InlineToken[] = [];
  const re = /\$\$([\s\S]+?)\$\$|\$([^$\n]+?)\$|`([^`]+)`|\*\*([^*]+)\*\*|\*([^*\n]+)\*/g;
  let last = 0;
  let m: RegExpExecArray | null;
  while ((m = re.exec(src))) {
    if (m.index > last) out.push({ kind: 'text', value: src.slice(last, m.index) });
    if (m[1] !== undefined) out.push({ kind: 'display', value: m[1] });
    else if (m[2] !== undefined) out.push({ kind: 'math', value: m[2] });
    else if (m[3] !== undefined) out.push({ kind: 'code', value: m[3] });
    else if (m[4] !== undefined) out.push({ kind: 'bold', value: m[4] });
    else if (m[5] !== undefined) out.push({ kind: 'italic', value: m[5] });
    last = re.lastIndex;
  }
  if (last < src.length) out.push({ kind: 'text', value: src.slice(last) });
  return out;
}

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

export function katexHTML(tex: string, display = false): string {
  return katex.renderToString(tex, { displayMode: display, throwOnError: false, strict: 'ignore', macros: { ...KATEX_MACROS }, output: 'htmlAndMathml' });
}

/** HTML a partir de texto con matemáticas y markdown mínimo (para pies de figura y textos cortos en Astro). */
export function renderInlineHTML(src: string): string {
  return tokenizeInline(src)
    .map((t) => {
      switch (t.kind) {
        case 'math':
          return katexHTML(t.value);
        case 'display':
          return katexHTML(t.value, true);
        case 'code':
          return `<code>${esc(t.value)}</code>`;
        case 'bold':
          return `<strong>${esc(t.value)}</strong>`;
        case 'italic':
          return `<em>${esc(t.value)}</em>`;
        default:
          return esc(t.value);
      }
    })
    .join('');
}
