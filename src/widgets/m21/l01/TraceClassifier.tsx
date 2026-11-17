import { useState } from 'react';
import { Widget, Segmented, Readout, useWidth, r2 } from '@/widgets/kit';
import traces from './patterns.json';

const descriptions = [
  {answer:'matmul', result:'Hay dos GEMM largas frente a los demás kernels. Investiga el techo de cómputo y su precisión; esta traza no mide ocupación ni demuestra saturación.'},
  {answer:'lanzamientos', result:'Aparecen muchos kernels cortos, incluidos sin/cos. Investiga sobrecarga y fusión; la carga compartida y el profiler pueden producir huecos.'},
  {answer:'entrada', result:'La anotación de espera ocupa 25.55 ms antes del entrenamiento. El ejemplo inserta esa pausa artificialmente para representar una entrada lenta.'},
];

/** Tres trazas registradas con torch.profiler en un entrenamiento lineal de juguete. */
export default function TraceClassifier() {
  const [which,setWhich]=useState('0');
  const [answer,setAnswer]=useState('');
  const [ref,w]=useWidth<HTMLDivElement>();
  const index=Number(which), trace=traces[index], info=descriptions[index];
  const end=Math.max(...trace.cpu.map(e=>e.start+e.duration),...trace.gpu.map(e=>Number(e[0])+Number(e[1])));
  const x0=60, right=12, span=Math.max(100,w-x0-right);
  const x=(v:number)=>r2(x0+span*v/end);
  return <Widget hint="Escoge una hipótesis y contrástala con la explicación. Las duraciones cortas se ensanchan para que sean visibles." onReset={()=>{setWhich('0');setAnswer('');}}
    controls={<><Segmented label="Traza" value={which} options={[{value:'0',label:'A'},{value:'1',label:'B'},{value:'2',label:'C'}]} onChange={v=>{setWhich(v);setAnswer('');}} />
      <Segmented label="Primera hipótesis" value={answer} options={[{value:'matmul',label:'Cómputo'},{value:'lanzamientos',label:'Lanzamientos'},{value:'entrada',label:'Entrada'}]} onChange={setAnswer} /></>}
    readouts={<><Readout label="Eventos GPU" value={String(trace.gpu.length)} /><Readout label="Ventana" value={`${(end/1000).toFixed(2)} ms`} /></>}>
    <div ref={ref} style={{width:'100%',minWidth:0}}>
      <svg width={w} height={158} role="img" aria-label="Cronología registrada de actividad CPU y eventos GPU">
        <text x="4" y="46" fill="var(--ink-2)" fontSize="12">CPU</text>
        <text x="4" y="96" fill="var(--ink-2)" fontSize="12">GPU</text>
        {trace.cpu.map((e,i)=><rect key={i} x={x(e.start)} y="31" width={Math.max(1,r2(span*e.duration/end))} height="22" rx="2" fill={e.name.startsWith('espera')?'var(--viz-3)':'var(--viz-1)'} />)}
        {trace.gpu.map(([start,duration,kind],i)=><rect key={i} x={x(Number(start))} y="81" width={Math.max(1,r2(span*Number(duration)/end))} height="22" fill={kind==='gemm'?'var(--viz-2)':'var(--viz-4)'} />)}
        <line x1={x0} y1="125" x2={w-right} y2="125" stroke="var(--viz-axis)" />
        <text x={x0} y="145" fill="var(--ink-2)" fontSize="11">0</text>
        <text x={w-right} y="145" textAnchor="end" fill="var(--ink-2)" fontSize="11">{(end/1000).toFixed(2)} ms</text>
      </svg>
      <p><span style={{color:'var(--viz-1)'}}>■</span> CPU: entrenamiento; <span style={{color:'var(--viz-3)'}}>■</span> CPU: espera artificial; <span style={{color:'var(--viz-2)'}}>■</span> GPU: GEMM; <span style={{color:'var(--viz-4)'}}>■</span> GPU: otros eventos.</p>
      {answer && <p aria-live="polite"><strong>{answer===info.answer?'Hipótesis coherente.':'Prueba otra hipótesis.'}</strong> {info.result}</p>}
    </div>
  </Widget>;
}
