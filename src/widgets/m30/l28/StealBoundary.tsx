import StealBoundaryEnglish from './StealBoundary.english';
import { useWidgetLocale } from '@/widgets/kit/locale';
import type { Locale } from '@/lib/i18n';
import { useMemo, useRef, useState } from 'react';
import { Widget, Slider, Segmented, Readout, Plot, Contours, Curve, LineChart, usePlot, num, r2 } from '@/widgets/kit';
import { activeChain, metrics, modelAt, surrogateLogit, victimLogit, type Chain, type Output, type Strategy } from './lib';
import pre from './steal-curves.json';

/**
 * Curvas pregrabadas: fidelidad y exactitud de cada semilla (0 a 5) y presupuesto (8 a 256), calculadas con este mismo
 * lib.ts (activeChain, modelAt, metrics). El modelo de la ejecución elegida se recalcula en el navegador.
 */
type Pre = { seeds: number[]; budgets: number[]; victimAccuracy: number; curves: Record<string, { fidelity: number[][]; accuracy: number[][] }> };
const PRE = pre as unknown as Pre;
const SEEDS = PRE.seeds;

const CIRCLE: [number, number][] = Array.from({ length: 121 }, (_, i) => {
  const t = (2 * Math.PI * i) / 120;
  return [r2(0.2 + Math.cos(t)), r2(Math.sin(t))];
});

function Dots({ pts, ys }: { pts: [number, number][]; ys: number[] }) {
  const { sx, sy } = usePlot();
  return (
    <g>
      {pts.map(([x, y], i) => (
        <circle
          key={i}
          cx={r2(sx(x))}
          cy={r2(sy(y))}
          r={3.2}
          fill={ys[i] > 0.5 ? 'var(--viz-2)' : 'var(--viz-3)'}
          fillOpacity={r2(0.3 + 0.7 * Math.abs(2 * ys[i] - 1))}
          stroke="var(--viz-surface)"
          strokeWidth={0.8}
        />
      ))}
    </g>
  );
}

const NAMES: Record<Strategy, string> = { random: 'aleatorias', active: 'solo frontera', mixed: 'mixtas (4 + 4)' };
const COLORS: Record<Strategy, string> = { random: 'var(--viz-7)', active: 'var(--viz-5)', mixed: 'var(--viz-6)' };
const OUT_NAMES: Record<Output, string> = { label: 'etiqueta', prob: 'probabilidad' };
const mean = (v: number[]) => v.reduce((a, b) => a + b, 0) / v.length;

/**
 * Extracción por aprendizaje de la víctima MLP 2-16-1 de lib.ts: se eligen las consultas (aleatorias, las más cercanas
 * a la frontera del sustituto o una mezcla) y la salida de la API (etiqueta o probabilidad).
 */
function StealBoundarySpanish() {
  const [strategy, setStrategy] = useState<Strategy>('random');
  const [output, setOutput] = useState<Output>('label');
  const [bi, setBi] = useState(15);
  const [seed, setSeed] = useState(0);
  const [metric, setMetric] = useState<'fidelity' | 'accuracy'>('fidelity');
  const chains = useRef<Record<string, Chain>>({});
  const B = 8 * (bi + 1);

  const model = useMemo(() => {
    let chain: Chain | null = null;
    if (strategy !== 'random') {
      const key = `${strategy}-${output}-${seed}`;
      if (!chains.current[key]) chains.current[key] = activeChain(output, seed, strategy);
      chain = chains.current[key];
    }
    return modelAt(strategy, output, B, seed, chain);
  }, [strategy, output, B, seed]);
  const m = useMemo(() => metrics(model.S), [model]);
  const surr = useMemo(() => (x: number, y: number) => surrogateLogit(model.S, x, y), [model]);
  const levels = useMemo(() => [0], []);

  const iB = PRE.budgets.indexOf(B);
  const runs = PRE.curves[`${strategy}-${output}`][metric][iB];
  const other: Output = output === 'label' ? 'prob' : 'label';
  const line = (st: Strategy, out: Output) => PRE.budgets.map((b, i) => [b, mean(PRE.curves[`${st}-${out}`][metric][i])] as [number, number]);
  const band = PRE.budgets.map((b, i) => {
    const v = PRE.curves[`${strategy}-${output}`][metric][i];
    return [b, Math.min(...v), Math.max(...v)] as [number, number, number];
  });
  const series = [
    ...(['random', 'active', 'mixed'] as Strategy[]).map((st) => ({
      name: `${NAMES[st]}, ${OUT_NAMES[output]}`,
      points: line(st, output),
      color: COLORS[st],
      ...(st === strategy ? { band } : {}),
    })),
    { name: `${NAMES[strategy]}, ${OUT_NAMES[other]}`, points: line(strategy, other), color: 'var(--ink-3)', dashed: true },
    ...(metric === 'accuracy'
      ? [{ name: 'exactitud de la víctima', points: [[8, PRE.victimAccuracy], [256, PRE.victimAccuracy]] as [number, number][], color: 'var(--viz-1)', dashed: true }]
      : []),
  ];
  const reset = () => {
    setStrategy('random');
    setOutput('label');
    setBi(15);
    setSeed(0);
    setMetric('fidelity');
  };

  return (
    <Widget
      layout="bottom"
      hint="Cambia la salida de la API y mira cuánto sube la curva. Después elige «solo frontera» con etiqueta y recorre las ejecuciones: en una de ellas el sustituto no encuentra nunca la clase 1. Las consultas mixtas reparten cada ronda entre la frontera y puntos al azar."
      onReset={reset}
      controls={
        <>
          <Segmented label="Consultas" value={strategy} onChange={setStrategy} options={(['random', 'active', 'mixed'] as Strategy[]).map((s) => ({ value: s, label: NAMES[s] }))} />
          <Segmented label="La API devuelve" value={output} onChange={setOutput} options={[{ value: 'label', label: 'etiqueta' }, { value: 'prob', label: 'probabilidad' }]} />
          <Slider label="Presupuesto de consultas" min={0} max={31} step={1} value={bi} onChange={setBi} format={(v) => String(8 * (Math.round(v) + 1))} />
          <Segmented label="Ejecución (semilla)" value={String(seed)} onChange={(v) => setSeed(Number(v))} options={SEEDS.map((s) => ({ value: String(s), label: String(s) }))} />
          <Segmented label="Métrica de la curva" value={metric} onChange={setMetric} options={[{ value: 'fidelity', label: 'fidelidad' }, { value: 'accuracy', label: 'exactitud' }]} />
        </>
      }
      readouts={
        <>
          <Readout label="Consultas B" value={String(B)} />
          <Readout label="Fidelidad con la víctima" value={num(m.fidelity, 3)} color="var(--viz-8)" emphasis />
          <Readout label="Exactitud (etiqueta verdadera)" value={num(m.accuracy, 3)} />
          <Readout label={`${metric === 'fidelity' ? 'Fidelidad' : 'Exactitud'}: media y peor de 6 ejecuciones`} value={`${num(mean(runs), 3)} / ${num(Math.min(...runs), 3)}`} color={COLORS[strategy]} />
          <Readout label="Exactitud de la víctima" value={num(PRE.victimAccuracy, 3)} color="var(--viz-1)" />
        </>
      }
    >
      <div style={{ maxWidth: 420, margin: '0 auto' }}>
        <Plot x={[-2, 2]} y={[-2, 2]} height={420} xLabel="x" yLabel="y" grid="major">
          <Curve points={CIRCLE} color="var(--ink-3)" dashed width={1.5} />
          <Contours f={victimLogit} levels={levels} color="var(--viz-1)" width={3} resolution={90} />
          <Contours f={surr} levels={levels} color="var(--viz-8)" width={2.2} resolution={90} />
          <Dots pts={model.X} ys={model.Y} />
        </Plot>
      </div>
      <ul style={{ display: 'flex', flexWrap: 'wrap', gap: '4px 16px', listStyle: 'none', padding: 0, margin: '6px 0', fontSize: '0.88em' }}>
        <li><span style={{ color: 'var(--viz-1)' }}>━</span> frontera de la víctima</li>
        <li><span style={{ color: 'var(--viz-8)' }}>━</span> frontera del sustituto</li>
        <li><span style={{ color: 'var(--ink-3)' }}>┅</span> círculo verdadero</li>
        <li><span style={{ color: 'var(--viz-2)' }}>●</span> consulta con clase 1</li>
        <li><span style={{ color: 'var(--viz-3)' }}>●</span> consulta con clase 0</li>
      </ul>
      <LineChart
        height={240}
        series={series}
        endDots={false}
        marker={B}
        x={{ label: 'presupuesto de consultas', domain: [0, 256], ticks: 8 }}
        y={{ label: metric === 'fidelity' ? 'fidelidad (media de 6)' : 'exactitud (media de 6)', domain: [0.5, 1], format: (v) => num(v, 2) }}
      />
      <p style={{ margin: '6px 0 0', fontSize: '0.9em' }}>
        Curvas: media de 6 ejecuciones (semillas 0 a 5); la banda va de la peor a la mejor ejecución de la estrategia elegida, y la línea gris discontinua es la misma estrategia con la otra salida de la API. Víctima: red 2-16-1 con ReLU entrenada sobre 160 puntos del círculo punteado con un 8 % de etiquetas cambiadas, de ahí que acierte {num(PRE.victimAccuracy, 3)} y no 1. Sustituto: red 2-12-1 con tanh entrenada con Adam sobre las consultas. Test: 1600 puntos uniformes fijos.
      </p>
    </Widget>
  );
}


export default function StealBoundary({ locale }: { locale?: Locale } = {}) {
  const language = useWidgetLocale(locale);
  return language === 'en' ? <StealBoundaryEnglish /> : <StealBoundarySpanish />;
}
