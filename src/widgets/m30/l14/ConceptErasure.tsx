import type { Locale } from '@/lib/i18n';
import {useState} from 'react';
import {Widget,Slider,Select,Readout,Legend,num} from '@/widgets/kit';
import data from './probe-data.json';

/** Muestra proyección 3D de puntos reales y borrado LEACE ajustado en train. */
export default function ConceptErasure({ locale = 'es' }: { locale?: Locale }) {
  const en = locale === 'en';
 const [mode,setMode]=useState<'original'|'erased'>('original'),[angle,setAngle]=useState(25);
 const points=mode==='original'?data.points:data.erased;const a=angle*Math.PI/180;
 const scores=data.erasure_scores;
 return <Widget locale={locale} layout="bottom" hint={en ? "Rotate the view and switch between the original and LEACE representations. Accuracy comes from independent probes evaluated on the test set." : "Gira la vista y cambia entre representación original y LEACE. Las exactitudes proceden de sondas independientes evaluadas en test."}
  onReset={()=>{setMode('original');setAngle(25)}} controls={<><Select label={en ? "Representation" : "Representación"} value={mode} onChange={setMode} options={[{value:'original',label:'Original'},{value:'erased',label:'LEACE'}]}/><Slider label={en ? "Viewing angle" : "Ángulo de vista"} value={angle} min={-90} max={90} step={5} onChange={setAngle}/></>}
  readouts={<><Readout label={en ? "Linear probe test accuracy" : "Sonda lineal en test"} value={num(mode==='original'?scores.original_linear:scores.erased_linear,3)}/><Readout label={en ? "Nonlinear probe test accuracy" : "Sonda no lineal en test"} value={num(mode==='original'?scores.original_nonlinear:scores.erased_nonlinear,3)}/></>}>
 <Legend items={[{label:(en ? "Class 1" : 'Clase 1'),color:'var(--viz-1)',kind:'dot'},{label:(en ? "Class 0" : 'Clase 0'),color:'var(--viz-2)',kind:'dot'}]}/>
 <svg viewBox="0 0 400 260" role="img" aria-label={en ? "Projection of two classes before or after linear erasure" : "Proyección de puntos de dos clases antes o después del borrado lineal"} style={{width:'100%',height:260}}>
  <line x1="20" y1="130" x2="380" y2="130" stroke="var(--line)"/><line x1="200" y1="12" x2="200" y2="248" stroke="var(--line)"/>
  {points.map((p,i)=>{const x=p[0]*Math.cos(a)+p[2]*Math.sin(a),y=p[1]*.75+p[2]*.3;return <circle key={i} cx={200+55*x} cy={130-45*y} r="3" fill={data.labels[i]?'var(--viz-1)':'var(--viz-2)'} opacity=".75"/>})}
 </svg></Widget>;
}
