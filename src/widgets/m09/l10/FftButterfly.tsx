import type { Locale } from '@/lib/i18n';
import { useMemo, useState } from 'react';
import { Widget, Select, Slider, Readout, Callout, RichText, Legend, Player, useStepper, useNarrow, useWidth, num, fmtCount, r2 } from '@/widgets/kit';
import { bitReverse } from './lib';

/*
  Interactivo 4 de m09-l10: mariposas de la FFT.
  Pregunta: ¿cómo calcula la FFT los 8 coeficientes de la DFT con 12 multiplicaciones en lugar de 64?
  Diagrama de la FFT radix 2 por diezmado en el tiempo (Cooley-Tukey) de 8 puntos: entrada en orden de bits
  invertidos, tres etapas de mariposas y salida en orden natural. El reproductor avanza etapa a etapa: se iluminan
  las mariposas de la etapa, sus factores de giro W_m^j y los valores que producen (calculados en vivo con la misma
  recurrencia que fft() en lib.ts y la celda de la lección). La tabla de abajo da la cuenta exacta de
  multiplicaciones complejas, (n/2)·log₂n frente a n², para el n que elijas.
*/

const NPT = 8;
const BITS = 3;
type C = [number, number];
const cmul = (a: C, b: C): C => [a[0] * b[0] - a[1] * b[1], a[0] * b[1] + a[1] * b[0]];
const W = (m: number, j: number): C => [Math.cos((-2 * Math.PI * j) / m), Math.sin((-2 * Math.PI * j) / m)];

type SigKey = 'impulse' | 'cos' | 'ramp' | 'alt';
const SIGNALS: Record<SigKey, { label: string; x: number[] }> = {
  impulse: { label: 'Impulso en n = 1', x: [0, 1, 0, 0, 0, 0, 0, 0] },
  // sin redondear: con 0.71 en lugar de √2/2 aparecerían X₃ y X₅ espurios de ±0.01
  cos: { label: 'cos(2πn/8)', x: Array.from({ length: 8 }, (_, n) => Math.cos((2 * Math.PI * n) / 8)) },
  ramp: { label: 'Rampa 0, 1, …, 7', x: [0, 1, 2, 3, 4, 5, 6, 7] },
  alt: { label: 'Alterna (−1)ⁿ', x: [1, -1, 1, -1, 1, -1, 1, -1] },
};

/** Valores en cada columna: col 0 = entrada en orden de bits invertidos, col s = tras la etapa s. */
function stages(x: number[]): C[][] {
  const cols: C[][] = [];
  let cur: C[] = Array.from({ length: NPT }, (_, i) => [x[bitReverse(i, BITS)], 0] as C);
  cols.push(cur);
  for (let s = 1; s <= BITS; s++) {
    const m = 2 ** s;
    const h = m / 2;
    const nxt = cur.map((v) => [...v] as C);
    for (let start = 0; start < NPT; start += m) {
      for (let j = 0; j < h; j++) {
        const a = cur[start + j];
        const t = cmul(W(m, j), cur[start + j + h]);
        nxt[start + j] = [a[0] + t[0], a[1] + t[1]];
        nxt[start + j + h] = [a[0] - t[0], a[1] - t[1]];
      }
    }
    cols.push(nxt);
    cur = nxt;
  }
  return cols;
}

const clean = (v: number) => (Math.abs(v) < 5e-13 ? 0 : v);
function fmtC([re, im]: C): string {
  const a = clean(re);
  const b = clean(im);
  const s = (v: number) => num(v, Math.abs(v - Math.round(v)) < 1e-9 ? 0 : 2);
  if (b === 0) return s(a);
  if (a === 0) return `${s(b)}i`;
  return `${s(a)}${b < 0 ? ' − ' : ' + '}${s(Math.abs(b))}i`;
}

/** Exponente j de W₈^j para el factor de giro W_m^j. */
const w8 = (m: number, j: number) => (j * NPT) / m;

export default function FftButterfly({ locale = 'es' }: { locale?: Locale }) {
  const tr = (es: string, en: string) => locale === 'en' ? en : es;
  const [sig, setSig] = useState<SigKey>('ramp');
  const [logN, setLogN] = useState(10);
  const narrow = useNarrow();
  const [ref, width] = useWidth<HTMLDivElement>(640);
  const stepper = useStepper(BITS + 1, { interval: 1300 });
  const stage = stepper.step; // 0: solo la entrada; s: etapas 1..s hechas

  const cols = useMemo(() => stages(SIGNALS[sig].x), [sig]);
  const showValues = width >= 520;

  const H = 8 * 40 + 46;
  const left = showValues ? 92 : 46;
  const right = showValues ? 92 : 46;
  const colX = (s: number) => r2(left + ((width - left - right) * s) / BITS);
  const rowY = (i: number) => 34 + i * 40;

  const mults = stage * (NPT / 2);
  const n = 2 ** logN;
  const fftM = (n / 2) * logN;

  return (
    <Widget locale={locale}
      layout="bottom"
      onReset={() => {
        setSig('ramp');
        setLogN(10);
        stepper.reset();
      }}
      hint={tr("Avanza etapa a etapa: cada mariposa combina dos valores, $a \\pm W b$, con una sola multiplicación compleja.", "Advance stage by stage: each butterfly combines two values, $a \\pm W b$, with one complex multiplication.")}
      controls={
        <>
          <Select label={tr("Señal de entrada", "Input signal")} value={sig} options={(Object.keys(SIGNALS) as SigKey[]).map((k) => ({ value: k, label: locale === 'en' ? ({ impulse: 'Impulse at n = 1', cos: 'cos(2πn/8)', ramp: 'Ramp 0, 1, …, 7', alt: 'Alternating (−1)ⁿ' })[k] : SIGNALS[k].label }))} onChange={setSig} />
          <Player stepper={stepper} label={(s) => (s === 0 ? tr("entrada reordenada", "reordered input") : `${tr('etapa', 'stage')} ${s} ${tr('de', 'of')} ${BITS}`)} />
          <Slider label={tr("Tamaño para el contador: $n = 2^{p}$", "Size for counter: $n = 2^{p}$")} value={logN} min={3} max={24} step={1} onChange={setLogN} format={(v) => `2^${v} = ${fmtCount(2 ** v)}`} />
        </>
      }
      readouts={
        <>
          <Readout label={tr("Multiplicaciones hechas (n = 8)", "Multiplications completed (n = 8)")} value={`${mults} ${tr('de', 'of')} ${(NPT / 2) * BITS}  ·  ${tr('DFT directa', 'Direct DFT')}: ${NPT * NPT}`} emphasis />
          <Readout label={`FFT, n = 2^${logN}: (n/2)·log₂n`} value={fmtCount(fftM)} />
          <Readout label={tr("DFT directa: n²", "Direct DFT: n²")} value={fmtCount(n * n)} />
          <Readout label={tr("Cociente n² / ((n/2) log₂ n)", "Ratio n² / ((n/2) log₂ n)")} value={num((n * n) / fftM, 0)} />
          <Callout tone={stage === BITS ? 'good' : 'info'}>
            <RichText
              text={
                locale === 'en' ? (stage === 0 ? 'Input is placed in **bit-reversed** order: position $i = (b_2b_1b_0)_2$ receives $x_{(b_0b_1b_2)_2}$. Each stage combines neighbors at distances 1, 2 and 4.' : stage === BITS ? 'Done: the last column is $X_k = \\sum_n x_n W_8^{kn}$ in natural order. Compare with `np.fft.fft`.' : `Stage ${stage}: size-$${2 ** stage}$ DFT from two size-$${2 ** (stage - 1)}$ DFTs. Twiddle factors $W_{${2 ** stage}}^j = e^{-2\\pi i j/${2 ** stage}}$.`) : stage === 0
                  ? tr("La entrada se coloca en orden de **bits invertidos**: la posición $i = (b_2b_1b_0)_2$ recibe $x_{(b_0b_1b_2)_2}$. Así cada etapa combina vecinos a distancia 1, 2 y 4.", "Input is placed in **bit-reversed** order: position $i = (b_2b_1b_0)_2$ receives $x_{(b_0b_1b_2)_2}$. Each stage then combines neighbors at distances 1, 2 and 4.")
                  : stage === BITS
                    ? 'Fin: la última columna es $X_k = \\sum_n x_n W_8^{kn}$ en orden natural. Compáralo con `np.fft.fft`.'
                    : `Etapa ${stage}: DFT de tamaño $${2 ** stage}$ a partir de dos de tamaño $${2 ** (stage - 1)}$. Factores de giro $W_{${2 ** stage}}^j = e^{-2\\pi i j/${2 ** stage}}$.`
              }
            />
          </Callout>
        </>
      }
    >
      <div ref={ref} style={{ minWidth: 0 }}>
        <svg viewBox={`0 0 ${width} ${H}`} width={width} height={H} style={{ display: 'block', width: '100%', height: 'auto' }} role="img" aria-label={tr("Diagrama de mariposas de una FFT de 8 puntos", "Butterfly diagram of an 8-point FFT")}>
          {Array.from({ length: BITS + 1 }, (_, s) => (
            <text key={`h${s}`} x={colX(s)} y={14} textAnchor="middle" style={{ fill: s === stage ? 'var(--ink)' : 'var(--ink-3)', font: '600 11px var(--font-sans)' }}>
              {s === 0 ? tr("entrada", "input") : s === BITS ? tr("salida X_k", "output X_k") : `${tr('etapa', 'stage')} ${s}`}
            </text>
          ))}
          {/* aristas de cada etapa */}
          {Array.from({ length: BITS }, (_, si) => {
            const s = si + 1;
            const m = 2 ** s;
            const h = m / 2;
            const active = s === stage;
            const done = s <= stage;
            const edges = [];
            for (let start = 0; start < NPT; start += m) {
              for (let j = 0; j < h; j++) {
                const a = start + j;
                const b = a + h;
                const x0 = colX(s - 1) + 8;
                const x1 = colX(s) - 8;
                const col = active ? (j % 2 === 0 ? 'var(--viz-1)' : 'var(--viz-2)') : 'var(--ink-3)';
                const op = active ? 0.95 : done ? 0.45 : 0.3;
                const wd = active ? 1.8 : 1.1;
                edges.push(
                  <g key={`${s}-${a}`} opacity={op}>
                    <line x1={x0} y1={rowY(a)} x2={x1} y2={rowY(a)} stroke={col} strokeWidth={wd} />
                    <line x1={x0} y1={rowY(b)} x2={x1} y2={rowY(a)} stroke={col} strokeWidth={wd} />
                    <line x1={x0} y1={rowY(a)} x2={x1} y2={rowY(b)} stroke={col} strokeWidth={wd} strokeDasharray="4 3" />
                    <line x1={x0} y1={rowY(b)} x2={x1} y2={rowY(b)} stroke={col} strokeWidth={wd} strokeDasharray="4 3" />
                    {(active || !narrow) && (
                      <text x={r2(x0 + 4)} y={rowY(b) + 13} style={{ fill: active ? 'var(--ink)' : 'var(--ink-3)', font: `${active ? 600 : 400} 10px var(--font-sans)` }}>
                        {`W${sub(8)}${sup(w8(m, j))}`}
                      </text>
                    )}
                  </g>,
                );
              }
            }
            return <g key={`s${s}`}>{edges}</g>;
          })}
          {/* nodos y valores */}
          {Array.from({ length: BITS + 1 }, (_, s) =>
            Array.from({ length: NPT }, (_, i) => {
              const visible = s <= stage;
              return (
                <g key={`n${s}-${i}`}>
                  <circle cx={colX(s)} cy={rowY(i)} r={4.5} fill={visible ? (s === stage ? 'var(--viz-5)' : 'var(--ink-2)') : 'var(--viz-surface)'} stroke="var(--ink-3)" strokeWidth={1} />
                  {s === 0 && (
                    <text x={colX(0) - 10} y={rowY(i) + 4} textAnchor="end" style={{ fill: 'var(--ink-2)', font: '400 11px var(--font-sans)', fontVariantNumeric: 'tabular-nums' }}>
                      {showValues ? `x${sub(bitReverse(i, BITS))} = ${fmtC(cols[0][i])}` : `x${sub(bitReverse(i, BITS))}`}
                    </text>
                  )}
                  {s === BITS && (
                    <text x={colX(BITS) + 10} y={rowY(i) + 4} textAnchor="start" style={{ fill: stage === BITS ? 'var(--ink)' : 'var(--ink-3)', font: '600 11px var(--font-sans)', fontVariantNumeric: 'tabular-nums' }}>
                      {showValues && stage === BITS ? `X${sub(i)} = ${fmtC(cols[BITS][i])}` : `X${sub(i)}`}
                    </text>
                  )}
                </g>
              );
            }),
          )}
        </svg>
      </div>
      <div style={{ marginTop: '0.25rem' }}>
        <Legend
          items={[
            { label: tr("mariposa de la etapa actual: $a + Wb$ arriba", "current stage butterfly: $a + Wb$ above"), color: 'var(--viz-1)', kind: 'line' },
            { label: tr("$a - Wb$ abajo (resta)", "$a - Wb$ below (subtraction)"), color: 'var(--viz-1)', kind: 'dash' },
            { label: tr('factor de giro $W_8^{j} = e^{-2\\pi i j/8}$, junto a la entrada que multiplica', 'twiddle factor $W_8^{j} = e^{-2\\pi i j/8}$, beside the input it multiplies'), color: 'var(--ink-2)', kind: 'line' },
          ]}
        />
      </div>
      {stage > 0 && (
        <div style={{ marginTop: '0.4rem', display: 'grid', gridTemplateColumns: `repeat(${narrow ? 2 : 4}, minmax(0, 1fr))`, gap: '0.2rem 0.75rem', font: '400 0.8rem var(--font-sans)', color: 'var(--ink-2)', fontVariantNumeric: 'tabular-nums' }}>
          {cols[stage].map((v, i) => (
            <div key={i} style={{ minWidth: 0 }}>
              <span style={{ color: 'var(--ink-3)' }}>{`${tr('fila', 'row')} ${i}: `}</span>
              {fmtC(v)}
            </div>
          ))}
        </div>
      )}
    </Widget>
  );
}

const SUB = '₀₁₂₃₄₅₆₇₈₉';
const SUP = '⁰¹²³⁴⁵⁶⁷⁸⁹';
function sub(k: number) {
  return String(k).split('').map((d) => SUB[Number(d)]).join('');
}
function sup(k: number) {
  return String(k).split('').map((d) => SUP[Number(d)]).join('');
}
