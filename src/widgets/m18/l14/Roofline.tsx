import { useState } from 'react';
import { Widget, Slider, Segmented, Readout, LineChart, num } from '@/widgets/kit';

/** Sitúa dos cuentas ideales de intensidad sobre un techo de cálculo y ancho de banda. */
export default function Roofline() {
  const [phase,setPhase] = useState('decode');
  const [rows,setRows] = useState(8);
  const [T,setT] = useState(2048);
  const d=4096, dk=64, peak=18000, bandwidth=205;
  const linear=(2*rows*d*d)/(2*(d*d+2*rows*d));
  const attention=phase==='decode' ? (4*T*dk)/(2*(2*T*dk+2*dk)) : (4*T*T*dk)/(2*(4*T*T+4*T*dk));
  const roof=(x:number)=>Math.min(peak,bandwidth*x);
  const curve=Array.from({length:101},(_,i)=>{const x=10**(-1+i*4/100);return [x,roof(x)] as [number,number];});
  return <Widget hint="Mueve las filas y el contexto. Los puntos son cotas del modelo, no rendimientos medidos de esos kernels." onReset={() => {setPhase('decode');setRows(8);setT(2048);}}
    controls={<><Segmented label="Fase" value={phase} onChange={setPhase} options={[{value:'decode',label:'Decodificar'},{value:'prefill',label:'Prefill'}]} /><Slider label="Filas de la matmul" value={rows} min={1} max={512} step={1} onChange={setRows} /><Slider label="Contexto T" value={T} min={128} max={8192} step={128} onChange={setT} /></>}
    readouts={<><Readout label="Intensidad lineal, FLOP/byte" value={num(linear,2)} /><Readout label="Intensidad atención, FLOP/byte" value={num(attention,2)} /><Readout label="Punto de cruce" value={`${num(peak/bandwidth,1)} FLOP/byte`} /></>}>
    <LineChart series={[{name:'Techo supuesto',points:curve,color:'var(--ink-2)'},{name:'Lineal',points:[[linear,roof(linear)]],color:'var(--viz-1)'},{name:'Atención',points:[[attention,roof(attention)]],color:'var(--viz-2)'}]} x={{label:'FLOP por byte',log:true,domain:[0.1,1000]}} y={{label:'GFLOP/s, cota',log:true,domain:[10,20000]}} height={280} />
  </Widget>;
}
