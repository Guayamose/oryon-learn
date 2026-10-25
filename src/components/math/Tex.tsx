import { memo, useMemo } from 'react';
import katex from 'katex';
import { KATEX_MACROS } from '@/lib/math/macros.mjs';

const cache = new Map<string, string>();

export function renderTex(tex: string, display = false): string {
  const key = `${display ? 'D' : 'I'}${tex}`;
  let html = cache.get(key);
  if (html === undefined) {
    html = katex.renderToString(tex, {
      displayMode: display,
      throwOnError: false,
      strict: 'ignore',
      macros: { ...KATEX_MACROS },
      output: 'htmlAndMathml',
    });
    if (cache.size > 2000) cache.clear();
    cache.set(key, html);
  }
  return html;
}

/** Fórmula KaTeX dentro de un componente React (con las macros de la plataforma). */
export const Tex = memo(function Tex({ children, display = false, className }: { children: string; display?: boolean; className?: string }) {
  const html = useMemo(() => renderTex(children, display), [children, display]);
  const Tag = display ? 'div' : 'span';
  return <Tag className={className} dangerouslySetInnerHTML={{ __html: html }} />;
});

type Token = { kind: 'text' | 'math' | 'display' | 'code' | 'bold' | 'italic'; value: string };

/** Tokeniza texto con $...$, $$...$$, `código`, **negrita** y *cursiva*. */
function tokenize(src: string): Token[] {
  const out: Token[] = [];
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

/** Texto enriquecido para enunciados, opciones y pistas: admite matemáticas y un markdown mínimo. */
export const RichText = memo(function RichText({ text, as: Tag = 'span', className }: { text: string; as?: 'span' | 'div' | 'p'; className?: string }) {
  const tokens = useMemo(() => tokenize(text), [text]);
  return (
    <Tag className={className}>
      {tokens.map((t, i) => {
        switch (t.kind) {
          case 'math':
            return <Tex key={i}>{t.value}</Tex>;
          case 'display':
            return <Tex key={i} display>{t.value}</Tex>;
          case 'code':
            return <code key={i}>{t.value}</code>;
          case 'bold':
            return <strong key={i}>{t.value}</strong>;
          case 'italic':
            return <em key={i}>{t.value}</em>;
          default:
            return <span key={i}>{t.value}</span>;
        }
      })}
    </Tag>
  );
});
