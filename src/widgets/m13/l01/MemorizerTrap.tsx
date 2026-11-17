import { useMemo, useState } from 'react';
import { Widget, Slider, Button, Readout, LineChart, num } from '@/widgets/kit';
import { sample, erm, risk } from './lib';

/** Memorización frente a umbrales en una distribución continua conocida. */
export default function MemorizerTrap() {
  const [n, setN] = useState(50);
  const [seed, setSeed] = useState(29);
  const data = useMemo(() => sample(seed, 200), [seed]);
  const curve = useMemo(() => Array.from({length: 20}, (_, i) => {
    const k = (i + 1) * 10, e = erm(data.slice(0, k));
    return { k, empirical: e.err, trueRisk: risk(e.t) };
  }), [data]);
  const current = erm(data.slice(0, n));
  return <Widget onReset={() => {setN(50); setSeed(29);}} hint="Añade ejemplos y cambia la muestra. El memorizador acierta los datos vistos, pero fuera de ellos siempre predice 0."
    controls={<><Slider label="Número de ejemplos" min={10} max={200} step={10} value={n} onChange={setN} /><Button onClick={() => setSeed(s => s + 1)}>Nueva muestra</Button></>}
    readouts={<><Readout label="Memorizador: error de entrenamiento" value="0" /><Readout label="Memorizador: riesgo poblacional" value="0.500" /><Readout label="Umbral: error de entrenamiento" value={num(current.err, 3)} /><Readout label="Umbral: riesgo poblacional" value={num(risk(current.t), 3)} emphasis /></>}>
    <LineChart height={260} marker={n} series={[{name:'memorizador, población',points:[[10,0.5],[200,0.5]],color:'var(--viz-8)'},{name:'umbral, población',points:curve.map(p => [p.k,p.trueRisk] as [number, number]),color:'var(--viz-1)'},{name:'umbral, entrenamiento',points:curve.map(p => [p.k,p.empirical] as [number, number]),color:'var(--viz-3)'}]} x={{label:'n',domain:[10,200]}} y={{label:'riesgo 0-1',domain:[0,1]}} />
  </Widget>;
}
