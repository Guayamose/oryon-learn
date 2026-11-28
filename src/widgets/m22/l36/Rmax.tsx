import {useState} from 'react';
import {Widget,Player,useStepper,Readout,Slider} from '@/widgets/kit';
import data from './data.json';
export default function Rmax({ locale = 'es' }: { locale?: 'es' | 'en' }){
 const en = locale === 'en';
  const [episode,setEpisode]=useState(0);const player=useStepper(10,{interval:600});
  const row=data.chainTrace[episode*10+player.step];const [ep,t,state,action,before,next,reward,atPlan]=row;
  return <Widget layout="bottom" hint={en ? "Replay an actual laboratory trajectory and change the episode." : "Reproduce una trayectoria real del laboratorio y cambia de episodio."} onReset={()=>{setEpisode(0);player.reset();}}
    controls={<><Slider label={en ? "Episode" : "Episodio"} min={0} max={119} step={1} value={episode} onChange={v=>{setEpisode(v);player.reset();}}/><Player stepper={player} label={s=>`${en ? 'Step' : 'Paso'} ${s+1} ${en ? 'of' : 'de'} 10`}/></>}
    readouts={<><Readout label={en ? "Pair at planning time" : "Par al planificar"} value={atPlan<4?(en ? "Unknown" : 'Desconocido'):(en ? "Known" : 'Conocido')} emphasis/><Readout label={en ? "Visits at planning / now" : "Visitas al planificar / ahora"} value={`${atPlan} / ${before}`}/><Readout label={en ? "Transition / reward" : "Transición / recompensa"} value={`${state} → ${next} / ${reward}`}/></>}>
    <div style={{display:'grid',gridTemplateColumns:'repeat(9,minmax(0,1fr))',gap:'0.15rem'}}>{Array.from({length:9},(_,i)=><div key={i} style={{textAlign:'center',padding:'0.5rem 0',border:'1px solid var(--line)',background:i===state?'var(--viz-1)':'var(--surface)',color:i===state?'white':'var(--ink)'}}>{i}</div>)}</div>
    <p style={{fontSize:'var(--text-xs)',color:'var(--ink-2)'}}>{en ? 'Episode' : 'Episodio'} {ep+1}, {en ? 'step' : 'paso'} {t+1}; {en ? 'action' : 'acción'} {action}. {en ? 'At the start of the episode, a pair with fewer than four visits is modeled as reward 1 for the remaining steps. The policy remains fixed until the next episode. True state 8 pays 1 per step.' : 'Al comienzo del episodio, un par con menos de cuatro visitas se modela como recompensa 1 durante los pasos restantes. La política permanece fija hasta el siguiente episodio. El estado real 8 paga 1 por paso.'}</p>
  </Widget>;
}
