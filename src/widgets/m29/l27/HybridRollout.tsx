import { useState } from 'react';
import { Widget, Segmented, Slider, Readout, LineChart, num } from '@/widgets/kit';
import data from './hybrid_data.json';

/** Trayectorias y métricas reales de los dos horizontes de entrenamiento. */
export default function HybridRollout() {
  const [frame,setFrame]=useState(1);
  const [view,setView]=useState<'profile'|'error'|'energy'>('profile');
  const snap=data.frames[frame],step=snap.step;
  const points=(a:number[])=>a.map((v,i)=>[2*Math.PI*i/a.length,v] as [number,number]);
  const times=(a:number[])=>a.map((v,i)=>[i*data.dt,v] as [number,number]);
  const series=view==='profile'?[
    {name:'Referencia',color:'var(--ink-2)',dashed:true,points:points(snap.reference)},
    {name:'Grueso',color:'var(--viz-1)',points:points(snap.grueso)},
    {name:'Un paso',color:'var(--viz-2)',points:points(snap.un_paso)},
    {name:'Ocho pasos',color:'var(--viz-3)',points:points(snap.ocho_pasos)},
  ]:view==='error'?[
    {name:'Grueso',color:'var(--viz-1)',points:times(data.errors.grueso)},
    {name:'Un paso',color:'var(--viz-2)',points:times(data.errors.un_paso)},
    {name:'Ocho pasos',color:'var(--viz-3)',points:times(data.errors.ocho_pasos)},
  ]:[
    {name:'Referencia',color:'var(--ink-2)',dashed:true,points:times(data.reference_energy)},
    {name:'Grueso',color:'var(--viz-1)',points:times(data.energy.grueso)},
    {name:'Un paso',color:'var(--viz-2)',points:times(data.energy.un_paso)},
    {name:'Ocho pasos',color:'var(--viz-3)',points:times(data.energy.ocho_pasos)},
  ];
  return <Widget layout="bottom" hint="Recorre los pasos guardados y cambia entre un perfil, el error medio y la energía; el entrenamiento de ocho pasos cuesta más."
    onReset={()=>{setFrame(1);setView('profile');}}
    controls={<><Segmented label="Vista" value={view} onChange={setView} options={[{value:'profile',label:'Perfil'},{value:'error',label:'Error'},{value:'energy',label:'Energía'}]} />
      <Slider label="Estado guardado" value={frame} min={0} max={4} step={1} onChange={setFrame} format={v=>`${data.frames[v].step} pasos`} /></>}
    readouts={<><Readout label="Error medio grueso" value={num(data.errors.grueso[step],4)} />
      <Readout label="Error medio un paso" value={num(data.errors.un_paso[step],4)} />
      <Readout label="Error medio ocho pasos" value={num(data.errors.ocho_pasos[step],4)} /></>}>
    <LineChart series={series} x={{label:view==='profile'?'Posición periódica':'Tiempo físico'}}
      y={{label:view==='profile'?'Estado':view==='error'?'Error relativo medio':'Energía media'}} marker={view==='profile'?undefined:step*data.dt} height={250} />
    <p style={{color:'var(--ink-2)',fontSize:'0.85rem'}}>Burgers periódico sin forzamiento, 12 entradas reservadas y una semilla; perfil de la primera entrada, métricas promediadas sobre las 12. La referencia de 64 puntos no es exacta y la conservación de media no garantiza estabilidad futura.</p>
  </Widget>;
}
