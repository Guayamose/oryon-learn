import type { Locale } from '@/lib/i18n';
import {useWidgetLocale} from '@/widgets/kit/locale';
import { useMemo, useState, type CSSProperties } from 'react';
import { Widget, Select, Segmented, Button, Readout, Legend, Callout, RichText, ROLE, rng, num, r2, useWidth, useNarrow } from '@/widgets/kit';
import { fcount, fp } from './lib';

/*
  Interactivo 1 de m04-l01: construir un espacio de probabilidad finito con dos dados.
  Pregunta: ¿qué es Ω, qué es un suceso y por qué importa la elección de Ω?
  Ω = {1..6}² (36 resultados equiprobables por simetría). El usuario pinta dos sucesos A y B sobre la rejilla (o elige
  uno preparado) y lee Pr(A), Pr(A ∩ B), Pr(A ∪ B)... como cardinales entre 36. A la derecha, la ley de la suma S:
  la barra es el modelo fino (k/36), la raya roja discontinua es el modelo erróneo de «11 sumas equiprobables» y los
  puntos son las frecuencias de lanzamientos simulados: la frecuencia da la razón al espacio con la simetría real.
*/

type Cell = boolean[]; // 36 casillas, índice (a-1)*6 + (b-1)
const cellsOf = (f: (a: number, b: number) => boolean): Cell => Array.from({ length: 36 }, (_, i) => f(Math.floor(i / 6) + 1, (i % 6) + 1));

const PRESETS: Record<string, { label: string; f: (a: number, b: number) => boolean }> = {
  sum7: { label: 'la suma es 7', f: (a, b) => a + b === 7 },
  sum10: { label: 'la suma es al menos 10', f: (a, b) => a + b >= 10 },
  evens: { label: 'los dos son pares', f: (a, b) => a % 2 === 0 && b % 2 === 0 },
  double: { label: 'sale un doble', f: (a, b) => a === b },
  max5: { label: 'el máximo es al menos 5', f: (a, b) => Math.max(a, b) >= 5 },
  gt: { label: 'el primero supera al segundo', f: (a, b) => a > b },
  first1: { label: 'el primero es 1', f: (a) => a === 1 },
  second6: { label: 'el segundo es 6', f: (_, b) => b === 6 },
  empty: { label: 'ninguno (∅)', f: () => false },
  custom: { label: 'pintado a mano', f: () => false },
};
const PRESET_ORDER = ['sum7', 'sum10', 'evens', 'double', 'max5', 'gt', 'first1', 'second6', 'empty', 'custom'];

const INIT_A = 'sum7';
const INIT_B = 'evens';
const SUMS = [2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12];
const fineP = (s: number) => (6 - Math.abs(s - 7)) / 36;

/** Estado inicial: 3 000 tiradas simuladas con semilla fija (deterministas, sin desajustes de hidratación). */
function initialCounts(): number[] {
  const g = rng(2024);
  const out = new Array(36).fill(0);
  for (let i = 0; i < 3000; i++) out[g.int(0, 5) * 6 + g.int(0, 5)]++;
  return out;
}

const COL_A = ROLE.u; // azul
const COL_B = ROLE.e1; // naranja
const COL_EMP = ROLE.w; // magenta
const COL_BAD = ROLE.v; // rojo

const mix = (c: string, pct: number) => `color-mix(in srgb, ${c} ${pct}%, var(--viz-surface))`;

export default function TwoDiceSpace({ locale: localeOverride }: { locale?: Locale } = {}) {
  const en = useWidgetLocale(localeOverride) === 'en';
  const [A, setA] = useState<Cell>(() => cellsOf(PRESETS[INIT_A].f));
  const [B, setB] = useState<Cell>(() => cellsOf(PRESETS[INIT_B].f));
  const [presetA, setPresetA] = useState(INIT_A);
  const [presetB, setPresetB] = useState(INIT_B);
  const [active, setActive] = useState<'A' | 'B'>('A');
  const [counts, setCounts] = useState<number[]>(initialCounts);
  const [showBad, setShowBad] = useState(true);
  const narrow = useNarrow();
  const [wref, W] = useWidth<HTMLDivElement>(420, 240);

  const total = counts.reduce((s, c) => s + c, 0);
  const nA = A.filter(Boolean).length;
  const nB = B.filter(Boolean).length;
  const nAB = A.filter((v, i) => v && B[i]).length;
  const nU = nA + nB - nAB;
  const pA = nA / 36;
  const pB = nB / 36;
  const pAB = nAB / 36;
  const pU = nU / 36;

  const freq = (S: Cell) => (total ? S.reduce((s, v, i) => (v ? s + counts[i] : s), 0) / total : NaN);
  const freqA = freq(A);
  const freqB = freq(B);
  const sumCounts = useMemo(() => {
    const out = new Array(13).fill(0);
    counts.forEach((c, i) => (out[Math.floor(i / 6) + 1 + ((i % 6) + 1)] += c));
    return out;
  }, [counts]);

  const roll = (m: number) => {
    const g = rng(7919 + total);
    const next = counts.slice();
    for (let i = 0; i < m; i++) next[g.int(0, 5) * 6 + g.int(0, 5)]++;
    setCounts(next);
  };

  const toggle = (i: number) => {
    const set = active === 'A' ? setA : setB;
    const cur = active === 'A' ? A : B;
    const nxt = cur.slice();
    nxt[i] = !nxt[i];
    set(nxt);
    (active === 'A' ? setPresetA : setPresetB)('custom');
  };

  const choose = (which: 'A' | 'B', key: string) => {
    if (key === 'custom') return;
    (which === 'A' ? setA : setB)(cellsOf(PRESETS[key].f));
    (which === 'A' ? setPresetA : setPresetB)(key);
  };

  const labelsEn: Record<string,string> = {sum7:'sum is 7',sum10:'sum is at least 10',evens:'both are even',double:'a double',max5:'maximum is at least 5',gt:'first exceeds second',first1:'first is 1',second6:'second is 6',empty:'none (∅)',custom:'painted manually'};
  const options = PRESET_ORDER.filter((k) => k !== 'custom').map((k) => ({ value: k, label: en?labelsEn[k]:PRESETS[k].label }));
  const withCustom = (cur: string) => (cur === 'custom' ? [...options, { value: 'custom', label: en?labelsEn.custom:PRESETS.custom.label }] : options);

  /* ---- gráfica de la ley de la suma ---- */
  const H = narrow ? 210 : 236;
  const m = { l: 40, r: 10, t: 14, b: 34 };
  const maxEmp = total ? Math.max(...SUMS.map((s) => sumCounts[s] / total)) : 0;
  const ymax = Math.max(0.2, Math.ceil((maxEmp + 0.01) * 20) / 20);
  const xw = (W - m.l - m.r) / SUMS.length;
  const X = (i: number) => r2(m.l + xw * (i + 0.5));
  const Y = (p: number) => r2(H - m.b - (p / ymax) * (H - m.t - m.b));
  const yticks = Array.from({ length: Math.round(ymax / 0.05) + 1 }, (_, k) => k * 0.05);

  const status =
    nA > 0 && nB > 0 && nAB === 0
      ? { tone: 'info' as const, text: en?'$A \\cap B = \\varnothing$: they are disjoint and $\\Pr(A \\cup B) = \\Pr(A) + \\Pr(B)$. But $\\Pr(A\\cap B) = 0 \\neq \\Pr(A)\\Pr(B)$: disjoint does not mean independent.':'$A \\cap B = \\varnothing$: son disjuntos y $\\Pr(A \\cup B) = \\Pr(A) + \\Pr(B)$. Pero fíjate en que $\\Pr(A\\cap B) = 0 \\neq \\Pr(A)\\Pr(B)$: disjuntos no es independientes.' }
      : nA > 0 && nB > 0 && nAB === nA
        ? { tone: 'info' as const, text: en?'$A \\subseteq B$: then $\\Pr(A) \\le \\Pr(B)$ and $\\Pr(A \\cup B) = \\Pr(B)$ (monotonicity).':'$A \\subseteq B$: entonces $\\Pr(A) \\le \\Pr(B)$ y $\\Pr(A \\cup B) = \\Pr(B)$ (monotonía).' }
        : nA + nB === 0
          ? { tone: 'warn' as const, text: en?'Both events are empty: $\\Pr(\\varnothing) = 0$.':'Los dos sucesos son vacíos: $\\Pr(\\varnothing) = 0$.' }
          : null;

  const cellStyle = (i: number): CSSProperties => {
    const a = A[i];
    const b = B[i];
    const bg = a && b ? `linear-gradient(135deg, ${mix(COL_A, 55)} 50%, ${mix(COL_B, 55)} 50%)` : a ? mix(COL_A, 55) : b ? mix(COL_B, 55) : 'var(--surface-2)';
    return {
      background: bg,
      border: `1.5px solid ${a || b ? 'var(--ink-3)' : 'var(--rule, var(--viz-grid))'}`,
      borderRadius: 6,
      aspectRatio: '1',
      minWidth: 0,
      padding: 0,
      cursor: 'pointer',
      font: 'inherit',
      fontSize: '0.78rem',
      color: 'var(--ink)',
      fontVariantNumeric: 'tabular-nums',
    };
  };

  return (
    <Widget locale={localeOverride}
      layout="side"
      onReset={() => {
        setA(cellsOf(PRESETS[INIT_A].f));
        setB(cellsOf(PRESETS[INIT_B].f));
        setPresetA(INIT_A);
        setPresetB(INIT_B);
        setActive('A');
        setCounts(initialCounts());
        setShowBad(true);
      }}
      hint={en?'Choose or paint $A$ and $B$ over the 36 outcomes. Then roll simulated dice and compare frequencies with probabilities.':'Elige o pinta $A$ y $B$ sobre los 36 resultados. Después lanza dados simulados y compara las frecuencias con las probabilidades.'}
      controls={
        <>
          <Select label={en?'Event $A$':'Suceso $A$'} value={presetA} options={withCustom(presetA)} onChange={(v) => choose('A', v)} />
          <Select label={en?'Event $B$':'Suceso $B$'} value={presetB} options={withCustom(presetB)} onChange={(v) => choose('B', v)} />
          <Segmented label={en?'Paint on':'Pintar sobre'} value={active} onChange={setActive} options={[{ value: 'A', label: '$A$' }, { value: 'B', label: '$B$' }]} />
          <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
            <Button onClick={() => roll(100)}>{en?'Roll 100':'Lanzar 100'}</Button>
            <Button onClick={() => roll(3000)} variant="primary">{en?'Roll 3,000':'Lanzar 3 000'}</Button>
            <Button onClick={() => setCounts(new Array(36).fill(0))} disabled={total === 0}>{en?'Clear':'Borrar'}</Button>
          </div>
          <Segmented label={en?'Incorrect model on chart':'Modelo erróneo en la gráfica'} value={showBad ? 'si' : 'no'} onChange={(v) => setShowBad(v === 'si')} options={[{ value: 'si', label: en?'Show':'Mostrar' }, { value: 'no', label: en?'Hide':'Ocultar' }]} />
        </>
      }
      readouts={
        <>
          <Readout label="$\Pr(A)$" value={`${nA}/36 = ${fp(pA)}`} color={COL_A} emphasis />
          <Readout label="$\Pr(B)$" value={`${nB}/36 = ${fp(pB)}`} color={COL_B} />
          <Readout label="$\Pr(A \cap B)$" value={`${nAB}/36 = ${fp(pAB)}`} />
          <Readout label="$\Pr(A \cup B)$" value={`${nU}/36 = ${fp(pU)}`} emphasis />
          <Readout label="$\Pr(A) + \Pr(B) - \Pr(A \cap B)$" value={fp(pA + pB - pAB)} />
          <Readout label="$\Pr(A)\Pr(B)$" value={fp(pA * pB)} />
          <Readout label="$\Pr(A^c)$" value={`${36 - nA}/36 = ${fp(1 - pA)}`} />
          <Readout label={`${en?'Frequencies':'Frecuencias'} (${fcount(total)} ${en?'rolls':'tiradas'})`} value={total ? `${fp(freqA)} ${en?'and':'y'} ${fp(freqB)}` : (en?'roll dice':'lanza dados')} color={COL_EMP} />
          {status && (
            <Callout tone={status.tone}>
              <RichText text={status.text} />
            </Callout>
          )}
        </>
      }
    >
      <div style={{ display: 'grid', gridTemplateColumns: narrow ? 'minmax(0, 1fr)' : 'minmax(0, 0.9fr) minmax(0, 1.1fr)', gap: '0.9rem', alignItems: 'start' }}>
        <div style={{ minWidth: 0 }}>
          <div style={{ display: 'grid', gridTemplateColumns: '1.6rem repeat(6, minmax(0, 1fr))', gap: 4, alignItems: 'center' }}>
            <span />
            {[1, 2, 3, 4, 5, 6].map((b) => (
              <span key={`h${b}`} style={{ textAlign: 'center', fontSize: '0.72rem', color: 'var(--ink-3)' }}>
                {b}
              </span>
            ))}
            {[1, 2, 3, 4, 5, 6].map((a) => (
              <FragmentRow key={a} a={a} cellStyle={cellStyle} toggle={toggle} A={A} B={B} />
            ))}
          </div>
          <p style={{ margin: '0.4rem 0 0.2rem', fontSize: '0.72rem', color: 'var(--ink-3)', textAlign: 'center' }}>
            {en?'rows: first die · columns: second die · cell number: sum':'filas: primer dado · columnas: segundo dado · número en la casilla: suma'}
          </p>
          <Legend
            items={[
              { label: '$A$', color: COL_A, kind: 'area' },
              { label: '$B$', color: COL_B, kind: 'area' },
            ]}
          />
        </div>
        <div style={{ minWidth: 0 }} ref={wref}>
          <div style={{ fontSize: '0.78rem', color: 'var(--ink-2)', marginBottom: 2 }}>
            <RichText text={en?'Distribution of sum $S$: $\\Pr(S = s)$':'Ley de la suma $S$: $\\Pr(S = s)$'} />
          </div>
          <svg viewBox={`0 0 ${W} ${H}`} width="100%" style={{ display: 'block', overflow: 'visible' }} role="img" aria-label={en?'Probability of each sum: fine model, 11 equiprobable sums model and observed frequencies':'Probabilidad de cada suma: modelo fino, modelo de 11 sumas equiprobables y frecuencias observadas'}>
            {yticks.map((t) => (
              <g key={t}>
                <line x1={m.l} x2={W - m.r} y1={Y(t)} y2={Y(t)} stroke="var(--viz-grid)" strokeWidth={1} />
                <text x={m.l - 6} y={Y(t) + 4} textAnchor="end" fontSize={11} fill="var(--viz-text)">
                  {num(t, 2)}
                </text>
              </g>
            ))}
            {SUMS.map((s, i) => (
              <g key={s}>
                <rect x={r2(X(i) - xw * 0.36)} y={Y(fineP(s))} width={r2(xw * 0.72)} height={r2(H - m.b - Y(fineP(s)))} fill={COL_A} opacity={0.35} rx={2} />
                <text x={X(i)} y={H - m.b + 15} textAnchor="middle" fontSize={11} fill="var(--viz-text)">
                  {s}
                </text>
              </g>
            ))}
            {showBad && (
              <line x1={m.l} x2={W - m.r} y1={Y(1 / 11)} y2={Y(1 / 11)} stroke={COL_BAD} strokeWidth={2} strokeDasharray="6 4" />
            )}
            {total > 0 &&
              SUMS.map((s, i) => {
                const f = sumCounts[s] / total;
                const se = Math.sqrt((fineP(s) * (1 - fineP(s))) / total);
                return (
                  <g key={`e${s}`}>
                    <line x1={X(i)} x2={X(i)} y1={Y(Math.max(0, f - 1.96 * se))} y2={Y(f + 1.96 * se)} stroke={COL_EMP} strokeWidth={1.5} />
                    <circle cx={X(i)} cy={Y(f)} r={4.5} fill={COL_EMP} stroke="var(--viz-surface)" strokeWidth={1.5} />
                  </g>
                );
              })}
            <text x={(m.l + W - m.r) / 2} y={H - 4} textAnchor="middle" fontSize={11} fill="var(--viz-text)">
              {en?'sum s of the two dice':'suma s de los dos dados'}
            </text>
          </svg>
          <Legend
            items={[
              { label: en?'fine model: $k/36$':'modelo fino: $k/36$', color: COL_A, kind: 'area' },
              ...(showBad ? [{ label: en?'incorrect model: $1/11$':'modelo erróneo: $1/11$', color: COL_BAD, kind: 'dash' as const }] : []),
              { label: en?'observed frequency (±1.96 standard errors)':'frecuencia observada (±1.96 error típico)', color: COL_EMP, kind: 'dot' as const },
            ]}
          />
        </div>
      </div>
    </Widget>
  );
}

function FragmentRow({ a, cellStyle, toggle, A, B }: { a: number; cellStyle: (i: number) => CSSProperties; toggle: (i: number) => void; A: Cell; B: Cell }) {
  const en = useWidgetLocale() === 'en';
  return (
    <>
      <span style={{ textAlign: 'center', fontSize: '0.72rem', color: 'var(--ink-3)' }}>{a}</span>
      {[1, 2, 3, 4, 5, 6].map((b) => {
        const i = (a - 1) * 6 + (b - 1);
        return (
          <button
            key={b}
            type="button"
            style={cellStyle(i)}
            onClick={() => toggle(i)}
            aria-pressed={A[i] || B[i]}
            aria-label={`${en?'outcome':'resultado'} (${a}, ${b}), ${en?'sum':'suma'} ${a + b}${A[i] ? (en?', in A':', en A') : ''}${B[i] ? (en?', in B':', en B') : ''}`}
          >
            {a + b}
          </button>
        );
      })}
    </>
  );
}
