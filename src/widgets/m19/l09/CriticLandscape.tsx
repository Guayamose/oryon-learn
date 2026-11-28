import type { Locale } from '@/lib/i18n';
import { useEffect, useMemo, useState } from 'react';
import { Arrow, Legend, Plot, PointMark, Segmented, Slider, Widget, num, r2, rng, usePlot, type Vec2 } from '@/widgets/kit';

type Mode = 'saturante' | 'no-saturante' | 'wasserstein';
const SIGMA = 0.7;
const sigmoid = (x: number) => 1 / (1 + Math.exp(-x));
const discriminator = (x: number, d: number) => sigmoid(d * (d / 2 - x) / (SIGMA * SIGMA));
const strength = (x: number, d: number, mode: Mode) => mode === 'wasserstein' ? 1 : d / (SIGMA * SIGMA) * (mode === 'saturante' ? discriminator(x, d) : 1 - discriminator(x, d));

function Field({ mode, distance }: { mode: Mode; distance: number }) {
  const { sx, sy, xDomain, yDomain } = usePlot();
  const width = (xDomain[1] - xDomain[0]) / 64;
  return <g>{Array.from({ length: 64 }, (_, i) => {
    const x = xDomain[0] + i * width;
    const value = mode === 'wasserstein' ? (xDomain[1] - x) / (xDomain[1] - xDomain[0]) : discriminator(x, distance);
    return <rect key={i} x={r2(sx(x))} y={r2(sy(yDomain[1]))} width={r2(sx(x + width) - sx(x) + 0.3)} height={r2(sy(yDomain[0]) - sy(yDomain[1]))} fill="var(--viz-1)" fillOpacity={0.06 + 0.38 * value} />;
  })}</g>;
}

/** Compara un D óptimo gaussiano con un crítico exacto para traslación, sin simular entrenamiento. */
export default function CriticLandscape({ locale = 'es' }: { locale?: Locale }) {
  const en = locale === 'en';
  const [distance, setDistance] = useState(2.4);
  const [mode, setMode] = useState<Mode>('saturante');
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);
  const noise = useMemo(() => {
    const random = rng(1909);
    return Array.from({ length: 24 }, () => [random.normal() * SIGMA, random.normal() * SIGMA] as Vec2);
  }, []);
  const real = noise.map(([x, y]): Vec2 => [x, y]);
  const fake = noise.map(([x, y]): Vec2 => [x + distance, y]);
  const dAtMean = discriminator(distance, distance);
  const atMean = strength(distance, distance, mode);
  return <Widget locale={locale} layout="bottom" hint={en ? "Separate the distributions and compare the arrows for both generator losses and the 1-Lipschitz critic." : "Separa las distribuciones y compara las flechas para las dos pérdidas del generador y el crítico 1-Lipschitz."} onReset={() => { setDistance(2.4); setMode('saturante'); }}
    controls={<>
      <Slider label={en ? "Mean separation" : "Separación de medias"} value={distance} min={0.2} max={3} step={0.1} onChange={setDistance} />
      <Segmented label={en ? "Field and generator objective" : "Campo y objetivo del generador"} value={mode} onChange={setMode} options={[{ value: 'saturante', label: (en ? "D, saturating" : "D, saturante") }, { value: 'no-saturante', label: (en ? "D, non-saturating" : "D, no saturante") }, { value: 'wasserstein', label: (en ? "W₁ critic" : "Crítico W₁") }]} />
    </>}
    readouts={<>
      <div><span style={{ color: 'var(--ink-2)' }}>{en ? "D* at the fake mean" : "D* en la media falsa"}</span><br /><strong>{num(dAtMean, 5)}</strong></div>
      <div><span style={{ color: 'var(--ink-2)' }}>{en ? "Gradient norm at the fake mean" : "Norma del gradiente en la media falsa"}</span><br /><strong>{num(atMean, 5)}</strong></div>
      <div><span style={{ color: 'var(--ink-2)' }}>{en ? "Exact W₁" : "W₁ exacta"}</span><br /><strong>{num(distance, 2)}</strong></div>
    </>}
  >
    <div style={{ minWidth: 0 }}>
      <p style={{ color: 'var(--ink-2)', fontSize: 'var(--text-sm)', margin: '0 0 0.5rem' }}>{en ? 'Two 2D normals have the same covariance 0.7² I and means (0, 0) and (d, 0). The blue background shows' : 'Dos normales 2D con la misma covarianza 0,7² I y medias (0, 0) y (d, 0). El fondo azul muestra'} {mode === 'wasserstein' ? (en ? "the critic f(x, y) = −x, rescaled for color only" : "el crítico f(x, y) = −x, reescalado solo para el color") : (en ? "the real-class probability D*(x, y)" : "la probabilidad D*(x, y) de la clase real")}.</p>
      <div style={{ maxWidth: 680, margin: '0 auto' }}>
        {mounted ? <Plot x={[-3, 5]} y={[-3, 3]} equal height={340} xLabel="x" yLabel="y" ariaLabel={en ? "Samples and the discriminator or critic field" : "Muestras y campo del discriminador o crítico"}>
          <Field mode={mode} distance={distance} />
          {real.map((p, i) => <PointMark key={`r${i}`} at={p} color="var(--viz-1)" r={3.3} />)}
          {fake.map((p, i) => <PointMark key={`f${i}`} at={p} color="var(--viz-2)" r={3.3} />)}
          {fake.filter((_, i) => i % 3 === 0).map((p, i) => <Arrow key={i} from={p} to={[p[0] - 0.16 * strength(p[0], distance, mode), p[1]]} color="var(--viz-3)" width={2} />)}
        </Plot> : <div style={{ height: 340 }} />}
      </div>
      <Legend items={[{ label: (en ? "Real" : "Reales"), color: 'var(--viz-1)' }, { label: (en ? "Fake" : "Falsas"), color: 'var(--viz-2)' }, { label: (en ? "Per-sample descent" : "Descenso por muestra"), color: 'var(--viz-3)', kind: 'line' }]} />
      <p style={{ margin: '0.5rem 0 0', color: 'var(--ink-2)', fontSize: 'var(--text-xs)' }}>
        {en ? "The plot uses 24 pairs with the same Gaussian noise and seed 1909. Each arrow is 0.16 times the negative spatial gradient of the loss. For balanced classes D* = σ[d(d/2−x)/0.7²]. The gradient norm is D*d/0.7² for saturating loss and (1−D*)d/0.7² for non-saturating loss. For W₁, f = −x is an optimal 1-Lipschitz critic of these translated Gaussians and W₁ = d. The example is analytical, and backgrounds use different scales for D* and f. The arrows hold the discriminator or critic fixed and represent sample gradients." : "Se dibujan 24 pares con el mismo ruido gaussiano y semilla 1909; cada flecha usa la misma escala, 0,16 veces el negativo del gradiente espacial de la pérdida. Para clases equilibradas D* = σ[d(d/2−x)/0,7²]. En la pérdida saturante el gradiente tiene norma D*d/0,7²; en la no saturante, (1−D*)d/0,7². Para W₁, f = −x es un crítico 1-Lipschitz óptimo de estas gaussianas trasladadas y W₁ = d. Es un ejemplo analítico, no una red entrenada con WGAN-GP: el color del fondo no compara la escala de D* con la de f. Las flechas son gradientes con el discriminador o crítico fijo, no actualizaciones completas de una red generadora."}
      </p>
    </div>
  </Widget>;
}
