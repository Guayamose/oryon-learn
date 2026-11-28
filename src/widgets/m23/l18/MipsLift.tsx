import { useState } from 'react';
import { Widget, Slider, Readout, useThemeTokens, num, Legend } from '@/widgets/kit';
import { Scene3D, Curve3D, Points3D, Arrow3D, Label3D } from '@/widgets/kit/Scene3D';

const M=2;
const data: [number,number][] = [[1,0.5],[0.3,1.4],[-1,0.3]];
const lift = ([x,y]:[number,number]):[number,number,number]=>[x,y,Math.sqrt(M*M-x*x-y*y)];
const circles = [0.3,0.7,1.1,1.45].map(phi=>Array.from({length:81},(_,i)=>{const a=2*Math.PI*i/80;return [M*Math.sin(phi)*Math.cos(a),M*Math.sin(phi)*Math.sin(a),M*Math.cos(phi)] as [number,number,number];}));
const meridians = [0,Math.PI/4,Math.PI/2,3*Math.PI/4].map(a=>Array.from({length:81},(_,i)=>{const phi=Math.PI*(i/80-0.5);return [M*Math.sin(phi)*Math.cos(a),M*Math.sin(phi)*Math.sin(a),M*Math.cos(phi)] as [number,number,number];}));
/** Transformación asimétrica de MIPS a distancia euclídea en una esfera. */
export default function MipsLift({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const [angle,setAngle]=useState(30);
  const t=useThemeTokens();
  const q:[number,number]=[1.5*Math.cos(angle*Math.PI/180),1.5*Math.sin(angle*Math.PI/180)];
  const scores=data.map(x=>x[0]*q[0]+x[1]*q[1]);
  const distances=data.map(x=>Math.hypot(x[0]-q[0],x[1]-q[1],lift(x)[2]));
  const winner=scores.indexOf(Math.max(...scores));
  const nearest=distances.indexOf(Math.min(...distances));
  return <Widget locale={locale} layout="bottom" hint={en ? "Rotate the scene and change query direction. The augmented query stays in the z = 0 plane." : "Gira la escena y cambia la dirección de la consulta. La consulta aumentada permanece en el plano z = 0."} onReset={()=>setAngle(30)} controls={<Slider label={en ? "Query angle" : "Ángulo de consulta"} value={angle} min={-180} max={180} step={5} onChange={setAngle}/>} readouts={<><Readout label={en ? "Maximum product" : "Máximo producto"} value={`D${winner+1}: ${num(scores[winner],3)}`}/><Readout label={en ? "Minimum distance" : "Distancia mínima"} value={`D${nearest+1}: ${num(distances[nearest],3)}`}/></>}>
    <Legend items={[{label:(en ? 'Lifted documents' : 'Documentos elevados'),color:'var(--viz-1)',kind:'dot'},{label:(en ? 'Augmented query' : 'Consulta aumentada'),color:'var(--viz-5)',kind:'arrow'}]}/>
    <Scene3D height={340} extent={2.3} camera={[6,5,5]} ariaLabel={en ? "Documents lifted onto the sphere and query in the plane" : "Documentos elevados a la esfera y consulta en el plano"}>
      {circles.map((p,i)=><Curve3D key={i} points={p} color={t.ink3} width={1}/>)}
      {meridians.map((p,i)=><Curve3D key={`m${i}`} points={p} color={t.ink3} width={1}/>)}
      <Points3D points={data.map(lift)} color={t.viz[0]} size={0.10}/>
      {data.map((x,i)=>{const p=lift(x); return <Label3D key={i} at={[p[0],p[1],p[2]+0.12]} text={`D${i+1}`} />;})}
      <Arrow3D to={[q[0],q[1],0]} color={t.viz[4]} label="q"/>
    </Scene3D>
    <p style={{padding:'0 1rem',color:'var(--ink-2)'}}>{en ? "Documents D1, D2 and D3 have coordinates (1, 0.5), (0.3, 1.4), and (−1, 0.3). All are lifted to norm 2." : "Documentos D1, D2 y D3 tienen coordenadas (1, 0.5), (0.3, 1.4) y (−1, 0.3). Todos se elevan a norma 2."}</p>
  </Widget>;
}
