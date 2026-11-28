import type { Locale } from '@/lib/i18n';
import { english } from './translations';
import { useMemo, useState } from 'react';
import { Button, Curve, Legend, Plot, PointMark, Readout, Segment, Slider, Widget, num, r2, rng, usePlot, type Vec2 } from '@/widgets/kit';

const LENGTH = 90;
const SHOCK_TIME = 35;
const DRIFT = 0.04;
const SIGMA = 0.5;
const HORIZON = 30;
const INITIAL_SEED = 2612;

type Paths = { trend: number[]; trendShock: number[]; walk: number[]; walkShock: number[] };

/** Las cuatro trayectorias comparten exactamente las mismas innovaciones. */
function paths(phi: number, shock: number, seed: number): Paths {
  const random = rng(seed);
  let residual = 0;
  let residualShock = 0;
  let walk = 0;
  let walkShock = 0;
  const result: Paths = { trend: [], trendShock: [], walk: [], walkShock: [] };
  for (let t = 1; t <= LENGTH; t++) {
    const noise = random.normal(0, SIGMA);
    const impulse = t === SHOCK_TIME ? shock : 0;
    residual = phi * residual + noise;
    residualShock = phi * residualShock + noise + impulse;
    walk += noise;
    walkShock += noise + impulse;
    result.trend.push(DRIFT * t + residual);
    result.trendShock.push(DRIFT * t + residualShock);
    result.walk.push(DRIFT * t + walk);
    result.walkShock.push(DRIFT * t + walkShock);
  }
  return result;
}

function Labels({ xTicks, yTicks, xAt, labelY }: { xTicks: number[]; yTicks: number[]; xAt: number; labelY: number }) {
  const { sx, sy } = usePlot();
  return <g aria-hidden="true" fill="var(--ink-2)" fontSize="10">
    {xTicks.map((x) => <text key={`x${x}`} x={r2(sx(x))} y={r2(sy(labelY))} textAnchor="middle">{x}</text>)}
    {yTicks.filter((value, index, values) => values.indexOf(value) === index).map((y) => <text key={`y${y}`} x={r2(sx(xAt) - 6)} y={r2(sy(y) + 3)} textAnchor="end">{num(y, 1)}</text>)}
  </g>;
}

function seriesPoints(values: number[]): Vec2[] {
  return values.map((value, index) => [index + 1, value]);
}

function PathPlot({ title, plain, shocked, min, max, locale = 'es' }: { title: string; plain: number[]; shocked: number[]; min: number; max: number; locale?: Locale }) {
const en = locale === 'en'; const tr = (text: string) => en ? (english[text] ?? text) : text;

  const pad = Math.max(0.5, (max - min) * 0.12);
  return <div style={{ minWidth: 0 }}>
    <p style={{ margin: '0.4rem 0', color: 'var(--ink-2)', fontSize: 'var(--text-sm)' }}>{title}</p>
    <Plot x={[-20, LENGTH + 4]} y={[min - 2.5 * pad, max + pad]} axes={false} grid="major" xStep={20} height={220} equal={false} margin={{ left: 8, right: 12, top: 10, bottom: 8 }} ariaLabel={title}>
      <Labels xTicks={[0, 20, 40, 60, 80]} yTicks={[min, (min + max) / 2, max]} xAt={0} labelY={min - 1.5 * pad} />
      <Segment from={[SHOCK_TIME, min]} to={[SHOCK_TIME, max]} color="var(--ink-2)" width={1} dashed />
      <Curve points={seriesPoints(plain)} color="var(--viz-1)" width={1.7} />
      <Curve points={seriesPoints(shocked)} color="var(--viz-2)" width={1.8} dashed />
    </Plot>
    <div style={{ textAlign: 'center', color: 'var(--ink-2)', fontSize: 'var(--text-sm)' }}>{""}{tr("Tiempo t")}{""}</div>
  </div>;
}

/** Un choque común permite comparar la respuesta aislada sin cambiar el resto del ruido. */
export default function ShockPersistence({ locale = 'es' }: { locale?: Locale } = {}) {
const en = locale === 'en'; const tr = (text: string) => en ? (english[text] ?? text) : text;

  const [phi, setPhi] = useState(0.8);
  const [shock, setShock] = useState(4);
  const [horizon, setHorizon] = useState(10);
  const [seed, setSeed] = useState(INITIAL_SEED);
  const data = useMemo(() => paths(phi, shock, seed), [phi, shock, seed]);
  const all = [...data.trend, ...data.trendShock, ...data.walk, ...data.walkShock];
  const minimum = Math.min(...all);
  const maximum = Math.max(...all);
  const responseAr: Vec2[] = Array.from({ length: HORIZON + 1 }, (_, h) => [h, data.trendShock[SHOCK_TIME - 1 + h] - data.trend[SHOCK_TIME - 1 + h]]);
  const responseWalk: Vec2[] = Array.from({ length: HORIZON + 1 }, (_, h) => [h, data.walkShock[SHOCK_TIME - 1 + h] - data.walk[SHOCK_TIME - 1 + h]]);
  const low = Math.min(0, ...responseAr.map((p) => p[1]), shock);
  const high = Math.max(0, ...responseAr.map((p) => p[1]), shock);
  const pad = Math.max(0.4, (high - low) * 0.15);
  const arEffect = shock * phi ** horizon;
  return <Widget locale={locale} layout="bottom" onReset={() => { setPhi(0.8); setShock(4); setHorizon(10); setSeed(INITIAL_SEED); }}
    hint={tr("Acerca φ a 1 y compara cómo evoluciona la diferencia entre las dos trayectorias de cada modelo.")}
    controls={<>
      <Slider label={tr("Persistencia φ")} value={phi} min={-0.9} max={1} step={0.05} onChange={setPhi} />
      <Slider label={tr("Tamaño del choque δ")} value={shock} min={-6} max={6} step={0.25} onChange={setShock} />
      <Slider label={tr("Retardo h tras el choque")} value={horizon} min={0} max={HORIZON} step={1} onChange={setHorizon} />
      <Button onClick={() => setSeed((old) => old + 1)}>{""}{tr("Nuevas innovaciones")}{""}</Button>
    </>}
    readouts={<>
      <Readout label={tr("Efecto del choque en AR, δφʰ")} value={num(arEffect, 3)} color="var(--viz-1)" />
      <Readout label={tr("Efecto en el paseo, δ")} value={num(shock, 3)} color="var(--viz-3)" />
      <Readout label={tr("Residuo AR")} value={phi === 1 ? tr("Raíz unitaria") : tr("Estable en régimen")} />
      <Readout label={tr("Semilla")} value={String(seed)} />
    </>}>
    <p style={{ color: 'var(--ink-2)', fontSize: 'var(--text-sm)', margin: '0.4rem' }}>
      {"\n      "}{tr("Las cuatro curvas usan las mismas innovaciones normales independientes de desviación típica")}{" "}{SIGMA}{""}{tr(", la misma deriva")}{" "}{DRIFT} {" "}{tr("por paso y estado inicial cero. La versión con choque añade δ a la innovación en t=")}{""}{SHOCK_TIME}{""}{tr("; la versión sin choque conserva el resto del ruido. Ambas gráficas comparten escala vertical.")}{"\n    "}</p>
    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 310px), 1fr))', gap: '0.8rem' }}>
      <PathPlot locale={locale} title={tr("Tendencia determinista y residuo AR(1)")} plain={data.trend} shocked={data.trendShock} min={minimum} max={maximum} />
      <PathPlot locale={locale} title={tr("Paseo aleatorio con deriva")} plain={data.walk} shocked={data.walkShock} min={minimum} max={maximum} />
    </div>
    <Legend items={[
      { label: tr("Sin choque"), color: 'var(--viz-1)', kind: 'line' },
      { label: tr("Con choque"), color: 'var(--viz-2)', kind: 'dash' },
      { label: tr("Instante del choque"), color: 'var(--ink-2)', kind: 'dash' },
    ]} />
    <p style={{ color: 'var(--ink-2)', fontSize: 'var(--text-sm)', margin: '0.7rem 0.4rem 0.3rem' }}>
      {"\n      "}{tr("La gráfica siguiente resta, en cada modelo, la trayectoria sin choque a la trayectoria con choque. Esta diferencia elimina exactamente el ruido compartido y permite observar la respuesta aislada.")}{"\n    "}</p>
    <Plot x={[-6, HORIZON + 2]} y={[low - 2.5 * pad, high + pad]} axes={false} grid="major" xStep={5} equal={false} height={210} margin={{ left: 8, right: 12, top: 10, bottom: 8 }} ariaLabel={tr("Respuesta al choque en función del retardo para ambos modelos")}>
      <Labels xTicks={[0, 5, 10, 15, 20, 25, 30]} yTicks={[low, (low + high) / 2, high]} xAt={0} labelY={low - 1.5 * pad} />
      <Segment from={[0, 0]} to={[HORIZON, 0]} color="var(--ink-2)" width={1} />
      <Segment from={[horizon, low]} to={[horizon, high]} color="var(--ink-2)" width={1} dashed />
      <Curve points={responseWalk} color="var(--viz-3)" width={2.5} />
      <Curve points={responseAr} color="var(--viz-1)" width={2.5} dashed />
      <PointMark at={responseWalk[horizon]} color="var(--viz-3)" r={4} />
      <PointMark at={responseAr[horizon]} color="var(--viz-1)" r={4} hollow />
    </Plot>
    <div style={{ textAlign: 'center', color: 'var(--ink-2)', fontSize: 'var(--text-sm)' }}>{""}{tr("Pasos h desde el choque")}{""}</div>
    <Legend items={[{ label: tr("Respuesta AR: δφʰ"), color: 'var(--viz-1)', kind: 'dash' }, { label: tr("Respuesta del paseo: δ"), color: 'var(--viz-3)', kind: 'line' }]} />
    <p style={{ color: 'var(--ink-2)', fontSize: 'var(--text-sm)', margin: '0.6rem 0.4rem' }}>
      {"\n      "}{tr("Si uₜ=φuₜ₋₁+εₜ, el efecto de un impulso δ tras h pasos es δφʰ; para |φ|<1 tiende a cero, y si φ<0 cambia de signo. En el paseo la diferencia permanece igual a δ. Con φ=1 las dos recursiones coinciden para el mismo estado inicial, deriva e innovaciones: el efecto no desaparece.")}{"\n    "}</p>
    <p style={{ color: 'var(--ink-2)', fontSize: 'var(--text-sm)', margin: '0.4rem' }}>
      {"\n      "}{tr("El residuo AR admite una solución causal estacionaria solo para |φ|<1; estas muestras comienzan en cero, de modo que su distribución inicial es transitoria. La serie que añade una tendencia determinista no es estacionaria en niveles. En φ=1 aparece una raíz unitaria y el nombre «residuo estacionario» deja de aplicar.")}{"\n    "}</p>
  </Widget>;
}
