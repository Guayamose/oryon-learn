import type { Locale } from '@/lib/i18n';
import { english } from './translations';
import { useMemo, useState } from 'react';
import { Button, Legend, LineChart, Plot, PointMark, Readout, Segment, Slider, Widget, num, rng, type Vec2 } from '@/widgets/kit';

const THETA = 0.7;
const MEAN = 1;
const SIGMA = 0.8;
const INITIAL_SEED = 2626;

/** Transiciones gaussianas exactas del OU, inicializado en su nivel central. */
export function simulateOU(seed: number, delta: number, horizon: number) {
  const n = Math.floor((horizon + 1e-10) / delta);
  const phi = Math.exp(-THETA * delta);
  const variance = SIGMA ** 2 * (-Math.expm1(-2 * THETA * delta)) / (2 * THETA);
  const random = rng(seed), x = [MEAN];
  for (let i = 0; i < n; i++) x.push(MEAN + phi * (x[i] - MEAN) + Math.sqrt(variance) * random.normal());
  return { x, phi, variance, n };
}

/** Ajuste gaussiano condicional mediante regresión con constante. */
export function fitAR1(x: number[]) {
  const n = x.length - 1;
  let sx = 0, sy = 0;
  for (let i = 0; i < n; i++) { sx += x[i]; sy += x[i + 1]; }
  const mx = sx / n, my = sy / n;
  let xx = 0, xy = 0;
  for (let i = 0; i < n; i++) { xx += (x[i] - mx) ** 2; xy += (x[i] - mx) * (x[i + 1] - my); }
  const phi = xy / xx, intercept = my - phi * mx;
  let sse = 0;
  for (let i = 0; i < n; i++) sse += (x[i + 1] - intercept - phi * x[i]) ** 2;
  return { phi, intercept, variance: sse / n };
}

/** Explora la transición exacta del OU y su ajuste AR(1) en una muestra finita. */
export default function OuAr1Equivalence({ locale = 'es' }: { locale?: Locale } = {}) {
  const en = locale === 'en'; const tr = (text: string) => en ? (english[text] ?? text) : text;
  const [delta, setDelta] = useState(0.2);
  const [horizon, setHorizon] = useState(20);
  const [seed, setSeed] = useState(INITIAL_SEED);
  const data = useMemo(() => simulateOU(seed, delta, horizon), [seed, delta, horizon]);
  const fit = useMemo(() => fitAR1(data.x), [data]);
  const valid = Number.isFinite(fit.phi) && fit.phi > 0 && fit.phi < 1;
  const thetaHat = valid ? -Math.log(fit.phi) / delta : null;
  const meanHat = valid ? fit.intercept / (1 - fit.phi) : null;
  const sigmaHat = thetaHat === null ? null : Math.sqrt(fit.variance * 2 * thetaHat / (-Math.expm1(-2 * thetaHat * delta)));
  const path: Vec2[] = data.x.map((v, i) => [i * delta, v]);
  const low = Math.min(...data.x), high = Math.max(...data.x), pad = Math.max(0.2, (high - low) * 0.12);
  const domain: [number, number] = [low - pad, high + pad];
  const rawStep = (domain[1] - domain[0]) / 5;
  const magnitude = 10 ** Math.floor(Math.log10(rawStep));
  const tickStep = [1, 2, 5, 10].find((v) => v * magnitude >= rawStep)! * magnitude;
  const every = Math.max(1, Math.ceil(data.n / 350));
  const pairs = data.x.slice(0, -1).flatMap((v, i) => i % every === 0 ? [[v, data.x[i + 1]] as Vec2] : []);
  const truth = (v: number) => MEAN * (1 - data.phi) + data.phi * v;
  const estimated = (v: number) => fit.intercept + fit.phi * v;
  return <Widget locale={locale} layout="bottom" hint={tr("Ajusta Δ y el tiempo total: compara los coeficientes estimados con los de la transición exacta.")}
    onReset={() => { setDelta(0.2); setHorizon(20); setSeed(INITIAL_SEED); }}
    controls={<>
      <Slider label={tr("Intervalo Δ")} value={delta} min={0.05} max={1} step={0.05} onChange={setDelta} format={(v) => num(v, 2)} />
      <Slider label={tr("Horizonte solicitado")} value={horizon} min={5} max={60} step={1} onChange={setHorizon} />
      <Button onClick={() => setSeed((s) => s + 1)}>{""}{tr("Nueva trayectoria")}{""}</Button>
    </>}
    readouts={<>
      <Readout label={tr("Transiciones")} value={String(data.n)} />
      <Readout label={tr("Tiempo observado")} value={num(data.n * delta, 2)} />
      <Readout label={tr("φ teórico")} value={num(data.phi, 4)} />
      <Readout label={tr("φ estimado")} value={num(fit.phi, 4)} />
      <Readout label={tr("Varianza de innovación teórica")} value={num(data.variance, 4)} />
      <Readout label={tr("Varianza residual estimada")} value={num(fit.variance, 4)} />
      {valid && <Readout label={tr("θ estimado")} value={num(thetaHat!, 3)} />}
      {valid && <Readout label={tr("Nivel estimado")} value={num(meanHat!, 3)} />}
      {valid && <Readout label={tr("σ estimado")} value={num(sigmaHat!, 3)} />}
      <Readout label={tr("Semilla")} value={String(seed)} />
    </>}>
    <p style={{ color: 'var(--ink-2)', fontSize: 'var(--text-sm)' }}>{""}{tr("Modelo: dX=0,7(1−X)dt+0,8dB, con X₀=1. Se simula la transición gaussiana exacta, sin usar Euler. Las fechas llegan hasta el último múltiplo de Δ que no supera el horizonte solicitado.")}{""}</p>
    <LineChart series={[{ name: tr("OU observado"), points: path, color: 'var(--viz-1)' }]} x={{ label: tr("Tiempo"), domain: [0, data.n * delta] }} height={220} hover={false} endDots={false} />
    <p style={{ color: 'var(--ink-2)', fontSize: 'var(--text-sm)' }}>{""}{tr("Cada punto compara una observación con la siguiente; el gráfico presenta hasta 350 pares para mantener la legibilidad. El ajuste usa todos los pares.")}{""}</p>
    <Legend items={[{ label: tr("Pares observados"), color: 'var(--viz-1)', kind: 'dot' }, { label: tr("Media condicional teórica"), color: 'var(--viz-2)', kind: 'line' }, { label: tr("Regresión ajustada"), color: 'var(--viz-3)', kind: 'line' }]} />
    <Plot x={domain} y={domain} equal={false} height={250} margin={{ left: 55, right: 18, top: 14, bottom: 30 }} grid="major" xStep={tickStep} yStep={tickStep} ariaLabel={tr("Observación siguiente frente a la actual, con recta teórica y ajuste")}>
      {pairs.map((p, i) => <PointMark key={i} at={p} color="var(--viz-1)" r={3.5} />)}
      <Segment from={[domain[0], truth(domain[0])]} to={[domain[1], truth(domain[1])]} color="var(--viz-2)" width={2} />
      <Segment from={[domain[0], estimated(domain[0])]} to={[domain[1], estimated(domain[1])]} color="var(--viz-3)" width={2} dashed />
    </Plot>
    <p style={{ color: 'var(--ink-2)', fontSize: 'var(--text-sm)' }}>{""}{tr("Eje horizontal: Xᵢ. Eje vertical: Xᵢ₊₁. La transición es Xᵢ₊₁=1+φ(Xᵢ−1)+εᵢ, con φ=e^(−0,7Δ) y varianza de ε igual a 0,8²(1−e^(−1,4Δ))/1,4. El ajuste estima pendiente y constante por regresión, y divide la suma de residuos cuadrados por el número de transiciones: es la varianza de máxima verosimilitud condicional.")}{""}</p>
    {valid ? <p style={{ color: 'var(--ink-2)', fontSize: 'var(--text-sm)' }}>{""}{tr("Como 0<φ estimado<1, convertimos la regresión en parámetros OU mediante θ̂=−log(φ̂)/Δ y el nivel ĉ/(1−φ̂). Las estimaciones pueden desviarse de los parámetros verdaderos en una trayectoria finita.")}{""}</p> : <p style={{ color: 'var(--ink-2)', fontSize: 'var(--text-sm)' }}>{""}{tr("La pendiente estimada no está en (0, 1): esta muestra y ajuste no admiten una conversión a un OU con reversión positiva. No se muestran parámetros OU estimados.")}{""}</p>}
    <p style={{ color: 'var(--ink-2)', fontSize: 'var(--text-sm)' }}>{""}{tr("Al disminuir Δ, φ se acerca a 1, pero más observaciones durante el mismo tiempo total no equivalen a observar un horizonte más largo. El ajuste depende de la muestra y puede tener sesgo; cambiar Δ vuelve a simular, por lo que las trayectorias resultantes no son submuestras de un mismo camino.")}{""}</p>
  </Widget>;
}
