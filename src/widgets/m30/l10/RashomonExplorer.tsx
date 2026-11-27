import { useState } from 'react';
import { Widget, Plot, PointMark, Slider, Readout, Legend, num } from '@/widgets/kit';
import data from './rashomon-data.json';

/** Compara atribuciones marginales y cambios discretos de veinte modelos realmente entrenados. */
export default function RashomonExplorer(){
  const [caseId,setCaseId]=useState(3),[modelId,setModelId]=useState(0);
  const rows=data.models.map(m=>m.cases[caseId]);
  const selected=data.models[modelId], entry=selected.cases[caseId], point=data.cases[caseId];
  const values=rows.flatMap(r=>[r.phi1,r.phi2]);
  const lo=Math.min(-.05,...values)-.05,hi=Math.max(.05,...values)+.05;
  return <Widget layout="bottom" hint="Elige un par observado y un modelo. Los puntos comparan atribuciones y cambios discretos; los cambios en estados de pago no son recomendaciones accionables."
    onReset={()=>{setCaseId(3);setModelId(0)}} controls={<><Slider label="Par observado" value={caseId} min={0} max={data.cases.length-1} step={1} onChange={setCaseId} format={v=>String(v+1)}/><Slider label="Modelo" value={modelId} min={0} max={data.models.length-1} step={1} onChange={setModelId} format={v=>String(v+1)}/></>}
    readouts={<><Readout label="Par PAY_0, PAY_2" value={`(${point.join(', ')})`}/><Readout label="Familia y semilla" value={`${selected.family}, ${selected.seed}`}/><Readout label="Exactitud en validación" value={num(selected.val_accuracy,3)}/><Readout label="Probabilidad" value={num(entry.p,3)}/><Readout label="Distancia discreta" value={entry.distance===null?'Sin cambio':num(entry.distance,2)}/></>}>
    <Legend items={[{label:'SHAP PAY_0',color:'var(--viz-1)',kind:'dot'},{label:'SHAP PAY_2',color:'var(--viz-2)',kind:'dot'},{label:'Modelo seleccionado / cambio',color:'var(--viz-5)',kind:'dot'}]}/>
    <div style={{display:'grid',gridTemplateColumns:'repeat(auto-fit, minmax(min(100%, 260px), 1fr))',gap:'1rem'}}>
      <Plot x={[0,21]} y={[lo,hi]} height={240} equal={false} margin={{left:40}} xLabel="modelo" yLabel="atribución" ariaLabel="Atribuciones de veinte modelos">
        {rows.map((r,i)=><PointMark key={`a${i}`} at={[i+1,r.phi1]} color="var(--viz-1)" r={3}/>)}
        {rows.map((r,i)=><PointMark key={`b${i}`} at={[i+1,r.phi2]} color="var(--viz-2)" r={3}/>)}
        <PointMark at={[modelId+1,entry.phi1]} color="var(--viz-5)" r={5} hollow/>
      </Plot>
      <Plot x={[-2.5,8.5]} y={[-2.5,8.5]} height={240} equal={false} xLabel="PAY_0" yLabel="PAY_2" ariaLabel="Par inicial y contrafactuales discretos">
        {rows.map((r,i)=>r.cf&&<PointMark key={i} at={[r.cf[0],r.cf[1]]} color="var(--viz-2)" r={3}/>)}
        <PointMark at={[point[0],point[1]]} color="var(--viz-1)" r={5}/>
        {entry.cf&&<PointMark at={[entry.cf[0],entry.cf[1]]} color="var(--viz-5)" r={5} hollow/>}
      </Plot>
    </div>
  </Widget>;
}
