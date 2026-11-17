import { useState } from 'react';
import { Widget, Plot, FunctionGraph, Region, Segment, Slider, Readout, Legend, num } from '@/widgets/kit';
import { logEI } from './lib';

/** Separa la región de mejora de su magnitud esperada, en minimización. */
export default function EIExplorer() {
  const [mu, setMu] = useState(0.5);
  const [sigma, setSigma] = useState(1);
  const [best, setBest] = useState(0);
  const log = logEI(mu, sigma, best);
  const value = Math.exp(log);
  const pdf = (x: number) => Math.exp(-0.5*((x-mu)/sigma)**2)/(sigma*Math.sqrt(2*Math.PI));
  const ymax = 1.2/(sigma*Math.sqrt(2*Math.PI));
  return <Widget hint="Mueve media, desviación y mejor valor. Prueba media alta y desviación pequeña para ver el subdesbordamiento de EI." onReset={() => { setMu(0.5); setSigma(1); setBest(0); }}
    controls={<><Slider label="Media predictiva" value={mu} min={-4} max={4} step={0.1} onChange={setMu} /><Slider label="Desviación predictiva" value={sigma} min={0.05} max={2} step={0.05} onChange={setSigma} /><Slider label="Mejor valor actual" value={best} min={-4} max={4} step={0.1} onChange={setBest} /></>}
    readouts={<><Readout label="EI" value={value === 0 ? '0 (subdesbordamiento)' : value < 0.001 ? value.toExponential(3) : num(value, 4)} /><Readout label="log EI" value={num(log, 2)} /></>}>
    <Legend items={[{ label: 'Densidad predictiva', color: 'var(--viz-1)', kind: 'line' }, { label: 'Valores que mejoran', color: 'var(--viz-2)', kind: 'area' }, { label: 'Mejor valor', color: 'var(--ink-2)', kind: 'dash' }]} />
    <Plot x={[-6, 6]} y={[0, ymax]} equal={false} height={260} xLabel="Valor de la función" ariaLabel="Distribución predictiva y región de mejora">
      <Region f={pdf} a={-6} b={best} color="var(--viz-2)" opacity={0.2} />
      <FunctionGraph f={pdf} color="var(--viz-1)" samples={250} />
      <Segment from={[best, 0]} to={[best, ymax]} color="var(--ink-2)" dashed />
    </Plot>
  </Widget>;
}
