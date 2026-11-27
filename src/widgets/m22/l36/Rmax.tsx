import {useState} from 'react';
import {Widget,Player,useStepper,Readout,Slider} from '@/widgets/kit';
import data from './data.json';
export default function Rmax(){
  const [episode,setEpisode]=useState(0);const player=useStepper(10,{interval:600});
  const row=data.chainTrace[episode*10+player.step];const [ep,t,state,action,before,next,reward,atPlan]=row;
  return <Widget layout="bottom" hint="Reproduce una trayectoria real del laboratorio y cambia de episodio." onReset={()=>{setEpisode(0);player.reset();}}
    controls={<><Slider label="Episodio" min={0} max={119} step={1} value={episode} onChange={v=>{setEpisode(v);player.reset();}}/><Player stepper={player} label={s=>`Paso ${s+1} de 10`}/></>}
    readouts={<><Readout label="Par al planificar" value={atPlan<4?'Desconocido':'Conocido'} emphasis/><Readout label="Visitas al planificar / ahora" value={`${atPlan} / ${before}`}/><Readout label="Transición / recompensa" value={`${state} → ${next} / ${reward}`}/></>}>
    <div style={{display:'grid',gridTemplateColumns:'repeat(9,minmax(0,1fr))',gap:'0.15rem'}}>{Array.from({length:9},(_,i)=><div key={i} style={{textAlign:'center',padding:'0.5rem 0',border:'1px solid var(--line)',background:i===state?'var(--viz-1)':'var(--surface)',color:i===state?'white':'var(--ink)'}}>{i}</div>)}</div>
    <p style={{fontSize:'var(--text-xs)',color:'var(--ink-2)'}}>Episodio {ep+1}, paso {t+1}; acción {action}. Al comienzo del episodio, un par con menos de cuatro visitas se modela como recompensa 1 durante los pasos restantes. La política permanece fija hasta el siguiente episodio. El estado real 8 paga 1 por paso.</p>
  </Widget>;
}
