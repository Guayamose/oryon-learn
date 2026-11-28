import type { Locale } from '@/lib/i18n';
import { english } from './translations';
import { useMemo, useState } from 'react';
import { BarChart, Button, Curve, Legend, Plot, Readout, Segment, Slider, Widget, fmtCount, num, pct, r2, rng, usePlot, type Vec2 } from '@/widgets/kit';

const TRIALS = 2000;
const SHOW = 12;

/** Marcas dentro del marco para conservarlas visibles en pantallas estrechas. */
function TraceAxes({ horizon, ceiling, yMin }: { horizon: number; ceiling: number; yMin: number }) {
  const { sx, sy } = usePlot();
  return <g aria-hidden="true" fill="var(--ink-2)" fontSize="11">
    {[0, ceiling / 2, ceiling].map((value) => <text key={value} x={r2(sx(0) - 8)} y={r2(sy(value) + 4)} textAnchor="end">{value >= 1000 ? fmtCount(value) : num(value, 0)}</text>)}
    {[0, horizon / 2, horizon].map((time) => <text key={time} x={r2(sx(time))} y={r2(sy(yMin) - 5)} textAnchor="middle">{time}</text>)}
  </g>;
}

/** Razones de verosimilitud de monedas alternativas frente a una nula justa. */
export default function DoobMaximal({ locale = 'es' }: { locale?: Locale } = {}) {
const en = locale === 'en'; const tr = (text: string) => en ? (english[text] ?? text) : text;

  const [threshold, setThreshold] = useState(10);
  const [alternativePercent, setAlternativePercent] = useState(70);
  const [horizon, setHorizon] = useState(80);
  const [seed, setSeed] = useState(26051);
  const q = alternativePercent / 100;
  const results = useMemo(() => {
    const random = rng(seed);
    return Array.from({ length: TRIALS }, (_, i) => {
      let value = 1;
      let maximum = 1;
      const path: Vec2[] = i < SHOW ? [[0, 1]] : [];
      for (let t = 1; t <= horizon; t++) {
        value *= random.uniform() < 0.5 ? 2 * q : 2 * (1 - q);
        maximum = Math.max(maximum, value);
        if (i < SHOW) path.push([t, value]);
      }
      return { maximum, path };
    });
  }, [q, horizon, seed]);
  const count = results.filter((sample) => sample.maximum >= threshold).length;
  const frequency = count / TRIALS;
  const bound = 1 / threshold;
  const shown = results.slice(0, SHOW);
  const ceiling = threshold * 2;
  const yMin = -0.15 * ceiling;
  return <Widget locale={locale} layout="bottom" onReset={() => { setThreshold(10); setAlternativePercent(70); setHorizon(80); setSeed(26051); }} hint={tr("Cambia el umbral y el horizonte; compara los cruces observados con la cota válida bajo la nula justa.")} controls={<>
    <Slider label={tr("Umbral λ")} value={threshold} min={2} max={20} step={1} onChange={setThreshold} />
    <Slider label={tr("Probabilidad de cara bajo la alternativa")} value={alternativePercent} min={55} max={90} step={1} onChange={setAlternativePercent} format={(v) => `${v} %`} />
    <Slider label={tr("Horizonte finito de lanzamientos")} value={horizon} min={20} max={120} step={10} onChange={setHorizon} />
    <Button onClick={() => setSeed((s) => s + 1)}>{""}{tr("Nueva muestra bajo la nula")}{""}</Button>
  </>} readouts={<>
    <Readout label={tr("Cruces observados hasta el horizonte")} value={`${count} / ${TRIALS} (${pct(frequency, 2)})`} />
    <Readout label={tr("Cota teórica 1/λ")} value={pct(bound, 2)} emphasis />
    <Readout label={tr("Error estándar Monte Carlo estimado")} value={pct(Math.sqrt(frequency * (1 - frequency) / TRIALS), 2)} />
  </>}>
    <p style={{ color: 'var(--ink-2)', fontSize: 'var(--text-sm)', margin: '0.4rem' }}>
      {"\n      "}{tr("Bajo la nula cada cara tiene probabilidad 1/2. La razón L empieza en 1 y se multiplica por")}{" "}{num(2 * q, 2)} {" "}{tr("con cara o por")}{" "}{num(2 * (1 - q), 2)} {" "}{tr("con cruz. Las curvas muestran las primeras")}{" "}{SHOW} {" "}{tr("de las")}{" "}{TRIALS} {" "}{tr("trayectorias simuladas. Para distinguir los cruces, la gráfica recorta visualmente los valores por encima de 2λ; el recuento usa los valores completos.")}{"\n    "}</p>
    <p style={{ color: 'var(--ink-2)', fontSize: 'var(--text-sm)', margin: '0.4rem' }}>{""}{tr("Razón L según el número de lanzamientos:")}{""}</p>
    <Plot x={[-0.12 * horizon, 1.04 * horizon]} y={[yMin, ceiling * 1.08]} axes={false} grid="major" margin={{ left: 12, right: 15, top: 12, bottom: 12 }} equal={false} height={240} ariaLabel={tr("Razones de verosimilitud simuladas bajo la nula, recortadas visualmente a dos veces el umbral")}>
      <TraceAxes horizon={horizon} ceiling={ceiling} yMin={yMin} />
      {shown.map((sample, i) => <Curve key={i} points={sample.path.map(([time, value]): Vec2 => [time, Math.min(value, ceiling)])} color="var(--viz-1)" width={1.2} opacity={0.6} />)}
      <Segment from={[0, threshold]} to={[horizon, threshold]} color="var(--viz-2)" width={2} dashed />
    </Plot>
    <Legend items={[{ label: tr("Trayectorias bajo la nula"), color: 'var(--viz-1)' }, { label: tr("Umbral λ"), color: 'var(--viz-2)', kind: 'dash' }]} />
    <p style={{ color: 'var(--ink-2)', fontSize: 'var(--text-sm)', margin: '0.4rem' }}>{""}{tr("Frecuencia observada y cota teórica:")}{""}</p>
    <BarChart data={[{ label: tr("Frecuencia observada"), value: frequency }, { label: tr("Cota 1/λ"), value: bound }]} y={{ domain: [0, Math.max(0.1, 1.25 * bound, 1.25 * frequency)] }} height={205} color="var(--viz-1)" format={(v) => pct(v, 1)} />
    <p style={{ color: 'var(--ink-2)', fontSize: 'var(--text-sm)', margin: '0.4rem' }}>
      {"\n      "}{tr("La frecuencia cuenta si el máximo alcanza λ en los primeros")}{" "}{horizon} {" "}{tr("lanzamientos. La desigualdad de Ville-Doob acota su probabilidad por 1/λ porque L es una martingala no negativa con L₀ = 1. La cota también vale para un horizonte ilimitado; no es la frecuencia observada ni tiene por qué ser ajustada.")}{"\n    "}</p>
  </Widget>;
}
