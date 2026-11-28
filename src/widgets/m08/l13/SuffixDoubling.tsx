import { useEffect, useMemo, useState } from 'react';
import { Widget, Select, Readout, Legend, Player, useStepper, RichText, useWidth, useNarrow, ControlGroup } from '@/widgets/kit';
import { doublingTrace, kasai, prepText, px, SENT } from './lib';

/*
  Interactivo 1 de m08-l13: construcción del array de sufijos por duplicación de prefijos.
  Pregunta: ¿cómo se ordenan n sufijos sin comparar cadenas largas?
  El lector escribe un texto y avanza por fotogramas: orden de texto, counting sort por el primer carácter y, en cada
  ronda, los pares (rank[i], rank[i+L]), la pasada estable por la segunda componente, la pasada por la primera y los
  rangos nuevos de longitud 2L. Las filas (una por sufijo) se desplazan con una transición: es la misma ficha en todos
  los pasos. Las bandas agrupan los sufijos que todavía empatan; la animación termina cuando no queda ninguna.
*/

type Phase = 'text' | 'first' | 'pairs' | 'pass1' | 'pass2' | 'ranks' | 'done';

interface Frame {
  phase: Phase;
  order: number[];
  /** longitud del prefijo que define el rango mostrado */
  L: number;
  /** longitud de la mitad en las fases de pares (ventana 2·half) */
  half: number;
  rank: number[] | null;
  second: number[] | null;
  round: number;
  passes: number;
  msg: string;
}

const PRESETS: Record<string, string> = {
  mississippi: 'mississippi',
  banana: 'banana',
  abracadabra: 'abracadabra',
  aaaa: 'aaaaaaaaaaaa',
  abcd: 'dcbahgfe',
};
const PRESET_LABEL: Record<string, string> = {
  mississippi: 'mississippi',
  banana: 'banana',
  abracadabra: 'abracadabra',
  aaaa: 'aaaaaaaaaaaa (peor caso)',
  abcd: 'dcbahgfe (todo distinto)',
  custom: 'Texto propio',
};
const MAXLEN = 14;

const fmtKey = (k: number) => (k < 0 ? '−' : String(k));

function buildFrames(t: string): Frame[] {
  const n = t.length;
  const tr = doublingTrace(t);
  const ident = Array.from({ length: n }, (_, i) => i);
  const distinct = (r: number[]) => new Set(r).size;
  const frames: Frame[] = [];
  frames.push({
    phase: 'text',
    order: ident,
    L: 0,
    half: 0,
    rank: null,
    second: null,
    round: 0,
    passes: 0,
    msg: `Los ${n} sufijos de $T$ en orden de texto. Cada fila es un sufijo, identificado por su posición inicial $i$: el array de sufijos solo guardará esas posiciones, nunca las cadenas.`,
  });
  const d0 = distinct(tr.rank0);
  frames.push({
    phase: 'first',
    order: tr.order0,
    L: 1,
    half: 0,
    rank: tr.rank0,
    second: null,
    round: 0,
    passes: 1,
    msg: `Ronda 0: counting sort por el primer carácter. El rango de cada sufijo es el de su prefijo de longitud 1; los que empiezan igual empatan (bandas). Hay ${d0} rangos distintos de ${n}.`,
  });
  let passes = 1;
  tr.rounds.forEach((rd, k) => {
    const L = rd.L;
    frames.push({
      phase: 'pairs',
      order: rd.order,
      L,
      half: L,
      rank: rd.rank,
      second: rd.second,
      round: k + 1,
      passes,
      msg: `Ronda ${k + 1}: el prefijo de longitud ${2 * L} del sufijo $i$ es su prefijo de longitud ${L} (azul) seguido del prefijo de longitud ${L} del sufijo $i + ${L}$ (naranja). Su clave es el par $(\\mathrm{rank}[i], \\mathrm{rank}[i + ${L}])$, que ya conocemos: no hace falta mirar ningún carácter.`,
    });
    passes += 1;
    frames.push({
      phase: 'pass1',
      order: rd.pass1,
      L,
      half: L,
      rank: rd.rank,
      second: rd.second,
      round: k + 1,
      passes,
      msg: `Pasada 1: counting sort estable por la segunda componente $\\mathrm{rank}[i + ${L}]$ (con $-1$, «−», si $i + ${L} \\ge n$: el sufijo ya contiene el centinela y su prefijo es más corto).`,
    });
    passes += 1;
    frames.push({
      phase: 'pass2',
      order: rd.pass2,
      L,
      half: L,
      rank: rd.rank,
      second: rd.second,
      round: k + 1,
      passes,
      msg: 'Pasada 2: counting sort estable por la primera componente. Como es estable, los empates conservan el orden de la pasada 1: las filas quedan ordenadas por pares. Es un radix sort de dos dígitos, $\\bigO(n)$.',
    });
    const dn = distinct(rd.next);
    frames.push({
      phase: 'ranks',
      order: rd.pass2,
      L: 2 * L,
      half: 0,
      rank: rd.next,
      second: null,
      round: k + 1,
      passes,
      msg: `Rangos nuevos: pares iguales reciben el mismo rango. Ahora cada rango es el del prefijo de longitud ${2 * L}: ${dn} distintos de ${n}.${dn === n ? ' Ya no queda ningún empate.' : ''}`,
    });
  });
  const last = frames[frames.length - 1];
  frames.push({
    ...last,
    phase: 'done',
    order: tr.sa,
    msg: `Todos los rangos son distintos, así que el orden de las filas es el orden de los sufijos: $\\mathrm{SA} = [${tr.sa.join(', ')}]$. Han bastado ${tr.rounds.length} ronda${tr.rounds.length === 1 ? '' : 's'} de duplicación y ningún carácter se ha comparado después de la ronda 0.`,
  });
  return frames;
}

function englishFrame(fr: Frame, n: number): string {
  const distinct = fr.rank ? new Set(fr.rank).size : 0;
  switch (fr.phase) {
    case 'text': return `The ${n} suffixes of $T$ in text order. Each row is a suffix identified by starting position $i$: the suffix array stores only these positions, never the strings.`;
    case 'first': return `Round 0: counting sort by the first character. Each suffix's rank is that of its length-1 prefix; identical starts tie (bands). There are ${distinct} distinct ranks out of ${n}.`;
    case 'pairs': return `Round ${fr.round}: the length-${2 * fr.L} prefix of suffix $i$ is its length-${fr.L} prefix (blue) followed by the length-${fr.L} prefix of suffix $i + ${fr.L}$ (orange). Its key is the already-known pair $(\\mathrm{rank}[i], \\mathrm{rank}[i + ${fr.L}])$: no character needs to be examined.`;
    case 'pass1': return `Pass 1: stable counting sort by the second component $\\mathrm{rank}[i + ${fr.L}]$ (using $-1$, “−”, if $i + ${fr.L} \\ge n$: the suffix already contains the sentinel and its prefix is shorter).`;
    case 'pass2': return 'Pass 2: stable counting sort by the first component. Stability preserves pass 1 order among ties, so rows are sorted by pairs. This is a two-digit radix sort, $\\bigO(n)$.';
    case 'ranks': return `New ranks: equal pairs receive the same rank. Each rank now represents a length-${fr.L} prefix: ${distinct} distinct out of ${n}.${distinct === n ? ' No ties remain.' : ''}`;
    case 'done': return `All ranks are distinct, so row order is suffix order: $\\mathrm{SA} = [${fr.order.join(', ')}]$. ${fr.round} doubling round${fr.round === 1 ? '' : 's'} sufficed, with no character comparisons after round 0.`;
  }
}

export default function SuffixDoubling({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const [preset, setPreset] = useState('mississippi');
  const [raw, setRaw] = useState(PRESETS.mississippi);
  const [hover, setHover] = useState<number | null>(null);
  const t = useMemo(() => prepText(raw, MAXLEN), [raw]);
  const n = t.length;
  const frames = useMemo(() => buildFrames(t), [t]);
  const stepper = useStepper(frames.length, { interval: 1500 });
  const fr = frames[Math.min(stepper.step, frames.length - 1)];
  const [wrapRef, w] = useWidth<HTMLDivElement>(620, 280);
  const narrow = useNarrow();
  const maxLcp = useMemo(() => {
    const tr = doublingTrace(t);
    return Math.max(0, ...kasai(t, tr.sa).lcp);
  }, [t]);
  const roundsNeeded = Math.ceil(Math.log2(maxLcp + 1));

  const choose = (k: string) => {
    setPreset(k);
    if (k !== 'custom') setRaw(PRESETS[k]);
    stepper.reset();
    setHover(null);
  };
  // estado inicial: los pares de la ronda 1, que es lo que hay que entender
  const START = 2;
  useEffect(() => {
    stepper.setStep(START);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const reset = () => {
    choose('mississippi');
    stepper.setStep(START);
  };

  // ---------- geometría ----------
  const colI = narrow ? 24 : 34;
  const colRank = narrow ? 34 : 54;
  const colPair = narrow ? 60 : 92;
  const gap = narrow ? 8 : 14;
  const cw = Math.max(11, Math.min(narrow ? 20 : 30, (w - colI - colRank - colPair - 3 * gap - 4) / n));
  const rowH = narrow ? 21 : 27;
  const stripTop = 22;
  const stripH = 2 * rowH + 18;
  const tableTop = stripTop + stripH + 26;
  const xI = 2;
  const xS = xI + colI + gap;
  const xR = xS + n * cw + gap;
  const xP = xR + colRank + gap;
  const totalW = Math.min(w, xP + colPair + 2);
  const H = tableTop + n * rowH + 6;
  const fs = narrow ? 11 : 14;

  const pos = new Map(fr.order.map((i, k) => [i, k]));
  const showPairs = fr.phase === 'pairs' || fr.phase === 'pass1' || fr.phase === 'pass2';
  const grouped = fr.phase === 'first' || fr.phase === 'pairs' || fr.phase === 'ranks' || fr.phase === 'done';

  // bandas de empate (solo cuando las filas están ordenadas por el rango mostrado)
  const bands: { from: number; to: number }[] = [];
  if (grouped && fr.rank) {
    let s = 0;
    for (let k = 1; k <= n; k++) {
      if (k === n || fr.rank[fr.order[k]] !== fr.rank[fr.order[s]]) {
        if (k - s >= 2) bands.push({ from: s, to: k - 1 });
        s = k;
      }
    }
  }
  const distinctNow = fr.rank ? new Set(fr.rank).size : 0;

  const colA = 'var(--viz-1)';
  const colB = 'var(--viz-2)';
  const hi = hover !== null && showPairs ? hover : null;

  const cellFill = (i: number, k: number) => {
    // k: desplazamiento dentro del sufijo
    if (fr.L === 0) return 'transparent';
    if (fr.half > 0) {
      if (k < fr.half) return `color-mix(in srgb, ${colA} 22%, transparent)`;
      if (k < 2 * fr.half) return `color-mix(in srgb, ${colB} 22%, transparent)`;
      return 'transparent';
    }
    return k < fr.L ? `color-mix(in srgb, ${colA} 22%, transparent)` : 'transparent';
  };
  const inWindow = (k: number) => (fr.L === 0 ? true : fr.half > 0 ? k < 2 * fr.half : k < fr.L);

  const focusFirst = fr.phase === 'pass2';
  const focusSecond = fr.phase === 'pass1';

  return (
    <Widget
      locale={locale}
      layout="bottom"
      onReset={reset}
      hint={en ? "Advance step by step with the player. During the pair phases, hover over a row to see where each half of the key comes from in the ranks above." : "Avanza paso a paso con el reproductor. En las fases de pares, pasa el ratón por una fila para ver de dónde sale cada mitad de la clave en la fila de rangos de arriba."}
      controls={
        <>
          <Select label={en ? "Text" : "Texto"} value={preset} options={Object.keys(PRESET_LABEL).map((k) => ({ value: k, label: en ? PRESET_LABEL[k].replace('(peor caso)', '(worst case)').replace('(todo distinto)', '(all distinct)').replace('Texto propio', 'Your text') : PRESET_LABEL[k] }))} onChange={choose} />
          <ControlGroup title={en ? "Enter text (up to 14 characters)" : "Escribe un texto (hasta 14 caracteres)"}>
            <input
              type="text"
              value={raw}
              spellCheck={false}
              aria-label={en ? "Text whose suffix array is being built" : "Texto cuyo array de sufijos se construye"}
              onChange={(e) => {
                setRaw(e.target.value.replace(/\$/g, '').slice(0, MAXLEN));
                setPreset('custom');
                stepper.reset();
              }}
              style={{ width: '100%', boxSizing: 'border-box', padding: '0.4rem 0.55rem', border: '1px solid var(--line-strong)', borderRadius: 6, background: 'var(--surface)', color: 'var(--ink)', font: '400 0.9rem var(--font-mono)' }}
            />
          </ControlGroup>
        </>
      }
      readouts={
        <>
          <Readout label={en ? "Prefix length $L$" : "Longitud del prefijo $L$"} value={fr.phase === 'text' ? '0' : showPairs ? `${fr.L} → ${2 * fr.L}` : String(fr.L)} color={colA} emphasis />
          <Readout label={en ? "Distinct ranks" : "Rangos distintos"} value={fr.rank ? `${distinctNow} / ${n}` : `· / ${n}`} />
          <Readout label={en ? "Doubling round" : "Ronda de duplicación"} value={String(fr.round)} />
          <Readout label={en ? "Counting-sort passes" : "Pasadas de counting sort"} value={String(fr.passes)} />
          <Readout label={en ? "Required rounds $\\lceil \\log_2(\\mathrm{LCP}_{\\max} + 1) \\rceil$" : "Rondas necesarias $\\lceil \\log_2(\\mathrm{LCP}_{\\max} + 1) \\rceil$"} value={`${roundsNeeded}  (${en ? 'max LCP' : 'LCP máx'} = ${maxLcp})`} />
        </>
      }
    >
      <div ref={wrapRef} style={{ minWidth: 0 }}>
        <svg width={totalW} height={H} role="img" aria-label={en ? "Suffix rows reordered in each round of prefix doubling" : "Filas de sufijos que se reordenan en cada ronda de la duplicación de prefijos"} style={{ display: 'block', maxWidth: '100%' }}>
          {/* fila de rangos por posición */}
          <text x={xI} y={14} style={{ font: '600 0.78rem var(--font-sans)', fill: 'var(--ink-2)' }}>
            {en ? 'Stored by the algorithm: rank[i] per position' : 'Lo que guarda el algoritmo: rank[i] por posición'}
          </text>
          {Array.from({ length: n }, (_, i) => {
            const x = px(xS + i * cw);
            const isA = hi !== null && i === hi;
            const isB = hi !== null && i === hi + fr.half && fr.half > 0;
            const stroke = isA ? colA : isB ? colB : 'var(--viz-grid)';
            return (
              <g key={`s${i}`}>
                <text x={px(x + cw / 2)} y={stripTop + 9} textAnchor="middle" style={{ font: `400 ${narrow ? 9 : 10}px var(--font-sans)`, fill: 'var(--ink-3)' }}>
                  {i}
                </text>
                <rect x={px(x + 0.5)} y={stripTop + 14} width={px(cw - 1)} height={rowH} rx={3} fill={isA ? `color-mix(in srgb, ${colA} 25%, transparent)` : isB ? `color-mix(in srgb, ${colB} 25%, transparent)` : 'var(--surface-sunken)'} stroke={stroke} strokeWidth={isA || isB ? 2 : 1} />
                <text x={px(x + cw / 2)} y={px(stripTop + 14 + rowH / 2)} textAnchor="middle" dominantBaseline="central" style={{ fontFamily: 'var(--font-mono)', fontSize: fs, fill: t[i] === SENT ? 'var(--viz-8)' : 'var(--ink)' }}>
                  {t[i]}
                </text>
                <rect x={px(x + 0.5)} y={stripTop + 14 + rowH + 2} width={px(cw - 1)} height={rowH - 2} rx={3} fill="none" stroke="var(--viz-grid)" />
                <text x={px(x + cw / 2)} y={px(stripTop + 14 + rowH + 1 + rowH / 2)} textAnchor="middle" dominantBaseline="central" style={{ fontFamily: 'var(--font-sans)', fontWeight: 600, fontSize: fs - 1, fill: 'var(--ink-2)', fontVariantNumeric: 'tabular-nums' }}>
                  {fr.rank ? fr.rank[i] : '·'}
                </text>
              </g>
            );
          })}
          <text x={xI} y={px(stripTop + 14 + rowH / 2)} dominantBaseline="central" style={{ font: `600 ${narrow ? 9 : 10}px var(--font-sans)`, fill: 'var(--ink-3)' }}>
            T
          </text>
          <text x={xI} y={px(stripTop + 14 + rowH * 1.5 + 1)} dominantBaseline="central" style={{ font: `600 ${narrow ? 9 : 10}px var(--font-sans)`, fill: 'var(--ink-3)' }}>
            rank
          </text>

          {/* cabecera de la tabla */}
          <g style={{ font: `600 ${narrow ? 10 : 11}px var(--font-sans)`, fill: 'var(--ink-2)' }}>
            <text x={xI} y={tableTop - 8}>
              i
            </text>
            <text x={xS} y={tableTop - 8}>
              {en ? 'suffix T[i:]' : 'sufijo T[i:]'}
            </text>
            <text x={xR} y={tableTop - 8}>
              {en ? 'rank' : 'rango'}
            </text>
            {showPairs && (
              <text x={xP} y={tableTop - 8}>
                {en ? 'pair' : 'par'}
              </text>
            )}
          </g>

          {/* bandas de empate */}
          {bands.map((b, k) => (
            <g key={`b${k}`}>
              <rect x={0} y={px(tableTop + b.from * rowH + 1)} width={totalW} height={px((b.to - b.from + 1) * rowH - 2)} rx={5} fill="color-mix(in srgb, var(--viz-7) 9%, transparent)" stroke="color-mix(in srgb, var(--viz-7) 45%, transparent)" strokeDasharray="4 3" />
            </g>
          ))}

          {/* filas: una ficha por sufijo que se desplaza */}
          {Array.from({ length: n }, (_, i) => {
            const k = pos.get(i)!;
            const y = px(tableTop + k * rowH);
            const len = n - i;
            const isHover = hover === i;
            return (
              <g
                key={`r${i}`}
                style={{ transform: `translate(0px, ${y}px)`, transition: 'transform 0.6s cubic-bezier(0.4, 0, 0.2, 1)' }}
                onMouseEnter={() => setHover(i)}
                onMouseLeave={() => setHover(null)}
              >
                <rect x={0} y={1} width={totalW} height={rowH - 2} fill={isHover ? 'var(--accent-soft)' : 'transparent'} rx={4} />
                <text x={xI + 2} y={rowH / 2} dominantBaseline="central" style={{ fontFamily: 'var(--font-sans)', fontWeight: 600, fontSize: fs - 1, fill: 'var(--ink-3)', fontVariantNumeric: 'tabular-nums' }}>
                  {i}
                </text>
                {Array.from({ length: len }, (_, d) => (
                  <g key={d}>
                    <rect x={px(xS + d * cw + 0.5)} y={2} width={px(cw - 1)} height={rowH - 4} rx={2} fill={cellFill(i, d)} />
                    <text x={px(xS + d * cw + cw / 2)} y={rowH / 2} textAnchor="middle" dominantBaseline="central" style={{ fontFamily: 'var(--font-mono)', fontSize: fs, fill: t[i + d] === SENT ? 'var(--viz-8)' : inWindow(d) ? 'var(--ink)' : 'var(--ink-3)', opacity: inWindow(d) ? 1 : 0.45 }}>
                      {t[i + d]}
                    </text>
                  </g>
                ))}
                {fr.half > 0 && fr.half < len && (
                  <line x1={px(xS + fr.half * cw)} x2={px(xS + fr.half * cw)} y1={3} y2={rowH - 3} stroke={colB} strokeWidth={1.5} />
                )}
                <text x={px(xR + colRank / 2)} y={rowH / 2} textAnchor="middle" dominantBaseline="central" style={{ fontFamily: 'var(--font-sans)', fontWeight: 700, fontSize: fs, fill: 'var(--ink)', fontVariantNumeric: 'tabular-nums' }}>
                  {fr.rank ? fr.rank[i] : '·'}
                </text>
                {showPairs && fr.rank && fr.second && (
                  <text x={xP} y={rowH / 2} dominantBaseline="central" style={{ fontFamily: 'var(--font-sans)', fontSize: fs, fontVariantNumeric: 'tabular-nums', fill: 'var(--ink-2)' }}>
                    (
                    <tspan style={{ fill: colA, fontWeight: focusFirst ? 800 : 500, opacity: focusSecond ? 0.5 : 1 }}>{fr.rank[i]}</tspan>
                    {', '}
                    <tspan style={{ fill: colB, fontWeight: focusSecond ? 800 : 500, opacity: focusFirst ? 0.5 : 1 }}>{fmtKey(fr.second[i])}</tspan>)
                  </text>
                )}
              </g>
            );
          })}
        </svg>
        <Legend
          items={[
            { label: en ? 'first half: rank[i]' : 'primera mitad: rank[i]', color: colA, kind: 'area' },
            { label: en ? 'second half: rank[i + L]' : 'segunda mitad: rank[i + L]', color: colB, kind: 'area' },
            { label: en ? 'suffixes still tied' : 'sufijos que todavía empatan', color: 'var(--viz-7)', kind: 'dash' },
          ]}
        />
        <div style={{ marginTop: '0.5rem' }}>
          <Player locale={locale} stepper={stepper} label={(s) => `${en ? 'step' : 'paso'} ${s + 1} / ${frames.length}`} />
        </div>
        <div style={{ marginTop: '0.45rem', minHeight: '4.4em', font: '0.86rem/1.45 var(--font-sans)', color: 'var(--ink-2)' }} aria-live="polite">
          <RichText text={en ? englishFrame(fr, n) : fr.msg} />
        </div>
      </div>
    </Widget>
  );
}
