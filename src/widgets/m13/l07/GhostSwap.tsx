import {Widget, Player, useStepper, Readout} from '@/widgets/kit';
export default function GhostSwap(){
 const stepper=useStepper(5,{interval:850}), s=stepper.step, sign=[1,-1,-1,1];
 return <Widget onReset={stepper.reset} hint="Las dos muestras son intercambiables porque cada pareja es i.i.d. El signo cambia la orientación de la diferencia de cada pareja."
 controls={<Player stepper={stepper} label={n=>`${n} de 4 parejas procesadas`}/>}
 readouts={<><Readout label="Parejas procesadas" value={`${s}/4`}/><Readout label="Intercambios" value={String(sign.slice(0,s).filter(v=>v<0).length)} emphasis/></>}>
 <div style={{display:'grid',gridTemplateColumns:'repeat(2,minmax(0,1fr))',gap:8}}>{sign.map((v,i)=>{const swapped=i<s&&v<0;return <div key={i} style={{border:'1px solid var(--viz-axis)',borderRadius:6,padding:12,color:'var(--ink)',textAlign:'center'}}><strong>Pareja {i+1}</strong><div>σ = {v>0?'+1':'−1'}</div><div style={{color:'var(--viz-1)'}}>{swapped?`z′${i+1} | z${i+1}`:`z${i+1} | z′${i+1}`}</div><small>{i>=s?'pendiente':swapped?'intercambiada':'sin intercambio'}</small></div>;})}</div>
 </Widget>;
}
