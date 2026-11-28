import type { Locale } from '@/lib/i18n';
import { english } from './translations';
import { useState } from 'react';
import { Curve, Legend, Plot, PointMark, Readout, Slider, Widget, num, usePlot, type Vec2 } from '@/widgets/kit';
import data from './iwae-data.json';

const xcoord = (k: number) => Math.log10(k);
const evidence = -0.5 * Math.log(4 * Math.PI) - 1;
const points = data.points;
const bounds = points.map((p) => [xcoord(p.k), p.mean] as Vec2);
const snrs = points.map((p) => [xcoord(p.k), p.snr] as Vec2);
const upper = points.map((p) => [xcoord(p.k), p.mean + p.sd] as Vec2);
const lower = points.map((p) => [xcoord(p.k), p.mean - p.sd] as Vec2);

function Spread() {
  const { sx, sy } = usePlot();
  const path = [...upper, ...lower.slice().reverse()].map(([x, y]) => `${sx(x)},${sy(y)}`).join(' ');
  return <polygon points={path} fill="var(--viz-2)" fillOpacity={0.14} />;
}

export default function IwaeTightening({ locale = 'es' }: { locale?: Locale } = {}) {
const en = locale === 'en'; const tr = (text: string) => en ? (english[text] ?? text) : text;

  const [index, setIndex] = useState(0);
  const selected = points[index];
  const pos = xcoord(selected.k);
  return <Widget locale={locale}
    layout="bottom"
    hint={tr("Aumenta K y compara el promedio del estimador con la evidencia exacta. Observa también la señal del gradiente.")}
    onReset={() => setIndex(0)}
    controls={<Slider label={tr("Muestras de importancia K")} value={index} min={0} max={points.length - 1} step={1} onChange={setIndex} format={(i) => String(points[i].k)} />}
    readouts={<>
      <Readout label={tr("log p(x) exacta")} value={num(evidence, 3)} />
      <Readout label={tr("Promedio estimado de L_K")} value={num(selected.mean, 3)} />
      <Readout label={tr("Desviación del estimador")} value={num(selected.sd, 3)} />
      <Readout label={tr("SNR del gradiente")} value={num(selected.snr, 3)} emphasis />
    </>}
  >
    <Legend items={[
      { label: tr("Evidencia exacta"), color: 'var(--viz-1)', kind: 'line' },
      { label: tr("Promedio de la cota"), color: 'var(--viz-2)', kind: 'line' },
      { label: tr("Una desviación por réplica"), color: 'var(--viz-2)', kind: 'area' },
    ]} />
    <p style={{ color: 'var(--ink-2)', fontSize: 'var(--text-xs)', margin: '0.3rem 0' }}>{""}{tr("Cota en nats; eje horizontal: log₁₀ K")}{""}</p>
    <Plot x={[-0.05, 3.05]} y={[-5.8, -1]} equal={false} height={240} margin={{ left: 48, bottom: 20, right: 18, top: 22 }} xStep={1} yStep={1} ariaLabel={tr("Cota IWAE y una desviación estándar frente a la evidencia exacta")}>
      <Spread />
      <Curve points={[[0, evidence], [3, evidence]]} color="var(--viz-1)" width={2} dashed />
      <Curve points={bounds} color="var(--viz-2)" width={2.5} />
      <PointMark at={[pos, selected.mean]} color="var(--viz-2)" r={5} />
    </Plot>
    <Legend items={[{ label: tr("SNR del gradiente de la media de q"), color: 'var(--viz-3)', kind: 'line' }]} />
    <p style={{ color: 'var(--ink-2)', fontSize: 'var(--text-xs)', margin: '0.3rem 0' }}>{""}{tr("SNR; eje horizontal: log₁₀ K")}{""}</p>
    <Plot x={[-0.05, 3.05]} y={[0, 1.08]} equal={false} height={180} margin={{ left: 48, bottom: 24, right: 18, top: 12 }} xStep={1} yStep={0.5} ariaLabel={tr("Relación señal-ruido estimada del gradiente del codificador")}>
      <Curve points={snrs} color="var(--viz-3)" width={2.5} />
      <PointMark at={[pos, selected.snr]} color="var(--viz-3)" r={5} />
    </Plot>
    <p style={{ color: 'var(--ink-2)', fontSize: 'var(--text-xs)', margin: '0.6rem 0 0' }}>
      {"\n      "}{tr("Modelo comprobable: z ~ N(0, 1), x | z ~ N(z, 1), x = 2 y q(z | x) = N(μ, 1) con μ = 0. La posterior exacta es N(1, 1/2). Cada punto resume 60 000 réplicas independientes por K, con semilla fija. La banda muestra la desviación estándar de una estimación individual, no un intervalo de confianza del promedio; una réplica puede superar la evidencia.")}{"\n    "}</p>
    <p style={{ color: 'var(--ink-2)', fontSize: 'var(--text-xs)', margin: '0.4rem 0 0' }}>
      {"\n      "}{tr("La SNR es el valor absoluto de la media del gradiente reparametrizado respecto a μ dividido por su desviación estándar. Ambos son estimaciones: para K grandes, la media pequeña introduce ruido relativo. La monotonía de la cota es en esperanza, no en cada realización, y la caída de SNR no es una ley universal para cualquier modelo o parámetro.")}{"\n    "}</p>
  </Widget>;
}
