import { useMemo, useState } from 'react';
import { Widget, Select, Player, Readout, Callout, RichText, ControlGroup, useStepper, useWidth } from '@/widgets/kit';
import { buildHuffman, entBits, leavesOf, log2, num, px, queueAt, shannonLength } from './lib';

/*
  Interactivo 2 de m07-l05: «Huffman paso a paso».
  Pregunta: ¿cómo se construye el código óptimo y cuánto se aleja de la entropía?
  El usuario elige una fuente (o escribe frecuencias, o pega un texto) y reproduce la construcción: en cada paso se
  fusionan los dos nodos menos pesados de la cola de prioridad. El árbol final aporta las palabras; el panel compara la
  longitud media de Huffman con la del código de Shannon ⌈−log p⌉, con la entropía y con una longitud fija.
  Invariante que se muestra en vivo: la longitud media es la suma de los pesos de los nodos internos creados.
*/

type Item = { label: string; w: number };
type PresetKey = 'four' | 'dyadic' | 'uniform' | 'skew' | 'abra' | 'texto' | 'custom';

const PRESETS: Record<Exclude<PresetKey, 'custom'>, { label: string; text: string }> = {
  four: { label: 'p = (0.4, 0.3, 0.2, 0.1)', text: '40 30 20 10' },
  dyadic: { label: 'Diádica (1/2, 1/4, 1/8, 1/8)', text: '4 2 1 1' },
  uniform: { label: 'Uniforme sobre 8 símbolos', text: '1 1 1 1 1 1 1 1' },
  skew: { label: 'Muy sesgada (60, 20, 10, 5, 3, 2)', text: '60 20 10 5 3 2' },
  abra: { label: 'Texto: abracadabra', text: 'abracadabra' },
  texto: { label: 'Texto: la entropía mide la sorpresa', text: 'la entropía mide la sorpresa' },
};
const MAXSYM = 10;
const NAMES = 'abcdefghij';

/** Interpreta la entrada: lista de frecuencias numéricas o, si no, un texto cuyos caracteres se cuentan. */
function parseInput(text: string, en: boolean): { items: Item[]; note: string } {
  const t = text.trim();
  if (/^[\d\s,;.]+$/.test(t) && /\d/.test(t)) {
    const raw = t.split(/[\s,;]+/).filter((s) => s.length > 0);
    // decimales (0.4 0.3 ...): se escalan a enteros para que los empates sean exactos
    const dec = Math.min(4, Math.max(0, ...raw.map((s) => (s.includes('.') ? s.split('.')[1].length : 0))));
    const nums = raw
      .map((s) => Math.round(Number(s) * 10 ** dec))
      .filter((v) => Number.isFinite(v) && v > 0);
    const kept = nums.slice(0, MAXSYM);
    const items = kept.map((w, i) => ({ label: NAMES[i], w }));
    const notes = [nums.length > MAXSYM ? (en ? `Using the first ${MAXSYM} frequencies.` : `Se usan las primeras ${MAXSYM} frecuencias.`) : '', dec > 0 ? (en ? `Weights multiplied by ${10 ** dec} to use integers.` : `Pesos multiplicados por ${10 ** dec} para trabajar con enteros.`) : ''];
    return { items, note: notes.filter(Boolean).join(' ') };
  }
  const counts = new Map<string, number>();
  for (const ch of text) counts.set(ch, (counts.get(ch) ?? 0) + 1);
  const all = [...counts.entries()].sort((a, b) => b[1] - a[1]);
  const kept = all.slice(0, MAXSYM);
  return {
    items: kept.map(([ch, w]) => ({ label: ch === ' ' ? '␣' : ch, w })),
    note: all.length > MAXSYM ? (en ? `There are ${all.length} distinct symbols: using the ${MAXSYM} most frequent.` : `Hay ${all.length} símbolos distintos: se usan los ${MAXSYM} más frecuentes.`) : '',
  };
}

const C_HUFF = 'var(--viz-1)';
const C_SHAN = 'var(--viz-7)';
const C_FIX = 'var(--viz-4)';
const C_ENT = 'var(--ink-2)';
const C_ACT = 'var(--viz-2)';
const C_NEW = 'var(--viz-5)';

const txt = { fontFamily: 'var(--font-sans)', fontSize: 11, fill: 'var(--ink-3)', fontVariantNumeric: 'tabular-nums' as const };

export default function HuffmanStepper({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const [preset, setPreset] = useState<PresetKey>('four');
  const [text, setText] = useState(PRESETS.four.text);
  const [wrapRef, w] = useWidth<HTMLDivElement>(560, 280);

  const { items, note } = useMemo(() => parseInput(text, en), [text, en]);
  const valid = items.length >= 2;
  const safe = valid ? items : [{ label: 'a', w: 1 }, { label: 'b', w: 1 }];
  const ws = safe.map((i) => i.w);
  const h = useMemo(() => buildHuffman(ws), [ws.join(',')]); // eslint-disable-line react-hooks/exhaustive-deps
  const n = ws.length;
  const m = h.merges.length;
  const stepper = useStepper(m + 1, { interval: 1100, startAtEnd: true });
  const s = Math.min(stepper.step, m);
  const final = s === m;

  const p = ws.map((x) => x / h.total);
  const H = entBits(p);
  const Lh = h.lens.reduce((a, l, i) => a + l * p[i], 0);
  const Ls = shannonLength(p);
  const Lf = Math.ceil(log2(n) - 1e-12);
  const acc = h.merges.slice(0, s).reduce((a, mg) => a + h.nodes[mg.c].w, 0) / h.total;

  // ---------- geometría del árbol ----------
  const order = leavesOf(h, h.root); // ids de hojas = índices de símbolo, en orden de dibujo
  const heightOf = useMemo(() => {
    const ht = new Map<number, number>();
    const rec = (id: number): number => {
      const nd = h.nodes[id];
      const v = nd.kids ? 1 + Math.max(rec(nd.kids[0]), rec(nd.kids[1])) : 0;
      ht.set(id, v);
      return v;
    };
    rec(h.root);
    return ht;
  }, [h]);
  const maxH = heightOf.get(h.root) ?? 1;
  const pad = 14;
  const dx = (w - 2 * pad) / n;
  const dy = 36;
  const top = 22;
  const yLeaf = top + maxH * dy;
  const xMap = useMemo(() => {
    const xm = new Map<number, number>();
    order.forEach((id, i) => xm.set(id, pad + dx * (i + 0.5)));
    const rec = (id: number): number => {
      const nd = h.nodes[id];
      if (!nd.kids) return xm.get(id)!;
      const v = (rec(nd.kids[0]) + rec(nd.kids[1])) / 2;
      xm.set(id, v);
      return v;
    };
    rec(h.root);
    return xm;
  }, [h, order, dx]);
  const X = (id: number) => xMap.get(id) ?? 0;
  const Y = (id: number) => yLeaf - (heightOf.get(id) ?? 0) * dy;
  const rad = n > 8 ? 12 : 14;
  const svgH = yLeaf + 62;

  // ---------- estado de la animación ----------
  const queue = queueAt(h, s);
  const nextPair = !final ? [h.merges[s].a, h.merges[s].b] : [];
  const created = s > 0 ? h.merges[s - 1].c : -1;
  const visible = new Set<number>([...h.nodes.filter((x) => x.sym !== null).map((x) => x.id), ...h.merges.slice(0, s).map((x) => x.c)]);
  const nameOf = (id: number): string => {
    const letters = leavesOf(h, id).map((l) => safe[l].label).join('');
    return letters.length > 5 ? letters.slice(0, 4) + '…' : letters;
  };

  const status = (() => {
    if (!valid) return { tone: 'warn' as const, text: en ? 'Enter at least two distinct symbols (or two positive frequencies).' : 'Escribe al menos dos símbolos distintos (o dos frecuencias positivas).' };
    if (s === 0) {
      const mg = h.merges[0];
      return { tone: 'info' as const, text: en ? `Initial queue: ${n} leaves sorted by weight. First remove the two lightest, **${nameOf(mg.a)}** (${h.nodes[mg.a].w}) and **${nameOf(mg.b)}** (${h.nodes[mg.b].w}).` : `Cola inicial: ${n} hojas ordenadas por peso. Primer paso: se sacan las dos más ligeras, **${nameOf(mg.a)}** (${h.nodes[mg.a].w}) y **${nameOf(mg.b)}** (${h.nodes[mg.b].w}).` };
    }
    if (!final) {
      const prev = h.merges[s - 1];
      const mg = h.merges[s];
      return { tone: 'info' as const, text: en ? `Step ${s}: ${nameOf(prev.a)} + ${nameOf(prev.b)} form a node of weight ${h.nodes[prev.c].w}, returned to the queue. The two lightest are now **${nameOf(mg.a)}** (${h.nodes[mg.a].w}) and **${nameOf(mg.b)}** (${h.nodes[mg.b].w}).` : `Paso ${s}: ${nameOf(prev.a)} + ${nameOf(prev.b)} dan un nodo de peso ${h.nodes[prev.c].w}, que vuelve a la cola. Ahora las dos más ligeras son **${nameOf(mg.a)}** (${h.nodes[mg.a].w}) y **${nameOf(mg.b)}** (${h.nodes[mg.b].w}).` };
    }
    return { tone: 'good' as const, text: en ? `Tree complete in ${m} steps. Internal-node weights sum to $L = ${num(acc, 3)}$ bits per symbol, exactly the mean code length. Rounding to integer lengths costs $L - H = ${num(Lh - H, 3)}$ bits.` : `Árbol completo en ${m} pasos. La suma de los pesos de los nodos internos es $L = ${num(acc, 3)}$ bits por símbolo, justo la longitud media del código. El redondeo a longitudes enteras cuesta $L - H = ${num(Lh - H, 3)}$ bits.` };
  })();

  const choose = (k: PresetKey) => {
    setPreset(k);
    if (k !== 'custom') setText(PRESETS[k].text);
    stepper.setPlaying(false);
    stepper.setStep(0);
  };

  const barMax = Math.max(Lf, Ls, Lh, H, 1e-9);
  const bars: { name: string; v: number; col: string; hide?: boolean; sub: string }[] = [
    { name: en ? 'Entropy' : 'Entropía', v: H, col: C_ENT, sub: '$\\Ent(p)$' },
    { name: 'Huffman', v: Lh, col: C_HUFF, hide: !final, sub: en ? 'optimal' : 'óptimo' },
    { name: 'Shannon', v: Ls, col: C_SHAN, sub: '$\\lceil -\\log p\\rceil$' },
    { name: en ? 'Fixed length' : 'Longitud fija', v: Lf, col: C_FIX, sub: '$\\lceil \\log n\\rceil$' },
  ];

  return (
    <Widget locale={locale}
      onReset={() => choose('four')}
      hint={en ? 'Press ▶ to watch construction, or step through it. Change frequencies or paste text to rebuild the tree.' : 'Pulsa ▶ para ver la construcción, o avanza paso a paso. Cambia las frecuencias o pega un texto: el árbol se reconstruye.'}
      controls={
        <>
          <Select label={en ? 'Example' : 'Ejemplo'} value={preset} options={[...(preset === 'custom' ? [{ value: 'custom' as PresetKey, label: en ? 'Custom' : 'Personalizado' }] : []), ...(Object.keys(PRESETS) as (keyof typeof PRESETS)[]).map((k) => ({ value: k as PresetKey, label: en ? ({ four: 'p = (0.4, 0.3, 0.2, 0.1)', dyadic: 'Dyadic (1/2, 1/4, 1/8, 1/8)', uniform: 'Uniform over 8 symbols', skew: 'Highly skewed (60, 20, 10, 5, 3, 2)', abra: 'Text: abracadabra', texto: 'Text: la entropía mide la sorpresa' } as const)[k] : PRESETS[k].label }))]} onChange={(k) => choose(k)} />
          <ControlGroup title={en ? 'Frequencies or text' : 'Frecuencias o texto'}>
            <input
              type="text"
              value={text}
              spellCheck={false}
              aria-label={en ? 'Space-separated frequencies, or text' : 'Frecuencias separadas por espacios, o un texto'}
              onChange={(e) => {
                setText(e.target.value.slice(0, 120));
                setPreset('custom');
                stepper.setPlaying(false);
                stepper.setStep(0);
              }}
              style={{ width: '100%', boxSizing: 'border-box', padding: '0.4rem 0.55rem', border: '1px solid var(--line-strong)', borderRadius: 6, background: 'var(--surface)', color: 'var(--ink)', font: '400 0.85rem var(--font-mono)' }}
            />
            {note && <div style={{ font: '400 0.75rem var(--font-sans)', color: 'var(--ink-3)', marginTop: 4 }}>{note}</div>}
          </ControlGroup>
        </>
      }
      readouts={
        <>
          <Readout label={en ? 'Sum of merged weights' : 'Suma de pesos fusionados'} value={`${num(acc, 3)} bits`} emphasis color={C_HUFF} />
          <Readout label="Huffman $L$" value={final ? `${num(Lh, 3)} bits` : (en ? 'when complete' : 'al terminar')} />
          <Readout label={en ? 'Entropy $H$' : 'Entropía $H$'} value={`${num(H, 3)} bits`} />
          <Readout label="Shannon $\lceil -\log p \rceil$" value={`${num(Ls, 3)} bits`} />
          <Readout label={en ? 'Fixed length' : 'Longitud fija'} value={`${Lf} bits`} />
          <Callout tone={status.tone}>
            <RichText text={status.text} />
          </Callout>
        </>
      }
    >
      <div ref={wrapRef} style={{ minWidth: 0 }}>
        {/* cola de prioridad */}
        <div style={{ font: '600 0.78rem var(--font-sans)', color: 'var(--ink-2)', margin: '0 0 0.3rem 0.25rem' }}>
          {en ? 'Priority queue (smallest weight first)' : 'Cola de prioridad (menor peso primero)'}{final ? '' : (en ? '; the first two are merged' : '; se fusionan los dos primeros')}
        </div>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, margin: '0 0 0.4rem 0.25rem', minHeight: 40 }}>
          {queue.map((id) => {
            const act = nextPair.includes(id);
            return (
              <span
                key={id}
                style={{
                  display: 'inline-flex',
                  flexDirection: 'column',
                  alignItems: 'center',
                  minWidth: 38,
                  padding: '2px 7px',
                  borderRadius: 6,
                  border: `1.5px solid ${act ? C_ACT : 'var(--line-strong)'}`,
                  background: act ? 'color-mix(in srgb, var(--viz-2) 14%, transparent)' : 'var(--surface-2)',
                  font: '600 0.78rem var(--font-sans)',
                  color: 'var(--ink)',
                  fontVariantNumeric: 'tabular-nums',
                  lineHeight: 1.25,
                }}
              >
                <span style={{ fontFamily: 'var(--font-mono)', fontSize: '0.76rem' }}>{nameOf(id)}</span>
                <span style={{ color: 'var(--ink-2)', fontWeight: 500 }}>{h.nodes[id].w}</span>
              </span>
            );
          })}
        </div>

        <svg width={w} height={svgH} role="img" aria-label={en ? 'Huffman tree under construction' : 'Árbol de Huffman en construcción'} style={{ display: 'block', maxWidth: '100%' }}>
          {/* aristas */}
          {h.merges.slice(0, s).map((mg) => {
            const nd = h.nodes[mg.c];
            return nd.kids!.map((kid, b) => {
              const x1 = X(mg.c);
              const y1 = Y(mg.c);
              const x2 = X(kid);
              const y2 = Y(kid);
              return (
                <g key={`${mg.c}-${b}`}>
                  <line x1={px(x1)} y1={px(y1)} x2={px(x2)} y2={px(y2)} stroke="var(--ink-3)" strokeWidth={1.6} />
                  {final && (
                    <g>
                      <circle cx={px(x1 + (x2 - x1) * 0.5)} cy={px(y1 + (y2 - y1) * 0.5)} r={8} fill="var(--viz-surface)" stroke="var(--line-strong)" />
                      <text x={px(x1 + (x2 - x1) * 0.5)} y={px(y1 + (y2 - y1) * 0.5 + 0.5)} textAnchor="middle" dominantBaseline="middle" style={{ ...txt, fontWeight: 700, fill: 'var(--ink)', fontFamily: 'var(--font-mono)' }}>
                        {b}
                      </text>
                    </g>
                  )}
                </g>
              );
            });
          })}
          {/* nodos */}
          {h.nodes
            .filter((nd) => visible.has(nd.id))
            .map((nd) => {
              const leaf = nd.sym !== null;
              const act = nextPair.includes(nd.id);
              const isNew = nd.id === created && !final;
              const stroke = act ? C_ACT : isNew ? C_NEW : leaf ? C_HUFF : 'var(--ink-3)';
              const fill = act ? 'color-mix(in srgb, var(--viz-2) 22%, var(--viz-surface))' : isNew ? 'color-mix(in srgb, var(--viz-5) 20%, var(--viz-surface))' : leaf ? 'color-mix(in srgb, var(--viz-1) 16%, var(--viz-surface))' : 'var(--viz-surface)';
              return (
                <g key={nd.id}>
                  <circle cx={px(X(nd.id))} cy={px(Y(nd.id))} r={rad} fill={fill} stroke={stroke} strokeWidth={act || isNew ? 2.6 : 1.8} />
                  <text x={px(X(nd.id))} y={px(Y(nd.id) + 0.5)} textAnchor="middle" dominantBaseline="middle" style={{ ...txt, fontSize: nd.w >= 1000 ? 8.5 : 10.5, fontWeight: 700, fill: 'var(--ink)' }}>
                    {leaf ? safe[nd.sym!].label : nd.w}
                  </text>
                </g>
              );
            })}
          {/* pie de las hojas: peso, probabilidad y palabra */}
          {order.map((id) => (
            <g key={`l${id}`}>
              <text x={px(X(id))} y={yLeaf + rad + 14} textAnchor="middle" style={{ ...txt, fill: 'var(--ink-2)' }}>
                {h.nodes[id].w}
              </text>
              <text x={px(X(id))} y={yLeaf + rad + 28} textAnchor="middle" style={{ ...txt, fontSize: 10 }}>
                {num(p[id], 2)}
              </text>
              {final && (
                <text x={px(X(id))} y={yLeaf + rad + 45} textAnchor="middle" style={{ ...txt, fontFamily: 'var(--font-mono)', fontSize: n > 8 ? 10 : 12, fontWeight: 700, fill: 'var(--ink)' }}>
                  {h.words[id]}
                </text>
              )}
            </g>
          ))}
        </svg>

        <div style={{ margin: '0.15rem 0 0.4rem 0.25rem' }}>
          <Player locale={locale} stepper={stepper} label={(k) => (k === 0 ? (en ? 'Leaves' : 'Hojas') : k === m ? (en ? 'Complete tree' : 'Árbol completo') : (en ? `Merge ${k} of ${m}` : `Fusión ${k} de ${m}`))} />
        </div>

        {/* comparación de longitudes medias */}
        <div style={{ font: '600 0.78rem var(--font-sans)', color: 'var(--ink-2)', margin: '0.5rem 0 0.35rem 0.25rem' }}>{en ? 'Mean bits per symbol' : 'Bits por símbolo, en media'}</div>
        <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 6.2rem) minmax(0, 1fr) 3.4rem', gap: '0.3rem 0.6rem', alignItems: 'center', margin: '0 0 0 0.25rem' }}>
          {bars.map((b) => (
            <div key={b.name} style={{ display: 'contents' }}>
              <span style={{ font: '500 0.8rem var(--font-sans)', color: 'var(--ink-2)' }}>{b.name}</span>
              <div style={{ position: 'relative', height: 14, minWidth: 0 }}>
                <div style={{ position: 'absolute', inset: 0, background: 'var(--surface-3)', borderRadius: 3 }} />
                <div
                  style={{
                    position: 'absolute',
                    left: 0,
                    top: 0,
                    bottom: 0,
                    width: `${b.hide ? 0 : Math.round((b.v / barMax) * 1000) / 10}%`,
                    background: b.col,
                    opacity: 0.85,
                    borderRadius: 3,
                    transition: 'width 0.25s',
                  }}
                />
              </div>
              <span style={{ font: '600 0.8rem var(--font-sans)', color: 'var(--ink)', fontVariantNumeric: 'tabular-nums', textAlign: 'right' }}>{b.hide ? '·' : num(b.v, 3)}</span>
            </div>
          ))}
        </div>
      </div>
    </Widget>
  );
}
