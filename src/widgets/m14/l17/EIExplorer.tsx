import type { Locale } from '@/lib/i18n';
import { useState } from 'react';
import { Widget, Plot, FunctionGraph, Region, Segment, Slider, Readout, Legend, num } from '@/widgets/kit';
import { logEI } from './lib';
import {useWidgetLocale} from '@/widgets/kit/locale';

/** Separa la región de mejora de su magnitud esperada, en minimización. */
export default function EIExplorer({ locale: localeOverride }: { locale?: Locale } = {}) {
  const en=useWidgetLocale(localeOverride)==='en';
  const [mu, setMu] = useState(0.5);
  const [sigma, setSigma] = useState(1);
  const [best, setBest] = useState(0);
  const log = logEI(mu, sigma, best);
  const value = Math.exp(log);
  const pdf = (x: number) => Math.exp(-0.5*((x-mu)/sigma)**2)/(sigma*Math.sqrt(2*Math.PI));
  const ymax = 1.2/(sigma*Math.sqrt(2*Math.PI));
  return <Widget locale={localeOverride} hint={en?'Move mean, standard deviation and best value. Try a high mean and small deviation to see EI underflow.':'Mueve media, desviación y mejor valor. Prueba media alta y desviación pequeña para ver el subdesbordamiento de EI.'} onReset={() => { setMu(0.5); setSigma(1); setBest(0); }}
    controls={<><Slider label={en?'Predictive mean':'Media predictiva'} value={mu} min={-4} max={4} step={0.1} onChange={setMu} /><Slider label={en?'Predictive standard deviation':'Desviación predictiva'} value={sigma} min={0.05} max={2} step={0.05} onChange={setSigma} /><Slider label={en?'Current best value':'Mejor valor actual'} value={best} min={-4} max={4} step={0.1} onChange={setBest} /></>}
    readouts={<><Readout label="EI" value={value === 0 ? (en?'0 (underflow)':'0 (subdesbordamiento)') : value < 0.001 ? value.toExponential(3) : num(value, 4)} /><Readout label="log EI" value={num(log, 2)} /></>}>
    <Legend items={[{ label: en?'Predictive density':'Densidad predictiva', color: 'var(--viz-1)', kind: 'line' }, { label: en?'Improving values':'Valores que mejoran', color: 'var(--viz-2)', kind: 'area' }, { label: en?'Best value':'Mejor valor', color: 'var(--ink-2)', kind: 'dash' }]} />
    <Plot x={[-6, 6]} y={[0, ymax]} equal={false} height={260} xLabel={en?'Function value':'Valor de la función'} ariaLabel={en?'Predictive distribution and improvement region':'Distribución predictiva y región de mejora'}>
      <Region f={pdf} a={-6} b={best} color="var(--viz-2)" opacity={0.2} />
      <FunctionGraph f={pdf} color="var(--viz-1)" samples={250} />
      <Segment from={[best, 0]} to={[best, ymax]} color="var(--ink-2)" dashed />
    </Plot>
  </Widget>;
}
