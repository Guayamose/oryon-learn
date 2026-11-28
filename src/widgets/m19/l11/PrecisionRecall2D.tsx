import type { Locale } from '@/lib/i18n';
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

export default function PrecisionRecall2D({ locale = 'es' }: { locale?: Locale }) {
  const en = locale === 'en';
  const [centers, setCenters] = useState<Vec2[]>(CENTERS.map((p) => [...p]));
  const [sigma, setSigma] = useState(SIGMA);
  const [k, setK] = useState(3);
  const [mode, setMode] = useState<Mode>('three');
  const fake = useMemo(() => points(BASE, centers, sigma, mode === 'one'), [centers, sigma, mode]);
  const result = useMemo(() => metrics(REAL, fake, k), [fake, k]);
  return <Widget locale={locale} layout="bottom" hint={en ? "Drag the centers of the generated distribution and compare precision, recall and FID. Try collapsing to one mode." : "Arrastra los centros de la distribución generada y compara precisión, recall y FID. Prueba el colapso a un solo modo."} onReset={() => { setCenters(CENTERS.map((p) => [...p])); setSigma(SIGMA); setK(3); setMode('three'); }}
    controls={<>
      <Segmented label={en ? "Generated modes" : "Modos generados"} value={mode} onChange={(v: Mode) => setMode(v)} options={[{ value: 'three', label: (en ? "Three modes" : 'Tres modos') }, { value: 'one', label: (en ? "Center only" : 'Solo centro') }]} />
      <Slider label={en ? "Generated spread σ" : "Dispersión generada σ"} value={sigma} min={0.1} max={0.8} step={0.02} onChange={setSigma} format={(v) => num(v, 2)} />
      <Slider label={en ? "Number of neighbors k" : "Número de vecinos k"} value={k} min={1} max={8} step={1} onChange={setK} />
    </>}
    readouts={<><Readout label={en ? "Precision" : "Precisión"} value={pct(result.precision, 1)} emphasis /><Readout label="Recall" value={pct(result.recall, 1)} emphasis /><Readout label={en ? "FID on 2D features" : "FID de características 2D"} value={num(result.fid, 3)} /></>}>
    <Legend items={[{ label: (en ? "Reference points and balls" : 'Referencia y sus bolas'), color: 'var(--viz-1)', kind: 'dot' }, { label: (en ? "Generated points and balls" : 'Generadas y sus bolas'), color: 'var(--viz-2)', kind: 'dot' }]} />
    <div style={{ maxWidth: 620, margin: '0 auto' }}><Plot x={[-4, 4]} y={[-2.6, 2.6]} grid="major" xStep={1} yStep={1} ariaLabel={en ? "Point clouds and k-nearest-neighbor balls in two dimensions" : "Nubes de puntos y bolas de k vecinos en el plano"}>
      <Clouds real={REAL} fake={fake} rr={result.realRadii} fr={result.fakeRadii} />
      {centers.map((p, i) => mode === 'one' && i !== 1 ? null : <Draggable key={i} value={p} name={`${en ? 'Generated center' : 'Centro generado'} ${i + 1}`} color="var(--viz-2)" r={7} constrain={(q) => [Math.max(-3, Math.min(3, q[0])), Math.max(-2, Math.min(2, q[1]))]} onChange={(q) => setCenters((old) => old.map((v, j) => i === j ? q : v))} />)}
    </Plot></div>
    <p style={{ color: 'var(--ink-2)', fontSize: 'var(--text-xs)', margin: '0.4rem 0 0' }}>{en ? <>The reference is a uniform mixture of three 2D Gaussian distributions centered at (−2, 0), (0, 0) and (2, 0) with σ = 0.28. The generated distribution uses the draggable centers and selected spread. In collapsed mode it uses only the middle center. Each set has {COUNT} independent samples, with seeds 191112 and 191113. The controls transform the same base samples.</> : <>La referencia es una mezcla uniforme de tres normales 2D de centros (−2, 0), (0, 0), (2, 0) y σ = 0,28. La generada usa los centros que arrastras y la dispersión elegida; en modo de colapso usa solo el centro intermedio. Hay {COUNT} muestras independientes por conjunto, semillas 191112 y 191113. Las mismas muestras base se transforman al mover controles.</>}</p>
    <p style={{ color: 'var(--ink-2)', fontSize: 'var(--text-xs)', margin: '0.4rem 0 0' }}>{en ? "Each point has a ball that extends to its kth nearest neighbor within the same set, excluding the point itself. Precision is the fraction of generated points inside any reference ball. Recall is the fraction of reference points inside any generated ball. The density-and-coverage formulation defines a separate coverage metric. Values depend on k, the sample and its extreme points." : "Cada punto tiene una bola cuyo radio alcanza su k-ésimo vecino del mismo conjunto, excluido él mismo. La precisión es la fracción generada dentro de alguna bola real; el recall es la fracción real dentro de alguna bola generada. Este recall no es la métrica distinta denominada coverage por densidad y cobertura. Los valores dependen de k, la muestra y sus extremos."}</p>
    <p style={{ color: 'var(--ink-2)', fontSize: 'var(--text-xs)', margin: '0.4rem 0 0' }}>{en ? "The displayed FID applies the Fréchet formula to the sample means and covariances of the 2D coordinates, without extracting Inception features. A single score can hide changes in shape or modes and can miss some cases of mode collapse." : "El FID mostrado aplica la fórmula de Fréchet a las medias y covarianzas muestrales de las coordenadas 2D. Condensa las diferencias en un escalar y puede ocultar cambios en la forma o en los modos; no es un FID de Inception ni garantiza detectar todos los colapsos."}</p>
  </Widget>;
}
