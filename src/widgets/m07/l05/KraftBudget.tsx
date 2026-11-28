import { useState } from 'react';
import { Widget, Slider, Select, Readout, Callout, RichText, useWidth, useNarrow, VIZ } from '@/widgets/kit';
import { KD, KU, kraftLayout, num, px } from './lib';

/*
  Interactivo 1 de m07-l05: «El presupuesto de Kraft».
  Pregunta: ¿qué condición deben cumplir las longitudes de las palabras para que exista un código prefijo?
  Cada símbolo recibe una longitud con un deslizador. El árbol binario se dibuja como un «icicle»: a profundidad ℓ cada
  nodo ocupa un ancho 2^(-ℓ) del presupuesto total 1, y la palabra colocada en él bloquea todo su subárbol.
  Las palabras se colocan por longitud creciente, lo más a la izquierda posible (la construcción de la demostración).
  Si Σ 2^(-ℓ) > 1, las últimas no caben: se dibujan en rojo, «envueltas» módulo 1, encima de la palabra de la que serían
  extensión (colisión de prefijos).
*/

const NSYM = 5;
const LETTERS = ['A', 'B', 'C', 'D', 'E'];
const SYMCOL = (i: number) => VIZ(i + 1); // azul, naranja, aguamarina, amarillo, magenta
const RED = 'var(--viz-8)';

type PresetKey = 'start' | 'complete' | 'balanced' | 'slack' | 'flat' | 'short';
const PRESETS: Record<PresetKey, { label: string; lens: number[] }> = {
  start: { label: 'Inicial: 1 2 3 3 4', lens: [1, 2, 3, 3, 4] },
  complete: { label: 'Árbol lleno: 1 2 3 4 4', lens: [1, 2, 3, 4, 4] },
  balanced: { label: 'Equilibrado: 2 2 2 3 3', lens: [2, 2, 2, 3, 3] },
  slack: { label: 'Con holgura: 2 2 3 3 4', lens: [2, 2, 3, 3, 4] },
  flat: { label: 'Todas de 3 bits', lens: [3, 3, 3, 3, 3] },
  short: { label: 'Cortas: 1 1 2 2 2', lens: [1, 1, 2, 2, 2] },
};

const txt = { fontFamily: 'var(--font-sans)', fontSize: 11, fill: 'var(--ink-3)', fontVariantNumeric: 'tabular-nums' as const };

export default function KraftBudget({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const [lens, setLens] = useState<number[]>(PRESETS.start.lens);
  const [preset, setPreset] = useState<PresetKey | 'custom'>('start');
  const [wrapRef, w] = useWidth<HTMLDivElement>(560, 280);
  const narrow = useNarrow();

  const lay = kraftLayout(lens);
  const S = lay.units / KU;
  const bySym = (s: number) => lay.slots.find((x) => x.sym === s)!;

  const padL = narrow ? 24 : 34;
  const padR = 8;
  const uw = Math.max(120, w - padL - padR);
  const rowH = narrow ? 26 : 36;
  const top = 6;
  const rows = KD; // profundidades 1..KD
  const rowY = (d: number) => top + (d - 1) * rowH;
  const treeH = top + rows * rowH + 4;
  const xAt = (u: number) => padL + (u / KU) * uw;
  const wAt = (u: number) => (u / KU) * uw;

  // barra de presupuesto
  const barTop = treeH + 14;
  const barH = 22;
  const scale = uw / Math.max(1, S);
  const svgH = barTop + barH + 22;

  const setLen = (i: number, v: number) => {
    setLens((old) => old.map((x, j) => (j === i ? v : x)));
    setPreset('custom');
  };
  const pickPreset = (k: PresetKey) => {
    setLens(PRESETS[k].lens);
    setPreset(k);
  };

  // mensaje de estado
  const failing = lay.slots.filter((s) => !s.fits);
  const status = (() => {
    if (!lay.ok) {
      const f = failing[0];
      const who = f.clash.length ? (en ? ` Trying again from the left, candidate ${f.word} starts with the word of ${f.clash.map((c) => `${LETTERS[c]} (${bySym(c).word})`).join(' and ')}, which would be its prefix.` : ` Probando de nuevo desde la izquierda, el candidato ${f.word} empieza por la palabra de ${f.clash.map((c) => `${LETTERS[c]} (${bySym(c).word})`).join(' y ')}, que sería prefijo suyo.`) : '';
      return {
        tone: 'warn' as const,
        text: en ? `$\\sum 2^{-\\ell} = ${num(S, 4)} > 1$: no prefix code exists with these lengths. There is no room for symbol ${LETTERS[f.sym]}.${who}` : `$\\sum 2^{-\\ell} = ${num(S, 4)} > 1$: no existe ningún código prefijo con estas longitudes. Al símbolo ${LETTERS[f.sym]} no le queda sitio.${who}`,
      };
    }
    if (lay.units === KU)
      return { tone: 'good' as const, text: en ? '$\\sum 2^{-\\ell} = 1$: the tree is **full**, with no free leaves. No word can be shortened without colliding with another.' : `$\\sum 2^{-\\ell} = 1$: el árbol queda **lleno**, sin hojas libres. Ninguna palabra se puede acortar sin chocar con otra.` };
    const free = (KU - lay.units) / KU;
    const shorter = lens
      .map((l, i) => ({ i, l }))
      .filter(({ i, l }) => l > 1 && bySym(i).size <= KU - lay.units)
      .map(({ i }) => LETTERS[i]);
    const hint = shorter.length ? (en ? ` You can shorten a word for ${shorter.join(', ')} by one bit and a code still exists.` : ` Puedes acortar una palabra de ${shorter.join(', ')} en un bit y seguirá existiendo el código.`) : '';
    return { tone: 'info' as const, text: en ? `$\\sum 2^{-\\ell} = ${num(S, 4)} \\le 1$: a prefix code exists and $${num(free, 4)}$ budget remains (dashed nodes).${hint}` : `$\\sum 2^{-\\ell} = ${num(S, 4)} \\le 1$: existe un código prefijo y sobra presupuesto $${num(free, 4)}$ (los nodos discontinuos).${hint}` };
  })();

  const letterFit = (width: number) => (width >= 52 ? 'full' : width >= 15 ? 'letter' : 'none');

  return (
    <Widget locale={locale}
      onReset={() => pickPreset('start')}
      hint={en ? 'Change the lengths. Each node width is its cost: a word of $\\ell$ bits consumes $2^{-\\ell}$ of the budget 1 and blocks everything below it.' : 'Mueve las longitudes. El ancho de cada nodo es lo que cuesta: una palabra de $\\ell$ bits consume $2^{-\\ell}$ del presupuesto 1 y bloquea todo lo que cuelga de ella.'}
      controls={
        <>
          <Select
            label={en ? 'Example' : 'Ejemplo'}
            value={preset}
            options={[...(preset === 'custom' ? [{ value: 'custom' as PresetKey | 'custom', label: en ? 'Custom' : 'Personalizado' }] : []), ...(Object.keys(PRESETS) as PresetKey[]).map((k) => ({ value: k as PresetKey | 'custom', label: en ? ({ start: 'Initial: 1 2 3 3 4', complete: 'Full tree: 1 2 3 4 4', balanced: 'Balanced: 2 2 2 3 3', slack: 'With slack: 2 2 3 3 4', flat: 'All 3 bits', short: 'Short: 1 1 2 2 2' } as const)[k] : PRESETS[k].label }))]}
            onChange={(k) => {
              if (k !== 'custom') pickPreset(k);
            }}
          />
          {Array.from({ length: NSYM }, (_, i) => (
            <Slider key={i} label={en ? `Length of ${LETTERS[i]}` : `Longitud de ${LETTERS[i]}`} value={lens[i]} min={1} max={KD} step={1} onChange={(v) => setLen(i, v)} color={SYMCOL(i)} format={(v) => `${v} bit${v > 1 ? 's' : ''}`} />
          ))}
        </>
      }
      readouts={
        <>
          <Readout label="$\sum 2^{-\ell}$" value={`${num(S, 4)}  (${lay.units}/${KU})`} emphasis color={lay.ok ? undefined : RED} />
          <Readout label={en ? 'Free budget' : 'Presupuesto libre'} value={lay.ok ? num((KU - lay.units) / KU, 4) : (en ? '0 (overflow)' : '0 (desbordado)')} />
          <Readout label={en ? 'Words without room' : 'Palabras sin sitio'} value={String(failing.length)} color={failing.length ? RED : undefined} />
          <Callout tone={status.tone}>
            <RichText text={status.text} />
          </Callout>
        </>
      }
    >
      <div ref={wrapRef} style={{ minWidth: 0 }}>
        <svg width={w} height={svgH} role="img" aria-label={en ? 'Binary tree with assigned words and Kraft budget' : 'Árbol binario con las palabras colocadas y presupuesto de Kraft'} style={{ display: 'block', maxWidth: '100%' }}>
          {/* rejilla del árbol: nodo (d, j) ocupa [j/2^d, (j+1)/2^d) */}
          {Array.from({ length: rows }, (_, r) => {
            const d = r + 1;
            const n = 2 ** d;
            return (
              <g key={d}>
                <text x={padL - 6} y={px(rowY(d) + rowH / 2)} textAnchor="end" dominantBaseline="middle" style={txt}>
                  {narrow ? d : `ℓ = ${d}`}
                </text>
                {Array.from({ length: n }, (_, j) => (
                  <rect key={j} x={px(padL + (j * uw) / n)} y={rowY(d)} width={px(uw / n)} height={rowH - 3} rx={2} fill="none" stroke="var(--viz-grid)" strokeWidth={1} />
                ))}
              </g>
            );
          })}

          {/* nodos libres */}
          {lay.ok &&
            lay.free.map((f, i) => {
              const d = KD - Math.log2(f.size);
              return (
                <g key={`f${i}`}>
                  <rect x={px(xAt(f.pos) + 1)} y={rowY(d) + 1} width={px(wAt(f.size) - 2)} height={rowH - 5} rx={3} fill="none" stroke="var(--ink-3)" strokeWidth={1.5} strokeDasharray="4 3" />
                  {wAt(f.size) >= 44 && (
                    <text x={px(xAt(f.pos) + wAt(f.size) / 2)} y={px(rowY(d) + rowH / 2 - 1)} textAnchor="middle" dominantBaseline="middle" style={{ ...txt, fontStyle: 'italic' }}>
                      {en ? 'free' : 'libre'}
                    </text>
                  )}
                </g>
              );
            })}

          {/* subárboles bloqueados y palabras */}
          {lay.slots
            .filter((s) => s.fits)
            .map((s) => {
              const col = SYMCOL(s.sym);
              const x = xAt(s.pos);
              const ww = wAt(s.size);
              const mode = letterFit(ww);
              return (
                <g key={s.sym}>
                  {Array.from({ length: KD - s.len }, (_, k) => (
                    <rect key={k} x={px(x + 1)} y={rowY(s.len + k + 1) + 1} width={px(ww - 2)} height={rowH - 5} rx={2} fill={col} opacity={0.14} />
                  ))}
                  <rect x={px(x + 1)} y={rowY(s.len) + 1} width={px(ww - 2)} height={rowH - 5} rx={3} fill={col} fillOpacity={0.3} stroke={col} strokeWidth={2} />
                  {mode !== 'none' && (
                    <text x={px(x + ww / 2)} y={px(rowY(s.len) + rowH / 2 - 1)} textAnchor="middle" dominantBaseline="middle" style={{ ...txt, fill: 'var(--ink)', fontWeight: 700 }}>
                      {mode === 'full' ? `${LETTERS[s.sym]} ${s.word}` : LETTERS[s.sym]}
                    </text>
                  )}
                </g>
              );
            })}

          {/* palabras que chocan */}
          {failing.map((s) => {
            const x = xAt(s.pos);
            const ww = wAt(s.size);
            const mode = letterFit(ww);
            return (
              <g key={`x${s.sym}`}>
                {s.clash.map((c) => {
                  const o = bySym(c);
                  return <rect key={c} x={px(xAt(o.pos) + 1)} y={rowY(o.len) + 1} width={px(wAt(o.size) - 2)} height={rowH - 5} rx={3} fill="none" stroke={RED} strokeWidth={2.4} strokeDasharray="5 3" />;
                })}
                <rect x={px(x + 1)} y={rowY(s.len) + 1} width={px(Math.max(ww - 2, 3))} height={rowH - 5} rx={3} fill={RED} fillOpacity={0.28} stroke={RED} strokeWidth={2} strokeDasharray="5 3" />
                {mode !== 'none' && (
                  <text x={px(x + ww / 2)} y={px(rowY(s.len) + rowH / 2 - 1)} textAnchor="middle" dominantBaseline="middle" style={{ ...txt, fill: 'var(--ink)', fontWeight: 700 }}>
                    {mode === 'full' ? `${LETTERS[s.sym]} ${s.word}` : LETTERS[s.sym]}
                  </text>
                )}
              </g>
            );
          })}

          {/* barra de presupuesto */}
          <text x={padL} y={barTop - 5} style={{ ...txt, fontWeight: 600, fill: 'var(--ink-2)' }}>
            {en ? 'Budget consumed, word by word' : 'Presupuesto consumido, palabra a palabra'}
          </text>
          {lay.slots.map((s, idx) => {
            const before = lay.slots.slice(0, idx).reduce((a, t) => a + t.size, 0);
            const col = SYMCOL(s.sym);
            const x0 = padL + (before / KU) * scale;
            const ww = (s.size / KU) * scale;
            const over = before + s.size > KU;
            return (
              <g key={s.sym}>
                <rect x={px(x0 + 0.5)} y={barTop} width={px(Math.max(ww - 1, 1))} height={barH} rx={2} fill={over ? RED : col} fillOpacity={over ? 0.4 : 0.35} stroke={over ? RED : col} strokeWidth={1.6} strokeDasharray={over ? '4 3' : undefined} />
                {ww >= 13 && (
                  <text x={px(x0 + ww / 2)} y={barTop + barH / 2 + 0.5} textAnchor="middle" dominantBaseline="middle" style={{ ...txt, fill: 'var(--ink)', fontWeight: 700 }}>
                    {LETTERS[s.sym]}
                  </text>
                )}
              </g>
            );
          })}
          {/* marca de 1 */}
          <line x1={px(padL + scale)} x2={px(padL + scale)} y1={barTop - 4} y2={barTop + barH + 5} stroke="var(--ink)" strokeWidth={1.6} />
          <text x={px(padL + scale)} y={barTop + barH + 17} textAnchor="middle" style={{ ...txt, fill: 'var(--ink)', fontWeight: 700 }}>
            1
          </text>
          <text x={padL} y={barTop + barH + 17} textAnchor="middle" style={txt}>
            0
          </text>
        </svg>

        {/* lista de palabras */}
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.3rem 0.9rem', margin: '0.3rem 0 0 0.25rem', font: '400 0.8rem var(--font-sans)', color: 'var(--ink-2)' }}>
          {Array.from({ length: NSYM }, (_, i) => {
            const s = bySym(i);
            return (
              <span key={i} style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontVariantNumeric: 'tabular-nums', color: s.fits ? 'var(--ink-2)' : RED }}>
                <span aria-hidden="true" style={{ width: 10, height: 10, borderRadius: 2, background: s.fits ? SYMCOL(i) : RED, display: 'inline-block' }} />
                <b style={{ color: 'var(--ink)' }}>{LETTERS[i]}</b>
                <code style={{ fontFamily: 'var(--font-mono)', fontSize: '0.78rem' }}>{s.fits ? s.word : `${s.word}?`}</code>
              </span>
            );
          })}
        </div>
      </div>
    </Widget>
  );
}
