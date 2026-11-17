import { useState } from 'react';
import { Widget, Select, Readout, LineChart, num } from '@/widgets/kit';
import traces from './sac_traces.json';

type Mode = keyof typeof traces;
export default function AlphaTrace() {
  const [mode, setMode] = useState<Mode>('menos3');
  const rows = traces[mode];
  const last = rows[rows.length - 1];
  return <Widget hint="Selecciona el objetivo y compara las trazas. Son ejecuciones cortas, con una sola semilla."
    onReset={() => setMode('menos3')}
    controls={<Select label="Entropía objetivo" value={mode} onChange={setMode}
      options={[{value:'menos3',label:'−3'}, {value:'mas3',label:'+3 (inviable)'}]} />}
    readouts={<><Readout label="α final" value={num(last.alpha,3)} />
      <Readout label="Entropía estimada final" value={num(last.entropy,3)} />
      <Readout label="Retorno medio final" value={num(last.mean_return,2)} /></>}>
    <LineChart series={[{name:'α',points:rows.map(r => [r.step,r.alpha] as [number,number]),color:'var(--viz-1)'}]}
      x={{label:'transiciones',domain:[256,1024]}} y={{label:'temperatura α'}} height={170} />
    <LineChart series={[{name:'Entropía estimada',points:rows.map(r => [r.step,r.entropy] as [number,number]),color:'var(--viz-2)'},
      {name:'Objetivo',points:rows.map(r => [r.step,r.target_entropy] as [number,number]),color:'var(--ink-2)'}]}
      x={{label:'transiciones',domain:[256,1024]}} y={{label:'entropía'}} height={170} />
    <LineChart series={[{name:'Retorno de evaluación',points:rows.map(r => [r.step,r.mean_return] as [number,number]),color:'var(--viz-3)'}]}
      x={{label:'transiciones',domain:[256,1024]}} y={{label:'retorno bruto'}} height={170} />
  </Widget>;
}

