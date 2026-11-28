import type { Locale } from '@/lib/i18n';
import { english } from './translations';
import { useMemo, useState } from 'react';
import { Widget, Plot, Segment, Curve, PointMark, Slider, Readout, Legend, Callout, num, rng, type Vec2 } from '@/widgets/kit';

const DATA = 'var(--viz-1)';
const MODEL = 'var(--viz-8)';
const JS = 'var(--viz-5)';
const W = 'var(--viz-3)';
const KL = 'var(--viz-2)';

// La esperanza de log(2p/(p+q)) bajo p para dos normales de igual varianza.
// El eje tangencial tiene la misma distribución en ambos modelos y se cancela.
function jsGaussian(d: number): number {
  if (d === 0) return 0;
  const count = 240;
  const step = 16 / count;
  let sum = 0;
  for (let i = 0; i <= count; i++) {
    const z = -8 + i * step;
    const a = d * z - d * d / 2;
    const softplus = Math.max(a, 0) + Math.log1p(Math.exp(-Math.abs(a)));
    const density = Math.exp(-z * z / 2) / Math.sqrt(2 * Math.PI);
    sum += (i === 0 || i === count ? 0.5 : 1) * density * (Math.LN2 - softplus);
  }
  return Math.max(0, Math.min(Math.LN2, sum * step));
}

/** Dos segmentos trasladados muestran la singularidad de KL y JS y el efecto de convolucionarlos con ruido gaussiano. */
export default function DisjointSupport({ locale = 'es' }: { locale?: Locale } = {}) {
const en = locale === 'en'; const tr = (text: string) => en ? (english[text] ?? text) : text;

  const [theta, setTheta] = useState(0.8);
  const [sigma, setSigma] = useState(0);
  const points = useMemo(() => {
    const random = rng(1901);
    return Array.from({ length: 36 }, () => ({
      x: 2 * random.uniform() - 1,
      dx: random.normal(),
      dy: random.normal(),
    }));
  }, []);
  const curves = useMemo(() => {
    const js: Vec2[] = [];
    const wasserstein: Vec2[] = [];
    const kl: Vec2[] = [];
    for (let i = 0; i <= 100; i++) {
      const t = i * 0.015;
      js.push([t, sigma === 0 ? (i === 0 ? NaN : Math.LN2) : jsGaussian(t / sigma)]);
      wasserstein.push([t, t]);
      const value = sigma === 0 ? (i === 0 ? 0 : Infinity) : t * t / (2 * sigma * sigma);
      kl.push([t, value <= 2 ? value : NaN]);
    }
    return { js, wasserstein, kl };
  }, [sigma]);
  const jsValue = sigma === 0 ? (theta === 0 ? 0 : Math.LN2) : jsGaussian(theta / sigma);
  const klValue = sigma === 0 ? (theta === 0 ? 0 : Infinity) : theta * theta / (2 * sigma * sigma);

  return (
    <Widget locale={locale}
      layout="bottom"
      hint={tr("Separa los segmentos y después añade ruido. Acerca la separación a cero y compara el salto sin ruido con las curvas suavizadas.")}
      onReset={() => { setTheta(0.8); setSigma(0); }}
      controls={<>
        <Slider label={tr("Separación θ")} value={theta} min={0} max={1.5} step={0.05} onChange={setTheta} />
        <Slider label={tr("Ruido gaussiano σ")} value={sigma} min={0} max={0.6} step={0.05} onChange={setSigma} />
      </>}
      readouts={<>
        <Readout label={tr("KL directa (nats)")} value={Number.isFinite(klValue) ? num(klValue, 3) : '∞'} color={KL} />
        <Readout label="JS (nats)" value={num(jsValue, 3)} color={JS} />
        <Readout label="W₁" value={num(theta, 2)} color={W} emphasis />
        {sigma === 0 && theta > 0 && <Callout tone="warn">{""}{tr("Los soportes son disjuntos: KL es infinita y JS permanece constante para toda separación positiva.")}{""}</Callout>}
      </>}
    >
      <div style={{ minWidth: 0 }}>
        <div style={{ maxWidth: 520, margin: '0 auto' }}>
        <Plot x={[-2.8, 2.8]} y={[-1.8, 2.8]} height={380} equal ariaLabel={tr("Dos segmentos paralelos y muestras con ruido")}>
          <Segment from={[-1, 0]} to={[1, 0]} color={DATA} width={3} />
          <Segment from={[-1, theta]} to={[1, theta]} color={MODEL} width={3} />
          {sigma > 0 && points.map((p, i) => <PointMark key={`p${i}`} at={[p.x + sigma * p.dx, sigma * p.dy]} color={DATA} r={2.4} />)}
          {sigma > 0 && points.map((p, i) => <PointMark key={`q${i}`} at={[p.x + sigma * p.dx, theta + sigma * p.dy]} color={MODEL} r={2.4} />)}
        </Plot>
        </div>
        <Legend items={[{ label: tr("Datos"), color: DATA }, { label: tr("Modelo trasladado"), color: MODEL }]} />
        <Plot x={[0, 1.5]} y={[0, 2]} equal={false} height={250} margin={{ left: 38, right: 18, top: 12, bottom: 30 }} xStep={0.3} yStep={0.5} xLabel={tr("separación θ")} yLabel={tr("divergencia / distancia")} ariaLabel={tr("Divergencias frente a la separación")}>
          <Curve points={curves.wasserstein} color={W} width={2.5} />
          <Curve points={curves.js} color={JS} width={2.5} />
          {sigma === 0 && <PointMark at={[0, 0]} color={JS} r={3} />}
          {sigma > 0 && <Curve points={curves.kl} color={KL} width={2.5} />}
          <PointMark at={[theta, theta]} color={W} r={4} />
          <PointMark at={[theta, jsValue]} color={JS} r={4} />
          {klValue <= 2 && <PointMark at={[theta, klValue]} color={KL} r={4} />}
        </Plot>
        <Legend items={[{ label: 'W₁', color: W }, { label: 'JS', color: JS }, { label: tr("KL (si cabe en el eje)"), color: KL }]} />
        <p style={{ color: 'var(--ink-2)', fontSize: 'var(--text-xs)', margin: '0.4rem 0' }}>
          {"\n          "}{tr("Las líneas son los soportes antes del ruido. Los puntos usan una muestra fija y el mismo desplazamiento aleatorio en ambas distribuciones; las curvas calculan las medidas completas, no las distancias entre esos puntos. Sin ruido, KL es infinita para θ > 0 y JS salta de 0 a log 2.")}{"\n        "}</p>
      </div>
    </Widget>
  );
}
