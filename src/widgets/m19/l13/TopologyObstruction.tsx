import type { Locale } from '@/lib/i18n';
import { useEffect, useMemo, useState } from 'react';
import { FunctionGraph, Legend, Plot, PointMark, Segmented, Slider, Widget, num, rng, type Vec2 } from '@/widgets/kit';
import TrainedTopology from './TrainedTopology';

type Target = 'gaussianas' | 'desconectado';
const phi = (z: number) => Math.exp(-z * z / 2) / Math.sqrt(2 * Math.PI);
const width = 0.35;
const forward = (z: number, a: number) => z + a * Math.tanh(2 * z);
const derivative = (z: number, a: number) => { const t = Math.tanh(2 * z); return 1 + 2 * a * (1 - t * t); };
function inverse(x: number, a: number) {
  let lo = x - a - 0.01, hi = x + a + 0.01;
  for (let i = 0; i < 44; i++) { const mid = (lo + hi) / 2; if (forward(mid, a) < x) lo = mid; else hi = mid; }
  return (lo + hi) / 2;
}
const transformedDensity = (x: number, a: number) => { const z = inverse(x, a); return phi(z) / derivative(z, a); };
const gaussianTarget = (x: number, a: number) => (phi((x - a) / width) + phi((x + a) / width)) / (2 * width);

/** Familia explícita de difeomorfismos que abre un valle sin desconectar el soporte. */
function AnalyticTopology({ locale }: { locale: Locale }) {
  const en = locale === 'en';
  const [a, setA] = useState(1.5);
  const [target, setTarget] = useState<Target>('gaussianas');
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);
  const base = useMemo(() => { const random = rng(1913); return Array.from({ length: 256 }, (): Vec2 => [random.normal(), random.normal()]); }, []);
  const points = base.map(([z1, z2]): Vec2 => [forward(z1, a), z2]);
  return <Widget locale={locale} layout="bottom" hint={en ? "Separate the modes and compare the flow’s bridge with a Gaussian mixture and with disconnected support." : "Separa los modos y compara el puente del flujo con una mezcla gaussiana y con un soporte desconectado."} onReset={() => { setA(1.5); setTarget('gaussianas'); }}
    controls={<><Slider label={en ? "Example separation a" : "Separación del ejemplo a"} value={a} min={0.5} max={3} step={0.1} onChange={setA} /><Segmented label={en ? "Comparison target" : "Objetivo de comparación"} value={target} onChange={setTarget} options={[{ value: 'gaussianas', label: (en ? "Two Gaussians" : 'Dos gaussianas') }, { value: 'desconectado', label: (en ? "Disconnected support" : 'Soporte separado') }]} /></>}
    readouts={<><div><span style={{ color: 'var(--ink-2)' }}>{en ? <>Marginal density at the center</> : <>Densidad marginal en el centro</>}</span><br /><strong>{num(phi(0) / (1 + 2 * a), 4)}</strong></div><div><span style={{ color: 'var(--ink-2)' }}>log |det J| en z = 0</span><br /><strong>{num(Math.log1p(2 * a), 4)}</strong></div><div><span style={{ color: 'var(--ink-2)' }}>{target === 'gaussianas' ? (en ? "Reference standard deviation" : 'Desviación de referencia') : (en ? "Half-width of each interval" : 'Semianchura de cada intervalo')}</span><br /><strong>{num(width, 2)}</strong></div></>}
  >
    <div style={{ minWidth: 0 }}>
      <p style={{ color: 'var(--ink-2)', fontSize: 'var(--text-sm)', margin: '0 0 0.5rem' }}>{en ? <>The map x₁ = z₁ + a tanh(2z₁), x₂ = z₂ transforms 256 fixed base points. The lower plot compares the x₁ marginals.</> : <>256 puntos base fijos pasan por x₁ = z₁ + a tanh(2z₁), x₂ = z₂. El gráfico inferior compara marginales en x₁.</>}</p>
      {mounted ? <>
        <div style={{ maxWidth: 480, margin: '0 auto' }}><Plot x={[-5.5, 5.5]} y={[-3.5, 3.5]} height={260} equal xLabel="x₁" yLabel="x₂" ariaLabel={en ? "Samples from the transformed Gaussian" : "Muestras de la gaussiana transformada"}>{points.map((p, i) => <PointMark key={i} at={p} color="var(--viz-1)" r={2.5} />)}</Plot></div>
        <div style={{ marginTop: '0.6rem' }}><Plot x={[-5.5, 5.5]} y={[0, 0.85]} xStep={1} height={210} equal={false} xLabel="x₁" yLabel={en ? "marginal density" : "densidad marginal"} ariaLabel={en ? "Marginal density of the flow and reference target" : "Marginal del flujo y objetivo de referencia"}>
          <FunctionGraph f={x => transformedDensity(x, a)} color="var(--viz-1)" width={2.5} />
          {target === 'gaussianas' ? <FunctionGraph f={x => gaussianTarget(x, a)} color="var(--viz-2)" width={2} /> : <>
            <FunctionGraph domain={[-a - width, -a + width]} f={() => 1 / (4 * width)} color="var(--viz-2)" width={2.5} />
            <FunctionGraph domain={[a - width, a + width]} f={() => 1 / (4 * width)} color="var(--viz-2)" width={2.5} />
          </>}
        </Plot></div>
      </> : <div style={{ minHeight: 470 }} />}
      <div style={{ marginTop: '0.8rem' }}><Legend items={[{ label: (en ? "Explicit flow" : 'Flujo explícito'), color: 'var(--viz-1)', kind: 'line' }, { label: target === 'gaussianas' ? (en ? "Reference Gaussian mixture" : 'Mezcla gaussiana de referencia') : (en ? "Two intervals of support" : 'Dos intervalos de soporte'), color: 'var(--viz-2)', kind: 'line' }]} /></div>
      <p style={{ color: 'var(--ink-2)', fontSize: 'var(--text-xs)', margin: '0.5rem 0 0' }}>{en ? <>This example uses an explicit map, with no fitting. Its derivative 1 + 2a sech²(2z₁) is positive, so it is a diffeomorphism and also gives positive density between the modes. The displayed log determinant is local to the origin. The Gaussian reference has means ±a and standard deviation 0.35. Its tails keep its support connected even when the valley is small. The other reference is uniform on two disjoint intervals centered at ±a, each of half-width 0.35. An independent normal distribution along x₂ gives two separated bands. A diffeomorphism of a full-support Gaussian can approximate that distribution, but cannot exactly reproduce the disconnected support.</> : <>Es un mapa analítico ilustrativo, no un modelo entrenado para ajustar el objetivo. Su derivada 1 + 2a sech²(2z₁) es positiva: es un difeomorfismo y genera densidad positiva también entre los modos. Se muestra el logdet local en el origen, no un límite universal de otros flujos. La referencia gaussiana tiene medias ±a y desviación 0,35: por sus colas tiene soporte conectado, aunque el valle sea pequeño. La otra referencia es uniforme sobre dos intervalos disjuntos centrados en ±a, de semianchura 0,35; al combinarla con una normal independiente en x₂, su soporte consta de dos bandas separadas. Un difeomorfismo de una gaussiana de soporte total no puede reproducir exactamente ese soporte desconectado, aunque pueda aproximarlo.</>}</p>
    </div>
  </Widget>;
}

export default function TopologyObstruction({ locale = 'es' }: { locale?: Locale }) {
  const en = locale === 'en';
  const [mode, setMode] = useState<'entrenado' | 'analitico'>('entrenado');
  return <>
    <div style={{ padding: '0.5rem 0.75rem' }}><Segmented label={en ? "Comparison" : "Comparación"} value={mode} onChange={setMode} options={[{ value: 'entrenado', label: (en ? "Fitted coupling flow" : 'Acoplamiento entrenado') }, { value: 'analitico', label: (en ? "Support and analytical map" : 'Soporte y mapa analítico') }]} /></div>
    {mode === 'entrenado' ? <TrainedTopology locale={locale} /> : <AnalyticTopology locale={locale} />}
  </>;
}
