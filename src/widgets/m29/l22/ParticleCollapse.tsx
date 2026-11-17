import {useMemo,useState} from 'react';
import {Widget,Slider,Readout,Histogram,rng} from '@/widgets/kit';
function simulate(d:number){
 const random=rng(121),maxima:number[]=[],esses:number[]=[];
 for(let trial=0;trial<100;trial++){
  const logw=Array.from({length:1000},()=>{let s=0;for(let j=0;j<d;j++){const x=random.normal();s+=x*x;}return -.5*s;});
  const max=Math.max(...logw),w=logw.map(v=>Math.exp(v-max)),sum=w.reduce((s,v)=>s+v,0),sum2=w.reduce((s,v)=>s+v*v,0);
  maxima.push(1/sum);esses.push(sum*sum/sum2);
 }
 return {maxima,esses};
}
export default function ParticleCollapse(){
 const [d,setD]=useState(20),v=useMemo(()=>simulate(d),[d]),avg=(a:number[])=>a.reduce((s,x)=>s+x,0)/a.length;
 return <Widget layout="bottom" hint="Aumenta la dimensión y observa la distribución de pesos máximos y el tamaño efectivo." onReset={()=>setD(20)} controls={<Slider label="Dimensión observada" min={1} max={80} step={1} value={d} onChange={setD}/>} readouts={<><Readout label="Peso máximo medio" value={avg(v.maxima).toFixed(3)}/><Readout label="ESS medio antes de remuestrear" value={avg(v.esses).toFixed(1)}/></>}>
 <Histogram values={v.maxima} bins={10} domain={[0,1]} height={240} x={{label:'peso máximo normalizado'}} y={{label:'repeticiones'}} color="var(--viz-2)" />
 <p style={{color:'var(--ink-2)',fontSize:'.85rem'}}>100 repeticiones, 1000 partículas independientes N(0,I), observación fijada en cero y ruido N(0,I); semilla 121. Los pesos se normalizan en logaritmos. El colapso depende del modelo y de la dimensión efectiva: esta simulación no fija un umbral universal. Después de remuestrear el ESS puede subir aunque queden pocas partículas distintas.</p>
 </Widget>;
}
