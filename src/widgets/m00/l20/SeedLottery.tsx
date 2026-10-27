import { useDeferredValue, useMemo, useState } from 'react';
import { Widget, Slider, Segmented, Button, Readout, Callout, RichText, LineChart } from '@/widgets/kit';
import { RULES, experiment, judge, mulberry, num, r2, t975, useNarrow, useWidth, winRates, type Rule } from './lib';

/*
  Interactivo 3 de m00-l20: la lotería de semillas.
  Pregunta: si dos métodos rinden lo mismo en distribución, ¿con qué frecuencia una forma de reportar declara
  ganador al nuevo? ¿Y cuántas semillas hacen falta para ver una mejora real?
  Cada método es una variable aleatoria por semilla: precisión ~ Normal(80 %, 2 puntos), y el método nuevo B suma una
  diferencia real δ (en desviaciones típicas). Arriba, un experimento con k semillas por método y lo que reporta la
  regla elegida. Abajo, la frecuencia con que cada regla declara ganador a B en 1000 experimentos para cada k:
  con δ = 0 todo ganador es falso, y la curva es la tasa de falsos positivos (k/(k+1) para «mejor de k frente a 1»).
*/

const MU = 80;
const SIGMA = 2;
const KMAX = 20;
const REPS = 1000;
const CA = 'var(--viz-1)';
const CB = 'var(--viz-2)';
const RULE_COLORS: Record<Rule, string> = { bestVsOne: 'var(--viz-8)', best: 'var(--viz-5)', mean: 'var(--viz-3)', ci: 'var(--viz-7)' };
/** referencia teórica de «mejor de k frente a 1» con métodos idénticos */
const REF_POINTS: [number, number][] = Array.from({ length: KMAX }, (_, i) => [i + 1, (i + 1) / (i + 2)]);

function ExperimentPlot({ A, B, rule }: { A: number[]; B: number[]; rule: Rule }) {
  const [ref, w] = useWidth<HTMLDivElement>(560);
  const h = 150;
  const m = { l: w < 480 ? 84 : 92, r: 22, t: 14, b: 28 };
  const lo = MU - 4.5 * SIGMA;
  const hi = MU + 5.5 * SIGMA;
  const sx = (v: number) => r2(m.l + ((Math.min(hi, Math.max(lo, v)) - lo) / (hi - lo)) * (w - m.l - m.r));
  const rowY = [r2(m.t + 26), r2(m.t + 80)];
  const k = A.length;
  const show = (arr: number[], which: 0 | 1) => (rule === 'bestVsOne' && which === 0 ? arr.slice(0, 1) : arr);
  const stat = (arr: number[]) => {
    const mean = arr.reduce((s, x) => s + x, 0) / arr.length;
    const sd = arr.length > 1 ? Math.sqrt(arr.reduce((s, x) => s + (x - mean) ** 2, 0) / (arr.length - 1)) : 0;
    return { mean, half: arr.length > 1 ? (t975(arr.length - 1) * sd) / Math.sqrt(arr.length) : 0, best: Math.max(...arr) };
  };
  const ticks = w < 480 ? [72, 80, 88] : [72, 76, 80, 84, 88, 92];
  return (
    <div ref={ref} style={{ width: '100%', minWidth: 0 }}>
      <svg width={w} height={h} role="img" aria-label="Precisión de cada semilla de los dos métodos" style={{ display: 'block' }}>
        {ticks.map((t) => (
          <g key={t}>
            <line x1={sx(t)} x2={sx(t)} y1={m.t} y2={h - m.b} stroke="var(--viz-grid)" />
            <text x={sx(t)} y={h - 9} textAnchor="middle" style={{ font: '400 11px var(--font-sans)', fill: 'var(--viz-text)' }}>{`${t} %`}</text>
          </g>
        ))}
        {[A, B].map((arr0, which) => {
          const arr = show(arr0, which as 0 | 1);
          const s = stat(arr);
          const y = rowY[which];
          const c = which === 0 ? CA : CB;
          const label = which === 0 ? (rule === 'bestVsOne' ? 'A: 1 ejecución' : `A: ${k} semillas`) : `B: ${k} semillas`;
          const bestIdx = arr.indexOf(s.best);
          return (
            <g key={which}>
              <text x={8} y={y + 4} style={{ font: '600 12px var(--font-sans)', fill: 'var(--ink-2)' }}>{label}</text>
              <line x1={m.l} x2={w - m.r} y1={y} y2={y} stroke="var(--line)" />
              {rule === 'ci' && arr.length > 1 && (
                <g>
                  <line x1={sx(s.mean - s.half)} x2={sx(s.mean + s.half)} y1={y + 15} y2={y + 15} stroke={c} strokeWidth={3} strokeLinecap="round" />
                  <circle cx={sx(s.mean)} cy={y + 15} r={4} fill={c} stroke="var(--viz-surface)" strokeWidth={1.5} />
                </g>
              )}
              {rule === 'mean' && <line x1={sx(s.mean)} x2={sx(s.mean)} y1={y - 16} y2={y + 16} stroke={c} strokeWidth={3} />}
              {arr.map((v, i) => (
                <circle key={i} cx={sx(v)} cy={r2(y - 5 + ((i * 7) % 11))} r={4.5} fill={c} opacity={rule === 'mean' || rule === 'ci' ? 0.45 : 0.85} stroke="var(--viz-surface)" strokeWidth={1} />
              ))}
              {(rule === 'best' || rule === 'bestVsOne') && <circle cx={sx(arr[bestIdx])} cy={r2(y - 5 + ((bestIdx * 7) % 11))} r={9} fill="none" stroke={c} strokeWidth={2.2} />}
            </g>
          );
        })}
        <line x1={sx(MU)} x2={sx(MU)} y1={m.t - 6} y2={h - m.b} stroke="var(--ink-3)" strokeDasharray="3 3" />
      </svg>
    </div>
  );
}

export default function SeedLottery() {
  const [k, setK] = useState(5);
  const [delta, setDelta] = useState(0);
  const [rule, setRule] = useState<Rule>('bestVsOne');
  const [expId, setExpId] = useState(0);
  const narrow = useNarrow();
  const deltaD = useDeferredValue(delta);

  const { A, B } = useMemo(() => experiment(mulberry(97 + 31 * expId), k, MU, SIGMA, delta * SIGMA), [k, delta, expId]);
  const v = judge(rule, A, B);
  const rates = useMemo(() => winRates(deltaD, 1, KMAX, REPS), [deltaD]);
  const rateAt = (r: Rule) => rates[r].find((p) => p[0] === k)?.[1];
  const cur = rateAt(rule);

  const verdict =
    v.winner === 1
      ? `Gana B por ${num(v.repB - v.repA, 1)} puntos`
      : v.winner === -1
        ? `Gana A por ${num(v.repA - v.repB, 1)} puntos`
        : rule === 'ci' && k < 2
          ? 'Con una semilla no hay intervalo'
          : 'Sin ganador: el intervalo contiene el 0';

  const status = (() => {
    if (Math.abs(delta) < 1e-9 && cur !== undefined && cur > 0.1)
      return { tone: 'warn' as const, text: `Los dos métodos son **idénticos** en distribución, y esta regla declara ganador a B en el ${Math.round(cur * 100)} % de los experimentos.` };
    if (Math.abs(delta) < 1e-9) return { tone: 'good' as const, text: `Con el intervalo, B solo «gana» por azar en el ${num((cur ?? 0) * 100, 1)} % de los experimentos: la mitad del 5 % nominal, porque solo cuenta un sentido.` };
    if (delta > 0 && rule === 'ci' && cur !== undefined && cur < 0.5)
      return { tone: 'info' as const, text: `B es mejor de verdad, pero con ${k} semillas el intervalo solo lo detecta en el ${Math.round(cur * 100)} % de los casos: hacen falta más semillas.` };
    return null;
  })();

  const reset = () => {
    setK(5);
    setDelta(0);
    setRule('bestVsOne');
    setExpId(0);
  };

  return (
    <Widget
      layout="bottom"
      onReset={reset}
      hint="Elige la regla y pulsa «Otro experimento». Abajo, la frecuencia con que cada regla da por ganador a B: con $\delta = 0$, todo ganador es falso."
      controls={
        <>
          <Segmented label="Cómo se reporta" value={rule} options={RULES.map((r) => ({ value: r.value, label: r.label }))} onChange={setRule} />
          <Slider label="Semillas por método $k$" value={k} min={1} max={KMAX} step={1} onChange={(x) => setK(Math.round(x))} format={(x) => String(Math.round(x))} />
          <Slider label="Mejora real de B, $\delta$ (en $\sigma$ = 2 puntos)" value={delta} min={-1} max={1} step={0.1} onChange={setDelta} format={(x) => `${num(x, 1)} σ`} color={CB} />
          <Button variant="primary" onClick={() => setExpId((e) => e + 1)}>
            Otro experimento
          </Button>
        </>
      }
      readouts={
        <>
          <Readout label="Reportado de A" value={`${num(v.repA, 1)} %`} color={CA} />
          <Readout label="Reportado de B" value={`${num(v.repB, 1)} %`} color={CB} />
          {rule === 'ci' && v.lo !== undefined && <Readout label="IC 95 % de B − A" value={`[${num(v.lo, 1)}, ${num(v.hi!, 1)}] puntos`} />}
          <Readout label="Veredicto de este experimento" value={verdict} emphasis />
          <Readout label={`B declarado ganador en ${REPS} experimentos`} value={cur === undefined ? 'requiere k ≥ 2' : `${num(cur * 100, 1)} %`} emphasis={Math.abs(delta) < 1e-9 && (cur ?? 0) > 0.1} />
          {status && (
            <Callout tone={status.tone}>
              <RichText text={status.text} />
            </Callout>
          )}
        </>
      }
    >
      <div style={{ font: '600 0.8rem/1.3 var(--font-sans)', color: 'var(--ink-2)' }}>
        <RichText text={`Un experimento: precisión de cada semilla (verdad: A $\\sim \\mathcal{N}(80, 2^2)$, B con $\\delta = ${num(delta * SIGMA, 1)}$ puntos más)`} />
      </div>
      <ExperimentPlot A={A} B={B} rule={rule} />
      <div style={{ marginTop: '0.6rem', borderTop: '1px solid var(--line)', paddingTop: '0.5rem' }}>
        <div style={{ font: '600 0.8rem/1.3 var(--font-sans)', color: 'var(--ink-2)', marginBottom: 4 }}>
          <RichText text={`Frecuencia con que se declara ganador a B, según $k$ (${REPS} experimentos por punto)`} />
        </div>
        <LineChart
          height={narrow ? 230 : 250}
          marker={k}
          endDots={false}
          series={[
            ...(Math.abs(deltaD) < 1e-9 ? [{ name: 'k/(k+1)', points: REF_POINTS, color: 'var(--ink-3)' }] : []),
            ...RULES.map((r) => ({ name: r.short, points: rates[r.value], color: RULE_COLORS[r.value], dashed: r.value === 'bestVsOne' })),
          ]}
          x={{ label: 'semillas por método k', domain: [1, KMAX] }}
          y={{ label: 'P(B declarado ganador)', domain: [0, 1] }}
        />
      </div>
    </Widget>
  );
}
