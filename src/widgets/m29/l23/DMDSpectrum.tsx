import {useState} from 'react';
import {Widget,Slider,Segmented,Readout,Plot,Curve,PointMark,Legend} from '@/widgets/kit';
import {assets} from './assets';
export default function DMDSpectrum(){
 const [noise,setNoise]=useState(0),[rank,setRank]=useState('4'),levels=[0,.01,.03,.05,.1],d=assets.dmd.find(v=>v.rank===Number(rank)&&v.noise===levels[noise])!;
 const circle=Array.from({length:101},(_,i)=>[Math.cos(2*Math.PI*i/100),Math.sin(2*Math.PI*i/100)] as [number,number]);
 const max=Math.max(...d.amplitudes,1e-12);
 return <Widget layout="bottom" hint="Compara el espectro al añadir ruido o limitar el rango; cada punto es un autovalor calculado." onReset={()=>{setNoise(0);setRank('4');}} controls={<><Segmented label="Rango DMD" value={rank} onChange={setRank} options={[{value:'2',label:'2'},{value:'4',label:'4'}]}/><Slider label="Nivel de ruido" min={0} max={4} step={1} value={noise} onChange={setNoise} format={v=>String(levels[v])}/></>} readouts={<><Readout label="Desviación del ruido" value={levels[noise].toFixed(2)}/><Readout label="Error de reconstrucción" value={d.error.toFixed(3)}/><Readout label="Mayor módulo" value={Math.max(...d.values.map(v=>Math.hypot(v[0],v[1]))).toFixed(4)}/></>}>
 <div style={{maxWidth:430,margin:'auto'}}><Plot x={[-1.2,1.2]} y={[-1.2,1.2]} height={340} grid="major" axes xLabel="Re" yLabel="Im" ariaLabel="Autovalores DMD y círculo unidad"><Curve points={circle} color="var(--ink-2)" dashed/>{d.values.map((v,i)=><PointMark key={i} at={[v[0],v[1]]} color={Math.hypot(v[0],v[1])>1?'var(--viz-2)':'var(--viz-1)'} r={3+5*d.amplitudes[i]/max}/>)}</Plot></div>
 <Legend items={[{label:'|λ| ≤ 1',color:'var(--viz-1)',kind:'dot'},{label:'|λ| > 1',color:'var(--viz-2)',kind:'dot'},{label:'círculo unidad',color:'var(--ink-2)',kind:'dash'}]}/>
 <p style={{color:'var(--ink-2)',fontSize:'.85rem'}}>Dos osciladores discretos de frecuencias 0.24 y 0.52 rad/paso; el segundo decae con factor exp(−0.003) por paso. Son 100 muestras y ruido gaussiano con semilla 131, igual realización escalada en cada nivel. El tamaño indica amplitud calculada con esta normalización de modos. En este ejemplo el ruido empuja los módulos hacia dentro; no es una ley para todos los datos.</p>
 </Widget>;
}
