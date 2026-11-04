import {useState} from 'react';
import {LineChart,Select,Slider,Widget,num} from '@/widgets/kit';
import type {Series} from '@/widgets/kit';

type Evaluation={mean_chosen_logp:number;mean_rejected_logp:number;mean_loss:number;accuracy_with_ties_half:number;pairs:number;
 mean_chosen_implicit_reward:number;mean_rejected_implicit_reward:number;mean_margin:number;
 mean_chosen_length:number;mean_rejected_length:number};
type Point={step:number;validation:Evaluation;processed_tokens:number;supervised_tokens:number};
type Report={quick:boolean;model:string;revision:string;beta:number;data_policy:string;history:Point[];limitations:string;
 off_policy_budget?:{updates:number;processed_tokens:number;supervised_tokens:number}};
const files=import.meta.glob('./dpo-results*.json',{eager:true,import:'default'}) as Record<string,Report>;
const reports=Object.entries(files).map(([path,data])=>({path,data}));

export default function DpoTrainingDashboard(){
 const [metric,setMetric]=useState('logp'),[selected,setSelected]=useState('all'),[index,setIndex]=useState(0);
 const active=reports.filter(r=>selected==='all'||r.path===selected);
 const rows=active[0]?.data.history??[],pos=Math.max(0,Math.min(index,rows.length-1)),point=rows[pos];
 const label=(r:typeof reports[number])=>`${r.data.data_policy} · β=${num(r.data.beta,3)} · ${r.path.split('/').pop()}`;
 const series:Series[]=active.flatMap((r,i)=>{
  const entries=metric==='logp'?[['Elegida','mean_chosen_logp'],['Rechazada','mean_rejected_logp']]:
   metric==='implicit'?[['Elegida','mean_chosen_implicit_reward'],['Rechazada','mean_rejected_implicit_reward']]:
   metric==='length'?[['Elegida','mean_chosen_length'],['Rechazada','mean_rejected_length']]:
   metric==='margin'?[['Margen','mean_margin']]:metric==='loss'?[['Pérdida','mean_loss']]:[['Exactitud','accuracy_with_ties_half']];
  return entries.map(([title,key],j)=>({name:`${label(r)} · ${title}`,color:`var(--viz-${(2*i+j)%4+1})`,
   points:r.data.history.map(p=>[p.step,p.validation[key as keyof Evaluation] as number] as [number,number])}));
 });
 const yLabel=metric==='logp'?'Suma de log-probabilidades':metric==='implicit'?'Recompensa implícita':
  metric==='length'?'Tokens de respuesta con EOS':metric==='margin'?'Margen implícito':metric==='loss'?'Pérdida DPO':'Exactitud';
 return <Widget layout="bottom" onReset={()=>{setMetric('logp');setSelected('all');setIndex(0)}} controls={<>
  <Select label="Informe" value={selected} onChange={v=>{setSelected(v);setIndex(0)}} options={[
   {value:'all',label:'Todos'},...reports.map(r=>({value:r.path,label:label(r)}))]}/>
  <Select label="Métrica de validación" value={metric} onChange={setMetric} options={[
   {value:'logp',label:'Log-probabilidades sumadas'}, {value:'implicit',label:'Recompensas implícitas'},
   {value:'margin',label:'Margen implícito'}, {value:'length',label:'Longitud de respuesta'},
   {value:'loss',label:'Pérdida DPO'}, {value:'accuracy',label:'Exactitud de margen'}]}/>
  <Slider label="Checkpoint del primer informe" value={pos} min={0} max={Math.max(1,rows.length-1)} step={1}
   onChange={v=>setIndex(Math.max(0,Math.min(v,rows.length-1)))} format={v=>rows[v]?`paso ${rows[v].step}`:'sin datos'}/>
 </>} hint="Compara informes medidos con distintos β y orígenes de los pares.">
  {!point?<p>El laboratorio todavía no ha generado un informe verificado. El panel mostrará su salida cuando se incorpore.</p>:<>
   <p>Se muestra{active.length===1?'':'n'} {active.length} informe{active.length===1?'':'s'}. La validación es la reserva indicada por cada ensayo; solo compara curvas si usan los mismos pares y protocolo. Las pruebas cortas no son representativas.</p>
   {active.some(r=>r.data.off_policy_budget)&&<p>La rama dentro de política parte del checkpoint fuera de política: sus pasos del eje son adicionales a los {active.find(r=>r.data.off_policy_budget)!.data.off_policy_budget!.updates} pasos previos. Los mismos valores del eje no representan el mismo presupuesto total.</p>}
   <p>Eje vertical: {yLabel}.</p>
   <LineChart series={series} x={{label:'Actualizaciones'}} marker={point.step} height={260} hover/>
   <p>Primer informe, paso {point.step}: elegida {num(point.validation.mean_chosen_logp,3)} y rechazada {num(point.validation.mean_rejected_logp,3)} nats; margen {num(point.validation.mean_margin,3)}; longitudes {num(point.validation.mean_chosen_length,1)} y {num(point.validation.mean_rejected_length,1)} tokens.</p>
   <p>Tokens procesados en entrenamiento: {point.processed_tokens} · tokens de respuesta supervisados: {point.supervised_tokens}. Las sumas incluyen EOS y dependen de la longitud; un margen mayor no obliga a que aumente la probabilidad de la respuesta elegida.</p>
   <p>{active[0].data.limitations}</p>
  </>}
 </Widget>;
}
