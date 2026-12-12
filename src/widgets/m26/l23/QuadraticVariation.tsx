import type { Locale } from '@/lib/i18n';
import { english } from './translations';
import { useMemo, useState } from 'react';
import { Curve, Legend, Plot, PointMark, Readout, Segmented, Segment, Slider, Widget, num, r2, rng, usePlot, type Vec2 } from '@/widgets/kit';

const MAX_K = 11;
const N = 2 ** MAX_K;
type Mode = 'browniano' | 'suave';
type Variation = { k: number; total: number; quadratic: number };

function path(seed: number): number[] {
  const random = rng(262300 + seed);
  const values = [0];
  for (let i = 0; i < N; i++) values.push(values[i] + random.normal() / Math.sqrt(N));
  return values;
}

function summarize(values: number[]): Variation[] {
  return Array.from({ length: MAX_K }, (_, i) => {
    const k = i + 1, stride = N / 2 ** k;
    let total = 0, quadratic = 0;
    for (let j = stride; j <= N; j += stride) {
      const d = values[j] - values[j - stride];
      total += Math.abs(d);
      quadratic += d * d;
    }
    return { k, total, quadratic };
  });
}

function Labels({ max, top }: { max: number; top: number }) {
  const { sx, sy } = usePlot();
  return <g fill="var(--ink-2)" fontSize="10" aria-hidden="true">
    {[2, 4, 6, 8, 10].map(k => <text key={k} x={r2(sx(k))} y={r2(sy(-0.12 * max))} textAnchor="middle">{k}</text>)}
    <text x={r2(sx(1))} y={r2(sy(top) + 11)}>{num(top, 1)}</text>
    <text x={r2(sx(1))} y={r2(sy(0) - 3)}>0</text>
  </g>;
}

function PathLabels({ low, high }: { low: number; high: number }) {
  const { sx, sy } = usePlot();
  return <g fill="var(--ink-2)" fontSize="10" aria-hidden="true">
    {[0, 0.25, 0.5, 0.75, 1].map(t => <text key={t} x={r2(sx(t))} y={r2(sy(low - 0.12 * (high - low)))} textAnchor={t === 0 ? 'start' : t === 1 ? 'end' : 'middle'}>{num(t, 2)}</text>)}
    <text x={r2(sx(0))} y={r2(sy(high) + 10)}>{num(high, 1)}</text>
    <text x={r2(sx(0))} y={r2(sy(low) - 4)}>{num(low, 1)}</text>
  </g>;
}

/** Compara variaciones en mallas anidadas de una misma trayectoria y una curva suave. */
export default function QuadraticVariation({ locale = 'es' }: { locale?: Locale } = {}) {
  const en = locale === 'en'; const tr = (text: string) => en ? (english[text] ?? text) : text;
  const [k, setK] = useState(6);
  const [seed, setSeed] = useState(1);
  const [mode, setMode] = useState<Mode>('browniano');
  const brownian = useMemo(() => path(seed), [seed]);
  const smooth = useMemo(() => Array.from({ length: N + 1 }, (_, i) => Math.sin(2 * Math.PI * i / N)), []);
  const bStats = useMemo(() => summarize(brownian), [brownian]);
  const sStats = useMemo(() => summarize(smooth), [smooth]);
  const selected = mode === 'browniano' ? brownian : smooth;
  const selectedStats = mode === 'browniano' ? bStats[k - 1] : sStats[k - 1];
  const stride = N / 2 ** k;
  const points: Vec2[] = Array.from({ length: 2 ** k + 1 }, (_, i) => [i / 2 ** k, selected[i * stride]]);
  const yMin = Math.min(-1.2, ...selected), yMax = Math.max(1.2, ...selected);
  const totalTop = Math.max(5, ...bStats.map(s => s.total), ...sStats.map(s => s.total)) * 1.12;
  const quadTop = Math.max(1.4, ...bStats.map(s => s.quadratic), ...sStats.map(s => s.quadratic)) * 1.12;
  const totalPoints = (rows: Variation[]): Vec2[] => rows.map(v => [v.k, v.total]);
  const quadraticPoints = (rows: Variation[]): Vec2[] => rows.map(v => [v.k, v.quadratic]);
  return <Widget locale={locale} layout="bottom"
    hint={tr("Refina la misma trayectoria y compara las dos sumas. Cambia a la curva suave para observar otro límite.")}
    onReset={() => { setK(6); setSeed(1); setMode('browniano'); }}
    controls={<>
      <Segmented label={tr("Trayectoria mostrada")} value={mode} onChange={setMode} options={[{ value: 'browniano', label: tr("Browniano") }, { value: 'suave', label: tr("Curva suave") }]} />
      <Slider label={tr("Nivel de malla k, con n=2ᵏ")} value={k} min={1} max={MAX_K} step={1} onChange={setK} />
      <Slider label={tr("Semilla")} value={seed} min={1} max={5} step={1} onChange={setSeed} />
    </>}
    readouts={<>
      <Readout label={tr("Número de incrementos")} value={String(2 ** k)} />
      <Readout label={tr("Variación total en la malla")} value={num(selectedStats.total, 3)} emphasis />
      <Readout label={tr("Suma cuadrática en la malla")} value={num(selectedStats.quadratic, 3)} emphasis />
      <Readout label={tr("Esperanza cuadrática browniana")} value="1" />
    </>}>
    <p style={{ color: 'var(--ink-2)', fontSize: 'var(--text-sm)' }}>{""}{tr("Una muestra browniana en [0,1] se genera con")}{" "}{N} {""}{tr("incrementos independientes N(0,1/")}{""}{N}{""}{tr("); las mallas más gruesas reutilizan exactamente sus nodos. La curva suave es sin(2πt). Los segmentos rectos entre nodos son interpolación visual, no el comportamiento continuo completo.")}{""}</p>
    <Legend items={[{ label: mode === 'browniano' ? tr("Muestra browniana") : tr("Curva suave"), color: 'var(--viz-1)', kind: 'line' }]} />
    <Plot x={[-0.03, 1.03]} y={[yMin - 0.2 * (yMax - yMin), yMax + 0.1 * (yMax - yMin)]} height={190} equal={false} axes={false} grid={false} ticks={false} ariaLabel={tr("Trayectoria en la malla elegida")}>
      <PathLabels low={yMin} high={yMax} />
      <Curve points={points} color="var(--viz-1)" width={1.8} />
    </Plot>
    <p style={{ color: 'var(--ink-2)', fontSize: 'var(--text-sm)' }}>{""}{tr("La suma de valores absolutos aumenta al refinar una partición anidada. La suma de cuadrados no tiene por qué ser monótona: en una trayectoria browniana se acerca a 1 en mallas diádicas, mientras que para la función suave tiende a 0.")}{""}</p>
    <Legend items={[{ label: tr("Browniano"), color: 'var(--viz-1)', kind: 'line' }, { label: tr("Suave"), color: 'var(--viz-2)', kind: 'dash' }, { label: tr("Nivel seleccionado"), color: 'var(--viz-3)', kind: 'dash' }]} />
    <p style={{ color: 'var(--ink-2)', fontSize: 'var(--text-sm)', marginBottom: 4 }}>{""}{tr("Suma de incrementos absolutos frente al nivel k")}{""}</p>
    <Plot x={[0.5, MAX_K + 0.5]} y={[-0.2 * totalTop, totalTop]} height={170} equal={false} axes={false} grid={false} ticks={false} ariaLabel={tr("Variación total de las dos trayectorias por nivel")}>
      <Labels max={totalTop} top={totalTop} />
      <Segment from={[k, 0]} to={[k, totalTop * 0.9]} color="var(--viz-3)" dashed />
      <Curve points={totalPoints(bStats)} color="var(--viz-1)" width={2} />
      <Curve points={totalPoints(sStats)} color="var(--viz-2)" width={2} dashed />
      <PointMark at={[k, selectedStats.total]} color="var(--viz-3)" r={4} />
    </Plot>
    <p style={{ color: 'var(--ink-2)', fontSize: 'var(--text-sm)', marginBottom: 4 }}>{""}{tr("Suma de incrementos al cuadrado frente al nivel k")}{""}</p>
    <Plot x={[0.5, MAX_K + 0.5]} y={[-0.2 * quadTop, quadTop]} height={170} equal={false} axes={false} grid={false} ticks={false} ariaLabel={tr("Variación cuadrática de las dos trayectorias por nivel")}>
      <Labels max={quadTop} top={quadTop} />
      <Segment from={[1, 1]} to={[MAX_K, 1]} color="var(--ink-2)" dashed />
      <Segment from={[k, 0]} to={[k, quadTop * 0.9]} color="var(--viz-3)" dashed />
      <Curve points={quadraticPoints(bStats)} color="var(--viz-1)" width={2} />
      <Curve points={quadraticPoints(sStats)} color="var(--viz-2)" width={2} dashed />
      <PointMark at={[k, selectedStats.quadratic]} color="var(--viz-3)" r={4} />
    </Plot>
    <p style={{ color: 'var(--ink-2)', fontSize: 'var(--text-sm)' }}>{""}{tr("La línea discontinua horizontal marca la esperanza browniana 1. Para n incrementos iguales, la varianza de la suma cuadrática es 2/n. Una sola trayectoria puede fluctuar alrededor de su límite; la visualización llega a un nivel finito.")}{""}</p>
  </Widget>;
}
