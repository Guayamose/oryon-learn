import { useState } from 'react';
import { Widget, Slider, Readout, Legend, useThemeTokens, type Vec3 } from '@/widgets/kit';
import { Scene3D, Points3D } from '@/widgets/kit/Scene3D';
import data from './critical-data.json';

/** Máximos por canal de un PointNet entrenado y eliminación de puntos no críticos. */
export default function CriticalPoints({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const english = locale === 'en';
  const [removed,setRemoved]=useState(0), t=useThemeTokens();
  const set=new Set(data.critical), points=data.points as Vec3[];
  const critical=points.filter((_,i)=>set.has(i));
  const other=points.filter((_,i)=>!set.has(i)).slice(removed);
  return <Widget layout="bottom" hint={english ? "Remove noncritical points; channel maxima and the prediction do not change. Orbit the cloud." : "Quita puntos no críticos; los máximos por canal y la predicción no cambian. Orbita la nube."} onReset={()=>setRemoved(0)}
    controls={<Slider label={english ? "Noncritical points removed" : "Puntos no críticos eliminados"} value={removed} min={0} max={points.length-critical.length} step={1} onChange={setRemoved} />}
    readouts={<><Readout label={english ? "Critical points" : "Puntos críticos"} value={String(critical.length)} /><Readout label={english ? "Points retained" : "Puntos conservados"} value={String(critical.length+other.length)} /><Readout label={english ? "Predicted class" : "Clase predicha"} value={data.prediction} /></>}>
    <Legend items={[{label:(english ? "Critical" : "Críticos"),color:'var(--viz-5)',kind:'dot'},{label:(english ? "Noncritical retained" : "No críticos conservados"),color:'var(--viz-1)',kind:'dot'}]} />
    <Scene3D height={360} camera={[2,-3,2]} extent={1} grid={false} ariaLabel={english ? "Critical and noncritical points in a ModelNet10 cloud" : "Puntos críticos y no críticos de una nube de ModelNet10"}>
      <Points3D points={critical} color={t.viz[4]} size={0.065} /><Points3D points={other} color={t.viz[0]} size={0.045} />
    </Scene3D>
  </Widget>;
}
