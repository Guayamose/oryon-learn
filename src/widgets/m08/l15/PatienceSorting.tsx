import { useEffect, useMemo, useState } from 'react';
import { Widget, Segmented, Select, Slider, Toggle, Button, Readout, Legend, Player, useStepper, RichText, useWidth, VIZ } from '@/widgets/kit';
import { lisQuadratic, patience, prng, px } from './lib';

/*
  Interactivo 3 de m08-l15: patience sorting y la LIS.
  Las cartas de la secuencia se reparten una a una sobre el montón de más a la izquierda cuya carta de arriba no es menor
  (búsqueda binaria sobre las cimas, que siempre están ordenadas). El número de montones es la longitud de la LIS, y
  los punteros hacia atrás (la cima del montón anterior en el momento de colocar la carta) reconstruyen la subsecuencia.
*/

type Preset = 'example' | 'random' | 'sorted' | 'desc' | 'dups';

const EXAMPLE = [4, 9, 2, 7, 3, 8, 6, 10, 1, 5, 11, 7, 12, 8];

const PRESET_LABEL: Record<Preset, string> = {
  example: 'Ejemplo de la lección',
  random: 'Permutación aleatoria',
  sorted: 'Ya creciente',
  desc: 'Decreciente',
  dups: 'Con valores repetidos',
};

function makeSeq(p: Preset, n: number, seed: number): number[] {
  if (p === 'example') return EXAMPLE;
  if (p === 'sorted') return Array.from({ length: n }, (_, i) => i + 1);
  if (p === 'desc') return Array.from({ length: n }, (_, i) => n - i);
  const r = prng(seed * 9973 + 5);
  if (p === 'dups') return Array.from({ length: n }, () => 1 + Math.floor(r() * Math.max(2, Math.ceil(n / 3))));
  const out = Array.from({ length: n }, (_, i) => i + 1);
  for (let i = n - 1; i > 0; i--) {
    const j = Math.floor(r() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

export default function PatienceSorting({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const presetEn: Record<Preset, string> = { example: 'Lesson example', random: 'Random permutation', sorted: 'Already increasing', desc: 'Decreasing', dups: 'With repeated values' };
  const [preset, setPreset] = useState<Preset>('example');
  const [n, setN] = useState(14);
  const [seed, setSeed] = useState(1);
  const [strict, setStrict] = useState(true);
  const [pointers, setPointers] = useState(true);
  const [wrapRef, w] = useWidth<HTMLDivElement>(600, 280);

  const seq = useMemo(() => makeSeq(preset, n, seed), [preset, n, seed]);
  const N = seq.length;
  const P = useMemo(() => patience(seq, strict), [seq, strict]);
  const lisLen = useMemo(() => lisQuadratic(seq, strict), [seq, strict]);
  const total = N + 1 + P.chain.length;
  const stepper = useStepper(total, { interval: 800 });
  const s = Math.min(stepper.step, total - 1);
  const frame = P.frames[Math.min(s, N)];
  const finalPiles = P.frames[N].piles;
  const pileOf = useMemo(() => {
    const po = new Array<number>(N).fill(0);
    const lv = new Array<number>(N).fill(0);
    finalPiles.forEach((pile, p) => pile.forEach((idx, l) => { po[idx] = p; lv[idx] = l; }));
    return { po, lv };
  }, [finalPiles, N]);
  const recon = Math.max(0, s - N - 1 + 1); // pasos de reconstrucción ya dados (0 = ninguno)
  const chainShown = recon > 0 ? P.chain.slice(P.chain.length - Math.min(recon, P.chain.length)) : [];
  const chainSet = new Set(chainShown);
  const dealt = frame.card; // índice de la última carta repartida

  const reset = () => {
    setPreset('example');
    setN(14);
    setSeed(1);
    setStrict(true);
    setPointers(true);
    stepper.setPlaying(false);
    stepper.setStep(EXAMPLE.length);
  };
  const restart = () => stepper.reset();
  // estado inicial que ya enseña algo: todas las cartas repartidas (se puede retroceder o reproducir desde el principio)
  useEffect(() => {
    stepper.setStep(EXAMPLE.length);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // ---------- geometría ----------
  const pad = 10;
  const maxPile = Math.max(1, ...finalPiles.map((p) => p.length));
  const nPiles = Math.max(1, finalPiles.length);
  const chipW = Math.min(34, (w - 2 * pad) / N);
  const pileW = Math.min(64, (w - 2 * pad) / nPiles);
  const cw = Math.max(18, pileW - 8);
  const ch = 30;
  const off = 22;
  const pilesTop = 100;
  const H = pilesTop + (maxPile - 1) * off + ch + 30;
  const seqX = (i: number) => px(pad + i * chipW + chipW / 2);
  const pileX = (p: number) => px(pad + p * pileW + pileW / 2);
  const cardY = (idx: number) => px(pilesTop + pileOf.lv[idx] * off);

  // ---------- texto ----------
  let explain: string;
  if (s === 0) {
    explain = en ? (strict ? 'Deal the cards left to right. Each goes on the leftmost pile whose top card is **greater than or equal** (so the sequence is strictly increasing); if none exists, open a new pile on the right.' : 'Deal the cards left to right. Each goes on the leftmost pile whose top card is **strictly greater** (allowing repeats in a nondecreasing sequence); if none exists, open a new pile.') : strict
      ? 'Se reparten las cartas de izquierda a derecha. Cada una va sobre el montón de más a la izquierda cuya carta de arriba es **mayor o igual** (para que la secuencia sea estrictamente creciente); si no hay ninguno, abre un montón nuevo a la derecha.'
      : 'Se reparten las cartas de izquierda a derecha. Cada una va sobre el montón de más a la izquierda cuya carta de arriba es **estrictamente mayor** (para admitir repetidos, una secuencia no decreciente); si no hay ninguno, abre un montón nuevo.';
  } else if (s <= N) {
    const x = seq[frame.card];
    const tops = frame.piles.map((p) => seq[p[p.length - 1]]);
    const probeTxt = frame.probes.length === 0 ? (en ? 'There were no piles.' : 'No había montones.') : en ? `Binary search compares pile tops ${frame.probes.map((p) => p.pile + 1).join(', ')} (${frame.probes.map((p) => p.top).join(', ')}).` : `La búsqueda binaria compara con las cimas de los montones ${frame.probes.map((p) => p.pile + 1).join(', ')} (${frame.probes.map((p) => p.top).join(', ')}).`;
    const ptr = P.back[frame.card];
    const opened = frame.piles[frame.pile].length === 1;
    explain = en ? `Card **${x}**. ${probeTxt} ${opened ? `No top covers it: open pile ${frame.pile + 1}.` : `Place it on pile ${frame.pile + 1}, replacing the previous top.`} ${ptr >= 0 ? `Its pointer refers to the top of pile ${frame.pile}, which was **${seq[ptr]}**.` : 'The first pile has no pointer.'} Current tops: $(${tops.join(', ')})$.` : `Carta **${x}**. ${probeTxt} ${opened ? `Ninguna cima la cubre: abre el montón ${frame.pile + 1}.` : `Va al montón ${frame.pile + 1}, sustituyendo a la cima anterior.`} ${ptr >= 0 ? `Su puntero apunta a la cima del montón ${frame.pile}, que era **${seq[ptr]}**.` : 'Al estar en el primer montón no tiene puntero.'} Cimas ahora: $(${tops.join(', ')})$.`;
  } else if (recon < P.chain.length) {
    explain = en ? `Reconstruction starts at the top of the last pile and follows the pointers backward. Subsequence cards so far: $${chainShown.map((i) => seq[i]).join(', ')}$.` : `Reconstrucción: se parte de la cima del último montón y se siguen los punteros hacia atrás. Cartas de la subsecuencia hasta ahora: $${chainShown.map((i) => seq[i]).join(', ')}$.`;
  } else {
    explain = en ? `Recovered subsequence: $(${P.chain.map((i) => seq[i]).join(', ')})$, of length **${P.chain.length}** = number of piles (${P.frames[N].piles.length}) = LIS length from the quadratic recurrence (${lisLen}).` : `Subsecuencia recuperada: $(${P.chain.map((i) => seq[i]).join(', ')})$, de longitud **${P.chain.length}** = número de montones (${P.frames[N].piles.length}) = longitud de la LIS por la recurrencia cuadrática (${lisLen}).`;
  }

  const probeColor = (goLeft: boolean) => (goLeft ? VIZ(6) : VIZ(8));

  return (
    <Widget
      onReset={reset}
      hint={en ? 'Advance card by card and see which tops binary search compares. Reconstruction follows the pointers. Try “Already increasing” (one pile per card), “Decreasing” (one pile) and the nondecreasing variant with repeated values.' : 'Avanza carta a carta y mira qué cimas compara la búsqueda binaria. Al final, la reconstrucción sigue los punteros. Prueba «Ya creciente» (un montón por carta), «Decreciente» (un solo montón) y la variante no decreciente con repetidos.'}
      controls={
        <>
          <Select<Preset>
            label={en ? 'Sequence' : 'Secuencia'}
            value={preset}
            onChange={(v) => { setPreset(v); restart(); }}
            options={(Object.keys(PRESET_LABEL) as Preset[]).map((k) => ({ value: k, label: en ? presetEn[k] : PRESET_LABEL[k] }))}
          />
          {preset !== 'example' && <Slider label={en ? 'Number of cards $n$' : 'Número de cartas $n$'} value={n} min={6} max={20} step={1} onChange={(v) => { setN(v); restart(); }} format={(v) => String(v)} />}
          {(preset === 'random' || preset === 'dups') && <Button onClick={() => { setSeed((x) => x + 1); restart(); }}>{en ? 'Shuffle again' : 'Barajar otra vez'}</Button>}
          <Segmented<'strict' | 'weak'>
            label={en ? 'Find' : 'Qué se busca'}
            value={strict ? 'strict' : 'weak'}
            onChange={(v) => { setStrict(v === 'strict'); restart(); }}
            options={[
              { value: 'strict', label: en ? 'Strictly increasing' : 'Estrictamente creciente' },
              { value: 'weak', label: en ? 'Nondecreasing' : 'No decreciente' },
            ]}
          />
          <Toggle label={en ? 'Show back pointers' : 'Mostrar punteros hacia atrás'} checked={pointers} onChange={setPointers} />
        </>
      }
      readouts={
        <>
          <Readout label={en ? 'Piles' : 'Montones'} value={String(frame.piles.length)} color={VIZ(1)} emphasis />
          <Readout label={en ? 'LIS length (quadratic recurrence)' : 'Longitud de la LIS (recurrencia cuadrática)'} value={String(lisLen)} color={VIZ(3)} />
          <Readout label={en ? 'Cards dealt' : 'Cartas repartidas'} value={`${Math.max(0, frame.card + 1)} ${en ? 'of' : 'de'} ${N}`} />
          <Readout label={en ? 'Comparisons (binary search)' : 'Comparaciones (búsqueda binaria)'} value={String(frame.binComps)} color={VIZ(2)} />
          <Readout label={en ? 'Comparisons (linear search)' : 'Comparaciones (búsqueda lineal)'} value={String(frame.linComps)} />
        </>
      }
    >
      <div ref={wrapRef} style={{ minWidth: 0 }}>
        <svg width={w} height={H} role="img" aria-label={en ? 'Patience sorting piles and longest increasing subsequence' : 'Montones del patience sorting y subsecuencia creciente más larga'} style={{ display: 'block', maxWidth: '100%' }}>
          {/* la secuencia */}
          <text x={pad} y={11} style={{ font: '600 0.74rem var(--font-sans)', fill: 'var(--ink-2)' }}>
            {en ? 'Card sequence' : 'Secuencia de cartas'}
          </text>
          {seq.map((v, i) => {
            const done = i <= dealt;
            const isCur = i === dealt && s >= 1 && s <= N;
            const inChain = chainSet.has(i);
            return (
              <g key={`q${i}`}>
                <rect
                  x={px(pad + i * chipW + 1)}
                  y={20}
                  width={px(Math.max(8, chipW - 2))}
                  height={26}
                  rx={5}
                  fill={isCur ? `color-mix(in srgb, ${VIZ(2)} 45%, var(--viz-surface))` : inChain ? `color-mix(in srgb, ${VIZ(3)} 50%, var(--viz-surface))` : done ? `color-mix(in srgb, ${VIZ(1)} 14%, var(--viz-surface))` : 'var(--surface-2)'}
                  stroke={isCur ? VIZ(2) : inChain ? VIZ(3) : 'var(--viz-grid)'}
                  strokeWidth={isCur || inChain ? 2.2 : 1}
                />
                <text x={seqX(i)} y={33.5} textAnchor="middle" dominantBaseline="central" style={{ font: `700 ${chipW < 22 ? 10 : 12}px var(--font-sans)`, fill: done || inChain ? 'var(--ink)' : 'var(--ink-3)' }}>
                  {v}
                </text>
              </g>
            );
          })}
          {/* sondeos de la búsqueda binaria */}
          {s >= 1 && s <= N && (
            <g>
              <text x={pad} y={68} style={{ font: '600 0.72rem var(--font-sans)', fill: 'var(--ink-3)' }}>
                {en ? 'Binary search: green fits, red moves right' : 'Búsqueda binaria: verde cabe, rojo va a la derecha'}
              </text>
              {frame.probes.map((p, t) => (
                <g key={`p${t}`}>
                  <circle cx={pileX(p.pile)} cy={86} r={9} fill={probeColor(p.goLeft)} opacity={0.92} />
                  <text x={pileX(p.pile)} y={86.5} textAnchor="middle" dominantBaseline="central" style={{ font: '700 10.5px var(--font-sans)', fill: '#fff' }}>
                    {t + 1}
                  </text>
                </g>
              ))}
            </g>
          )}
          {/* punteros hacia atrás */}
          {pointers &&
            seq.map((_, i) => {
              if (i > dealt || P.back[i] < 0) return null;
              const t = P.back[i];
              const x1 = px(pileX(pileOf.po[i]) - cw / 2);
              const y1 = px(cardY(i) + ch / 2);
              const x2 = px(pileX(pileOf.po[t]) + cw / 2);
              const y2 = px(cardY(t) + ch / 2);
              const inCh = chainSet.has(i) && chainSet.has(t);
              return <path key={`b${i}`} d={`M ${x1} ${y1} C ${px(x1 - 14)} ${y1} ${px(x2 + 14)} ${y2} ${x2} ${y2}`} fill="none" stroke={inCh ? VIZ(3) : 'var(--ink-3)'} strokeWidth={inCh ? 3 : 1} opacity={inCh ? 1 : 0.5} />;
            })}
          {/* montones */}
          {finalPiles.map((pile, p) => (
            <g key={`pile${p}`}>
              <text x={pileX(p)} y={px(pilesTop + (maxPile - 1) * off + ch + 20)} textAnchor="middle" style={{ font: '600 10.5px var(--font-sans)', fill: p < frame.piles.length ? 'var(--ink-2)' : 'var(--ink-muted)' }}>
                {pileW >= 46 ? `${en ? 'pile' : 'montón'} ${p + 1}` : String(p + 1)}
              </text>
              {p < frame.piles.length && <rect x={px(pileX(p) - pileW / 2 + 1)} y={pilesTop - 5} width={px(pileW - 2)} height={px((pile.length - 1) * off + ch + 10)} rx={7} fill="none" stroke={p === frame.pile && s >= 1 && s <= N ? VIZ(2) : 'var(--viz-grid)'} strokeWidth={p === frame.pile && s >= 1 && s <= N ? 2 : 1} strokeDasharray={p === frame.pile && s >= 1 && s <= N ? undefined : '3 3'} />}
              {pile.map((idx) => {
                if (idx > dealt) return null;
                const isTop = frame.piles[p] && frame.piles[p][frame.piles[p].length - 1] === idx;
                const isCur = idx === dealt && s >= 1 && s <= N;
                const inChain = chainSet.has(idx);
                return (
                  <g key={`c${idx}`} style={{ transition: 'opacity 0.3s' }}>
                    <rect
                      x={px(pileX(p) - cw / 2)}
                      y={cardY(idx)}
                      width={px(cw)}
                      height={ch}
                      rx={6}
                      fill={isCur ? `color-mix(in srgb, ${VIZ(2)} 45%, var(--viz-surface))` : inChain ? `color-mix(in srgb, ${VIZ(3)} 50%, var(--viz-surface))` : `color-mix(in srgb, ${VIZ(1)} ${isTop ? 26 : 12}%, var(--viz-surface))`}
                      stroke={isCur ? VIZ(2) : inChain ? VIZ(3) : isTop ? VIZ(1) : 'var(--viz-axis)'}
                      strokeWidth={isCur || inChain ? 2.4 : isTop ? 1.8 : 1}
                    />
                    <text x={pileX(p)} y={cardY(idx) + (isTop ? ch / 2 : off / 2) + 0.5} textAnchor="middle" dominantBaseline="central" style={{ font: `${isTop ? 700 : 500} 13px var(--font-sans)`, fill: isTop ? 'var(--ink)' : 'var(--ink-2)' }}>
                      {seq[idx]}
                    </text>
                  </g>
                );
              })}
            </g>
          ))}
        </svg>
        <Legend
          items={[
            { label: en ? 'pile top' : 'cima de un montón', color: VIZ(1), kind: 'area' },
            { label: en ? 'card being dealt' : 'carta que se reparte', color: VIZ(2), kind: 'area' },
            { label: en ? 'back pointer' : 'puntero hacia atrás', color: 'var(--ink-3)', kind: 'line' },
            { label: en ? 'recovered subsequence' : 'subsecuencia recuperada', color: VIZ(3), kind: 'area' },
          ]}
        />
        <div style={{ marginTop: '0.5rem' }}>
          <Player stepper={stepper} label={(k) => (k === 0 ? (en ? 'start' : 'inicio') : k <= N ? `${en ? 'card' : 'carta'} ${k} / ${N}` : `${en ? 'pointer' : 'puntero'} ${k - N} / ${P.chain.length}`)} />
        </div>
        <div style={{ marginTop: '0.45rem', minHeight: '5.4em', font: '0.86rem/1.45 var(--font-sans)', color: 'var(--ink-2)' }} aria-live="polite">
          <RichText text={explain} />
        </div>
      </div>
    </Widget>
  );
}
