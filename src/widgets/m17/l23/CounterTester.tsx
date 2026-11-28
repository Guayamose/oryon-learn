import {useMemo,useState} from 'react';
import {Widget,Slider,Segmented,LineChart,Readout,num} from '@/widgets/kit';
import data from './counter-recorded.json';
import {infer} from './counterMath';

export default function CounterTester({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const tr = (es: string, en: string) => locale === 'en' ? en : es;
  const globalsEn: Record<string, string> = {};
 const [n,setN]=useState(20),[delta,setDelta]=useState('0');const a=n+Number(delta),b=n-Number(delta);
 const predictions=useMemo(()=>Object.fromEntries((['LSTM','GRU','Elman'] as const).map(k=>[k,infer(k,data.weights[k],a,b)])),[a,b]);
 const trace=predictions.LSTM.history,H=data.hidden;let best=0,range=0;
 for(let j=0;j<H;j++){const values=trace.map(row=>row[j]),r=Math.max(...values)-Math.min(...values);if(r>range){range=r;best=j}}
 const points=trace.map((row,t)=>[t+1,row[best]] as [number,number]);
 return <Widget locale={locale} layout="bottom" hint={(locale === 'en' ? `Real weights from seed 2301, ${data.steps} steps; negatives are generated with the same total length as positives.` : `Pesos reales de la semilla 2301, ${data.steps} pasos; los negativos se generan con la misma longitud total que los positivos.`)} onReset={()=>{setN(20);setDelta('0')}}
  controls={<><Slider label="n" min={2} max={150} step={1} value={n} onChange={setN}/><Segmented label={tr("Cantidad de símbolos", "Symbol counts")} value={delta} onChange={setDelta} options={[{value:'0',label:'aⁿ bⁿ'},{value:'1',label:'aⁿ⁺¹ bⁿ⁻¹'},{value:'-1',label:'aⁿ⁻¹ bⁿ⁺¹'}]}/></>}
  readouts={<><Readout label={tr("LSTM P(acepta)", "LSTM P(accept)")} value={num(predictions.LSTM.probability,4)}/><Readout label={tr("GRU P(acepta)", "GRU P(accept)")} value={num(predictions.GRU.probability,4)}/><Readout label={tr("Elman P(acepta)", "Elman P(accept)")} value={num(predictions.Elman.probability,4)}/></>}>
  <div style={{padding:'1rem'}}><p>{tr("Entrada: ", "Input: ")}{a} {tr(" símbolos a y ", " a symbols and ")}{b} {tr(" símbolos b. La respuesta correcta es ", " b symbols. The correct answer is ")}<strong>{delta==='0'?tr("aceptar", "accept"):tr("rechazar", "reject")}</strong>; {n>50?tr("esta longitud no apareció en entrenamiento", "this length did not appear in training"):tr("n pertenece al intervalo de entrenamiento", "n is within the training range")}.</p><LineChart height={190} x={{label:tr("posición", "position")}} y={{label:tr("estado de celda", "cell state")}} series={[{name:(locale === 'en' ? `LSTM cell ${best+1}` : `celda LSTM ${best+1}`),color:'var(--viz-1)',points}]}/><p>{tr("Se muestra la coordenada con mayor rango en esta trayectoria; su forma por sí sola no demuestra que implemente un contador. Las tres redes se evaluaron en estas cadenas concretas con sus pesos guardados.", "The coordinate with the greatest range in this trajectory is shown; its shape alone does not prove it implements a counter. The three networks were evaluated on these particular strings with their saved weights.")}</p></div>
 </Widget>;
}
