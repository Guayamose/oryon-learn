import {useState} from 'react';
import {Widget,Slider,Readout,LineChart,Legend,num} from '@/widgets/kit';
import {cascadeData} from './cascadeData';

const a=cascadeData.small,b=cascadeData.mid,c=cascadeData.large;
const tokens=(r:{prompt_tokens:number;output_tokens:number})=>r.prompt_tokens+r.output_tokens;
function outcome(t1:number,t2:number){
 const mid=a.map(x=>x.confidence===0||x.confidence<t1);
 const large=b.map((x,i)=>mid[i]&&(x.confidence===0||x.confidence<t2));
 const quality=a.reduce((sum,x,i)=>sum+Number(large[i]?c[i].correct:mid[i]?b[i].correct:x.correct),0)/a.length;
 const cost=a.reduce((sum,x,i)=>sum+tokens(x)+(mid[i]?3*tokens(b[i]):0)+(large[i]?12*tokens(c[i]):0),0)/a.length;
 return {quality,cost,mid:mid.filter(Boolean).length/a.length,large:large.filter(Boolean).length/a.length};
}
/** Cascada de tres etapas sobre las 20 preguntas reservadas realmente ejecutadas. */
export default function Cascade(){
 const [t1,setT1]=useState(.34),[t2,setT2]=useState(.67),r=outcome(t1,t2),bounds=[0,.01,.34,.67,1];
 const candidates=bounds.flatMap(x=>bounds.map(y=>outcome(x,y)));
 const frontier=candidates.filter(x=>!candidates.some(y=>y.cost<=x.cost&&y.quality>=x.quality&&(y.cost<x.cost||y.quality>x.quality)))
   .sort((x,y)=>x.cost-y.cost);
 const baseCost=c.reduce((s,x)=>s+12*tokens(x),0)/c.length,baseAccuracy=c.filter(x=>x.correct).length/c.length;
 const bins=[0,1/3,2/3,1];
 return <Widget layout="bottom" hint="Muestra real pequeña: veinte preguntas de prueba. El coste usa pesos hipotéticos por token, no precios ni latencia." onReset={()=>{setT1(.34);setT2(.67);}}
  controls={<><Slider label="Umbral 0.5B a 1.5B" value={t1} min={0} max={1} step={.01} onChange={setT1}/><Slider label="Umbral 1.5B a 7B" value={t2} min={0} max={1} step={.01} onChange={setT2}/></>}
  readouts={<><Readout label="Escalan a 1.5B / 7B" value={`${num(r.mid,2)} / ${num(r.large,2)}`}/><Readout label="Exactitud" value={num(r.quality,2)}/><Readout label="Coste relativo medio" value={num(r.cost,1)}/><Readout label="Siempre 7B: exactitud / coste" value={`${num(baseAccuracy,2)} / ${num(baseCost,1)}`}/></>}>
  <LineChart series={[{name:'Frontera exploratoria',points:frontier.map(x=>[x.cost,x.quality])},{name:'Umbrales actuales',points:[[r.cost,r.quality]]},{name:'Siempre 7B',points:[[baseCost,baseAccuracy]]}]} x={{label:'Coste relativo por pregunta',domain:[0,Math.max(...candidates.map(x=>x.cost),baseCost)*1.1]}} y={{label:'Coincidencia exacta',domain:[0,1]}} height={250}/>
  <div style={{padding:'0 1rem 1rem',color:'var(--ink)'}}><p>Acuerdo del 0.5B entre tres muestras: aciertos / fallos.</p><Legend items={[{label:'Aciertos',color:'var(--viz-3)',kind:'dot'},{label:'Fallos',color:'var(--viz-8)',kind:'dot'}]}/><div style={{display:'grid',gap:8}}>{bins.map(v=>{const hit=a.filter(x=>x.confidence===v&&x.correct).length,miss=a.filter(x=>x.confidence===v&&!x.correct).length;return <div key={v} style={{display:'grid',gridTemplateColumns:'3rem 1fr 4rem',gap:8,alignItems:'center'}}><span>{num(v,2)}</span><span aria-hidden="true" style={{display:'flex',height:12,background:'var(--surface-2)',borderRadius:4,overflow:'hidden'}}><span style={{width:`${100*hit/a.length}%`,background:'var(--viz-3)'}}/><span style={{width:`${100*miss/a.length}%`,background:'var(--viz-8)'}}/></span><span>{hit} / {miss}</span></div>})}</div>
   <p>La ponderación es 1, 3 y 12 por token para 0.5B, 1.5B y 7B. Si ninguna muestra se reconoce, se escala. La frontera usa la prueba y es exploratoria: los umbrales deben elegirse en calibración. Los iniciales 0.34 y 0.67 se eligieron en las 20 preguntas de calibración.</p></div>
 </Widget>;
}
