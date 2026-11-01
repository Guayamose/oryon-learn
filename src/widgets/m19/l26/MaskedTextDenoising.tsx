import { useMemo, useState } from 'react';
import { Player, Segmented, Slider, Widget, num, rng, useStepper } from '@/widgets/kit';
import { MASK, N, VOCAB, choose, conditional, grammatical, joint, type Sentence } from './small-language';
import { Text8Generation } from './Text8Trace';

type Steps='1'|'2'|'4';
type Strategy='random'|'confidence';
function generate(steps:number,strategy:Strategy,seed:number){
 const random=rng(seed),frames:Sentence[]=[Array(N).fill(MASK)];let state=frames[0];
 for(let step=0;step<steps;step++){
  const masked=state.map((v,i)=>v===MASK?i:-1).filter(i=>i>=0),scored=masked.map(i=>({i,probs:conditional(state,i),tie:random.uniform()}));
  if(strategy==='confidence')scored.sort((a,b)=>Math.max(...b.probs)-Math.max(...a.probs)||a.tie-b.tie);else scored.sort((a,b)=>a.tie-b.tie);
  const count=Math.floor((step+1)*N/steps)-Math.floor(step*N/steps),choices=scored.slice(0,count).map(item=>({i:item.i,token:VOCAB[item.i][choose(item.probs,random)]}));
  const next=[...state];for(const c of choices)next[c.i]=c.token;frames.push(next);state=next;
 }
 return frames;
}
export default function MaskedTextDenoising(){
 const [steps,setSteps]=useState<Steps>('2'),[strategy,setStrategy]=useState<Strategy>('random'),[seed,setSeed]=useState(2610),[revision,setRevision]=useState(0);
 const player=useStepper(Number(steps)+1,{interval:850}),frames=useMemo(()=>generate(Number(steps),strategy,seed),[steps,strategy,seed]);
 const frame=frames[Math.min(player.step,frames.length-1)],complete=!frame.includes(MASK),acceptable=complete&&grammatical(frame),p=complete?joint(frame):null;
 function reset(nextSteps:Steps=steps,nextStrategy:Strategy=strategy,nextSeed=seed){player.reset();setSteps(nextSteps);setStrategy(nextStrategy);setSeed(nextSeed);}
 return <Widget layout="bottom" hint="Reproduce el desenmascarado y cambia el número de pasos, el criterio y la semilla." onReset={()=>{reset('2','random',2610);setRevision(v=>v+1);}} controls={<>
  <Segmented label="Pasos de desenmascarado" value={steps} onChange={v=>reset(v)} options={(['1','2','4'] as Steps[]).map(value=>({value,label:value}))}/>
  <Segmented label="Criterio" value={strategy} onChange={v=>reset(steps,v)} options={[{value:'random',label:'Aleatorio'},{value:'confidence',label:'Confianza'}]}/>
  <Slider label="Semilla" value={seed} min={2610} max={2629} step={1} onChange={v=>reset(steps,strategy,v)}/>
 </>} readouts={<>
  <div><span style={{color:'var(--ink-2)'}}>Pasadas conceptuales</span><br/><strong>{player.step} / {steps}</strong></div>
  <div><span style={{color:'var(--ink-2)'}}>Concordancia</span><br/><strong>{complete?(acceptable?'Coherente':'Fuera de la gramática'):'Pendiente'}</strong></div>
  <div><span style={{color:'var(--ink-2)'}}>Probabilidad conjunta</span><br/><strong>{p===null?'Pendiente':num(p,6)}</strong></div>
 </>}>
  <p style={{color:'var(--ink-2)',fontSize:'var(--text-sm)',margin:'0 0 .6rem'}}>El prefijo «Hoy:» permanece fijo. Cada pasada predice todos los tokens que siguen ocultos y revela el grupo elegido; las decisiones simultáneas no se condicionan entre sí.</p>
  <div style={{display:'flex',gap:'.5rem',flexWrap:'wrap',alignItems:'center',padding:'1rem',border:'1px solid var(--line)',borderRadius:'.55rem'}}><strong>Hoy:</strong>{frame.map((token,i)=><span key={i} style={{padding:'.45rem .6rem',border:`1px solid ${token===MASK?'var(--line)':'var(--viz-1)'}`,borderRadius:'.4rem',background:'var(--surface-2)',fontWeight:600}}>{token}</span>)}<strong>.</strong></div>
  <div style={{margin:'.8rem 0'}}><Player stepper={player} label={i=>`Pasada ${i} de ${steps}`}/></div>
  <p style={{color:'var(--ink-2)',fontSize:'var(--text-xs)',margin:'.6rem 0 0'}}>Modelo didáctico explícito, sin red entrenada: ocho frases gramaticales combinan singular/plural, gato/perro y dormir/jugar. La probabilidad singular es 0,6; animal y acción son equiprobables. Para que toda frase tenga probabilidad positiva, el 98 % de masa sigue esa gramática y el 2 % restante es uniforme sobre las 128 combinaciones posibles. El posterior de cada token se calcula sumando exactamente las frases compatibles con lo ya revelado.</p>
  <p style={{color:'var(--ink-2)',fontSize:'var(--text-xs)',margin:'.5rem 0 0'}}>En una pasada paralela se muestrea cada posición de su marginal antes de revelar las demás, por lo que puede aparecer una combinación de baja probabilidad o discordante. La confianza es el máximo de la marginal y solo decide qué posiciones revelar primero. Cambiar pasos o semilla cambia el procedimiento; más pasos no garantizan siempre una frase mejor. Una «pasada» representa una evaluación conjunta hipotética que proporciona todas las marginales, no una medición de latencia ni de una red real.</p>
  <Text8Generation key={revision}/>
 </Widget>;
}
