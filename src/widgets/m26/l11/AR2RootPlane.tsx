import type { Locale } from '@/lib/i18n';
import { english } from './translations';
import { useMemo, useState } from 'react';
import { Button, Curve, Draggable, Legend, Plot, PointMark, Polygon, Readout, Segment, Segmented, Slider, Widget, num, r2, rng, usePlot, type Vec2 } from '@/widgets/kit';

type Mode = 'complex' | 'real';
const N = 140;
const BURN = 300;
const LAGS = 20;
const MAX_ROOT = 1.15;
const INITIAL_SEED = 2611;
const clamp = (value: number, low: number, high: number) => Math.min(high, Math.max(low, value));

/** Estado inicial cero: en el caso causal se descartan 300 iteraciones, sin prometer equilibrio exacto. */
function trajectory(phi1: number, phi2: number, stable: boolean, seed: number): number[] {
  const random = rng(seed);
  const burn = stable ? BURN : 0;
  let previous = 0;
  let before = 0;
  const values: number[] = [];
  for (let i = 0; i < burn + N; i++) {
    const current = phi1 * previous + phi2 * before + random.normal();
    before = previous;
    previous = current;
    if (i >= burn) values.push(current);
  }
  return values;
}

/** Yule-Walker para el proceso causal con innovaciones de varianza positiva. */
function theoreticalAcf(phi1: number, phi2: number): number[] {
  const result = [1, phi1 / (1 - phi2)];
  for (let h = 2; h <= LAGS; h++) result.push(phi1 * result[h - 1] + phi2 * result[h - 2]);
  return result;
}

function FrameLabels({ xTicks, yTicks, xAt, labelY, digits = 1 }: { xTicks: number[]; yTicks: number[]; xAt: number; labelY: number; digits?: number }) {
  const { sx, sy } = usePlot();
  return <g aria-hidden="true" fill="var(--ink-2)" fontSize="10">
    {xTicks.map((x) => <text key={`x${x}`} x={r2(sx(x))} y={r2(sy(labelY))} textAnchor="middle">{num(x, digits)}</text>)}
    {yTicks.map((y) => <text key={`y${y}`} x={r2(sx(xAt) - 5)} y={r2(sy(y) + 3)} textAnchor="end">{num(y, digits)}</text>)}
  </g>;
}

const unitCircle: Vec2[] = Array.from({ length: 101 }, (_, i) => {
  const angle = 2 * Math.PI * i / 100;
  return [Math.cos(angle), Math.sin(angle)];
});

/** Los puntos son inversos de raíces del polinomio en B, no las raíces del polinomio mismo. */
export default function AR2RootPlane({ locale = 'es' }: { locale?: Locale } = {}) {
const en = locale === 'en'; const tr = (text: string) => en ? (english[text] ?? text) : text;

  const [mode, setMode] = useState<Mode>('complex');
  const [radius, setRadius] = useState(0.9);
  const [angle, setAngle] = useState(0.6);
  const [root1, setRoot1] = useState(0.7);
  const [root2, setRoot2] = useState(-0.3);
  const [seed, setSeed] = useState(INITIAL_SEED);
  const re = mode === 'complex' ? radius * Math.cos(angle) : root1;
  const im = mode === 'complex' ? radius * Math.sin(angle) : 0;
  const first: Vec2 = [re, im];
  const second: Vec2 = mode === 'complex' ? [re, -im] : [root2, 0];
  const phi1 = mode === 'complex' ? 2 * re : root1 + root2;
  const phi2 = mode === 'complex' ? -(radius * radius) : -root1 * root2;
  const maximumModulus = mode === 'complex' ? radius : Math.max(Math.abs(root1), Math.abs(root2));
  const stable = maximumModulus < 1 - 1e-9;
  const onBoundary = Math.abs(maximumModulus - 1) <= 1e-9;
  const oscillatory = mode === 'complex' && radius > 1e-9 && im > 1e-9;
  const period = oscillatory ? 2 * Math.PI / angle : null;
  const path = useMemo(() => trajectory(phi1, phi2, stable, seed), [phi1, phi2, stable, seed]);
  const acf = stable ? theoreticalAcf(phi1, phi2) : null;
  const maxMagnitude = Math.max(...path.map(Math.abs));
  const scalePower = maxMagnitude >= 1000 ? Math.floor(Math.log10(maxMagnitude)) : 0;
  const scale = 10 ** scalePower;
  const displayPath = path.map((value) => value / scale);
  const minimum = Math.min(...displayPath);
  const maximum = Math.max(...displayPath);
  const padding = Math.max(0.1, (maximum - minimum) * 0.13);
  const bottom = minimum - 2.5 * padding;
  const curve: Vec2[] = displayPath.map((value, t) => [t + 1, value]);
  const complexChange = ([x, y]: Vec2) => {
    const positiveY = Math.max(0, y);
    const rawRadius = Math.hypot(x, positiveY);
    setRadius(Math.min(MAX_ROOT, rawRadius));
    if (rawRadius > 1e-9) setAngle(Math.atan2(positiveY, x));
  };
  return <Widget locale={locale} layout="bottom" hint={tr("Arrastra los puntos o usa los deslizadores. Prueba raíces conjugadas próximas al círculo y después crúzalo.")} onReset={() => {
    setMode('complex'); setRadius(0.9); setAngle(0.6); setRoot1(0.7); setRoot2(-0.3); setSeed(INITIAL_SEED);
  }} controls={<>
    <Segmented label={tr("Inversos de las raíces")} value={mode} onChange={setMode} options={[
      { value: 'complex', label: tr("Par conjugado") }, { value: 'real', label: tr("Dos reales") },
    ]} />
    {mode === 'complex' ? <>
      <Slider label={tr("Módulo r")} value={radius} min={0} max={MAX_ROOT} step={0.01} onChange={setRadius} />
      <Slider label={tr("Ángulo θ en radianes")} value={angle} min={0} max={Math.PI} step={0.01} onChange={setAngle} />
    </> : <>
      <Slider label={tr("Primer inverso real")} value={root1} min={-MAX_ROOT} max={MAX_ROOT} step={0.01} onChange={setRoot1} />
      <Slider label={tr("Segundo inverso real")} value={root2} min={-MAX_ROOT} max={MAX_ROOT} step={0.01} onChange={setRoot2} />
    </>}
    <Button onClick={() => setSeed((old) => old + 1)}>{""}{tr("Nuevas innovaciones")}{""}</Button>
  </>} readouts={<>
    <Readout label="φ₁" value={num(phi1, 3)} />
    <Readout label="φ₂" value={num(phi2, 3)} />
    <Readout label={tr("Módulo máximo de los inversos")} value={num(maximumModulus, 3)} />
    <Readout label={tr("Régimen causal")} value={stable ? tr("Estable") : onBoundary ? tr("En la frontera") : tr("Fuera de la región estable")} />
    <Readout label={tr("Periodo de fase de las raíces")} value={period === null ? tr("No definido para estas raíces") : `${num(period, 2)}${en ? " steps" : " pasos"}`} />
    <Readout label={tr("Semilla")} value={String(seed)} />
  </>}>
    <p style={{ color: 'var(--ink-2)', fontSize: 'var(--text-sm)', margin: '0.4rem' }}>
      {"\n      "}{tr("En Xₜ=φ₁Xₜ₋₁+φ₂Xₜ₋₂+εₜ, con innovaciones normales independientes de varianza uno, los puntos son r₁ y r₂ tales que 1−φ₁z−φ₂z²=(1−r₁z)(1−r₂z). Por tanto φ₁=r₁+r₂ y φ₂=−r₁r₂. Los puntos representan inversos de las raíces en z; un inverso cero corresponde a una raíz en el infinito.")}{"\n    "}</p>
    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 310px), 1fr))', gap: '0.8rem' }}>
      <div style={{ minWidth: 0 }}>
        <p style={{ margin: '0.4rem 0', fontSize: 'var(--text-sm)', color: 'var(--ink-2)' }}>{""}{tr("Plano de inversos de raíces")}{""}</p>
        <Plot x={[-1.3, 1.3]} y={[-1.3, 1.3]} equal height={230} grid="major" xStep={1} yStep={1} ariaLabel={tr("Inversos de raíces en el plano complejo, con círculo unidad")}>
          <Curve points={unitCircle} color="var(--ink-2)" width={1.4} dashed />
          {mode === 'complex' ? <>
            <PointMark at={second} color="var(--viz-3)" r={6} />
            <Draggable value={first} onChange={complexChange} color="var(--viz-1)" name={tr("Inverso superior conjugado")} />
          </> : <>
            <Draggable value={second} onChange={([x]) => setRoot2(clamp(x, -MAX_ROOT, MAX_ROOT))} color="var(--viz-3)" name={tr("Segundo inverso real")} />
            <Draggable value={first} onChange={([x]) => setRoot1(clamp(x, -MAX_ROOT, MAX_ROOT))} color="var(--viz-1)" name={tr("Primer inverso real")} />
          </>}
        </Plot>
        <div style={{ textAlign: 'center', color: 'var(--ink-2)', fontSize: 'var(--text-sm)' }}>{""}{tr("Parte real horizontal; parte imaginaria vertical")}{""}</div>
      </div>
      <div style={{ minWidth: 0 }}>
        <p style={{ margin: '0.4rem 0', fontSize: 'var(--text-sm)', color: 'var(--ink-2)' }}>{""}{tr("Triángulo de estabilidad en (φ₁, φ₂)")}{""}</p>
        <Plot x={[-2.5, 2.5]} y={[-1.5, 1.5]} equal={false} height={230} grid="major" xStep={1} yStep={1} ariaLabel={tr("Triángulo de estabilidad y coeficientes actuales")}>
          <Polygon points={[[-2, -1], [2, -1], [0, 1]]} fill="var(--viz-3)" fillOpacity={0.12} stroke="var(--viz-3)" />
          <PointMark at={[phi1, phi2]} color="var(--viz-2)" r={6} />
        </Plot>
        <div style={{ textAlign: 'center', color: 'var(--ink-2)', fontSize: 'var(--text-sm)' }}>{""}{tr("φ₁ horizontal; φ₂ vertical. La frontera queda excluida.")}{""}</div>
      </div>
      <div style={{ minWidth: 0 }}>
        <p style={{ margin: '0.4rem 0', fontSize: 'var(--text-sm)', color: 'var(--ink-2)' }}>{""}{tr("Una trayectoria simulada")}{""}</p>
        <Plot x={[-30, N + 7]} y={[bottom, maximum + padding]} axes={false} grid="major" xStep={50} equal={false} height={230} margin={{ left: 8, right: 12, top: 10, bottom: 8 }} ariaLabel={tr("Trayectoria simulada del AR dos")}>
          <FrameLabels xTicks={[0, 50, 100]} yTicks={[minimum, (minimum + maximum) / 2, maximum]} xAt={0} labelY={minimum - 1.5 * padding} />
          <Curve points={curve} color="var(--viz-1)" width={1.5} />
        </Plot>
        <div style={{ textAlign: 'center', color: 'var(--ink-2)', fontSize: 'var(--text-sm)' }}>
          {"\n          "}{tr("Tiempo de la trayectoria mostrada")}{""}{scalePower > 0 ? `${en ? "; values divided by 10^" : "; valores divididos por 10^"}${scalePower}` : ''}
        </div>
      </div>
      <div style={{ minWidth: 0 }}>
        <p style={{ margin: '0.4rem 0', fontSize: 'var(--text-sm)', color: 'var(--ink-2)' }}>{""}{tr("ACF teórica del modelo causal")}{""}</p>
        {acf ? <>
          <Plot x={[-3, LAGS + 1]} y={[-1.45, 1.15]} axes={false} grid="major" xStep={5} yStep={0.5} equal={false} height={230} margin={{ left: 8, right: 12, top: 10, bottom: 8 }} ariaLabel={tr("Autocorrelación teórica del AR dos estable")}>
            <FrameLabels xTicks={[0, 5, 10, 15, 20]} yTicks={[-1, 0, 1]} xAt={0} labelY={-1.32} />
            <Segment from={[0, 0]} to={[LAGS, 0]} color="var(--ink-2)" width={1} />
            {acf.map((value, lag) => <Segment key={lag} from={[lag, 0]} to={[lag, value]} color="var(--viz-3)" width={3} />)}
          </Plot>
          <div style={{ textAlign: 'center', color: 'var(--ink-2)', fontSize: 'var(--text-sm)' }}>{""}{tr("Retardo h")}{""}</div>
        </> : <p style={{ padding: '1rem', color: 'var(--ink-2)', fontSize: 'var(--text-sm)' }}>{""}{tr("No se muestra ACF causal estacionaria: algún inverso está en el círculo unidad o fuera de él.")}{""}</p>}
      </div>
    </div>
    <Legend items={[
      { label: tr("Primer inverso o conjugado superior"), color: 'var(--viz-1)', kind: 'dot' },
      { label: tr("Segundo inverso"), color: 'var(--viz-3)', kind: 'dot' },
      { label: tr("Coeficientes AR(2)"), color: 'var(--viz-2)', kind: 'dot' },
    ]} />
    <p style={{ color: 'var(--ink-2)', fontSize: 'var(--text-sm)', margin: '0.6rem 0.4rem' }}>
      {"\n      "}{tr("La estabilidad causal requiere ambos módulos estrictamente menores que uno; equivale al interior del triángulo φ₂>−1, φ₁+φ₂<1 y φ₂−φ₁<1. Si los puntos son conjugados no reales, el ángulo θ determina un periodo de fase 2π/θ; puede ser no entero y describe la oscilación de las raíces, no una promesa de ciclos regulares en una muestra ruidosa.")}{"\n    "}</p>
    <p style={{ color: 'var(--ink-2)', fontSize: 'var(--text-sm)', margin: '0.4rem' }}>
      {"\n      "}{tr("La ACF teórica estable usa ρ(1)=φ₁/(1−φ₂) y ρ(h)=φ₁ρ(h−1)+φ₂ρ(h−2). La trayectoria parte de dos ceros: dentro de la región estable se descartan")}{" "}{BURN} {" "}{tr("pasos, una aproximación que puede ser insuficiente muy cerca de la frontera; fuera de ella se muestra el transitorio desde cero sin quemado. Una realización finita puede crecer mucho sin que cada paso aumente.")}{"\n    "}</p>
  </Widget>;
}
