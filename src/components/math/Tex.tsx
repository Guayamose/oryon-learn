import { memo, useMemo } from 'react';
import katex from 'katex';
import { KATEX_MACROS } from '@/lib/math/macros.mjs';
import { tokenizeInline } from '@/lib/math/inline';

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

const tokenize = tokenizeInline;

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
