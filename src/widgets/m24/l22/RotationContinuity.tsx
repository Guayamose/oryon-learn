import { useState } from 'react';
import { Widget, Slider, Segmented, Readout, num } from '@/widgets/kit';
import data from './rotation-data.json';
type Mode='euler'|'quat'|'six';
const names={euler:'Euler',quat:'Cuaternión',six:'6D'};
function path(values:number[],y0:number,height:number,min:number,max:number){return values.map((v,i)=>`${i?'L':'M'}${(40+440*i/(values.length-1)).toFixed(2)},${(y0+height*(max-v)/(max-min)).toFixed(2)}`).join(' ');}
export default function RotationContinuity({ locale = 'es' }: { locale?: 'es' | 'en' }){
 const english = locale === 'en';
 const [angle,setAngle]=useState(0),[mode,setMode]=useState<Mode>('euler');const radians=angle*Math.PI/180,principal=((radians+Math.PI)%(2*Math.PI))-Math.PI;
 const indices=Array.from({length:257},(_,i)=>i*2*Math.PI/256);let curves:number[][],labels:string[];
 if(mode==='euler'){curves=[indices.map(a=>(((a+Math.PI)%(2*Math.PI))-Math.PI)/Math.PI)];labels=[english ? 'angle / π' : 'ángulo / π'];}
 else if(mode==='quat'){const p=indices.map(a=>((a+Math.PI)%(2*Math.PI))-Math.PI);curves=[p.map(a=>Math.cos(a/2)),p.map(a=>Math.sin(a/2))];labels=['w','z'];}
 else {curves=[indices.map(Math.cos),indices.map(Math.sin)];labels=['r₁₁','r₂₁'];}
 const idx=Math.min(255,Math.round(angle/360*256)%256),err=data[mode].error[idx];
 return <Widget layout="bottom" hint={english ? "The target depends on the chosen representation. The lower plot uses errors from three networks actually trained on this circle; it does not show one representation always wins." : "El objetivo depende de la representación elegida. El gráfico inferior usa errores de tres redes realmente entrenadas en este círculo; no demuestra que una representación gane siempre."} onReset={()=>{setAngle(0);setMode('euler');}}
  controls={<><Slider label={english ? "Rotation" : "Giro"} value={angle} min={0} max={360} step={1} onChange={setAngle}/><Segmented label={english ? "Representation" : "Representación"} value={mode} onChange={setMode} options={[{value:'euler',label:'Euler'},{value:'quat',label:(english ? 'Quaternion' : 'Cuaternión')},{value:'six',label:'6D'}]}/></>}
  readouts={<><Readout label={english ? "Target value" : "Valor objetivo"} value={mode==='euler'?`${num(principal,2)} rad`:mode==='quat'?`${num(Math.cos(principal/2),2)}, ${num(Math.sin(principal/2),2)}`:`${num(Math.cos(radians),2)}, ${num(Math.sin(radians),2)}`}/><Readout label={english ? "Measured network error" : "Error medido de red"} value={`${num(err,2)}°`}/><Readout label={english ? "Mean angular error" : "Error angular medio"} value={`${num(data[mode].mean,2)}°`}/></>}>
  <div style={{display:'flex',alignItems:'center',gap:12}}><svg viewBox="0 0 60 60" width="60" height="60" role="img" aria-label={english ? `Object rotated ${angle} degrees` : `Objeto girado ${angle} grados`}><g transform={`rotate(${angle} 30 30)`}><rect x="12" y="19" width="36" height="22" rx="3" fill="#3185db"/><path d="M 43 24 L 52 30 L 43 36 Z" fill="#e99336"/></g></svg><span>{english ? "The same object rotated " : "El mismo objeto al girar "}{angle}°</span></div>
  <svg viewBox="0 0 520 340" role="img" aria-label={english ? "Target components and network geodesic error on rotations" : "Componentes objetivo y error geodésico de redes sobre rotaciones"} style={{width:'100%',maxWidth:720,fontSize:18}}>
   <text x="40" y="20" fill="var(--ink)">{english ? "Components: " : "Componentes: "}{labels.join(' / ')}</text><line x1="40" x2="480" y1="85" y2="85" stroke="var(--grid)"/>
   {curves.map((c,i)=><path key={i} d={path(c,30,110,-1,1)} fill="none" stroke={i?'#e99336':'#3185db'} strokeWidth="2.5"/>)}<line x1={40+440*angle/360} x2={40+440*angle/360} y1="30" y2="140" stroke="var(--ink-2)" strokeDasharray="4 4"/>
   <text x="40" y="167" fill="var(--ink)">{english ? "Geodesic error (degrees, scale 0 to 180)" : "Error geodésico (grados, escala 0 a 180)"}</text><line x1="40" x2="480" y1="305" y2="305" stroke="var(--grid)"/>
   {(['euler','quat','six'] as Mode[]).map((k,i)=><path key={k} d={path([...data[k].error,data[k].error[0]],180,125,0,180)} fill="none" stroke={['#e35d5d','#e99336','#3185db'][i]} strokeWidth={k===mode?3:1.3}/>)}
   <text x="40" y="327" fill="var(--ink-2)">0°</text><text x="240" y="327" fill="var(--ink-2)">180°</text><text x="448" y="327" fill="var(--ink-2)">360°</text>
  </svg>
  <p>{english ? "Error curves: Euler red, quaternion orange and 6D blue; highlighted: " : "Curvas de error: Euler rojo, cuaternión naranja y 6D azul; se destaca "}{english && mode === "quat" ? "Quaternion" : names[mode]}{english ? ". Each MLP receives sine and cosine of rotation and was trained on the same 256 rotations. These are training errors, not a generalization evaluation." : ". Cada MLP recibe seno y coseno del giro y se entrenó sobre los mismos 256 giros. Son errores de entrenamiento, no evaluación de generalización."}</p>
 </Widget>;
}
