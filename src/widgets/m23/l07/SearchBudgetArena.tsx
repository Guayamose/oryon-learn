import { useMemo, useState } from 'react';
import { Widget, Slider, LineChart, Readout, rng, pct } from '@/widgets/kit';

type State={depth:number; good:boolean; score:number; group:number};
type Tree=State & {n:number; sum:number; children:Tree[]};
const D=4, TRIALS=48;
const budgets=[12,24,48,96];

/** Competición determinista entre búsquedas en un árbol estocástico de juguete. */
export default function SearchBudgetArena({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const [q,setQ]=useState(.55), [noise,setNoise]=useState(.65), [budget,setBudget]=useState(48);
  const curves=useMemo(()=>{
    function run(method:number,B:number,seed:number){
      const r=rng(seed); let used=0, success=false;
      const root=():State=>({depth:0,good:true,score:1,group:-1});
      const next=(s:State,group:number):State=>{
        used++;
        const good=s.good && r.uniform()<q;
        return {depth:s.depth+1,good,score:good?1-noise*r.uniform():noise*r.uniform(),group};
      };
      if(method===0){
        while(used+D<=B){let s=root();for(let d=0;d<D;d++) s=next(s,0); if(s.good) success=true;}
      } else if(method===1 || method===2){
        while(used<B && !success){
          let beam=[root()];
          for(let depth=0;depth<D && used<B && beam.length;depth++){
            const nextBeam:State[]=[];
            for(const parent of beam) for(let j=0;j<3 && used<B;j++){
              const child=next(parent,depth===0?j:parent.group);
              if(child.depth===D && child.good) success=true;
              nextBeam.push(child);
            }
            nextBeam.sort((a,b)=>b.score-a.score);
            if(method===1) beam=nextBeam.slice(0,3);
            else {
              const groups=new Set<number>(); beam=[];
              for(const child of nextBeam) if(!groups.has(child.group)){beam.push(child);groups.add(child.group);}
              beam=beam.slice(0,3);
            }
          }
        }
      } else {
        const rt:Tree={...root(),n:0,sum:0,children:[]};
        const expandable=(t:Tree):boolean=>t.depth<D && (t.children.length<3 || t.children.some(expandable));
        while(used<B && expandable(rt) && !success){
          let t=rt; const path=[t];
          while(t.depth<D && t.children.length===3){
            const allowed=t.children.filter(expandable);
            if(!allowed.length) break;
            const parent=t;
            t=allowed.reduce((best,x)=>{
              const v=(z:Tree)=>(z.n?z.sum/z.n:0)+1.5*Math.sqrt(Math.max(1,parent.n))/(3*(1+z.n));
              return v(x)>v(best)?x:best;
            });path.push(t);
          }
          if(t.depth<D && t.children.length<3){
            const s=next(t,t.depth===0?t.children.length:t.group);
            const child:Tree={...s,n:0,sum:0,children:[]}; t.children.push(child);path.push(child);t=child;
            if(t.depth===D && t.good) success=true;
            const value=t.depth===D ? Number(t.good) : t.score;
            for(const n of path){n.n++;n.sum+=value;}
          } else break;
        }
      }
      return Number(success);
    }
    return [0,1,2,3].map(method=>budgets.map(B=>{
      let wins=0;for(let k=0;k<TRIALS;k++) wins+=run(method,B,10000*method+100*B+k);
      return [B,wins/TRIALS] as [number,number];
    }));
  },[q,noise]);
  const selected=budgets.indexOf(budget);
  const labels=['Best-of-N',(en ? 'Beam' : 'Haz'),(en ? 'Diverse beam' : 'Haz diverso'),'MCTS'];
  const colors=['var(--viz-1)','var(--viz-2)','var(--viz-3)','var(--viz-5)'];
  return <Widget locale={locale} layout="bottom" hint={en ? "Adjust difficulty and noise. Budget counts proposed steps and an exact verifier recognizes correct endings." : "Cambia dificultad y ruido. El presupuesto cuenta pasos propuestos y un verificador exacto reconoce los finales correctos."} onReset={()=>{setQ(.55);setNoise(.65);setBudget(48);}}
    controls={<><Slider label={en ? "Probability of a correct step" : "Probabilidad de paso correcto"} value={q} min={.25} max={.9} step={.05} onChange={setQ}/><Slider label={en ? "Evaluator noise" : "Ruido del evaluador"} value={noise} min={.5} max={1} step={.05} onChange={setNoise}/><Slider label={en ? "Displayed budget" : "Presupuesto mostrado"} value={budget} min={12} max={96} step={12} onChange={v=>setBudget(budgets.reduce((a,b)=>Math.abs(b-v)<Math.abs(a-v)?b:a))}/></>}
    readouts={<>{curves.map((curve,i)=><Readout key={labels[i]} label={labels[i]} value={pct(curve[selected][1])}/>)}</>}>
    <LineChart series={curves.map((points,i)=>({name:labels[i],points,color:colors[i]}))} x={{label:(en ? 'Proposed steps' : 'Pasos propuestos')}} y={{label:(en ? 'Success rate' : 'Proporción de éxito'),domain:[0,1]}} marker={budget} height={270}/>
    <p style={{padding:'0 1rem',color:'var(--ink-2)'}}>{en ? <>Synthetic tree of depth 4, {TRIALS} trials per point. The evaluator sees a noisy signal of prefix viability; failures cannot be recovered. The curves are not language-model data.</> : <>Árbol sintético de profundidad 4, {TRIALS} ensayos por punto. El evaluador ve una señal ruidosa de si el prefijo sigue siendo viable; ningún fallo se recupera. Las curvas no son datos de un modelo de lenguaje.</>}</p>
  </Widget>;
}
