import { useState } from 'react';
import { Widget, Slider, Segmented, Readout, Legend, num, useThemeTokens, type Vec3 } from '@/widgets/kit';
import { Scene3D, Points3D, Curve3D } from '@/widgets/kit/Scene3D';
import cases from './kabsch-data.json';

/** Comparación de un ajuste ortogonal y otro restringido a rotaciones propias. */
export default function KabschReflection() {
  const [index,setIndex]=useState(7);
  const [mode,setMode]=useState<'raw'|'proper'>('proper');
  const d=cases[index], t=useThemeTokens();
  const points=(mode==='raw'?d.raw:d.proper) as Vec3[];
  const target=d.q as Vec3[];
  return <Widget layout="bottom" hint="Aumenta el espesor y cambia entre la solución ortogonal y la rotación propia; los segmentos muestran los errores de cada par." onReset={()=>{setIndex(7);setMode('proper');}}
    controls={<><Slider label="Espesor" value={index+1} min={1} max={20} step={1} format={v=>num(v/100,2)} onChange={v=>setIndex(v-1)} /><Segmented label="Restricción" value={mode} onChange={setMode} options={[{value:'raw',label:'Ortogonal'},{value:'proper',label:'Rotación'}]} /></>}
    readouts={<><Readout label="Determinante" value={num(mode==='raw'?d.detRaw:d.detProper,2)} /><Readout label="Error RMS por par" value={num(mode==='raw'?d.rmsRaw:d.rmsProper,4)} /></>}>
    <Legend items={[{label:'Destino',color:'var(--viz-1)',kind:'dot'},{label:'Puntos ajustados',color:'var(--viz-5)',kind:'dot'},{label:'Residuo',color:'var(--ink-2)',kind:'line'}]} />
    <Scene3D height={360} camera={[3,-4,3]} extent={1} grid={false} ariaLabel="Puntos destino, puntos ajustados y residuos del alineamiento">
      <Points3D points={target} color={t.viz[0]} size={0.05}/><Points3D points={points} color={t.viz[4]} size={0.05}/>
      {target.map((q,i)=><Curve3D key={i} points={[q,points[i]]} color={t.ink2} width={1}/>)}
    </Scene3D>
  </Widget>;
}
