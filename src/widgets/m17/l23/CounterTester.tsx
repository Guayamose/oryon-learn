import {useMemo,useState} from 'react';
import {Widget,Slider,Segmented,LineChart,Readout,num} from '@/widgets/kit';
import data from './counter-recorded.json';
import {infer} from './counterMath';

export default function CounterTester(){
 const [n,setN]=useState(20),[delta,setDelta]=useState('0');const a=n+Number(delta),b=n-Number(delta);
 const predictions=useMemo(()=>Object.fromEntries((['LSTM','GRU','Elman'] as const).map(k=>[k,infer(k,data.weights[k],a,b)])),[a,b]);
 const trace=predictions.LSTM.history,H=data.hidden;let best=0,range=0;
 for(let j=0;j<H;j++){const values=trace.map(row=>row[j]),r=Math.max(...values)-Math.min(...values);if(r>range){range=r;best=j}}
 const points=trace.map((row,t)=>[t+1,row[best]] as [number,number]);
 return <Widget layout="bottom" hint={`Pesos reales de la semilla 2301, ${data.steps} pasos; los negativos se generan con la misma longitud total que los positivos.`} onReset={()=>{setN(20);setDelta('0')}}
  controls={<><Slider label="n" min={2} max={150} step={1} value={n} onChange={setN}/><Segmented label="Cantidad de símbolos" value={delta} onChange={setDelta} options={[{value:'0',label:'aⁿ bⁿ'},{value:'1',label:'aⁿ⁺¹ bⁿ⁻¹'},{value:'-1',label:'aⁿ⁻¹ bⁿ⁺¹'}]}/></>}
  readouts={<><Readout label="LSTM P(acepta)" value={num(predictions.LSTM.probability,4)}/><Readout label="GRU P(acepta)" value={num(predictions.GRU.probability,4)}/><Readout label="Elman P(acepta)" value={num(predictions.Elman.probability,4)}/></>}>
  <div style={{padding:'1rem'}}><p>Entrada: {a} símbolos a y {b} símbolos b. La respuesta correcta es <strong>{delta==='0'?'aceptar':'rechazar'}</strong>; {n>50?'esta longitud no apareció en entrenamiento':'n pertenece al intervalo de entrenamiento'}.</p><LineChart height={190} x={{label:'posición'}} y={{label:'estado de celda'}} series={[{name:`celda LSTM ${best+1}`,color:'var(--viz-1)',points}]}/><p>Se muestra la coordenada con mayor rango en esta trayectoria; su forma por sí sola no demuestra que implemente un contador. Las tres redes se evaluaron en estas cadenas concretas con sus pesos guardados.</p></div>
 </Widget>;
}
