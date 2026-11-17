import { useState } from 'react';
import { Widget, Slider, Readout, BarChart, num } from '@/widgets/kit';

/** Calcula un presupuesto idealizado de cómputo y tiempo sin sobrecostes. */
export default function Budget() {
  const [n,setN] = useState(7);
  const [d,setD] = useState(2);
  const [g,setG] = useState(1024);
  const [mfu,setMfu] = useState(40);
  const flops = 6*n*1e9*d*1e12;
  const days = flops/(g*989e12*(mfu/100)*86400);
  return <Widget hint="Cambia el número de GPUs y la MFU. El tiempo es una estimación sin fallos ni gastos adicionales." onReset={() => {setN(7);setD(2);setG(1024);setMfu(40);}}
    controls={<><Slider label="Parámetros, miles de millones" value={n} min={1} max={70} step={1} onChange={setN} /><Slider label="Tokens, billones" value={d} min={0.1} max={5} step={0.1} onChange={setD} /><Slider label="GPUs" value={g} min={64} max={2048} step={64} onChange={setG} /><Slider label="MFU (%)" value={mfu} min={5} max={80} step={5} onChange={setMfu} /></>}
    readouts={<><Readout label="FLOPs estimados" value={flops.toExponential(2)} /><Readout label="Días" value={num(days,2)} emphasis /><Readout label="GPU-días" value={num(days*g,0)} /></>}>
    <BarChart data={[{label:'Peso',value:2*n},{label:'Grad.',value:2*n},{label:'Maestro',value:4*n},{label:'Momentos',value:8*n}]} y={{label:'GB, decimales'}} height={250} />
  </Widget>;
}
