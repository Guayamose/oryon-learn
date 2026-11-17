import { useMemo, useState } from 'react';
import { Widget, Slider, Button, Readout, LineChart, num } from '@/widgets/kit';
import { sample, risk, erm } from './lib';

/** Contraste entre riesgo poblacional conocido y escalera empírica del umbral. */
export default function EmpiricalRisk() {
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
  return <Widget onReset={() => { setN(40); setSeed(7); }} hint="Cambia n y toma otra muestra. La escalera se minimiza en el umbral elegido; compara su valor con el riesgo de esa misma regla."
    controls={<><Slider label="Tamaño de muestra n" min={10} max={200} step={10} value={n} onChange={setN} /><Button onClick={() => setSeed(s => s + 1)}>Nueva muestra</Button></>}
    readouts={<><Readout label="Umbral ERM" value={num(chosen.t, 3)} /><Readout label="Riesgo empírico de ERM" value={num(chosen.err, 3)} /><Readout label="Riesgo poblacional de ERM" value={num(risk(chosen.t), 3)} /><Readout label="Brecha de esta muestra" value={num(risk(chosen.t) - chosen.err, 3)} emphasis /></>}>
    <LineChart height={280} series={[{name:'riesgo poblacional',points:curve,color:'var(--ink-2)'},{name:'riesgo empírico',points:empirical,color:'var(--viz-1)'}]} x={{label:'umbral t',domain:[0,1]}} y={{label:'riesgo 0-1',domain:[0,1]}} />
  </Widget>;
}
