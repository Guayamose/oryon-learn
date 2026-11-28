import type { Locale } from '@/lib/i18n';
import { useWidgetLocale } from '@/widgets/kit/locale';
import { useMemo, useState } from 'react';
import { Widget, Slider, Button, Readout, LineChart, num } from '@/widgets/kit';
import { sample, erm, risk } from './lib';

/** Memorización frente a umbrales en una distribución continua conocida. */
export default function MemorizerTrap({ locale }: { locale?: Locale } = {}) {
  const en = useWidgetLocale(locale) === 'en';
  const tr = (spanish: string, english: string) => en ? english : spanish;
  const [n, setN] = useState(50);
  const [seed, setSeed] = useState(29);
  const data = useMemo(() => sample(seed, 200), [seed]);
  const curve = useMemo(() => Array.from({length: 20}, (_, i) => {
    const k = (i + 1) * 10, e = erm(data.slice(0, k));
    return { k, empirical: e.err, trueRisk: risk(e.t) };
  }), [data]);
  const current = erm(data.slice(0, n));
  return <Widget locale={locale} onReset={() => {setN(50); setSeed(29);}} hint={tr("Añade ejemplos y cambia la muestra. El memorizador acierta los datos vistos, pero fuera de ellos siempre predice 0.", "Add examples and change the sample. The memorizer gets the seen data right, but always predicts 0 elsewhere.")}
    controls={<><Slider label={tr("Número de ejemplos", "Number of examples")} min={10} max={200} step={10} value={n} onChange={setN} /><Button onClick={() => setSeed(s => s + 1)}>{tr("Nueva muestra", "New sample")}</Button></>}
    readouts={<><Readout label={tr("Memorizador: error de entrenamiento", "Memorizer: training error")} value="0" /><Readout label={tr("Memorizador: riesgo poblacional", "Memorizer: population risk")} value="0.500" /><Readout label={tr("Umbral: error de entrenamiento", "Threshold: training error")} value={num(current.err, 3)} /><Readout label={tr("Umbral: riesgo poblacional", "Threshold: population risk")} value={num(risk(current.t), 3)} emphasis /></>}>
    <LineChart height={260} marker={n} series={[{name:tr("memorizador, población", "memorizer, population"),points:[[10,0.5],[200,0.5]],color:'var(--viz-8)'},{name:tr("umbral, población", "threshold, population"),points:curve.map(p => [p.k,p.trueRisk] as [number, number]),color:'var(--viz-1)'},{name:tr("umbral, entrenamiento", "threshold, training"),points:curve.map(p => [p.k,p.empirical] as [number, number]),color:'var(--viz-3)'}]} x={{label:'n',domain:[10,200]}} y={{label:tr("riesgo 0-1", "0-1 risk"),domain:[0,1]}} />
  </Widget>;
}
