import type { Locale } from '@/lib/i18n';
import { english } from './translations';
import { useMemo, useState } from 'react';
import { Widget, Slider, Segmented, Readout, Legend, Plot, PointMark, Segment, usePlot, rng, num, pct, r2 } from '@/widgets/kit';

const EPISODES = 600;
type Regime = 'one' | 'two';
type Sample = { exits: number[]; censored: number; completeSum: number };

/** Cada episodio comienza en el régimen y dispone de H oportunidades de salida. */
function simulate(p: number, horizon: number, seed: number): Sample {
  const random = rng(seed);
  const exits = Array(horizon).fill(0) as number[];
  let censored = 0, completeSum = 0;
  for (let i = 0; i < EPISODES; i++) {
    let ended = false;
    for (let k = 1; k <= horizon; k++) {
      if (random.uniform() >= p) {
        exits[k - 1]++;
        completeSum += k;
        ended = true;
        break;
      }
    }
    if (!ended) censored++;
  }
  return { exits, censored, completeSum };
}

/** Convención por filas: Pᵢⱼ = P(Sₜ₊₁=j | Sₜ=i). */
function stationary(p11: number, p22: number): [number, number] | null {
  const denominator = 2 - p11 - p22;
  if (denominator === 0) return null;
  return [(1 - p22) / denominator, (1 - p11) / denominator];
}

function HistogramBars({ observed, expected, horizon }: { observed: number[]; expected: number[]; horizon: number }) {
  const { sx, sy } = usePlot();
  return <g aria-hidden="true">
    {observed.map((v, i) => {
      const x0 = sx(i + 1 - 0.33), x1 = sx(i + 1 + 0.33);
      return <rect key={i} x={r2(x0)} y={r2(sy(v))} width={r2(x1 - x0)} height={r2(sy(0) - sy(v))} fill={i === horizon ? 'var(--viz-5)' : 'var(--viz-1)'} fillOpacity={0.8} />;
    })}
    {expected.map((v, i) => <PointMark key={`t${i}`} at={[i + 1, v]} color="var(--viz-2)" r={3} />)}
  </g>;
}

function HistogramLabels({ horizon, maxValue }: { horizon: number; maxValue: number }) {
  const { sx, sy } = usePlot();
  const candidates = [1, 5, 10, 15, 20, 25, 30, 35, 40].filter((v) => v <= horizon);
  const labels = candidates.filter((v, i) => i === 0 || horizon <= 20 || v % 10 === 0);
  return <g fill="var(--ink-2)" fontSize="10" aria-hidden="true">
    {labels.map((v) => <text key={v} x={sx(v)} y={sy(-0.08 * maxValue)} textAnchor="middle">{v}</text>)}
    <text x={sx(horizon + 1)} y={sy(-0.15 * maxValue)} textAnchor="end">cens.</text>
    {[0, 0.5, 1].map((v) => <text key={v} x={sx(0)} y={r2(sy(v * maxValue) + 3)} textAnchor="end">{num(v * maxValue, 2)}</text>)}
  </g>;
}

export default function PersistenceDuration({ locale = 'es' }: { locale?: Locale } = {}) {
  const en = locale === 'en'; const tr = (text: string) => en ? (english[text] ?? text) : text;
  const [p11, setP11] = useState(0.9);
  const [p22, setP22] = useState(0.75);
  const [horizon, setHorizon] = useState(20);
  const [seed, setSeed] = useState(1);
  const [regime, setRegime] = useState<Regime>('one');
  const one = useMemo(() => simulate(p11, horizon, 262000 + seed * 10 + 1), [p11, horizon, seed]);
  const two = useMemo(() => simulate(p22, horizon, 262000 + seed * 10 + 2), [p22, horizon, seed]);
  const pi = stationary(p11, p22);
  const p = regime === 'one' ? p11 : p22;
  const sample = regime === 'one' ? one : two;
  const completed = EPISODES - sample.censored;
  const observed = [...sample.exits.map((count) => count / EPISODES), sample.censored / EPISODES];
  const expected = [...Array.from({ length: horizon }, (_, i) => (1 - p) * p ** i), p ** horizon];
  const maxValue = Math.max(0.05, ...observed, ...expected);
  const expectedDuration = (value: number) => value === 1 ? '∞' : num(1 / (1 - value), 2);
  const stationaryText = pi ? `${num(100 * pi[0], 1)} / ${num(100 * pi[1], 1)} %` : tr("No única");

  return <Widget locale={locale}
    hint={tr("Ajusta ambas persistencias. Compara las barras con la ley geométrica y observa qué ocurre cuando un régimen es absorbente.")}
    onReset={() => { setP11(0.9); setP22(0.75); setHorizon(20); setSeed(1); setRegime('one'); }}
    controls={<>
      <Slider label={tr("Permanecer en régimen 1: p₁₁")} value={p11} min={0} max={1} step={0.01} onChange={setP11} format={(v) => num(v, 2)} />
      <Slider label={tr("Permanecer en régimen 2: p₂₂")} value={p22} min={0} max={1} step={0.01} onChange={setP22} format={(v) => num(v, 2)} />
      <Segmented label={tr("Histograma")} value={regime} onChange={setRegime} options={[{ value: 'one', label: tr("Régimen 1") }, { value: 'two', label: tr("Régimen 2") }]} />
      <Slider label={tr("Oportunidades de salida H")} value={horizon} min={5} max={40} step={1} onChange={setHorizon} />
      <Slider label={tr("Semilla reproducible")} value={seed} min={1} max={5} step={1} onChange={setSeed} />
    </>}
    readouts={<>
      <Readout label={tr("Duración esperada, régimen 1")} value={expectedDuration(p11)} />
      <Readout label={tr("Duración esperada, régimen 2")} value={expectedDuration(p22)} />
      <Readout label={tr("Estacionaria: régimen 1 / 2")} value={stationaryText} emphasis />
      <Readout label={tr("Episodios completos")} value={`${completed} / ${EPISODES}`} />
      <Readout label={tr("Censurados a la derecha")} value={`${sample.censored} / ${EPISODES}`} />
      <Readout label={tr("Media solo de completos")} value={completed ? num(sample.completeSum / completed, 2) : tr("Sin completos")} />
      <Readout label={tr("Censura teórica")} value={pct(p ** horizon, 1)} />
    </>}
  >
    <div style={{ minWidth: 0, padding: '0.25rem' }}>
      <p style={{ margin: '0 0 0.4rem', color: 'var(--ink-2)', fontSize: 'var(--text-sm)' }}>
        {""}{tr("Proporción de")}{" "}{EPISODES} {""}{tr("episodios iniciados en el régimen elegido, por duración completa; la última barra agrupa los censurados.")}{"\n      "}</p>
      <Legend items={[
        { label: tr("Salida observada"), color: 'var(--viz-1)', kind: 'area' },
        { label: tr("Censurado"), color: 'var(--viz-5)', kind: 'area' },
        { label: tr("Probabilidad teórica"), color: 'var(--viz-2)', kind: 'dot' },
      ]} />
      <Plot x={[-Math.max(1.8, horizon * 0.16), horizon + 2.6]} y={[-0.2 * maxValue, 1.1 * maxValue]} height={235} equal={false} grid={false} axes={false} ticks={false} ariaLabel={tr("Histograma de duraciones completas y episodios censurados")}>
        <Segment from={[0.5, 0]} to={[horizon + 1.5, 0]} color="var(--viz-axis)" width={1} />
        <HistogramBars observed={observed} expected={expected} horizon={horizon} />
        <HistogramLabels horizon={horizon} maxValue={maxValue} />
      </Plot>
      <p style={{ margin: '0.5rem 0 0', color: 'var(--ink-2)', fontSize: 'var(--text-sm)' }}>
        {""}{tr("Cada episodio empieza en el régimen elegido y se observa durante H oportunidades de salida. Si la primera salida ocurre tras k pasos, su duración completa es k. Si no sale en H oportunidades, solo se sabe que D > H: se registra en «cens.», no como una duración exacta igual a H. Las proporciones usan los")}{" "}{EPISODES} {""}{tr("episodios como denominador.")}{"\n      "}</p>
      <p style={{ margin: '0.45rem 0 0', color: 'var(--ink-2)', fontSize: 'var(--text-sm)' }}>
        {""}{tr("Con persistencia constante p, P(D=k)=(1−p)p^(k−1) y P(D>H)=pᴴ. Para p < 1 la duración esperada es 1/(1−p); con p = 1 no hay salida y la duración es infinita. La media de los episodios completos excluye los censurados y no estima sin corrección la media de todos los episodios.")}{"\n      "}</p>
      <p style={{ margin: '0.45rem 0 0', color: 'var(--ink-2)', fontSize: 'var(--text-sm)' }}>
        {""}{tr("Para la cadena con filas [p₁₁, 1−p₁₁] y [1−p₂₂, p₂₂], la distribución estacionaria es proporcional a (1−p₂₂, 1−p₁₁). Si ambos regímenes son absorbentes no es única. Con p₁₁=p₂₂=0 la cadena alterna: tiene distribución estacionaria única, pero desde un estado fijo sus probabilidades no convergen. Los episodios de la figura se inician deliberadamente en el régimen elegido, aunque su peso estacionario sea cero.")}{"\n      "}</p>
      <p style={{ margin: '0.45rem 0 0', color: 'var(--ink-2)', fontSize: 'var(--text-sm)' }}>
        {""}{tr("Las barras proceden de simulaciones del propio modelo, no de datos observados. Una persistencia constante implica falta de memoria; si las duraciones reales no siguen esta forma, un modelo semimarkoviano o una probabilidad de salida dependiente de la edad puede ser más apropiado.")}{"\n      "}</p>
    </div>
  </Widget>;
}
