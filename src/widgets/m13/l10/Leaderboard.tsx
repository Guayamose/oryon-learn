import type { Locale } from '@/lib/i18n';
import { useWidgetLocale } from '@/widgets/kit/locale';
import {useMemo,useState} from 'react';
import {Widget, Segmented, Player, useStepper, Readout, LineChart, num} from '@/widgets/kit';
type Mode='naive'|'ladder';
function experiment(mode:Mode){let state=1310;const bit=()=>{state=(Math.imul(state,1664525)+1013904223)>>>0;return state&0x80000000?1:-1;};const n=80,m=1000,y=Array.from({length:n+m},bit),votes=Array(n+m).fill(0),out: {public:number,private:number,accepted:number}[]=[];let best=.5,accepted=0;
 for(let t=0;t<600;t++){const proposal=Array.from({length:n+m},bit),score=proposal.slice(0,n).reduce((s,v,i)=>s+(v===y[i]?1:0),0)/n;let keep=score>.5;if(mode==='ladder'){keep=score>best+.05;if(keep)best=Math.round(score/.05)*.05;}
 if(keep){accepted++;for(let i=0;i<votes.length;i++)votes[i]+=proposal[i];}
 if((t+1)%10===0){const evals=(start:number,end:number)=>votes.slice(start,end).reduce((s,v,i)=>s+((v>=0?1:-1)===y[start+i]?1:0),0)/(end-start);out.push({public:evals(0,n),private:evals(n,n+m),accepted});}}
 return out;}
export default function Leaderboard({ locale }: { locale?: Locale } = {}){
  const en = useWidgetLocale(locale) === 'en';
  const tr = (spanish: string, english: string) => en ? english : spanish;
  const [mode,setMode]=useState<Mode>('naive'),data=useMemo(()=>experiment(mode),[mode]),stepper=useStepper(data.length,{interval:450}),r=data[stepper.step],subset=data.slice(0,stepper.step+1);
 return <Widget locale={locale} onReset={()=>{setMode('naive');stepper.reset();}} hint={tr("Los envíos y etiquetas son signos seudoaleatorios reproducibles. La selección usa solo el conjunto público; el privado se calcula para evaluar el experimento. Ladder devuelve únicamente mejoras suficientemente grandes.", "Submissions and labels are reproducible pseudorandom signs. Selection uses only the public set; the private set evaluates the experiment. Ladder returns only sufficiently large improvements.")}
 controls={<><Segmented label={tr("Mecanismo", "Mechanism")} value={mode} onChange={v=>{setMode(v);stepper.reset();}} options={[{value:'naive',label:tr("Puntuación directa", "Direct scoring")},{value:'ladder',label:tr("Ladder simplificado", "Simplified Ladder")}]}/><Player locale={locale} stepper={stepper} label={s=>`${10*(s+1)} ${tr("envíos", "submissions")}`}/></>}
 readouts={<><Readout label={tr("Envíos retenidos", "Retained submissions")} value={String(r.accepted)}/><Readout label={tr("Precisión pública del voto", "Public vote accuracy")} value={num(r.public,3)} emphasis/><Readout label={tr("Precisión privada del voto", "Private vote accuracy")} value={num(r.private,3)}/></>}>
 <LineChart height={250} series={[{name:tr("voto en público", "public vote"),color:'var(--viz-1)',points:subset.map((v,i)=>[(i+1)*10,v.public])},{name:tr("voto en privado", "private vote"),color:'var(--viz-2)',points:subset.map((v,i)=>[(i+1)*10,v.private])},{name:tr("azar esperado", "expected chance"),color:'var(--viz-3)',dashed:true,points:[[10,.5],[600,.5]]}]} x={{label:tr("envíos", "submissions"),domain:[10,600]}} y={{label:tr("precisión", "accuracy"),domain:[0,1]}}/>
 </Widget>;
}
