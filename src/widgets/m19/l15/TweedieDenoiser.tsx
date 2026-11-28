import type { Locale } from '@/lib/i18n';
import { useEffect, useState } from 'react';
import { Arrow, Draggable, Legend, Parametric, Plot, PointMark, Slider, Widget, num, type Vec2 } from '@/widgets/kit';
import { circlePosterior } from './math';

export default function TweedieDenoiser({ locale = 'es' }: { locale?: Locale }) {
  const en = locale === 'en';
  const [point, setPoint] = useState<Vec2>([1.9, 0.7]);
  const [sigma, setSigma] = useState(0.55);
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);
  const result = circlePosterior(point, sigma);
  const maxWeight = Math.max(...result.weights);
  const displacement: Vec2 = [sigma * sigma * result.score[0], sigma * sigma * result.score[1]];
  return <Widget locale={locale} layout="bottom" hint={en ? "Drag the noisy observation and change σ to see how the posterior spreads and how its mean moves." : "Arrastra la observación ruidosa y cambia σ para ver cómo se dispersa la posterior y se mueve su media."} onReset={() => { setPoint([1.9, 0.7]); setSigma(0.55); }}
    controls={<Slider label={en ? "Noise standard deviation σ" : "Desviación del ruido σ"} value={sigma} min={0.2} max={1.2} step={0.05} onChange={setSigma} />}
    readouts={<><div><span style={{ color: 'var(--ink-2)' }}>{en ? "Observation x̃" : "Observación x̃"}</span><br /><strong>({num(point[0], 3)}, {num(point[1], 3)})</strong></div><div><span style={{ color: 'var(--ink-2)' }}>{en ? "Posterior mean" : "Media posterior"}</span><br /><strong>({num(result.mean[0], 3)}, {num(result.mean[1], 3)})</strong></div><div><span style={{ color: 'var(--ink-2)' }}>σ² score</span><br /><strong>({num(displacement[0], 3)}, {num(displacement[1], 3)})</strong></div></>}
  >
    <div style={{ minWidth: 0 }}>
      <p style={{ color: 'var(--ink-2)', fontSize: 'var(--text-sm)', margin: '0 0 0.5rem' }}>{en ? "Marker size on the circle shows relative posterior probability. The arrow goes from the observation to the posterior mean." : "El tamaño de las marcas sobre el círculo representa la probabilidad posterior relativa; la flecha va de la observación a la media."}</p>
      <div style={{ maxWidth: 520, margin: '0 auto' }}>{mounted ? <Plot x={[-3, 3]} y={[-3, 3]} height={340} equal xLabel="x₁" yLabel="x₂" ariaLabel={en ? "Circular posterior and Tweedie displacement" : "Posterior circular y desplazamiento de Tweedie"}>
        <Parametric f={t => [1.5 * Math.cos(t), 1.5 * Math.sin(t)]} color="var(--line-strong)" width={1} closed />
        {result.coords.filter((_, i) => i % 2 === 0).map((p, i) => <PointMark key={i} at={p} color="var(--viz-1)" r={1.2 + 3.8 * Math.sqrt(result.weights[2 * i] / maxWeight)} />)}
        <Arrow from={point} to={result.mean} color="var(--viz-3)" width={2.5} />
        <PointMark at={result.mean} color="var(--viz-3)" r={5} />
        <Draggable value={point} onChange={setPoint} constrain={p => [Math.max(-2.8, Math.min(2.8, p[0])), Math.max(-2.8, Math.min(2.8, p[1]))]} color="var(--viz-2)" name={en ? "Noisy observation" : "Observación ruidosa"} />
      </Plot> : <div style={{ height: 340 }} />}</div>
      <div style={{ marginTop: '0.8rem' }}><Legend items={[{ label: (en ? "Posterior on the circle" : 'Posterior sobre el círculo'), color: 'var(--viz-1)' }, { label: (en ? "Draggable observation" : 'Observación arrastrable'), color: 'var(--viz-2)' }, { label: (en ? "Mean and displacement σ² score" : 'Media y desplazamiento σ² score'), color: 'var(--viz-3)', kind: 'line' }]} /></div>
      <p style={{ color: 'var(--ink-2)', fontSize: 'var(--text-xs)', margin: '0.5rem 0 0' }}>{en ? <>The prior is uniform on a circle of radius 1.5, and the noise is isotropic Gaussian with standard deviation σ. The continuous posterior is approximated with 256 evenly spaced angles and likelihood weights normalized in log space. The plot shows every other marker. The mean is an average and can lie inside the circle even though prior samples lie on it. The score is the posterior average of (x − x̃)/σ² over the quadrature points. The arrow satisfies Tweedie’s identity for this discrete approximation of the continuous integral.</> : <>El prior es uniforme en un círculo de radio 1,5 y el ruido es gaussiano isotrópico de desviación σ. La posterior continua se aproxima con 256 ángulos equiespaciados y pesos de verosimilitud normalizados en log-espacio; se dibuja una de cada dos marcas. La media puede quedar dentro del círculo: es un promedio, no una muestra del prior. Para cada punto de cuadratura, el score se calcula como la media posterior de (x − x̃)/σ²; la flecha cumple la identidad de Tweedie para la aproximación discreta, que aproxima la integral continua.</>}</p>
    </div>
  </Widget>;
}
