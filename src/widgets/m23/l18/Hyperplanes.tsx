import { useState } from 'react';
import { Widget, Slider, Readout, Plot, Arrow, Draggable, InfiniteLine, rng, num, Legend } from '@/widgets/kit';

const random = rng(23);
const angles = Array.from({length:80},()=>random.uniform()*2*Math.PI);
/** SimHash en dos dimensiones: cuenta separaciones de hiperplanos isotrópicos. */
export default function Hyperplanes({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const [degrees,setDegrees] = useState(60);
  const [count,setCount] = useState(30);
  const theta = degrees*Math.PI/180;
  const u: [number,number] = [1.5,0], v: [number,number] = [1.5*Math.cos(theta),1.5*Math.sin(theta)];
  const normals = angles.slice(0,count);
  const collisions = normals.filter(a=>Math.cos(a)*(v[0]*Math.cos(a)+v[1]*Math.sin(a))>=0).length;
  return <Widget locale={locale} layout="bottom" hint={en ? "Drag the tip of v or change the angle; add hyperplanes. A collision assigns both vectors the same sign." : "Arrastra la punta de v o cambia el ángulo; añade hiperplanos. Una colisión asigna el mismo signo a ambos vectores."} onReset={()=>{setDegrees(60);setCount(30);}} controls={<><Slider label={en ? "Angle in degrees" : "Ángulo en grados"} value={degrees} min={0} max={180} step={5} onChange={setDegrees}/><Slider label={en ? "Hyperplanes" : "Hiperplanos"} value={count} min={1} max={80} step={1} onChange={setCount}/></>} readouts={<><Readout label={en ? "Collisions" : "Colisiones"} value={`${collisions} / ${count}`}/><Readout label={en ? "Observed frequency" : "Frecuencia observada"} value={num(collisions/count,3)}/><Readout label={en ? "Theoretical probability" : "Probabilidad teórica"} value={num(1-degrees/180,3)}/></>}>
    <Legend items={[{label:(en ? 'Same side' : 'Mismo lado'),color:'var(--viz-1)',kind:'line'},{label:(en ? 'Separate' : 'Separan'),color:'var(--viz-8)',kind:'dash'}]}/>
    <Plot x={[-2,2]} y={[-2,2]} height={300} ariaLabel={en ? "Random lines and two vectors" : "Rectas aleatorias y dos vectores"}>
      {normals.map((a,i)=>{const c=Math.cos(a)*(v[0]*Math.cos(a)+v[1]*Math.sin(a))>=0; return <InfiniteLine key={i} point={[0,0]} direction={[-Math.sin(a),Math.cos(a)]} color={c?'var(--viz-1)':'var(--viz-8)'} dashed={!c} width={1} opacity={0.32}/>;})}
      <Arrow to={u} color="var(--viz-2)" width={3} label="u"/><Arrow to={v} color="var(--viz-5)" width={3}/><Draggable value={v} color="var(--viz-5)" label="v" name={en ? "angle of second vector" : "ángulo del segundo vector"} onChange={p=>setDegrees(Math.round(Math.atan2(Math.max(0,p[1]),p[0])*180/Math.PI/5)*5)}/>
    </Plot>
  </Widget>;
}
