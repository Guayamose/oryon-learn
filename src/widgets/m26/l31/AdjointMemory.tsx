import type { Locale } from '@/lib/i18n';
import { english } from './translations';
import { useState } from 'react';
import { LineChart, Readout, Segmented, Slider, Widget, num, pct, type Vec2 } from '@/widgets/kit';
import data from './adjoint-comparison-data.json';

type Metric = 'memory' | 'time' | 'error';
const steps = [...new Set(data.rows.map((row) => row.steps))].sort((a, b) => a - b);
const average = (values: number[]) => values.reduce((a, b) => a + b, 0) / values.length;
const measurements = steps.map((count) => {
  const rows = data.rows.filter((row) => row.steps === count);
  const direct = average(rows.map((row) => row.direct_seconds));
  const adjoint = average(rows.map((row) => row.adjoint_seconds));
  return { count, directMemory: average(rows.map((row) => row.direct_peak_extra_mib)),
    adjointMemory: average(rows.map((row) => row.adjoint_peak_extra_mib)),
    timeRatio: adjoint / direct, gradientError: average(rows.map((row) => row.relative_gradient_error)),
    forwardError: Math.max(...rows.map((row) => row.max_forward_error)) };
});

/** Resultados de una medición real, no estimaciones teóricas. */
export default function AdjointMemory({ locale = 'es' }: { locale?: Locale } = {}) {
  const en = locale === 'en'; const tr = (text: string) => en ? (english[text] ?? text) : text;
  const [metric, setMetric] = useState<Metric>('memory');
  const [index, setIndex] = useState(steps.length - 1);
  const selected = measurements[index];
  const direct: Vec2[] = measurements.map((m) => [m.count, metric === 'memory' ? m.directMemory : 1]);
  const adjoint: Vec2[] = measurements.map((m) => [m.count, metric === 'memory' ? m.adjointMemory : metric === 'time' ? m.timeRatio : 100 * m.gradientError]);
  const series = metric === 'error'
    ? [{ name: tr("Error relativo del adjunto"), points: adjoint, color: 'var(--viz-3)' }]
    : [{ name: tr("Diferenciación directa"), points: direct, color: 'var(--viz-1)' },
       { name: tr("Adjunto estocástico"), points: adjoint, color: 'var(--viz-2)' }];
  const maximum = Math.max(...series.flatMap((line) => line.points.map((point) => point[1])));
  const yLabel = metric === 'memory' ? tr("Pico adicional de CUDA (MiB)") : metric === 'time' ? tr("Tiempo relativo al directo") : tr("Error relativo de gradiente (%)");
  const paragraph = { color: 'var(--ink-2)', fontSize: 'var(--text-sm)', margin: '0.55rem 0' };
  return <Widget locale={locale} layout="bottom" hint={tr("Elige una magnitud y selecciona una resolución para comparar las lecturas de la misma ejecución.")}
    onReset={() => { setMetric('memory'); setIndex(steps.length - 1); }}
    controls={<>
      <Segmented label={tr("Magnitud")} value={metric} onChange={setMetric} options={[
        { value: 'memory', label: tr("Memoria") }, { value: 'time', label: tr("Tiempo relativo") }, { value: 'error', label: tr("Error") },
      ]} />
      <Slider label={tr("Resolución del solver")} value={index} min={0} max={steps.length - 1} step={1} onChange={setIndex} format={(i) => `${steps[i]} ${en ? "steps" : "pasos"}`} />
    </>}
    readouts={<>
      <Readout label={tr("Pasos")} value={String(selected.count)} />
      <Readout label={tr("Pico directo")} value={`${num(selected.directMemory, 3)} MiB`} />
      <Readout label={tr("Pico adjunto")} value={`${num(selected.adjointMemory, 3)} MiB`} />
      <Readout label={tr("Tiempo adjunto / directo")} value={`${num(selected.timeRatio, 2)}×`} />
      <Readout label={tr("Error relativo de parámetros")} value={pct(selected.gradientError, 2)} emphasis />
      <Readout label={tr("Diferencia máxima en trayectoria final")} value={num(selected.forwardError, 6)} />
    </>}>
    <p style={paragraph}>{""}{tr("Dos mediciones por resolución de la misma EDE neuronal Itô, con Euler directo y adjunto Euler, el mismo objetivo terminal y el mismo browniano reconstruible. El gráfico muestra las medias de esas dos mediciones; menor es mejor.")}{""}</p>
    <LineChart series={series} x={{ label: tr("Pasos de Euler"), domain: [steps[0], steps[steps.length - 1]] }} y={{ label: yLabel, domain: [0, maximum * 1.1] }} height={250} marker={selected.count} hover={false} endDots />
    <p style={paragraph}>{""}{tr("La memoria es el pico adicional asignado por PyTorch en CUDA respecto a la memoria ocupada antes de integrar; no es la memoria total de la GPU ni incluye toda la memoria del proceso. Se guardaron solo los dos extremos temporales. El coste del árbol browniano y de los estados solicitados también importa.")}{""}</p>
    <p style={paragraph}>{""}{tr("El tiempo es el cociente entre los tiempos medios de adjunto y directo con sincronización; depende del dispositivo, carga y versión. No extrapoles esta relación a otro tamaño de lote, solver o problema. En esta ejecución hay un solo modelo y una realización browniana por resolución; no es una distribución de errores.")}{""}</p>
    <p style={paragraph}>{""}{tr("El error compara el vector de gradientes de parámetros con el de diferenciación directa del solver discreto. El adjunto integra una ecuación hacia atrás y no tiene por qué coincidir exactamente con ese gradiente a paso finito. Compartir la semilla y el árbol reconstruible es imprescindible para la comparación emparejada.")}{""}</p>
  </Widget>;
}
