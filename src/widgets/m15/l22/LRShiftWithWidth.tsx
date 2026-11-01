import { useEffect, useState } from 'react';
import { LineChart, Readout, Segmented, Widget, num, type Series } from '@/widgets/kit';
import experiment from './fashion-mutransfer-short.json';

type Param='standard'|'mup';
export default function LRShiftWithWidth(){
 const [param,setParam]=useState<Param>('standard');
 const [ready,setReady]=useState(false); useEffect(()=>setReady(true),[]);
 const {widths,rates,seeds,training_steps}=experiment.protocol;
 const means=widths.map(width=>rates.map(rate=>{
  const runs=experiment.records.filter(r=>r.parametrization===param&&r.width===width&&r.rate===rate&&r.status==='complete');
  const values=runs.map(r=>r.history.find(h=>h.step===training_steps)?.validation?.loss).filter((v):v is number=>typeof v==='number'&&Number.isFinite(v));
  return values.length===seeds.length?values.reduce((a,b)=>a+b,0)/values.length:null;
 }));
 const series:Series[]=widths.map((width,i)=>({name:`Anchura ${width}`,color:`var(--viz-${i+1})`,points:rates.map((rate,j)=>[rate,means[i][j]??NaN])}));
 const opt=means.map(row=>{const finite=row.map((v,i)=>({v,i})).filter((x):x is {v:number;i:number}=>x.v!==null);return finite.length?rates[finite.reduce((a,b)=>a.v<=b.v?a:b).i]:null;});
 const baseRate=opt[0]; const wide=means[widths.length-1];
 const transferred=baseRate===null?null:wide[rates.indexOf(baseRate)];
 const bestWide=opt.at(-1)===null?null:wide[rates.indexOf(opt.at(-1)!)];
 return <Widget layout="bottom" hint="Compara los mínimos de la rejilla medida al cambiar de parametrización." onReset={()=>setParam('standard')}
 controls={<Segmented<Param> label="Parametrización" value={param} onChange={setParam} options={[{value:'standard',label:'Estándar'},{value:'mup',label:'μP'}]}/>}
 readouts={<>{widths.map((w,i)=><Readout key={w} label={`Mejor tasa medida, n=${w}`} value={opt[i]===null?'No disponible':String(opt[i])}/>)}<Readout label={`CE en n=${widths.at(-1)} con tasa base`} value={transferred==null?'No disponible':num(transferred,4)}/><Readout label={`CE mínima en n=${widths.at(-1)}`} value={bestWide==null?'No disponible':num(bestWide,4)}/></>}>
 <p style={{color:'var(--ink-2)',fontSize:'var(--text-sm)'}}>Pérdida de validación final media de {seeds.length} semillas en Fashion-MNIST, con {training_steps} pasos y anchuras {widths.join(' y ')}. Las líneas conectan solo las tasas medidas, sin datos entre ellas; los puntos no disponibles no se sustituyen.</p>
 {ready?<LineChart series={series} x={{label:'Tasa de Adam',domain:[rates[0],rates.at(-1)!],log:true}} y={{label:'Entropía cruzada de validación'}} height={260} endDots={false} hover={false}/>:<div role="status" style={{height:260}}>Preparando la gráfica…</div>}
 <p style={{color:'var(--ink-2)',fontSize:'var(--text-xs)'}}>Ejecución corta: {experiment.protocol.train_size} ejemplos de entrenamiento y {experiment.protocol.validation_size} de validación, lote {experiment.protocol.batch_size}, Adam sin weight decay. Se selecciona la menor media en esta rejilla, no un óptimo continuo; dos anchuras y dos semillas no demuestran transferencia universal. El laboratorio completo amplía el barrido.</p>
 </Widget>;
}
