import { useState } from 'react';
import { Widget, Segmented, Slider, Readout, LineChart, num } from '@/widgets/kit';
import data from './control_data.json';

/** Trayectorias guardadas de dos optimizaciones diferenciables reales. */
export default function DifferentiableControl() {
  const [scenario,setScenario]=useState('0');
  const [iteration,setIteration]=useState(0);
  const [horizon,setHorizon]=useState(20);
  const run=data.experiments[Number(scenario)],snap=run.snapshots[iteration];
  const points=(values:number[])=>values.map((y,i)=>[2*Math.PI*i/values.length,y] as [number,number]);
  return <Widget layout="bottom" hint="Elige uno de los dos perfiles objetivo y recorre las iteraciones reales. El mapa caótico es un ejemplo separado, no el solver de Burgers."
    onReset={()=>{setScenario('0');setIteration(0);setHorizon(20);}}
    controls={<><Segmented label="Perfil objetivo" value={scenario} onChange={v=>{setScenario(v);setIteration(0);}} options={[{value:'0',label:'Objetivo A'},{value:'1',label:'Objetivo B'}]} />
      <Slider label="Iteración guardada" value={iteration} min={0} max={4} step={1} onChange={setIteration} format={v=>`${run.snapshots[v].iteration}`} />
      <Slider label="Horizonte del mapa caótico" value={horizon} min={1} max={60} step={1} onChange={setHorizon} /></>}
    readouts={<><Readout label="Objetivo regularizado" value={num(snap.loss,5)} /><Readout label="Coeficiente seno" value={num(snap.params[0],3)} />
      <Readout label="log10 de sensibilidad" value={num(data.chaos_log10[horizon-1][1],2)} /></>}>
    <LineChart series={[
      {name:'Objetivo',color:'var(--ink-2)',dashed:true,points:points(run.target)},
      {name:'Estado final',color:'var(--viz-1)',points:points(snap.prediction)},
    ]} x={{label:'Posición periódica',domain:[0,2*Math.PI]}} y={{label:'Estado'}} height={220} />
    <LineChart series={[{name:'Sensibilidad del mapa',color:'var(--viz-2)',points:data.chaos_log10 as [number,number][]}]}
      x={{label:'Número de iteraciones'}} y={{label:'log10 |derivada|'}} marker={horizon} height={200} />
    <p style={{color:'var(--ink-2)',fontSize:'0.85rem'}}>Control: Burgers periódico, 160 pasos RK4 y dos modos de forzamiento. La segunda gráfica muestra la derivada del mapa logístico caótico; sus picos dependen de la trayectoria y no son una garantía de crecimiento monótono.</p>
  </Widget>;
}
