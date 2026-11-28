import type { Locale } from '@/lib/i18n';
import { english } from './translations';
import { useMemo, useState } from 'react';
import { Button, Segmented, Select, Widget } from '@/widgets/kit';

type Branch='A'|'B'|'C';
type Mode='teacher'|'auto';
const BRANCHES:Record<Branch,string[]>={A:['S','A','D','G'],B:['S','B','E','H'],C:['S','C','F','I']};
const GOALS:Record<Branch,string>={A:'G',B:'H',C:'I'};
const NEXT:Record<string,string>={A:'D',D:'G',B:'E',E:'H',C:'F',F:'I'};
type Prediction={input:string;predicted:string;target:string};
function simulate(goal:Branch, guess:Branch, mode:Mode, steps:number):Prediction[]{
  const truth=BRANCHES[goal], result:Prediction[]=[];
  for(let k=1;k<=steps;k++){
    const input=k===1?'S':mode==='teacher'?truth[k-1]:result[k-2].predicted;
    const predicted=k===1?guess:NEXT[input];
    result.push({input,predicted,target:truth[k]});
  }
  return result;
}
const positions:Record<string,[number,number]>={S:[45,150],A:[150,45],D:[270,45],G:[390,45],B:[150,150],E:[270,150],H:[390,150],C:[150,255],F:[270,255],I:[390,255]};
const options:Branch[]=['A','B','C'];
export default function PathStarTask({ locale = 'es' }: { locale?: Locale } = {}){
const en = locale === 'en'; const tr = (text: string) => en ? (english[text] ?? text) : text;

  const [goal,setGoal]=useState<Branch>('A'),[guess,setGuess]=useState<Branch>('B'),[mode,setMode]=useState<Mode>('teacher'),[steps,setSteps]=useState(0);
  const predictions=useMemo(()=>simulate(goal,guess,mode,steps),[goal,guess,mode,steps]);
  const latest=predictions.at(-1),correct=predictions.filter(p=>p.predicted===p.target).length;
  return <Widget locale={locale} layout="bottom" hint={tr("Elige una rama y avanza para comparar los prefijos que recibe el predictor.")} onReset={()=>{setGoal('A');setGuess('B');setMode('teacher');setSteps(0);}}
    controls={<>
      <Select label={tr("Nodo objetivo")} value={goal} onChange={v=>{setGoal(v);setSteps(0);}} options={options.map(v=>({value:v,label:GOALS[v]}))}/>
      <Select label={tr("Primera rama propuesta")} value={guess} onChange={v=>{setGuess(v);setSteps(0);}} options={options.map(v=>({value:v,label:v}))}/>
      <Segmented label={tr("Prefijo que recibe el predictor")} value={mode} onChange={v=>{setMode(v);setSteps(0);}} options={[{value:'teacher',label:'Teacher forcing'},{value:'auto',label:'Autoregresivo'}]}/>
    </>}
    readouts={<><div>{""}{tr("Predicciones realizadas")}{""}<br/><strong>{steps} / 3</strong></div><div>{""}{tr("Aciertos mostrados")}{""}<br/><strong>{correct} / {steps}</strong></div></>}>
    <p style={{color:'var(--ink-2)',fontSize:'var(--text-sm)'}}>{""}{tr("Grafo explícito: tres brazos dirigidos desde S. El objetivo es")}{" "}<strong>{GOALS[goal]}</strong>{""}{tr(". La primera elección la haces tú; después el predictor sigue la única arista saliente del vértice recibido.")}{""}</p>
    <div><svg viewBox="0 0 440 300" role="img" aria-label={tr("Grafo estrella dirigido desde S con tres ramas y tres aristas por rama")} style={{width:'100%',maxWidth:440,height:'auto',display:'block'}}>
      <defs><marker id="star-arrow" viewBox="0 0 8 8" refX="7" refY="4" markerWidth="6" markerHeight="6" orient="auto-start-reverse"><path d="M 0 0 L 8 4 L 0 8 z" fill="var(--ink-3)"/></marker></defs>
      {options.flatMap(branch=>BRANCHES[branch].slice(0,-1).map((node,i)=>{const [x1,y1]=positions[node],[x2,y2]=positions[BRANCHES[branch][i+1]],dx=x2-x1,dy=y2-y1,dist=Math.hypot(dx,dy);return <line key={`${branch}-${node}`} x1={x1+14*dx/dist} y1={y1+14*dy/dist} x2={x2-17*dx/dist} y2={y2-17*dy/dist} stroke="var(--ink-3)" strokeWidth="2" markerEnd="url(#star-arrow)"/>;}))}
      {Object.entries(positions).map(([node,[x,y]])=><g key={node}>{GOALS[goal]===node&&<circle cx={x} cy={y} r="19" fill="none" stroke="var(--viz-1)" strokeWidth="2" strokeDasharray="3 2"/>}<circle cx={x} cy={y} r="14" fill="var(--surface)" stroke={latest?.input===node?'var(--viz-1)':latest?.predicted===node?'var(--viz-2)':'var(--line)'} strokeWidth={latest?.input===node||latest?.predicted===node?3:2}/><text x={x} y={y+5} textAnchor="middle" fill="var(--ink)" fontWeight="bold" fontSize="16">{node}</text></g>)}
    </svg></div>
    <p style={{fontSize:'var(--text-xs)',color:'var(--ink-2)'}}>{""}{tr("El contorno discontinuo marca el objetivo. Tras cada paso:")}{" "}<span style={{color:'var(--viz-1)'}}>●</span> {" "}{tr("contorno del vértice recibido y")}{" "}<span style={{color:'var(--viz-2)'}}>●</span> {" "}{tr("contorno del vértice predicho.")}{""}</p>
    <div style={{display:'flex',gap:'.5rem',alignItems:'center',flexWrap:'wrap'}}><Button onClick={()=>setSteps(s=>Math.min(3,s+1))} disabled={steps===3}>{""}{tr("Siguiente predicción")}{""}</Button><Button onClick={()=>setSteps(0)}>{""}{tr("Reiniciar recorrido")}{""}</Button></div>
    <div style={{display:'grid',gap:'.35rem',marginTop:'.7rem'}}>{predictions.map((p,i)=><div key={i} style={{border:'1px solid var(--line)',borderRadius:6,padding:'.45rem',fontSize:'var(--text-sm)'}}>{""}{tr("Paso")}{" "}{i+1}{""}{tr(": entrada")}{" "}<strong>{p.input}</strong> {" "}{tr("→ predicción")}{" "}<strong>{p.predicted}</strong>{""}{tr("; objetivo")}{" "}<strong>{p.target}</strong> ({p.predicted===p.target?tr("acierto"):'error'}).</div>)}</div>
    <p style={{fontSize:'var(--text-sm)',color:'var(--ink-2)'}}>{mode==='teacher'?tr("Teacher forcing proporciona el vértice correcto anterior en cada paso, incluso tras una predicción errónea; la fila de predicciones no es una trayectoria generada."):tr("En generación autoregresiva se usa la predicción anterior: una primera rama equivocada lleva a otra hoja.")}</p>
    <p style={{fontSize:'var(--text-xs)',color:'var(--ink-2)'}}>{""}{tr("Modelo didáctico determinista, no una red entrenada. Si se elige a ciegas entre tres ramas equiprobables, la primera decisión acierta con probabilidad 1/3. El ejemplo ilustra el mecanismo estudiado por")}{" "}<a href="https://arxiv.org/abs/2403.06963">Bachmann y Nagarajan</a>{""}{tr("; no prueba que todo modelo falle en todo grafo.")}{""}</p>
  </Widget>;
}
