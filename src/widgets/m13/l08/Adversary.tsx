import {Widget, Player, useStepper, Readout, num} from '@/widgets/kit';
const d=9,eps=.05,rare=8*eps/(d-1);
// Secuencia y etiquetas fijas: una realización ilustrativa, no una garantía de cada muestra.
const samples=[0,3,0,0,6,0,2,0,0,0,1,0,0,5,0,0,4,0,0,7];
const labels=[0,1,0,1,1,0,1,0,1];
export default function Adversary(){const stepper=useStepper(samples.length+1,{interval:700}),step=stepper.step,seen=new Set(samples.slice(0,step));
 const missed=labels.slice(1).reduce((a,y,i)=>a+(y===1&&!seen.has(i+1)?rare:0),0);
 return <Widget onReset={stepper.reset} hint="El ejemplo muestra una sola secuencia y una regla que predice 0 en los puntos no vistos. La cota se prueba promediando etiquetas aleatorias fijadas antes de muestrear."
 controls={<Player stepper={stepper} label={s=>`${s} observaciones`}/>}
 readouts={<><Readout label="Masa rara total" value={num(8*eps,2)}/><Readout label="Puntos raros vistos" value={`${[...seen].filter(x=>x>0).length}/${d-1}`}/><Readout label="Error en raros no vistos" value={num(missed,3)} emphasis/></>}>
 <div style={{display:'grid',gridTemplateColumns:'repeat(3,minmax(0,1fr))',gap:8}}>{labels.map((y,i)=><div key={i} style={{padding:10,border:'1px solid var(--viz-axis)',borderRadius:6,color:'var(--ink)',background:seen.has(i)?'var(--viz-surface)':'transparent',textAlign:'center'}}><strong>{i===0?'Pesado':`Raro ${i}`}</strong><div>masa {num(i===0?1-8*eps:rare,2)}</div><div>{seen.has(i)?`visto: etiqueta ${y}`:'sin ver'}</div></div>)}</div>
 </Widget>;
}
