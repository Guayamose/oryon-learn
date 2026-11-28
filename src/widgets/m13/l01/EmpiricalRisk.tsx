import type { Locale } from '@/lib/i18n';
import { useWidgetLocale } from '@/widgets/kit/locale';
import { useMemo, useState } from 'react';
import { Widget, Slider, Button, Readout, LineChart, num } from '@/widgets/kit';
import { sample, risk, erm } from './lib';

/** Contraste entre riesgo poblacional conocido y escalera empírica del umbral. */
export default function EmpiricalRisk({ locale }: { locale?: Locale } = {}) {
  const en = useWidgetLocale(locale) === 'en';
  const tr = (spanish: string, english: string) => en ? english : spanish;
  const [n, setN] = useState(40);
  const [seed, setSeed] = useState(7);
  const data = useMemo(() => sample(seed, n), [seed, n]);
  const chosen = erm(data);
  const positions = [0, ...data.map(s => s.x).sort((a, b) => a - b), 1];
  const empirical = positions.flatMap((x, i) => {
    if (i === positions.length - 1) return [];
    const value = data.reduce((sum, p) => sum + ((p.x >= (x + positions[i + 1]) / 2 ? 1 : 0) !== p.y ? 1 : 0), 0) / n;
    return [[x, value], [positions[i + 1], value]] as [number, number][];
  });
  const curve = Array.from({ length: 101 }, (_, i) => [i / 100, risk(i / 100)] as [number, number]);
  return <Widget locale={locale} onReset={() => { setN(40); setSeed(7); }} hint={tr("Cambia n y toma otra muestra. La escalera se minimiza en el umbral elegido; compara su valor con el riesgo de esa misma regla.", "Change n and draw another sample. The step curve is minimized at the selected threshold; compare its value with that rule's risk.")}
    controls={<><Slider label={tr("Tamaño de muestra n", "Sample size n")} min={10} max={200} step={10} value={n} onChange={setN} /><Button onClick={() => setSeed(s => s + 1)}>{tr("Nueva muestra", "New sample")}</Button></>}
    readouts={<><Readout label={tr("Umbral ERM", "ERM threshold")} value={num(chosen.t, 3)} /><Readout label={tr("Riesgo empírico de ERM", "ERM empirical risk")} value={num(chosen.err, 3)} /><Readout label={tr("Riesgo poblacional de ERM", "ERM population risk")} value={num(risk(chosen.t), 3)} /><Readout label={tr("Brecha de esta muestra", "Gap for this sample")} value={num(risk(chosen.t) - chosen.err, 3)} emphasis /></>}>
    <LineChart height={280} series={[{name:tr("riesgo poblacional", "population risk"),points:curve,color:'var(--ink-2)'},{name:tr("riesgo empírico", "empirical risk"),points:empirical,color:'var(--viz-1)'}]} x={{label:tr("umbral t", "threshold t"),domain:[0,1]}} y={{label:tr("riesgo 0-1", "0-1 risk"),domain:[0,1]}} />
  </Widget>;
}
