import {useState} from 'react';
import {Widget,Player,useStepper,Readout} from '@/widgets/kit';
import {casinoModel,infer} from './lib';
const model=casinoModel(),obs=[0,5,5,5,1,5],r=infer(model,obs);
export default function ViterbiTrellis(){
 const stepper=useStepper(obs.length*2+1,{interval:650}),t=stepper.step,[selected,setSelected]=useState<[number,number]>([0,0]);
 const [i,j]=2*selected[0]+selected[1]<=t?selected:[0,0], scores=i===0?[]:r.delta[i-1].map((d,k)=>d+Math.log(model.A[k][j])+Math.log(model.B[j][obs[i]]));
 const txt=(v:number)=>Number.isFinite(v)?v.toFixed(2):'−∞';
 return <Widget layout="bottom" hint="Avanza casilla a casilla, selecciona una celda revelada y compara ambos predecesores. El último paso reconstruye la trayectoria." onReset={()=>{stepper.reset();setSelected([0,0]);}} controls={<Player stepper={stepper} label={s=>s===obs.length*2?'Retroceso completo':`casilla ${s+1} de ${obs.length*2}`}/>} readouts={<><Readout label="Observaciones" value={obs.map(x=>x+1).join(' · ')}/><Readout label="Celda seleccionada" value={`t=${i+1}, estado ${j===0?'justo':'cargado'}`}/><Readout label="Contribuciones justo / cargado" value={i===0?'prior y emisión':scores.map(txt).join(' / ')}/><Readout label="Predecesor ganador" value={i===0?'inicio':r.back[i][j]===0?'justo':'cargado'}/></>}>
 <div style={{display:'grid',gridTemplateColumns:'repeat(6,minmax(0,1fr))',gap:'.35rem'}}>
 {obs.map((o,k)=><div key={k} style={{textAlign:'center',fontSize:'.8rem'}}>t{k+1}<br/>dado {o+1}</div>)}
 {[0,1].map(j=>obs.map((_,i)=><button key={`${i}-${j}`} type="button" disabled={2*i+j>t} onClick={()=>setSelected([i,j])} onMouseEnter={()=>{if(2*i+j<=t)setSelected([i,j]);}} onFocus={()=>setSelected([i,j])} aria-label={`tiempo ${i+1}, ${j===0?'justo':'cargado'}`} style={{border:'1px solid var(--line)',borderRadius:6,padding:'.5rem .1rem',background:t===obs.length*2&&r.path[i]===j?'var(--viz-1)':'var(--surface-2)',color:t===obs.length*2&&r.path[i]===j?'white':'var(--ink)',cursor:2*i+j>t?'default':'pointer',fontSize:'.75rem'}}>{j===0?'J':'C'}<br/>{2*i+j<=t?txt(r.delta[i][j]):'·'}</button>))}
 </div><p style={{color:'var(--ink-2)',fontSize:'.85rem'}}>Cada casilla es la mejor log-probabilidad conjunta que termina en ese estado; no es una marginal. La observación inicial usa prior y emisión. El retroceso sigue punteros desde el mejor estado final.</p>
 </Widget>;
}
