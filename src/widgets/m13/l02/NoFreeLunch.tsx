import type { Locale } from '@/lib/i18n';
import { useWidgetLocale } from '@/widgets/kit/locale';
import { useMemo, useState } from 'react';
import { Widget, Segmented, Readout, Player, useStepper, num } from '@/widgets/kit';

type Rule = 'majority' | 'memory' | 'nearest' | 'threshold';
const seen=[0,2,4,6], unseen=[1,3,5,7];
const labels=(mask:number)=>Array.from({length:8},(_,i)=>(mask>>i)&1);
function predict(y:number[],rule:Rule,x:number) {
  if (rule==='majority') return seen.reduce((a,i)=>a+y[i],0)>2?1:0;
  if (rule==='memory') return seen.includes(x)?y[x]:0;
  if (rule==='nearest') return y[seen.reduce((a,b)=>Math.abs(b-x)<Math.abs(a-x)?b:a)];
  let cut=0, best=Infinity;
  for(let t=0;t<=8;t++) {const e=seen.reduce((a,i)=>a+Number(Number(i>=t)!==y[i]),0);if(e<best){best=e;cut=t;}}
  return Number(x>=cut);
}
export default function NoFreeLunch({ locale }: { locale?: Locale } = {}) {
  const en = useWidgetLocale(locale) === 'en';
  const tr = (spanish: string, english: string) => en ? english : spanish;
  const [rule,setRule]=useState<Rule>('nearest'), [family,setFamily]=useState<'all'|'mono'>('all');
  const masks=useMemo(()=>family==='all'?Array.from({length:256},(_,i)=>i):Array.from({length:9},(_,t)=>Array.from({length:8},(_,i)=>Number(i>=t)<<i).reduce((a,b)=>a+b,0)),[family]);
  const stepper=useStepper(masks.length,{interval:100});
  const avg=useMemo(()=>masks.reduce((a,mask)=>{const y=labels(mask);return a+unseen.reduce((b,x)=>b+Number(predict(y,rule,x)!==y[x]),0)/4;},0)/masks.length,[masks,rule]);
  const index=Math.min(stepper.step,masks.length-1), mask=masks[index], y=labels(mask), errors=unseen.reduce((a,x)=>a+Number(predict(y,rule,x)!==y[x]),0);
  const running=masks.slice(0,index+1).reduce((a,m)=>{const z=labels(m);return a+unseen.reduce((b,x)=>b+Number(predict(z,rule,x)!==z[x]),0)/4;},0)/(index+1);
  return <Widget locale={locale} onReset={()=>{setRule('nearest');setFamily('all');stepper.reset();}} hint={tr("Reproduce la enumeración: el promedio acumulado cambia; el promedio completo usa toda la familia.", "Play the enumeration: the running average changes, while the full average uses the entire family.")}
    controls={<><Segmented label={tr("Regla", "Rule")} value={rule} onChange={setRule} options={[{value:'majority',label:tr("Mayoría", "Majority")},{value:'memory',label:tr("Memoria", "Memory")},{value:'nearest',label:'1-NN'},{value:'threshold',label:tr("Umbral", "Threshold")}]}/><Segmented label={tr("Familia de objetivos", "Target family")} value={family} onChange={v=>{setFamily(v);stepper.reset();}} options={[{value:'all',label:tr("Todas", "All")},{value:'mono',label:tr("Monótonas", "Monotone")}]}/><Player locale={locale} stepper={stepper} label={s=>`${s+1} / ${masks.length}`}/></>}
    readouts={<><Readout label={tr("Errores en los cuatro puntos no vistos", "Errors on four unseen points")} value={`${errors}/4`}/><Readout label={tr("Promedio acumulado", "Running average")} value={num(running,3)}/><Readout label={tr("Promedio completo fuera de muestra", "Full out-of-sample average")} value={num(avg,3)} emphasis/></>}>
    <div style={{display:'grid',gridTemplateColumns:'repeat(4,minmax(0,1fr))',gap:8}}>{y.map((v,i)=><div key={i} style={{padding:10,border:'1px solid var(--viz-axis)',borderRadius:8,textAlign:'center',color:'var(--ink-2)'}}><strong>x={i}</strong><div>{seen.includes(i)?tr("visto", "seen"):tr("no visto", "unseen")}</div><div>{tr("real ", "actual ")}{v}</div><div>pred. {predict(y,rule,i)}</div></div>)}</div>
  </Widget>;
}
