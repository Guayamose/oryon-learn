import type { Locale } from '@/lib/i18n';
import { english } from './translations';
import { useMemo, useState } from 'react';
import { Button, Curve, Legend, Plot, Readout, Segment, Slider, Widget, num, r2, rng, usePlot, type Vec2 } from '@/widgets/kit';

const N = 256;
const HISTORY = 16;
const INITIAL_SEED = 2614;

/** Multiplica dos filtros finitos en el orden de retardos. */
function convolution(a: number[], b: number[]): number[] {
  const out = Array(a.length + b.length - 1).fill(0) as number[];
  for (let i = 0; i < a.length; i++) for (let j = 0; j < b.length; j++) out[i + j] += a[i] * b[j];
  return out;
}

/** (1+B)/2 repetido y (1−B) repetido; normalizado para mantener varianza unitaria. */
function coefficients(smooth: number, difference: number): number[] {
  let a = [1];
  for (let i = 0; i < smooth; i++) a = convolution(a, [0.5, 0.5]);
  for (let i = 0; i < difference; i++) a = convolution(a, [1, -1]);
  const scale = Math.sqrt(a.reduce((sum, v) => sum + v * v, 0));
  return a.map((v) => v / scale);
}

function TickLabels({ xTicks, yTicks, xAt, bottom, digits = 2 }: { xTicks: number[]; yTicks: number[]; xAt: number; bottom: number; digits?: number }) {
  const { sx, sy } = usePlot();
  return <g aria-hidden="true" fill="var(--ink-2)" fontSize="10">
    {xTicks.map((x) => <text key={'x' + x} x={r2(sx(x))} y={r2(sy(bottom))} textAnchor="middle">{num(x, digits)}</text>)}
    {yTicks.map((y) => <text key={'y' + y} x={r2(sx(xAt) - 6)} y={r2(sy(y) + 3)} textAnchor="end">{num(y, 1)}</text>)}
  </g>;
}

export default function SlutskyEffect({ locale = 'es' }: { locale?: Locale } = {}) {
const en = locale === 'en'; const tr = (text: string) => en ? (english[text] ?? text) : text;

  const [smooth, setSmooth] = useState(5);
  const [difference, setDifference] = useState(1);
  const [seed, setSeed] = useState(INITIAL_SEED);
  const innovations = useMemo(() => {
    const random = rng(seed);
    return Array.from({ length: N + HISTORY }, () => random.normal());
  }, [seed]);
  const a = useMemo(() => coefficients(smooth, difference), [smooth, difference]);
  const original = innovations.slice(HISTORY);
  const filtered = original.map((_, t) => a.reduce((sum, weight, k) => sum + weight * innovations[HISTORY + t - k], 0));
  const response = Array.from({ length: 251 }, (_, i) => {
    const f = i / 500;
    let re = 0, im = 0;
    a.forEach((weight, k) => { re += weight * Math.cos(2 * Math.PI * f * k); im -= weight * Math.sin(2 * Math.PI * f * k); });
    return [f, re * re + im * im] as Vec2;
  });
  const peak = response.reduce((best, point) => point[1] > best[1] ? point : best);
  const high = Math.max(1, peak[1]) * 1.1;
  const subset = 120;
  const maxPath = Math.max(1, ...original.slice(0, subset).map(Math.abs), ...filtered.slice(0, subset).map(Math.abs)) * 1.2;
  const originalPoints: Vec2[] = original.slice(0, subset).map((value, i) => [i + 1, value]);
  const filteredPoints: Vec2[] = filtered.slice(0, subset).map((value, i) => [i + 1, value]);
  return <Widget locale={locale} layout="bottom" hint={tr("Añade sumas y diferencias y compara el mismo ruido antes y después del filtro.")} onReset={() => { setSmooth(5); setDifference(1); setSeed(INITIAL_SEED); }} controls={<>
    <Slider label={tr("Sumas suavizadoras")} value={smooth} min={0} max={8} step={1} onChange={setSmooth} />
    <Slider label={tr("Diferencias")} value={difference} min={0} max={4} step={1} onChange={setDifference} />
    <Button onClick={() => setSeed((old) => old + 1)}>{""}{tr("Nuevas innovaciones")}{""}</Button>
  </>} readouts={<>
    <Readout label={tr("Coeficientes del filtro")} value={String(a.length)} />
    <Readout label={tr("Frecuencia de máximo en la malla")} value={num(peak[0], 3) + tr(" ciclos/muestra")} />
    <Readout label={tr("Ganancia máxima")} value={num(peak[1], 3)} />
    <Readout label={tr("Varianza teórica de salida")} value="1" />
    <Readout label={tr("Semilla")} value={String(seed)} />
  </>}>
    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 290px), 1fr))', gap: '0.8rem' }}>
      <div style={{ minWidth: 0 }}>
        <p style={{ color: 'var(--ink-2)', fontSize: 'var(--text-sm)' }}>{""}{tr("Los primeros 120 valores")}{""}</p>
        <Plot x={[-20, 132]} y={[-maxPath * 1.4, maxPath]} height={230} axes={false} equal={false} grid="major" ariaLabel={tr("Ruido original y ruido filtrado en el tiempo")}>
          <TickLabels xTicks={[20, 40, 60, 80, 100, 120]} yTicks={[-maxPath / 2, 0, maxPath / 2]} xAt={1} bottom={-maxPath * 1.26} digits={0} />
          <Curve points={originalPoints} color="var(--viz-1)" width={1.1} dashed />
          <Curve points={filteredPoints} color="var(--viz-3)" width={2} />
        </Plot>
        <div style={{ textAlign: 'center', color: 'var(--ink-2)', fontSize: 'var(--text-sm)' }}>{""}{tr("Tiempo en muestras")}{""}</div>
      </div>
      <div style={{ minWidth: 0 }}>
        <p style={{ color: 'var(--ink-2)', fontSize: 'var(--text-sm)' }}>{""}{tr("Ganancia espectral exacta")}{""}</p>
        <Plot x={[-0.1, 0.52]} y={[-0.2 * high, high]} height={230} axes={false} equal={false} grid="major" ariaLabel={tr("Ganancia del filtro frente a frecuencia")}>
          <TickLabels xTicks={[0, 0.1, 0.2, 0.3, 0.4, 0.5]} yTicks={[0, high / 2, 0.9 * high]} xAt={0} bottom={-0.14 * high} />
          <Segment from={[0, 1]} to={[0.5, 1]} color="var(--viz-1)" width={1.4} dashed />
          <Curve points={response} color="var(--viz-3)" width={2.2} />
        </Plot>
        <div style={{ textAlign: 'center', color: 'var(--ink-2)', fontSize: 'var(--text-sm)' }}>{""}{tr("Frecuencia en ciclos por muestra")}{""}</div>
      </div>
    </div>
    <Legend items={[{ label: tr("Ruido original / ganancia 1"), color: 'var(--viz-1)', kind: 'dash' }, { label: tr("Salida / ganancia del filtro"), color: 'var(--viz-3)', kind: 'line' }]} />
    <p style={{ color: 'var(--ink-2)', fontSize: 'var(--text-sm)', margin: '0.6rem 0.4rem' }}>
      {"\n      "}{tr("El ruido es normal independiente de varianza uno. El filtro finito es A(B)=c·[(1+B)/2]ˢ(1−B)ᵈ, con c elegido para que la suma de cuadrados de los coeficientes sea uno. Por eso la salida también tiene varianza teórica uno: el gráfico muestra cómo se redistribuye esa varianza en frecuencia. La curva es |A(e⁻ⁱω)|², con ω=2πf; no es una estimación tomada de la trayectoria.")}{"\n    "}</p>
    <p style={{ color: 'var(--ink-2)', fontSize: 'var(--text-sm)', margin: '0.4rem' }}>
      {"\n      "}{tr("La frecuencia indicada es el máximo en una malla de 251 puntos; puede estar en un extremo. La misma secuencia se filtra en cada ajuste y se incluye historial anterior para evitar ceros iniciales. Las ondas son una consecuencia del filtro aplicado al ruido, no prueban que exista un oscilador externo.")}{"\n    "}</p>
  </Widget>;
}
