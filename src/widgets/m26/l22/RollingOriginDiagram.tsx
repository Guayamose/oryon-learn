import type { Locale } from '@/lib/i18n';
import { english } from './translations';
import { useMemo, useState } from 'react';
import { Button, Legend, LineChart, Player, Plot, Readout, Segmented, Slider, Toggle, Widget, num, r2, rng, usePlot, useStepper, type Vec2 } from '@/widgets/kit';

const N = 144;
const CUT = 72;
const VALID_START = 36;
const WINDOWS = [3, 6, 12, 24];
const INITIAL_SEED = 2622;
type WindowKind = 'expansiva' | 'deslizante';
type Eval = { candidates: number[]; validScores: number[]; testScores: number[]; validBest: number; testBest: number; honestMean: number; leakedMean: number; nTest: number };

/** Serie sintética reproducible con dependencia, estacionalidad y un cambio de nivel. */
export function generateSeries(seed: number): number[] {
  const random = rng(seed), values: number[] = [];
  let residual = 0;
  for (let t = 0; t < N; t++) {
    residual = 0.65 * residual + random.normal();
    values.push(0.012 * t + 1.2 * Math.sin(2 * Math.PI * t / 12) + (t >= 110 ? 1.5 : 0) + residual);
  }
  return values;
}

function average(values: number[], from: number, until: number): number {
  let sum = 0;
  for (let i = from; i < until; i++) sum += values[i];
  return sum / (until - from);
}

function startOf(origin: number, kind: WindowKind, width: number): number {
  return kind === 'expansiva' ? 0 : Math.max(0, origin + 1 - width);
}

function trailingForecast(values: number[], origin: number, width: number, kind: WindowKind, rolling: number): number {
  const start = Math.max(startOf(origin, kind, rolling), origin + 1 - width);
  return average(values, start, origin + 1);
}

function score(values: number[], origins: number[], horizon: number, prediction: (origin: number) => number): number {
  let error = 0;
  for (const origin of origins) {
    const forecast = prediction(origin);
    for (let j = 1; j <= horizon; j++) error += (values[origin + j] - forecast) ** 2;
  }
  return error / (origins.length * horizon);
}

/** Selección en validación anterior y selección indebida en los mismos datos de prueba. */
export function evaluate(values: number[], horizon: number, kind: WindowKind, rolling: number): Eval {
  const valid = Array.from({ length: CUT - horizon - VALID_START }, (_, i) => VALID_START + i);
  const test = Array.from({ length: N - horizon - CUT + 1 }, (_, i) => CUT - 1 + i);
  const candidates = WINDOWS.filter((w) => kind === 'expansiva' || w <= rolling);
  const validScores = candidates.map((w) => score(values, valid, horizon, (o) => trailingForecast(values, o, w, kind, rolling)));
  const testScores = candidates.map((w) => score(values, test, horizon, (o) => trailingForecast(values, o, w, kind, rolling)));
  const validBest = validScores.indexOf(Math.min(...validScores));
  const testBest = testScores.indexOf(Math.min(...testScores));
  const global = average(values, 0, values.length);
  const honestMean = score(values, test, horizon, (o) => average(values, startOf(o, kind, rolling), o + 1));
  const leakedMean = score(values, test, horizon, () => global);
  return { candidates, validScores, testScores, validBest, testBest, honestMean, leakedMean, nTest: test.length };
}

function Timeline({ origin, horizon, kind, width, globalLeak, selectionLeak, locale }: { origin: number; horizon: number; kind: WindowKind; width: number; globalLeak: boolean; selectionLeak: boolean; locale: Locale }) {
  const { sx, sy } = usePlot();
  const start = startOf(origin, kind, width);
  const rect = (from: number, to: number, y: number, color: string, opacity = 1) => <rect x={r2(sx(from))} y={r2(sy(y + 0.23))} width={r2(sx(to) - sx(from))} height={r2(sy(y - 0.23) - sy(y + 0.23))} fill={color} fillOpacity={opacity} rx="2" />;
  return <g>
    <g fill="var(--ink-2)" fontSize="10" aria-hidden="true">
      <text x={r2(sx(-2))} y={r2(sy(2.55) + 3)} textAnchor="end">{locale === 'en' ? 'Fit' : 'Ajuste'}</text>
      <text x={r2(sx(-2))} y={r2(sy(1.55) + 3)} textAnchor="end">{locale === 'en' ? 'Horizon' : 'Horizonte'}</text>
      <text x={r2(sx(-2))} y={r2(sy(0.55) + 3)} textAnchor="end">{locale === 'en' ? 'Selection' : 'Selección'}</text>
      {[0, 36, 72, 108, 144].map((v) => <text key={v} x={r2(sx(v))} y={r2(sy(-0.1))} textAnchor="middle">{v}</text>)}
    </g>
    {rect(start, origin + 1, 2.55, 'var(--viz-1)', 0.85)}
    {globalLeak && rect(origin + 1, N, 2.55, 'var(--viz-2)', 0.3)}
    {rect(origin + 1, origin + horizon + 1, 1.55, 'var(--viz-3)', 0.9)}
    {rect(VALID_START + 1, CUT, 0.55, 'var(--viz-1)', 0.45)}
    {selectionLeak && rect(CUT, N, 0.55, 'var(--viz-2)', 0.3)}
    <line x1={r2(sx(origin + 1))} x2={r2(sx(origin + 1))} y1={r2(sy(2.9))} y2={r2(sy(1.2))} stroke="var(--ink-2)" strokeWidth="1" strokeDasharray="4 3" />
  </g>;
}

/** Distingue ventanas de pronóstico y mide dos fugas con datos generados reproducibles. */
export default function RollingOriginDiagram({ locale = 'es' }: { locale?: Locale } = {}) {
  const en = locale === 'en'; const tr = (text: string) => en ? (english[text] ?? text) : text;
  const [kind, setKind] = useState<WindowKind>('expansiva');
  const [rolling, setRolling] = useState(48);
  const [horizon, setHorizon] = useState(3);
  const [globalLeak, setGlobalLeak] = useState(false);
  const [selectionLeak, setSelectionLeak] = useState(false);
  const [seed, setSeed] = useState(INITIAL_SEED);
  const stepper = useStepper(N - horizon - CUT + 1, { interval: 350 });
  const values = useMemo(() => generateSeries(seed), [seed]);
  const result = useMemo(() => evaluate(values, horizon, kind, rolling), [values, horizon, kind, rolling]);
  const origin = Math.min(CUT - 1 + stepper.step, N - horizon - 1);
  const forecastWidth = result.candidates[selectionLeak ? result.testBest : result.validBest];
  const currentForecast = trailingForecast(values, origin, forecastWidth, kind, rolling);
  const actual: Vec2[] = values.map((value, t) => [t + 1, value]);
  const forecast: Vec2[] = Array.from({ length: horizon }, (_, i) => [origin + 2 + i, currentForecast]);
  const prediction = horizon === 1 ? [[origin + 1, currentForecast], ...forecast] as Vec2[] : forecast;
  return <Widget locale={locale} layout="bottom" hint={tr("Reproduce los orígenes, cambia la ventana y activa cada fuga para medir su efecto en la misma prueba.")}
    onReset={() => { setKind('expansiva'); setRolling(48); setHorizon(3); setGlobalLeak(false); setSelectionLeak(false); setSeed(INITIAL_SEED); stepper.reset(); }}
    controls={<>
      <Segmented label={tr("Ventana de entrenamiento")} value={kind} onChange={setKind} options={[{ value: 'expansiva', label: tr("Expansiva") }, { value: 'deslizante', label: tr("Deslizante") }]} />
      {kind === 'deslizante' && <Slider label={tr("Longitud de ventana")} value={rolling} min={24} max={72} step={6} onChange={setRolling} />}
      <Slider label={tr("Horizonte H")} value={horizon} min={1} max={6} step={1} onChange={setHorizon} />
      <Toggle label={tr("Normalizar con toda la serie")} checked={globalLeak} onChange={setGlobalLeak} />
      <Toggle label={tr("Elegir ventana mirando prueba")} checked={selectionLeak} onChange={setSelectionLeak} />
      <Button onClick={() => setSeed((old) => old + 1)}>{""}{tr("Nueva serie")}{""}</Button>
      <Player locale={locale} stepper={stepper} label={(step) => `${en ? "Origin" : "Origen"} ${CUT + step}`} />
    </>}
    readouts={<>
      <Readout label={tr("Última observación disponible")} value={String(origin + 1)} />
      <Readout label={tr("Primera fecha a predecir")} value={String(origin + 2)} />
      <Readout label={tr("Orígenes de prueba")} value={String(result.nTest)} />
      <Readout label={tr("Ventana elegida en validación")} value={String(result.candidates[result.validBest])} />
      <Readout label={tr("ECM de esa ventana en prueba")} value={num(result.testScores[result.validBest], 3)} />
      {selectionLeak && <Readout label={tr("ECM tras elegir con prueba")} value={num(result.testScores[result.testBest], 3)} />}
      <Readout label={tr("ECM de media entrenada")} value={num(result.honestMean, 3)} />
      {globalLeak && <Readout label={tr("ECM de media global con fuga")} value={num(result.leakedMean, 3)} />}
      <Readout label={tr("Semilla")} value={String(seed)} />
    </>}>
    <p style={{ color: 'var(--ink-2)', fontSize: 'var(--text-sm)' }}>{""}{tr("La serie tiene 144 observaciones sintéticas: un AR(1) gaussiano con coeficiente 0,65, tendencia 0,012t, una oscilación de periodo 12 y un salto de 1,5 desde la observación 111. La semilla fija determina la muestra; los datos futuros se muestran solo para inspeccionar el experimento.")}{""}</p>
    <p style={{ color: 'var(--ink-2)', fontSize: 'var(--text-sm)' }}>{""}{tr("En cada origen, la ventana termina en la última observación disponible. El horizonte contiene los siguientes H datos. Para elegir una media móvil entre 3, 6, 12 y 24 observaciones, la validación usa orígenes anteriores y termina antes de la prueba; se comparan exactamente los mismos orígenes y horizontes en cada puntuación.")}{""}</p>
    <Plot x={[-28, N + 14]} y={[-0.32, 3.15]} equal={false} axes={false} grid={false} height={155} margin={{ left: 8, right: 8, top: 8, bottom: 8 }} ariaLabel={tr("Ventana de ajuste, horizonte y tramo utilizado para seleccionar el modelo")}>
      <Timeline locale={locale} origin={origin} horizon={horizon} kind={kind} width={rolling} globalLeak={globalLeak} selectionLeak={selectionLeak} />
    </Plot>
    <Legend items={[{ label: tr("Datos disponibles y validación previa"), color: 'var(--viz-1)', kind: 'area' }, { label: tr("Horizonte por predecir"), color: 'var(--viz-3)', kind: 'area' }, ...(globalLeak || selectionLeak ? [{ label: tr("Datos futuros usados indebidamente"), color: 'var(--viz-2)', kind: 'area' as const }] : [])]} />
    <LineChart series={[{ name: tr("Serie completa, solo inspección"), points: actual, color: 'var(--ink-2)' }, { name: `${en ? "Forecast with window" : "Pronóstico con ventana"} ${forecastWidth}`, points: prediction, color: 'var(--viz-1)' }]} x={{ label: tr("Observación"), domain: [1, N] }} marker={origin + 1} height={220} hover={false} endDots={false} />
    <p style={{ color: 'var(--ink-2)', fontSize: 'var(--text-sm)' }}>{""}{tr("Normalización: un modelo deliberadamente sencillo predice cero en la escala centrada. Si se centra con la media del entrenamiento, al invertir la transformación predice esa media; si se centra con la media de toda la serie, usa observaciones futuras y predice la media global. Ambos ECM se calculan sobre las mismas fechas de prueba. La fuga no garantiza que el ECM baje en cada muestra.")}{""}</p>
    {globalLeak && <p style={{ color: 'var(--ink-2)', fontSize: 'var(--text-sm)' }}>{""}{tr("El sombreado en el ajuste marca las observaciones posteriores al origen que se usaron indebidamente para obtener la media global. El modelo centrado es específico de este experimento: una transformación afín puede cancelarse en otros estimadores.")}{""}</p>}
    <p style={{ color: 'var(--ink-2)', fontSize: 'var(--text-sm)' }}>{""}{tr("Selección: la opción legítima elige la ventana por ECM en validación anterior y después la evalúa en prueba. La opción con fuga escoge el menor ECM entre las mismas ventanas mirando esas fechas de prueba y lo vuelve a informar allí. Por construcción, ese mínimo no supera el ECM de la ventana elegida antes, pero no es una evaluación independiente.")}{""}</p>
    <p style={{ color: 'var(--ink-2)', fontSize: 'var(--text-sm)' }}>{""}{tr("El ECM promedia todos los errores de los H horizontes y de los")}{" "}{result.nTest} {""}{tr("orígenes; una misma observación puede evaluarse desde varios orígenes. Las comparaciones de escalado y de selección son dos experimentos distintos, calculados en unidades originales y con la misma serie.")}{""}</p>
  </Widget>;
}
