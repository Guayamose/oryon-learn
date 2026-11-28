import { useMemo, useState } from 'react';
import { Widget, Slider, Button, Readout, Callout, RichText, Legend, LineChart, useWidth, useNarrow, r2, rng, VIZ } from '@/widgets/kit';
import { traceAlphaBeta, levelValues, type UTree } from './lib';

/*
  Interactivo 4 de m10-l05: ventanas y cotas.
  Pregunta: ¿qué significa el valor que devuelve alfa-beta cuando se le llama con una ventana (α, β) estrecha?
  Árbol uniforme b = 3, d = 5 (243 hojas enteras de 0 a 99, con semilla). El lector mueve α y β; ve el valor real V,
  lo que devuelven fail-hard y fail-soft, qué intervalo deja cada uno para V y cuántas hojas cuesta. Debajo, el coste
  de una ventana nula (α, α + 1) para cada α: responder «¿V > α?» es mucho más barato que calcular V.
  Datos: alfa-beta ejecutado en vivo sobre el árbol (lib.ts, traceAlphaBeta).
*/

const B = 3;
const D = 5;
const NL = Math.pow(B, D);

function makeTree(seed: number): UTree {
  const R = rng(seed);
  return { b: B, d: D, leaves: Array.from({ length: NL }, () => R.int(0, 99)) };
}

export default function WindowBounds({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const [seed, setSeed] = useState(5);
  const [alpha, setAlpha] = useState(20);
  const [beta, setBeta] = useState(40);
  const [ref, width] = useWidth<HTMLDivElement>(640, 260);
  const narrow = useNarrow();

  const tree = useMemo(() => makeTree(seed), [seed]);
  const V = useMemo(() => levelValues(tree)[0][0], [tree]);
  const soft = useMemo(() => traceAlphaBeta(tree, true, alpha, beta), [tree, alpha, beta]);
  const hard = useMemo(() => traceAlphaBeta(tree, false, alpha, beta), [tree, alpha, beta]);
  const full = useMemo(() => traceAlphaBeta(tree, true).leaves, [tree]);
  const nullCurve = useMemo(() => {
    const pts: [number, number][] = [];
    for (let a = -1; a <= 99; a++) pts.push([a, traceAlphaBeta(tree, true, a, a + 1).leaves]);
    return pts;
  }, [tree]);

  const interval = (v: number): [number, number] => (v <= alpha ? [0, v] : v >= beta ? [v, 99] : [v, v]);
  const kind = (v: number) => (v <= alpha ? (en ? 'upper bound' : 'cota superior') : v >= beta ? (en ? 'lower bound' : 'cota inferior') : (en ? 'exact' : 'exacto'));
  const iS = interval(soft.value);
  const iH = interval(hard.value);

  // recta numérica 0..99
  const W = Math.max(260, width);
  const padL = 14;
  const padR = 14;
  const X = (v: number) => r2(padL + ((v + 0.5) / 100) * (W - padL - padR));
  const H = 118;
  const yAxis = 92;
  const ySoft = 34;
  const yHard = 60;
  const fs = narrow ? 10 : 11;

  const setA = (a: number) => {
    const ai = Math.round(a);
    setAlpha(ai);
    if (beta <= ai) setBeta(ai + 1);
  };
  const setBt = (bv: number) => {
    const bi = Math.round(bv);
    setBeta(bi);
    if (alpha >= bi) setAlpha(bi - 1);
  };

  const bar = (iv: [number, number], y: number, color: string, label: string, v: number) => (
    <g>
      <line x1={X(iv[0])} x2={X(iv[1])} y1={y} y2={y} stroke={color} strokeWidth={iv[0] === iv[1] ? 0 : 6} strokeLinecap="round" opacity={0.35} />
      <circle cx={X(v)} cy={y} r={5.5} fill={color} stroke="var(--viz-surface)" strokeWidth={1.5} />
      <text x={X(v) + (v > 70 ? -9 : 9)} y={y - 8} textAnchor={v > 70 ? 'end' : 'start'} style={{ font: `600 ${fs}px var(--font-sans)`, fill: 'var(--ink)' }}>
        {label}
      </text>
    </g>
  );

  return (
    <Widget
      locale={locale}
      layout="bottom"
      onReset={() => {
        setSeed(5);
        setAlpha(20);
        setBeta(40);
      }}
      hint={en ? 'Move α and β below, around, and above the true value. Try a null window: β = α + 1.' : 'Mueve α y β, por debajo del valor real, alrededor de él y por encima. Prueba la ventana nula: β = α + 1.'}
      controls={
        <>
          <Slider label="$\alpha$" value={alpha} min={-1} max={98} step={1} onChange={setA} format={(v) => String(Math.round(v))} color="var(--accent)" />
          <Slider label="$\beta$" value={beta} min={0} max={100} step={1} onChange={setBt} format={(v) => String(Math.round(v))} color="var(--accent)" />
          <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
            <Button onClick={() => setBeta(alpha + 1)}>{en ? 'Null window' : 'Ventana nula'}</Button>
            <Button
              onClick={() => {
                setAlpha(-1);
                setBeta(100);
              }}
            >
              {en ? 'Full window' : 'Ventana completa'}
            </Button>
            <Button onClick={() => setSeed(seed + 1)}>{en ? 'Another tree' : 'Otro árbol'}</Button>
          </div>
        </>
      }
      readouts={
        <>
          <Readout label={en ? 'True root value $V$' : 'Valor real $V$ de la raíz'} value={String(V)} />
          <Readout label={en ? 'fail-soft returns' : 'fail-soft devuelve'} value={`${soft.value} (${kind(soft.value)})`} emphasis />
          <Readout label={en ? 'fail-hard returns' : 'fail-hard devuelve'} value={`${hard.value} (${kind(hard.value)})`} />
          <Readout label={en ? 'Leaves evaluated with this window' : 'Hojas evaluadas con esta ventana'} value={`${soft.leaves} ${en ? 'of' : 'de'} ${NL}`} />
          <Readout label={en ? 'With full window' : 'Con la ventana completa'} value={`${full} ${en ? 'of' : 'de'} ${NL}`} />
          <Callout tone={soft.value > alpha && soft.value < beta ? 'good' : 'info'}>
            <RichText
              text={
                en ? (soft.value <= alpha
                  ? `Fail-low: all you know is $V \\le ${soft.value}$ (fail-soft) or $V \\le ${hard.value}$ (fail-hard). The fail-soft bound is ${soft.value < hard.value ? 'tighter' : 'equal'}.`
                  : soft.value >= beta
                    ? `Fail-high: all you know is $V \\ge ${soft.value}$ (fail-soft) or $V \\ge ${hard.value}$ (fail-hard). The fail-soft bound is ${soft.value > hard.value ? 'tighter' : 'equal'}.`
                    : `$\\alpha < V < \\beta$: both return the exact value, ${soft.value}.`) : soft.value <= alpha
                  ? `Fallo por abajo: solo sabes que $V \\le ${soft.value}$ (fail-soft) o $V \\le ${hard.value}$ (fail-hard). La cota de fail-soft es ${soft.value < hard.value ? 'más ajustada' : 'igual'}.`
                  : soft.value >= beta
                    ? `Fallo por arriba: solo sabes que $V \\ge ${soft.value}$ (fail-soft) o $V \\ge ${hard.value}$ (fail-hard). La cota de fail-soft es ${soft.value > hard.value ? 'más ajustada' : 'igual'}.`
                    : `$\\alpha < V < \\beta$: los dos devuelven el valor exacto, ${soft.value}.`
              }
            />
          </Callout>
        </>
      }
    >
      <div ref={ref} style={{ width: '100%', minWidth: 0 }}>
        <svg width="100%" viewBox={`0 0 ${W} ${H}`} style={{ display: 'block' }} role="img" aria-label={en ? 'Number line with window, true value and each variant’s return' : 'Recta de valores con la ventana, el valor real y lo que devuelve cada variante'}>
          <rect x={X(alpha)} y={14} width={Math.max(1, r2(X(beta) - X(alpha)))} height={yAxis - 14} fill="var(--accent)" opacity={0.1} />
          <line x1={X(alpha)} x2={X(alpha)} y1={14} y2={yAxis} stroke="var(--accent)" strokeWidth={1.5} />
          <line x1={X(beta)} x2={X(beta)} y1={14} y2={yAxis} stroke="var(--accent)" strokeWidth={1.5} />
          <text x={X(alpha) - 3} y={11} textAnchor="end" style={{ font: `600 ${fs}px var(--font-sans)`, fill: 'var(--accent)' }}>
            α
          </text>
          <text x={X(beta) + 3} y={11} textAnchor="start" style={{ font: `600 ${fs}px var(--font-sans)`, fill: 'var(--accent)' }}>
            β
          </text>
          <line x1={X(0)} x2={X(99)} y1={yAxis} y2={yAxis} stroke="var(--viz-axis)" strokeWidth={1.25} />
          {[0, 20, 40, 60, 80, 99].map((t) => (
            <g key={t}>
              <line x1={X(t)} x2={X(t)} y1={yAxis} y2={yAxis + 4} stroke="var(--viz-axis)" />
              <text x={X(t)} y={yAxis + 16} textAnchor="middle" style={{ font: `400 ${fs}px var(--font-sans)`, fill: 'var(--viz-text)' }}>
                {t}
              </text>
            </g>
          ))}
          <polygon points={`${X(V)},${yAxis - 7} ${r2(X(V) + 6)},${yAxis} ${X(V)},${yAxis + 7} ${r2(X(V) - 6)},${yAxis}`} fill="var(--ink-2)" />
          {bar(iS, ySoft, VIZ(5), `fail-soft: ${soft.value}`, soft.value)}
          {bar(iH, yHard, VIZ(2), `fail-hard: ${hard.value}`, hard.value)}
        </svg>
        <div style={{ marginTop: '0.25rem' }}>
          <Legend
            items={[
              { label: en ? 'true value V' : 'valor real V', color: 'var(--ink-2)', kind: 'dot' },
              { label: en ? 'fail-soft and what it reveals about V' : 'fail-soft y lo que deja saber de V', color: VIZ(5), kind: 'line' },
              { label: en ? 'fail-hard and what it reveals about V' : 'fail-hard y lo que deja saber de V', color: VIZ(2), kind: 'line' },
              { label: en ? 'window (α, β)' : 'ventana (α, β)', color: 'var(--accent)', kind: 'area' },
            ]}
          />
        </div>
        <div style={{ font: '600 0.78rem var(--font-sans)', color: 'var(--ink-2)', margin: '0.75rem 0 0.1rem 0.25rem' }}>
          <RichText text={en ? String.raw`Leaves needed for null window $(\alpha, \alpha + 1)$ by $\alpha$; the vertical line marks $V$` : String.raw`Hojas que cuesta una ventana nula $(\alpha, \alpha + 1)$ según $\alpha$; la línea vertical marca $V$`} />
        </div>
        <LineChart
          series={[
            { name: en ? 'null window' : 'ventana nula', color: VIZ(1), points: nullCurve },
            { name: en ? 'full window' : 'ventana completa', color: 'var(--ink-3)', dashed: true, points: [[-1, full], [99, full]] },
          ]}
          height={narrow ? 200 : 220}
          marker={V}
          endDots={false}
          x={{ label: 'α', domain: [-1, 99], format: (v) => String(v) }}
          y={{ label: en ? 'leaves' : 'hojas', domain: [0, Math.ceil(1.2 * Math.max(full, ...nullCurve.map((p) => p[1])))] }}
        />
      </div>
    </Widget>
  );
}
