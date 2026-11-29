import TrieRadixEnglish from './TrieRadix.english';
import { useWidgetLocale } from '@/widgets/kit/locale';
import type { Locale } from '@/lib/i18n';
import { useMemo, useState } from 'react';
import { Widget, Segmented, Readout, Legend, RichText, useWidth, useNarrow, num } from '@/widgets/kit';
import { Field, buildTrie, cleanWords, compressTrie, layoutTree, px, walkPrefix } from './lib';

/*
  Interactivo de m08-l12: el mismo conjunto de claves como trie y como árbol radix.
  Se editan las claves, se alterna entre las dos estructuras y se teclea un prefijo: el recorrido se ilumina nodo a nodo,
  y en el radix puede terminar a mitad de una arista.
*/

const PRESETS = {
  latin: { words: 'romane, romanus, romulus, rubens, ruber, rubicon, rubicundus', query: 'rubi' },
  api: { words: 'eval, exec, execl, execv, system, popen, pickle.loads', query: 'exec' },
  bits: { words: '0, 00, 001, 0010, 0011, 01, 1011', query: '001' },
} as const;
type PresetId = keyof typeof PRESETS;

function TrieRadixSpanish() {
  const [src, setSrc] = useState<string>(PRESETS.latin.words);
  const [query, setQuery] = useState<string>(PRESETS.latin.query);
  const [mode, setMode] = useState<'trie' | 'radix'>('trie');
  const [preset, setPreset] = useState<PresetId>('latin');
  const [wrapRef, w] = useWidth<HTMLDivElement>(560, 280);
  const narrow = useNarrow();

  const words = useMemo(() => cleanWords(src), [src]);
  const trie = useMemo(() => buildTrie(words), [words]);
  const radix = useMemo(() => compressTrie(trie), [trie]);
  const nodes = mode === 'trie' ? trie : radix;
  const lay = useMemo(() => layoutTree(nodes.map((n) => n.kids)), [nodes]);
  const q = query.toLowerCase();
  const path = useMemo(() => walkPrefix(nodes, q), [nodes, q]);
  const trieEnd = useMemo(() => walkPrefix(trie, q), [trie, q]);
  const completions = words.filter((x) => x.startsWith(q));

  const totalChars = words.reduce((s, x) => s + x.length, 0);
  const edges = (arr: typeof trie) => arr.length - 1;

  const dy = narrow ? 36 : 44;
  const m = { l: 16, r: 16, t: 24, b: 34 };
  const plotW = w - m.l - m.r;
  const H = m.t + Math.max(1, lay.maxDepth) * dy + m.b;
  const R = narrow ? 7.5 : 9;
  const X = (i: number) => px(m.l + lay.x[i] * plotW);
  const Y = (i: number) => px(m.t + lay.y[i] * dy);
  const onPath = new Set(path.nodes);
  const edgeOnPath = (i: number) => nodes[i].parent >= 0 && onPath.has(i) && onPath.has(nodes[i].parent);
  const bad = !path.ok && q.length > 0;
  const longest = Math.max(1, ...words.map((x) => x.length));
  const leafFont = Math.max(7.5, Math.min(narrow ? 9 : 10.5, (plotW / Math.max(1, lay.leaves) / (longest * 0.62)) * 1.6));

  const choose = (id: PresetId) => {
    setPreset(id);
    setSrc(PRESETS[id].words);
    setQuery(PRESETS[id].query);
  };
  const reset = () => {
    choose('latin');
    setMode('trie');
  };

  const visited = mode === 'trie' ? trieEnd.consumed + 1 : path.nodes.length + (path.partial ? 1 : 0);
  const kib = (nNodes: number) => `${num((nNodes * 256 * 8) / 1024, 1)} KiB`;

  const msg =
    q.length === 0
      ? 'Escribe un prefijo para recorrer el árbol desde la raíz.'
      : bad
        ? `No hay ninguna clave con el prefijo «${q}»: el recorrido se detiene tras ${path.consumed} carácter${path.consumed === 1 ? '' : 'es'}.`
        : `${completions.length} clave${completions.length === 1 ? '' : 's'} con el prefijo «${q}»: ${completions.join(', ')}.`;

  return (
    <Widget
      onReset={reset}
      hint="Edita las claves (separadas por comas o espacios, hasta 12) y compara las dos estructuras con el mismo prefijo. En el radix, el recorrido puede acabar en mitad de una arista."
      controls={
        <>
          <Segmented<PresetId>
            label="Ejemplo"
            value={preset}
            onChange={choose}
            options={[
              { value: 'latin', label: 'Latín' },
              { value: 'api', label: 'Funciones' },
              { value: 'bits', label: 'Bits' },
            ]}
          />
          <Field label="Claves" value={src} onChange={setSrc} maxLength={120} />
          <Field label="Prefijo a buscar" value={query} onChange={setQuery} maxLength={14} />
          <Segmented<'trie' | 'radix'>
            label="Estructura"
            value={mode}
            onChange={setMode}
            options={[
              { value: 'trie', label: 'Trie' },
              { value: 'radix', label: 'Árbol radix' },
            ]}
          />
        </>
      }
      readouts={
        <>
          <Readout label="Claves $n$" value={String(words.length)} />
          <Readout label="Caracteres $\sum \lvert w \rvert$" value={String(totalChars)} />
          <Readout label="Nodos del trie" value={`${trie.length}`} emphasis={mode === 'trie'} />
          <Readout label="Nodos del radix" value={`${radix.length}`} emphasis={mode === 'radix'} />
          <Readout label="Cota radix $2n$" value={String(2 * words.length)} />
          <Readout label="Nodos visitados" value={String(visited)} color="var(--viz-1)" />
          <Readout label="Array de 256 punteros" value={kib(nodes.length)} />
        </>
      }
    >
      <div ref={wrapRef} style={{ minWidth: 0 }}>
        <svg width={w} height={H} role="img" aria-label={mode === 'trie' ? 'Trie de las claves' : 'Árbol radix de las claves'} style={{ display: 'block', maxWidth: '100%' }}>
          {/* aristas */}
          {nodes.slice(1).map((nd) => {
            const a = { x: X(nd.parent), y: Y(nd.parent) };
            const b = { x: X(nd.id), y: Y(nd.id) };
            const on = edgeOnPath(nd.id);
            const part = path.partial && path.partial.node === nd.id ? path.partial : null;
            const frac = part ? part.used / nd.label.length : 1;
            const mx = px((a.x + b.x) / 2);
            const my = px((a.y + b.y) / 2);
            return (
              <g key={`e${nd.id}`}>
                <line x1={a.x} y1={a.y} x2={b.x} y2={b.y} stroke="var(--ink-3)" strokeWidth={1.4} opacity={0.65} />
                {on && <line x1={a.x} y1={a.y} x2={b.x} y2={b.y} stroke="var(--viz-1)" strokeWidth={3.4} strokeLinecap="round" />}
                {part && (
                  <>
                    <line x1={a.x} y1={a.y} x2={px(a.x + (b.x - a.x) * frac)} y2={px(a.y + (b.y - a.y) * frac)} stroke={path.ok ? 'var(--viz-1)' : 'var(--viz-8)'} strokeWidth={3.4} strokeLinecap="round" />
                    <circle cx={px(a.x + (b.x - a.x) * frac)} cy={px(a.y + (b.y - a.y) * frac)} r={4.5} fill={path.ok ? 'var(--viz-1)' : 'var(--viz-8)'} stroke="var(--viz-surface)" strokeWidth={1.5} />
                  </>
                )}
                <text
                  x={mx}
                  y={my}
                  textAnchor="middle"
                  dominantBaseline="central"
                  style={{ font: `${on || part ? 700 : 600} ${narrow ? 10 : 11.5}px var(--font-mono)`, fill: on || part ? 'var(--viz-1)' : 'var(--ink-2)', paintOrder: 'stroke', stroke: 'var(--viz-surface)', strokeWidth: 4, strokeLinejoin: 'round' }}
                >
                  {nd.label}
                </text>
              </g>
            );
          })}
          {/* nodos */}
          {nodes.map((nd) => {
            const x = X(nd.id);
            const y = Y(nd.id);
            const on = onPath.has(nd.id);
            const last = on && nd.id === path.nodes[path.nodes.length - 1] && !path.partial;
            return (
              <g key={`n${nd.id}`}>
                {nd.end && <circle cx={x} cy={y} r={R + 3.5} fill="none" stroke={on ? 'var(--viz-1)' : 'var(--viz-3)'} strokeWidth={1.6} />}
                <circle cx={x} cy={y} r={R} fill={nd.end ? 'color-mix(in srgb, var(--viz-3) 30%, var(--viz-surface))' : on ? 'color-mix(in srgb, var(--viz-1) 22%, var(--viz-surface))' : 'var(--viz-surface)'} stroke={last ? (bad ? 'var(--viz-8)' : 'var(--viz-1)') : on ? 'var(--viz-1)' : 'var(--ink-3)'} strokeWidth={on ? 2.6 : 1.5} />
                {nd.id === 0 && (
                  <text x={x} y={y} textAnchor="middle" dominantBaseline="central" style={{ font: '600 10px var(--font-sans)', fill: 'var(--ink-3)' }}>
                    ε
                  </text>
                )}
                {nd.end && nd.kids.length === 0 && (
                  <text x={x} y={px(y + R + 15)} textAnchor="middle" style={{ font: `600 ${px(leafFont)}px var(--font-mono)`, fill: 'var(--ink-2)' }}>
                    {nd.str}
                  </text>
                )}
              </g>
            );
          })}
          {words.length === 0 && (
            <text x={px(w / 2)} y={60} textAnchor="middle" style={{ font: '0.85rem var(--font-sans)', fill: 'var(--ink-3)' }}>
              Escribe alguna clave.
            </text>
          )}
        </svg>
        <Legend
          items={[
            { label: 'fin de clave', color: 'var(--viz-3)', kind: 'dot' },
            { label: 'recorrido del prefijo', color: 'var(--viz-1)', kind: 'line' },
            { label: 'sin coincidencia', color: 'var(--viz-8)', kind: 'dot' },
          ]}
        />
        <div style={{ marginTop: '0.45rem', minHeight: '2.9em', font: '0.86rem/1.45 var(--font-sans)', color: 'var(--ink-2)' }} aria-live="polite">
          <RichText text={msg} />
          {mode === 'radix' && ` El trie tiene ${trie.length} nodos y ${edges(trie)} aristas; el radix, ${radix.length} y ${edges(radix)}.`}
        </div>
      </div>
    </Widget>
  );
}


export default function TrieRadix({ locale }: { locale?: Locale } = {}) {
  const language = useWidgetLocale(locale);
  return language === 'en' ? <TrieRadixEnglish /> : <TrieRadixSpanish />;
}
