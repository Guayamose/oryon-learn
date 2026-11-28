import {useState} from 'react';
import {Segmented,Slider,Widget,num,pct} from '@/widgets/kit';

type State=0|1;
type Action=0|1;
type Branch={next:State|2; probability:number; reward:number};
const ACTIONS=['Segura','Arriesgada'];
const STATES=['Inicio','Continuación','Terminal'];

function branches(state:State,action:Action,p:number):Branch[]{
 if(action===0)return [{next:2,probability:1,reward:state===0?2:3}];
 return state===0?[{next:1,probability:p,reward:0},{next:2,probability:1-p,reward:-1}]:[{next:0,probability:p,reward:1},{next:2,probability:1-p,reward:0}];
}
function solve(p:number,pi0:number,pi1:number,gamma:number):[number,number,number]{
 const a0=2*pi0-(1-p)*(1-pi0),b0=(1-pi0)*p*gamma;
 const a1=3*pi1+(1-pi1)*p,b1=(1-pi1)*p*gamma;
 const v0=(a0+b0*a1)/(1-b0*b1),v1=a1+b1*v0;
 return [v0,v1,0];
}
export default function BackupDiagram({locale='es'}:{locale?:'es'|'en'}){
 const en=locale==='en';
 const actions=en?['Safe','Risky']:ACTIONS, states=en?['Start','Continuation','Terminal']:STATES;
 const [state,setState]=useState<State>(0),[mode,setMode]=useState<'V'|'Q'>('V'),[action,setAction]=useState<Action>(1);
 const [pi0,setPi0]=useState(.6),[pi1,setPi1]=useState(.5),[p,setP]=useState(.7),[gamma,setGamma]=useState(.9),[stage,setStage]=useState(2);
 const values=solve(p,pi0,pi1,gamma),policy=[state===0?pi0:pi1,state===0?1-pi0:1-pi1];
 const qs=([0,1] as Action[]).map(a=>branches(state,a,p).reduce((sum,b)=>sum+b.probability*(b.reward+gamma*values[b.next]),0));
 const selected=mode==='V'?values[state]:qs[action],visibleActions=mode==='V'?[0,1] as Action[]:[action];
 return <Widget layout="bottom" hint={en ? "Choose a state and expand the backup; compare the roles of policy and transition." : "Elige un estado y despliega el respaldo; compara cómo intervienen política y transición."} onReset={()=>{setState(0);setMode('V');setAction(1);setPi0(.6);setPi1(.5);setP(.7);setGamma(.9);setStage(2);}}
  controls={<><Segmented label={en ? "State" : "Estado"} value={String(state)} onChange={v=>setState(Number(v) as State)} options={[{value:'0',label:en?"Start":"Inicio"},{value:'1',label:en?"Continuation":"Continuación"}]}/><Segmented label={en ? "Backup" : "Respaldo"} value={mode} onChange={v=>setMode(v as 'V'|'Q')} options={[{value:'V',label:en?"Policy V":"V de política"},{value:'Q',label:en?"Action Q":"Q de acción"}]}/>{mode==='Q'&&<Segmented label={en ? "Fixed action" : "Acción fijada"} value={String(action)} onChange={v=>setAction(Number(v) as Action)} options={[{value:'0',label:en?"Safe":"Segura"},{value:'1',label:en?"Risky":"Arriesgada"}]}/>}<Slider label={en ? "π(safe | start)" : "π(segura | inicio)"} value={pi0} min={0} max={1} step={.05} onChange={setPi0} format={v=>pct(v,0)}/><Slider label={en ? "π(safe | continuation)" : "π(segura | continuación)"} value={pi1} min={0} max={1} step={.05} onChange={setPi1} format={v=>pct(v,0)}/><Slider label={en ? "Nonterminal transition probability" : "Probabilidad de transición no terminal"} value={p} min={0} max={1} step={.05} onChange={setP} format={v=>pct(v,0)}/><Slider label={en ? "Discount γ" : "Descuento γ"} value={gamma} min={0} max={.99} step={.01} onChange={setGamma} format={v=>num(v,2)}/><Slider label={en ? "Expand backup" : "Desplegar respaldo"} value={stage} min={0} max={2} step={1} onChange={setStage}/></>}
  readouts={<><div>{en?'Value':'Valor'} {mode}<br/><strong>{num(selected,3)}</strong></div><div>{en?'V(start)':'V(inicio)'}<br/><strong>{num(values[0],3)}</strong></div><div>{en?'V(continuation)':'V(continuación)'}<br/><strong>{num(values[1],3)}</strong></div></>}>
  <div style={{textAlign:'center',border:'1px solid var(--line)',borderRadius:8,padding:'0.6rem',color:'var(--ink)',fontSize:'var(--text-sm)'}}><strong>{mode==='V'?'V':'Q'}({states[state]}{mode==='Q'?`, ${actions[action]}`:''}) = {num(selected,3)}</strong><br/><span style={{color:'var(--ink-2)'}}>{mode==='V'?(en?'Averages over actions of π.':'Promedia sobre las acciones de π.'):(en?'The action is fixed; the policy acts after the transition.':'La acción está fijada; la política actúa después de la transición.')}</span></div>
  {stage>=1&&<div style={{display:'grid',gridTemplateColumns:'repeat(auto-fit,minmax(min(100%, 240px),1fr))',gap:12,marginTop:14}}>{visibleActions.map(a=><section key={a} style={{border:'1px solid var(--line)',borderTop:`3px solid var(--viz-${a+1})`,borderRadius:8,padding:'0.65rem',minWidth:0}}>
   <strong style={{color:'var(--ink)'}}>{actions[a]}</strong><div style={{fontSize:'var(--text-sm)',color:'var(--ink-2)'}}>{mode==='V'?`π = ${pct(policy[a],0)} · `:''}Q = {num(qs[a],3)}{mode==='V'?` → ${en?'contribution':'contribución'} ${num(policy[a]*qs[a],3)}`:''}</div>
   {stage>=2&&<div style={{fontSize:'var(--text-xs)',color:'var(--ink-2)',marginTop:8}}>{branches(state,a,p).map((b,i)=><div key={i} style={{marginTop:5}}>P = {num(b.probability,2)} · (r = {num(b.reward,1)} + {num(gamma,2)} × V({states[b.next]}) = {num(values[b.next],3)})<br/><strong style={{color:'var(--ink)'}}>{en?'Contribution':'Aporta'} {num(b.probability*(b.reward+gamma*values[b.next]),3)}</strong></div>)}</div>}
  </section>)}</div>}
  <p style={{fontSize:'var(--text-xs)',color:'var(--ink-2)'}}>{en?"The safe action ends and pays 2 from Start or 3 from Continuation. The risky action moves to the other state with probability p, paying 0 from Start and 1 from Continuation; on failure it ends and pays −1 or 0 respectively. Terminal is absorbing with later reward 0 and V(terminal)=0. The indicated reward arrives on the current transition, before discounting the next value by γ.":"La acción segura termina y paga 2 desde Inicio o 3 desde Continuación. La arriesgada va al otro estado con probabilidad p, pagando 0 desde Inicio y 1 desde Continuación; si falla, termina y paga −1 o 0, respectivamente. El terminal es absorbente con recompensa posterior 0 y V(terminal)=0. La recompensa indicada se recibe en la transición actual, antes del factor γ del valor siguiente."}</p>
  <p style={{fontSize:'var(--text-xs)',color:'var(--ink-2)'}}>{en?"Values exactly solve the two Bellman equations for the chosen policy. Q mode fixes the initial action and follows π thereafter; V mode also averages over action probabilities. Zero-probability branches are shown to keep the model visible.":"Los valores son la solución exacta del sistema de dos ecuaciones de Bellman para la política elegida. En el modo Q se fija la acción inicial y después se sigue π; en modo V las probabilidades de acción también se suman. Se muestran ramas de probabilidad cero para conservar visible el modelo."}</p>
 </Widget>;
}
