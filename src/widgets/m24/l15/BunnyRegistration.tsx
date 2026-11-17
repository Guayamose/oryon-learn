import { useState } from 'react';
import { Widget, Segmented, Slider, Toggle, Readout, Legend, Player, useStepper, useThemeTokens, num, type Vec3 } from '@/widgets/kit';
import { Scene3D, Points3D, Curve3D } from '@/widgets/kit/Scene3D';
import data from './icp-data.json';

/** Recorrido de ICP precalculado sobre una muestra reproducible del conejo de Stanford. */
export default function ICPExplorer() {
  const [angle,setAngle]=useState(60), [mode,setMode]=useState<'punto'|'plano'>('punto'), [pairs,setPairs]=useState(true);
  const stepper=useStepper(16,{interval:500});
  const t=useThemeTokens();
  const c=data.cases.find(c=>c.angle===angle && c.mode===mode)!;
  const frame=c.frames[stepper.step];
  const target=data.target as Vec3[], current=frame.x as Vec3[];
  return <Widget layout="bottom" hint="Elige el ángulo inicial y el objetivo; reproduce las asociaciones. Compara error de pose y distancia entre puntos." onReset={()=>{setAngle(60);setMode('punto');setPairs(true);stepper.reset();}}
    controls={<><Slider label="Ángulo inicial (grados)" value={angle} min={-90} max={90} step={30} onChange={v=>{setAngle(v);stepper.reset();}} /><Segmented label="Objetivo" value={mode} onChange={v=>{setMode(v);stepper.reset();}} options={[{value:'punto',label:'Punto a punto'},{value:'plano',label:'Punto a plano'}]} /><Toggle label="Correspondencias" checked={pairs} onChange={setPairs}/><Player stepper={stepper} label={s=>`iteración ${s}`} /></>}
    readouts={<><Readout label="Ángulo residual" value={`${num(frame.angle,1)}°`} /><Readout label="RMS a vecino" value={num(frame.rms,3)} /></>}>
    <Legend items={[{label:'Destino',color:'var(--viz-1)',kind:'dot'},{label:'Origen transformado',color:'var(--viz-5)',kind:'dot'},{label:'Vecino asignado',color:'var(--ink-2)',kind:'line'}]} />
    <Scene3D height={400} camera={[2,-3,2]} extent={1} grid={false} ariaLabel="Nubes del conejo y correspondencias de ICP">
      <Points3D points={target} color={t.viz[0]} size={0.045}/><Points3D points={current} color={t.viz[4]} size={0.045}/>
      {pairs && current.map((p,i)=><Curve3D key={i} points={[p,target[frame.ix[i]]]} color={t.ink2} width={0.7}/>)}
    </Scene3D>
  </Widget>;
}
