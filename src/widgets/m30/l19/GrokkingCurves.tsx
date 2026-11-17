import {useEffect,useState} from 'react';
import {Widget, Slider, Readout, LineChart, num, r2, fmtCount} from '@/widgets/kit';
import type {Series} from '@/widgets/kit';
import raw from './training-data.json';
type RecordRow={step:number;train_loss:number;test_loss:number;train_acc:number;test_acc:number;restricted:number;excluded:number;weight_norm:number};
type Run={fraction:number;decay:number;records:RecordRow[]};
const data=raw as unknown as {runs:Run[];scope:string};
/** Evolución real de generalización y medidas espectrales de un entrenamiento modular. */
export default function GrokkingCurves(){
 const fractions=[...new Set(data.runs.map(r=>r.fraction))].sort((a,b)=>a-b),decays=[...new Set(data.runs.map(r=>r.decay))].sort((a,b)=>a-b);
 const initialFraction=Math.max(0,fractions.indexOf(.5)),initialDecay=Math.max(0,decays.indexOf(1));
 const [fi,setFi]=useState(initialFraction),[di,setDi]=useState(initialDecay),[index,setIndex]=useState(0),[mounted,setMounted]=useState(false);
 useEffect(()=>setMounted(true),[]);
 const run=data.runs.find(r=>r.fraction===fractions[fi]&&r.decay===decays[di])??data.runs[0],records=run.records,r=records[Math.min(index,records.length-1)];
 const trainStep=records.find(v=>v.train_acc>=.99)?.step,testStep=records.find(v=>v.test_acc>=.99)?.step;
 const lastStep=records[records.length-1].step;
 const milestones=trainStep!==undefined&&testStep!==undefined&&testStep>=trainStep&&lastStep>0?[trainStep/lastStep,(testStep-trainStep)/lastStep,(lastStep-testStep)/lastStep]:null;
 const series:Series[]=[{name:'Entrenamiento',color:'var(--viz-1)',points:records.map(v=>[v.step,Math.max(v.train_loss,1e-8)])},{name:'Test',color:'var(--viz-2)',points:records.map(v=>[v.step,Math.max(v.test_loss,1e-8)])},{name:'Restringida, test',color:'var(--viz-3)',dashed:true,points:records.map(v=>[v.step,Math.max(v.restricted,1e-8)])},{name:'Excluida, entrenamiento',color:'var(--viz-5)',dashed:true,points:records.map(v=>[v.step,Math.max(v.excluded,1e-8)])}];
 const weights:Series[]=[{name:'Norma de parámetros',color:'var(--viz-1)',points:records.map(v=>[v.step,v.weight_norm])}];
 return <Widget layout="bottom" hint="Compara la pérdida ordinaria con las proyecciones y recorre los checkpoints medidos." onReset={()=>{setFi(initialFraction);setDi(initialDecay);setIndex(0)}}
 controls={<><Slider label="Fracción de entrenamiento" value={fi} min={0} max={Math.max(0,fractions.length-1)} step={1} onChange={v=>{setFi(v);setIndex(0)}} format={v=>num(fractions[v],2)}/><Slider label="Weight decay" value={di} min={0} max={Math.max(0,decays.length-1)} step={1} onChange={v=>{setDi(v);setIndex(0)}} format={v=>num(decays[v],2)}/><Slider label="Checkpoint" value={Math.min(index,records.length-1)} min={0} max={records.length-1} step={1} onChange={setIndex} format={v=>String(records[v].step)}/></>}
 readouts={<><Readout label="Exactitud entrenamiento" value={num(r.train_acc,3)}/><Readout label="Exactitud test" value={num(r.test_acc,3)}/><Readout label="Norma de pesos" value={num(r.weight_norm,2)}/></>}>
 <div style={{padding:'1rem'}}><p>Pérdidas en nats, eje vertical logarítmico con suelo visual 10⁻⁸. Las cinco frecuencias se eligen en el último checkpoint incluido y se mantienen fijas al revisar los anteriores; las líneas unen únicamente pasos medidos.</p>{mounted?<><LineChart series={series} x={{label:'paso',format:fmtCount}} y={{label:'pérdida',log:true}} marker={r.step} height={280}/><LineChart series={weights} x={{label:'paso',format:fmtCount}} y={{label:'norma de pesos'}} marker={r.step} height={180}/></>:<div style={{height:460}}/>}{milestones&&<div role="img" aria-label="Intervalos antes de 99 por ciento en entrenamiento, entre ambos umbrales y después del 99 por ciento en test" style={{display:'flex',height:'1rem',marginTop:'0.5rem'}}>{milestones.map((v,i)=><span key={i} style={{width:`${r2(100*v)}%`,background:`color-mix(in srgb, var(--viz-${[2,3,1][i]}) 30%, var(--surface))`}}/>)}</div>}<p>Primer checkpoint con exactitud ≥ 0.99: entrenamiento {trainStep===undefined?'no alcanzado':trainStep}, test {testStep===undefined?'no alcanzado':testStep}. {milestones&&'La banda indica de izquierda a derecha el periodo hasta el primer umbral, el intervalo entre umbrales y el periodo posterior. '}Estos cortes descriptivos no identifican por sí solos las fases causales.</p></div></Widget>;
}
