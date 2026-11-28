import { useState } from 'react';
import { Widget, Slider, Segmented, Readout, Legend, num, useThemeTokens, type Vec3 } from '@/widgets/kit';
import { Scene3D, Points3D, Curve3D } from '@/widgets/kit/Scene3D';
import cases from './kabsch-data.json';

/** Comparación de un ajuste ortogonal y otro restringido a rotaciones propias. */
export default function KabschReflection({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const english = locale === 'en';
  const [index,setIndex]=useState(7);
  const [mode,setMode]=useState<'raw'|'proper'>('proper');
  const d=cases[index], t=useThemeTokens();
  const points=(mode==='raw'?d.raw:d.proper) as Vec3[];
  const target=d.q as Vec3[];
  return <Widget layout="bottom" hint={english ? "Increase thickness and switch between the orthogonal solution and the proper rotation; segments show each pair’s error." : "Aumenta el espesor y cambia entre la solución ortogonal y la rotación propia; los segmentos muestran los errores de cada par."} onReset={()=>{setIndex(7);setMode('proper');}}
    controls={<><Slider label={english ? "Thickness" : "Espesor"} value={index+1} min={1} max={20} step={1} format={v=>num(v/100,2)} onChange={v=>setIndex(v-1)} /><Segmented label={english ? "Constraint" : "Restricción"} value={mode} onChange={setMode} options={[{value:'raw',label:(english ? "Orthogonal" : "Ortogonal")},{value:'proper',label:(english ? "Rotation" : "Rotación")}]} /></>}
    readouts={<><Readout label={english ? "Determinant" : "Determinante"} value={num(mode==='raw'?d.detRaw:d.detProper,2)} /><Readout label={english ? "RMS error per pair" : "Error RMS por par"} value={num(mode==='raw'?d.rmsRaw:d.rmsProper,4)} /></>}>
    <Legend items={[{label:(english ? "Target" : "Destino"),color:'var(--viz-1)',kind:'dot'},{label:(english ? "Fitted points" : "Puntos ajustados"),color:'var(--viz-5)',kind:'dot'},{label:(english ? "Residual" : "Residuo"),color:'var(--ink-2)',kind:'line'}]} />
    <Scene3D height={360} camera={[3,-4,3]} extent={1} grid={false} ariaLabel={english ? "Target points, fitted points, and alignment residuals" : "Puntos destino, puntos ajustados y residuos del alineamiento"}>
      <Points3D points={target} color={t.viz[0]} size={0.05}/><Points3D points={points} color={t.viz[4]} size={0.05}/>
      {target.map((q,i)=><Curve3D key={i} points={[q,points[i]]} color={t.ink2} width={1}/>)}
    </Scene3D>
  </Widget>;
}
