import {useMemo,useState} from 'react';
import {Widget,Segmented,LineChart,Readout,rng,r2,num} from '@/widgets/kit';
type Method='a'|'b'; type Domain='near'|'far';
const random=rng(38);
const normal=Array.from({length:200},()=>r2(random.normal()));
const outNormal=Array.from({length:200},()=>r2(random.normal()));
/** Una familia sintética que muestra dependencia de FPR95 del dominio OOD. */
export default function Fpr95({locale='es'}:{locale?:'es'|'en'}){
 const en=locale==='en';
 const [method,setMethod]=useState<Method>('a');const [domain,setDomain]=useState<Domain>('near');
 const result=useMemo(()=>{
  const inside=normal.map(x=>x+2);
  const mean=method==='a'?(domain==='near'?1.5:-1):(domain==='near'?.5:0);
  const outside=outNormal.map(x=>x+mean);
  const threshold=[...inside].sort((a,b)=>a-b)[10];
  const tpr=inside.filter(x=>x>=threshold).length/inside.length;
  const fpr=outside.filter(x=>x>=threshold).length/outside.length;
  const edges=Array.from({length:21},(_,i)=>-4+i*.5);
  const hist=(data:number[])=>edges.slice(0,-1).map((e,i)=>[e+.25,data.filter(x=>x>=e&&(i===19?x<=e+.5:x<e+.5)).length/data.length] as [number,number]);
  const thresholds=[Infinity,...new Set([...inside,...outside].sort((a,b)=>b-a)),-Infinity];
  const roc=thresholds.map(t=>[outside.filter(x=>x>=t).length/outside.length,inside.filter(x=>x>=t).length/inside.length] as [number,number]);
  return {threshold,tpr,fpr,histIn:hist(inside),histOut:hist(outside),roc};
 },[method,domain]);
 return <Widget layout="bottom" hint={en?"Change method and domain. The scores are a fixed synthetic model, not benchmark results.":"Cambia método y dominio. Las puntuaciones son un modelo sintético fijado, no resultados de un benchmark."} onReset={()=>{setMethod('a');setDomain('near');}} controls={<><Segmented label={en?"Method":"Método"} value={method} onChange={setMethod} options={[{value:'a',label:'A'},{value:'b',label:'B'}]}/><Segmented label="OOD" value={domain} onChange={setDomain} options={[{value:'near',label:en?'Near':'Cercano'},{value:'far',label:en?'Far':'Lejano'}]}/></>} readouts={<><Readout label={en?"Threshold":"Umbral"} value={num(result.threshold,2)}/><Readout label="TPR ID" value={num(result.tpr,3)}/><Readout label="FPR OOD" value={num(result.fpr,3)}/></>}>
 <LineChart series={[{name:en?'In distribution':'En distribución',points:result.histIn,color:'var(--viz-1)'},{name:'OOD',points:result.histOut,color:'var(--viz-8)'}]} marker={result.threshold} x={{label:en?'Score, higher means ID':'Puntuación, mayor significa ID',domain:[-4,6]}} y={{label:en?'Fraction per bin':'Fracción por intervalo',domain:[0,.3]}} height={220}/>
 <LineChart series={[{name:'ROC',points:result.roc,color:'var(--viz-1)'}]} x={{label:'FPR OOD',domain:[0,1]}} y={{label:'TPR ID',domain:[0,1]}} height={220}/>
 <p>{en?"Each curve comes from 200 simulated normal values with a fixed seed. The threshold retains at least 95% of ID in this sample; ties may increase retention.":"Cada curva procede de 200 valores normales simulados con semilla fija. El umbral retiene al menos 95 % de ID en esta muestra; empates pueden elevar la retención."}</p>
 </Widget>;
}
