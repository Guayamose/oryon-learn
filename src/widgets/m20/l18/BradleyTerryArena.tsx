import type { Locale } from '@/lib/i18n';
import { english } from './translations';
import { useMemo, useState } from 'react';
import { Legend, Plot, Segmented, Slider, Widget, num, usePlot } from '@/widgets/kit';
import { bootstrap, connectivity, fit, simulate } from './bradleyMath';

const start = [-1.2, -.5, 0, .6, 1.1];
const names = ['A', 'B', 'C', 'D', 'E'];

function Marks({ truth, estimate, intervals }: { truth: number[]; estimate: number[]; intervals: [number, number][] | null }) {
  const { sx, sy } = usePlot();
  return <>{truth.map((v, i) => <g key={i}>
    {intervals && <line x1={sx(intervals[i][0])} x2={sx(intervals[i][1])} y1={sy(5 - i)} y2={sy(5 - i)} stroke="var(--viz-1)" strokeWidth="3" />}
    <circle cx={sx(estimate[i])} cy={sy(5 - i)} r="5" fill="var(--viz-1)" />
    <path d={`M ${sx(v) - 5} ${sy(5 - i) - 5} l 10 10 m -10 0 l 10 -10`} stroke="var(--viz-2)" strokeWidth="2" />
  </g>)}</>;
}

export default function BradleyTerryArena({ locale = 'es' }: { locale?: Locale } = {}) {
const en = locale === 'en'; const tr = (text: string) => en ? (english[text] ?? text) : text;

  const [scores, setScores] = useState(start), [mode, setMode] = useState('completo');
  const [perPair, setPerPair] = useState(20), [regularization, setRegularization] = useState(5), [seed, setSeed] = useState(10);
  const mean = scores.reduce((a, b) => a + b, 0) / scores.length, truth = scores.map(x => x - mean);
  const result = useMemo(() => {
    const pairs = simulate(scores, perPair, seed, mode === 'separado');
    const graph = connectivity(pairs, 5), estimate = fit(pairs, 5, regularization / 1000);
    const intervals = estimate ? bootstrap(pairs, 5, regularization / 1000, seed + 10000, 80) : { intervals: null, accepted: 0 };
    return { pairs, graph, estimate, ...intervals };
  }, [scores, mode, perPair, regularization, seed]);
  const allValues = [...truth, ...(result.estimate ?? []), ...(result.intervals?.flat() ?? [])];
  const extent = Math.max(2, Math.ceil(Math.max(...allValues.map(Math.abs)) * 1.1));
  const mae = result.graph.connected && result.estimate ? result.estimate.reduce((sum, x, i) => sum + Math.abs(x - truth[i]), 0) / 5 : null;
  return <Widget locale={locale} layout="bottom" hint={tr("Aumenta comparaciones o separa los grupos; observa qué cambia cuando añades L2.")} onReset={() => { setScores(start); setMode('completo'); setPerPair(20); setRegularization(5); setSeed(10); }}
    controls={<>{scores.map((value, i) => <Slider key={names[i]} label={`${en ? "Latent utility " : "Utilidad latente "}${names[i]}`} value={value} min={-2} max={2} step={0.1} onChange={v => setScores(old => old.map((x, j) => j === i ? v : x))} />)}
      <Segmented label={tr("Comparaciones permitidas")} value={mode} onChange={setMode} options={[{ value: 'completo', label: tr("todos los pares") }, { value: 'separado', label: tr("dos grupos") }]} />
      <Slider label={tr("Comparaciones por pareja")} value={perPair} min={2} max={50} step={2} onChange={setPerPair} />
      <Slider label="L2 × 1000" value={regularization} min={0} max={50} step={1} onChange={setRegularization} />
      <Slider label={tr("Semilla")} value={seed} min={1} max={30} step={1} onChange={setSeed} /></>}
    readouts={<><div><span>{""}{tr("Comparaciones")}{""}</span><br/><strong>{result.pairs.length}</strong></div><div><span>{""}{tr("Grafo no dirigido")}{""}</span><br/><strong>{result.graph.connected ? tr("conectado") : (en ? 'disconnected' : 'separado')}</strong></div>
      <div><span>{""}{tr("Grafo de victorias")}{""}</span><br/><strong>{result.graph.strong ? tr("fuertemente conexo") : tr("no fuertemente conexo")}</strong></div><div><span>L2</span><br/><strong>{num(regularization / 1000, 3)}</strong></div></>}>
    <p style={{ color: 'var(--ink-2)', fontSize: 'var(--text-sm)' }}>{""}{tr("La probabilidad de que i gane a j es σ(rᵢ − rⱼ). En el eje vertical, 5 corresponde a A y 1 a E; se centran las utilidades para que sumen cero.")}{""}</p>
    {result.estimate ? <>
      <Plot x={[-extent, extent]} y={[0, 6]} height={300} equal={false} xStep={Math.max(1, Math.ceil(extent / 3))} yStep={1} xLabel={tr("utilidad centrada")} yLabel={tr("respuesta")} ariaLabel={tr("Utilidades reales y estimaciones con intervalos bootstrap")}><Marks truth={truth} estimate={result.estimate} intervals={result.intervals} /></Plot>
      <div style={{ marginTop: '.75rem' }}><Legend items={[{ label: tr("estimación y percentiles bootstrap"), color: 'var(--viz-1)' }, { label: tr("utilidad latente"), color: 'var(--viz-2)' }]} /></div>
      <p style={{ color: 'var(--ink-2)', fontSize: 'var(--text-sm)' }}>{mae === null ? tr("La diferencia entre grupos no está identificada por los datos.") : `${en ? "Mean absolute error of centered utilities: " : "Error medio absoluto de las utilidades centradas: "}${num(mae, 3)}.`} Bootstrap: {result.accepted} {" "}{tr("de 80 remuestras con ajuste finito.")}{""}</p>
    </> : <p style={{ color: 'var(--ink-2)' }}>{""}{tr("Sin L2 y sin conectividad fuerte del grafo de victorias no existe un MLE finito y único. Añade comparaciones o una penalización positiva.")}{""}</p>}
    <p style={{ color: 'var(--ink-2)', fontSize: 'var(--text-xs)' }}>{""}{tr("Se simulan hasta 50 resultados por pareja con el generador reproducible del kit. Reducir el control conserva un prefijo de cada pareja. La penalización es λ‖r‖²/2 y la pérdida de comparaciones se promedia. Los intervalos remuestrean comparaciones con reemplazo; si el grafo está separado, la penalización fija una convención entre grupos sin aportar información nueva.")}{""}</p>
  </Widget>;
}
