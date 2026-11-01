import { useMemo, useState } from 'react';
import { Draggable, Legend, Plot, Readout, Segmented, Slider, Widget, num, pct, usePlot, type Vec2 } from '@/widgets/kit';
import { CENTERS, COUNT, SIGMA, metrics, points, sample } from './precisionMath';

const REAL = points(sample(191112), CENTERS, SIGMA);
const BASE = sample(191113);
type Mode = 'three' | 'one';
function Clouds({ real, fake, rr, fr }: { real: Vec2[]; fake: Vec2[]; rr: number[]; fr: number[] }) {
  const { sx, sy, unit } = usePlot();
  return <g>
    {real.map((p, i) => <circle key={`r${i}`} cx={sx(p[0])} cy={sy(p[1])} r={Math.round(rr[i] * unit * 100) / 100} fill="var(--viz-1)" fillOpacity={0.035} stroke="var(--viz-1)" strokeOpacity={0.2} />)}
    {fake.map((p, i) => <circle key={`f${i}`} cx={sx(p[0])} cy={sy(p[1])} r={Math.round(fr[i] * unit * 100) / 100} fill="var(--viz-2)" fillOpacity={0.035} stroke="var(--viz-2)" strokeOpacity={0.2} />)}
    {real.map((p, i) => <circle key={`rp${i}`} cx={sx(p[0])} cy={sy(p[1])} r={2.1} fill="var(--viz-1)" />)}
    {fake.map((p, i) => <circle key={`fp${i}`} cx={sx(p[0])} cy={sy(p[1])} r={2.1} fill="var(--viz-2)" />)}
  </g>;
}

export default function PrecisionRecall2D() {
  const [centers, setCenters] = useState<Vec2[]>(CENTERS.map((p) => [...p]));
  const [sigma, setSigma] = useState(SIGMA);
  const [k, setK] = useState(3);
  const [mode, setMode] = useState<Mode>('three');
  const fake = useMemo(() => points(BASE, centers, sigma, mode === 'one'), [centers, sigma, mode]);
  const result = useMemo(() => metrics(REAL, fake, k), [fake, k]);
  return <Widget layout="bottom" hint="Arrastra los centros de la distribución generada y compara precisión, recall y FID. Prueba el colapso a un solo modo." onReset={() => { setCenters(CENTERS.map((p) => [...p])); setSigma(SIGMA); setK(3); setMode('three'); }}
    controls={<>
      <Segmented label="Modos generados" value={mode} onChange={(v: Mode) => setMode(v)} options={[{ value: 'three', label: 'Tres modos' }, { value: 'one', label: 'Solo centro' }]} />
      <Slider label="Dispersión generada σ" value={sigma} min={0.1} max={0.8} step={0.02} onChange={setSigma} format={(v) => num(v, 2)} />
      <Slider label="Número de vecinos k" value={k} min={1} max={8} step={1} onChange={setK} />
    </>}
    readouts={<><Readout label="Precisión" value={pct(result.precision, 1)} emphasis /><Readout label="Recall" value={pct(result.recall, 1)} emphasis /><Readout label="FID de características 2D" value={num(result.fid, 3)} /></>}>
    <Legend items={[{ label: 'Referencia y sus bolas', color: 'var(--viz-1)', kind: 'dot' }, { label: 'Generadas y sus bolas', color: 'var(--viz-2)', kind: 'dot' }]} />
    <div style={{ maxWidth: 620, margin: '0 auto' }}><Plot x={[-4, 4]} y={[-2.6, 2.6]} grid="major" xStep={1} yStep={1} ariaLabel="Nubes de puntos y bolas de k vecinos en el plano">
      <Clouds real={REAL} fake={fake} rr={result.realRadii} fr={result.fakeRadii} />
      {centers.map((p, i) => mode === 'one' && i !== 1 ? null : <Draggable key={i} value={p} name={`Centro generado ${i + 1}`} color="var(--viz-2)" r={7} constrain={(q) => [Math.max(-3, Math.min(3, q[0])), Math.max(-2, Math.min(2, q[1]))]} onChange={(q) => setCenters((old) => old.map((v, j) => i === j ? q : v))} />)}
    </Plot></div>
    <p style={{ color: 'var(--ink-2)', fontSize: 'var(--text-xs)', margin: '0.4rem 0 0' }}>La referencia es una mezcla uniforme de tres normales 2D de centros (−2, 0), (0, 0), (2, 0) y σ = 0,28. La generada usa los centros que arrastras y la dispersión elegida; en modo de colapso usa solo el centro intermedio. Hay {COUNT} muestras independientes por conjunto, semillas 191112 y 191113. Las mismas muestras base se transforman al mover controles.</p>
    <p style={{ color: 'var(--ink-2)', fontSize: 'var(--text-xs)', margin: '0.4rem 0 0' }}>Cada punto tiene una bola cuyo radio alcanza su k-ésimo vecino del mismo conjunto, excluido él mismo. La precisión es la fracción generada dentro de alguna bola real; el recall es la fracción real dentro de alguna bola generada. Este recall no es la métrica distinta denominada coverage por densidad y cobertura. Los valores dependen de k, la muestra y sus extremos.</p>
    <p style={{ color: 'var(--ink-2)', fontSize: 'var(--text-xs)', margin: '0.4rem 0 0' }}>El FID mostrado aplica la fórmula de Fréchet a las medias y covarianzas muestrales de las coordenadas 2D. Condensa las diferencias en un escalar y puede ocultar cambios en la forma o en los modos; no es un FID de Inception ni garantiza detectar todos los colapsos.</p>
  </Widget>;
}
