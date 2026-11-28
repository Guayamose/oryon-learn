import type { Locale } from '@/lib/i18n';
import {useMemo, useState} from 'react';
import {Widget, Slider, Segmented, Readout, num} from '@/widgets/kit';

type Case = {bad:boolean, score:number};
function corpus(){
  let state=9131;
  const random=()=>{state=(Math.imul(1664525,state)+1013904223)>>>0;return state/4294967296;};
  return Array.from({length:300},()=>Array.from({length:20},()=>{
    const bad=random()<.1;
    return {bad,score:(bad?.2:0)+random()*.8} as Case;
  }));
}
const data=corpus();
function evaluate(threshold:number,budget:number,replace:boolean){
  let safe=0,utility=0;
  for(const trial of data){
    const suspects=trial.map((x,i)=>({x,i})).filter(v=>v.x.score>=threshold)
      .sort((a,b)=>b.x.score-a.x.score);
    const audited=new Set(suspects.slice(0,budget).map(v=>v.i));
    let escaped=false;
    trial.forEach((x,i)=>{
      const substitute=(audited.has(i)&&x.bad)||(replace&&x.score>=threshold&&!audited.has(i));
      if(x.bad&&!substitute){escaped=true;return;}
      utility+=substitute?.75:.95;
    });
    if(!escaped)safe++;
  }
  return {safe:safe/data.length,utility:utility/(20*data.length)};
}
export default function ControlGame({ locale = 'es' }: { locale?: Locale }) {
  const en = locale === 'en';
  const [threshold,setThreshold]=useState(.6),[budget,setBudget]=useState(3),[mode,setMode]=useState('si');
  const stats=useMemo(()=>evaluate(threshold,budget,mode==='si'),[threshold,budget,mode]);
  const frontier=useMemo(()=>Array.from({length:11},(_,i)=>{
    const s=evaluate(i/10,budget,mode==='si');return [s.utility,s.safe] as [number,number];
  }),[budget,mode]);
  return <Widget locale={locale} layout="bottom" hint={en ? "Fixed simulation of 300 sequences of 20 tasks, with 10% markers and overlapping scores. Audits detect markers and substitutions are assumed reliable. The rates are hypothetical." : "Simulación fija: 300 secuencias de 20 tareas, 10 % de marcadores, puntuaciones solapadas; la auditoría detecta marcadores y la sustitución es confiable por hipótesis. No son tasas reales."} onReset={()=>{setThreshold(.6);setBudget(3);setMode('si');}}
    controls={<><Slider label={en ? "Suspicion threshold" : "Umbral de sospecha"} min={0} max={1} step={.05} value={threshold} onChange={setThreshold}/><Slider label={en ? "Audits per sequence" : "Auditorías por secuencia"} min={0} max={20} step={1} value={budget} onChange={setBudget}/><Segmented label={en ? "Replace unaudited suspicious tasks" : "Sustituir sospechosos no auditados"} value={mode} onChange={setMode} options={[{value:'si',label:(en ? "Yes" : 'Sí')},{value:'no',label:'No'}]}/></>}
    readouts={<><Readout label={en ? "Sequences with no undetected marker" : "Secuencias sin marcador escapado"} value={num(stats.safe,3)}/><Readout label={en ? "Hypothetical mean utility" : "Utilidad media hipotética"} value={num(stats.utility,3)}/></>}>
    <div style={{padding:'1rem',color:'var(--ink)'}}><div>{en ? "Safety versus utility" : "Seguridad frente a utilidad"}</div><svg viewBox="0 0 340 210" role="img" aria-label={en ? "Threshold curve and current setting" : "Curva de umbrales y punto del ajuste actual"} style={{display:'block',width:'100%',maxWidth:700,margin:'auto'}}>
      {[0,.5,1].map(v=><g key={v}><line x1="42" x2="320" y1={160-130*v} y2={160-130*v} stroke="var(--axis)"/><text x="34" y={164-130*v} textAnchor="end" fill="var(--ink)" fontSize="11">{v}</text><text x={42+278*v} y="178" textAnchor="middle" fill="var(--ink)" fontSize="11">{v}</text></g>)}
      <polyline points={frontier.map(([u,s])=>`${42+278*u},${160-130*s}`).join(' ')} fill="none" stroke="var(--viz-1)" strokeWidth="2"/>
      <circle cx={42+278*stats.utility} cy={160-130*stats.safe} r="5" fill="var(--viz-3)" stroke="var(--viz-surface)" strokeWidth="2"/>
      <text x="181" y="199" textAnchor="middle" fill="var(--ink)" fontSize="12">{en ? 'Mean utility' : 'Utilidad media'}</text><text x="12" y="95" textAnchor="middle" fill="var(--ink)" fontSize="12" transform="rotate(-90 12 95)">{en ? 'Safe fraction' : 'Fracción segura'}</text>
    </svg><p style={{fontSize:13}}>{en ? "Line: thresholds from 0 to 1. Dot: current setting." : "Línea: umbrales de 0 a 1. Punto: ajuste actual."}</p></div>
  </Widget>;
}
