import type { Locale } from '@/lib/i18n';
import { english } from './translations';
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

export default function DpoTrainingDashboard({ locale = 'es' }: { locale?: Locale } = {}){
const en = locale === 'en'; const tr = (text: string) => en ? (english[text] ?? text) : text;

 const [metric,setMetric]=useState('logp'),[selected,setSelected]=useState('all'),[index,setIndex]=useState(0);
 const active=reports.filter(r=>selected==='all'||r.path===selected);
 const rows=active[0]?.data.history??[],pos=Math.max(0,Math.min(index,rows.length-1)),point=rows[pos];
 const label=(r:typeof reports[number])=>`${tr(r.data.data_policy)} · β=${num(r.data.beta,3)} · ${r.path.split('/').pop()}`;
 const series:Series[]=active.flatMap((r,i)=>{
  const entries=metric==='logp'?[[tr("Elegida"),'mean_chosen_logp'],[tr("Rechazada"),'mean_rejected_logp']]:
   metric==='implicit'?[[tr("Elegida"),'mean_chosen_implicit_reward'],[tr("Rechazada"),'mean_rejected_implicit_reward']]:
   metric==='length'?[[tr("Elegida"),'mean_chosen_length'],[tr("Rechazada"),'mean_rejected_length']]:
   metric==='margin'?[[tr("Margen"),'mean_margin']]:metric==='loss'?[[tr("Pérdida"),'mean_loss']]:[[tr("Exactitud"),'accuracy_with_ties_half']];
  return entries.map(([title,key],j)=>({name:`${label(r)} · ${title}`,color:`var(--viz-${(2*i+j)%4+1})`,
   points:r.data.history.map(p=>[p.step,p.validation[key as keyof Evaluation] as number] as [number,number])}));
 });
 const yLabel=metric==='logp'?tr("Suma de log-probabilidades"):metric==='implicit'?tr("Recompensa implícita"):
  metric==='length'?tr("Tokens de respuesta con EOS"):metric==='margin'?tr("Margen implícito"):metric==='loss'?tr("Pérdida DPO"):tr("Exactitud");
 return <Widget locale={locale} layout="bottom" onReset={()=>{setMetric('logp');setSelected('all');setIndex(0)}} controls={<>
  <Select label={tr("Informe")} value={selected} onChange={v=>{setSelected(v);setIndex(0)}} options={[
   {value:'all',label:tr("Todos")},...reports.map(r=>({value:r.path,label:label(r)}))]}/>
  <Select label={tr("Métrica de validación")} value={metric} onChange={setMetric} options={[
   {value:'logp',label:tr("Log-probabilidades sumadas")}, {value:'implicit',label:tr("Recompensas implícitas")},
   {value:'margin',label:tr("Margen implícito")}, {value:'length',label:tr("Longitud de respuesta")},
   {value:'loss',label:tr("Pérdida DPO")}, {value:'accuracy',label:tr("Exactitud de margen")}]}/>
  <Slider label={tr("Checkpoint del primer informe")} value={pos} min={0} max={Math.max(1,rows.length-1)} step={1}
   onChange={v=>setIndex(Math.max(0,Math.min(v,rows.length-1)))} format={v=>rows[v]?`${en ? "step " : "paso "}${rows[v].step}`:tr("sin datos")}/>
 </>} hint={tr("Compara informes medidos con distintos β y orígenes de los pares.")}>
  {!point?<p>{""}{tr("El laboratorio todavía no ha generado un informe verificado. El panel mostrará su salida cuando se incorpore.")}{""}</p>:<>
   <p>{en ? `Showing ${active.length} report${active.length===1?'':'s'}. Validation is each run’s stated holdout; compare curves only when they use the same pairs and protocol. Short runs are not representative.` : `Se muestra${active.length===1?'':'n'} ${active.length} informe${active.length===1?'':'s'}. La validación es la reserva indicada por cada ensayo; solo compara curvas si usan los mismos pares y protocolo. Las pruebas cortas no son representativas.`}</p>
   {active.some(r=>r.data.off_policy_budget)&&<p>{""}{tr("La rama dentro de política parte del checkpoint fuera de política: sus pasos del eje son adicionales a los")}{" "}{active.find(r=>r.data.off_policy_budget)!.data.off_policy_budget!.updates} {" "}{tr("pasos previos. Los mismos valores del eje no representan el mismo presupuesto total.")}{""}</p>}
   <p>{""}{tr("Eje vertical:")}{" "}{yLabel}.</p>
   <LineChart series={series} x={{label:tr("Actualizaciones")}} marker={point.step} height={260} hover/>
   <p>{""}{tr("Primer informe, paso")}{" "}{point.step}{""}{tr(": elegida")}{" "}{num(point.validation.mean_chosen_logp,3)} {" "}{tr("y rechazada")}{" "}{num(point.validation.mean_rejected_logp,3)} {" "}{tr("nats; margen")}{" "}{num(point.validation.mean_margin,3)}{""}{tr("; longitudes")}{" "}{num(point.validation.mean_chosen_length,1)} {en ? 'and' : 'y'} {num(point.validation.mean_rejected_length,1)} tokens.</p>
   <p>{""}{tr("Tokens procesados en entrenamiento:")}{" "}{point.processed_tokens} {" "}{tr("· tokens de respuesta supervisados:")}{" "}{point.supervised_tokens}{""}{tr(". Las sumas incluyen EOS y dependen de la longitud; un margen mayor no obliga a que aumente la probabilidad de la respuesta elegida.")}{""}</p>
   <p>{tr(active[0].data.limitations)}</p>
  </>}
 </Widget>;
}
