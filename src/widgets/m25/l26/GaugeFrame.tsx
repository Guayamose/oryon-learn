import { useState } from 'react';
import { Widget, Slider, Button, Segmented, Readout, Plot, Arrow, Legend, num, r2, rng, ROLE } from '@/widgets/kit';
import type { Vec2, Vec3 } from '@/widgets/kit';

/** Muestra cómo cambian las coordenadas de un vector al rotar el marco tangente. */
export default function GaugeFrame({locale='es'}:{locale?:'es'|'en'}) { const en=locale==='en';
  const [angle, setAngle] = useState(0.5);
  const [signal, setSignal] = useState(0.7);
  const [shown, setShown] = useState<'all'|'e1'|'e2'|'v'|'naive'|'covariant'>('all');
  const [latitude,setLatitude]=useState(0.4),[longitude,setLongitude]=useState(0.7),[seed,setSeed]=useState(6);
  const e1: Vec2 = [Math.cos(angle), Math.sin(angle)];
  const e2: Vec2 = [-Math.sin(angle), Math.cos(angle)];
  const v: Vec2 = [Math.cos(signal), Math.sin(signal)];
  const c1 = v[0]*e1[0] + v[1]*e1[1];
  const c2 = v[0]*e2[0] + v[1]*e2[1];
  // A fixed diagonal matrix in each newly rotated frame is a different physical filter.
  const naive: Vec2 = [2*c1*e1[0] + 0.5*c2*e2[0], 2*c1*e1[1] + 0.5*c2*e2[1]];
  // Physical tensor A=diag(2, 0.5) transforms as B^T A B; B(B^T A B)B^T v = Av.
  const covariant: Vec2 = [2*v[0], 0.5*v[1]];
  const p:Vec3=[Math.cos(latitude)*Math.cos(longitude),Math.cos(latitude)*Math.sin(longitude),Math.sin(latitude)];
  const north:Vec3=[-Math.sin(latitude)*Math.cos(longitude),-Math.sin(latitude)*Math.sin(longitude),Math.cos(latitude)];
  const east:Vec3=[-Math.sin(longitude),Math.cos(longitude),0];
  const project=([x,y,z]:Vec3)=>[r2(125+65*(0.8*x+0.6*y)),r2(90-65*(0.36*x-0.48*y+0.8*z))];
  const at=project(p),tip=(v:Vec2)=>project(p.map((x,i)=>x+0.4*(v[0]*north[i]+v[1]*east[i])) as Vec3);
  const a=tip(naive),b=tip(covariant),frame=tip(e1),frame2=tip(e2),physical=tip(v);
  return <Widget locale={locale} hint={en?"Choose a sphere point and rotate its frame; compare the same physical tensor with a coordinate-fixed filter. Select a single vector to identify overlapping arrows.":"Elige un punto de la esfera y gira su marco; compara el mismo tensor físico con un filtro fijo en coordenadas. Selecciona un vector para identificar flechas superpuestas."} onReset={() => {setAngle(0.5); setSignal(0.7);setLatitude(0.4);setLongitude(0.7);setSeed(6);setShown('all');}}
    controls={<><Slider label={en?"Frame angle":"Ángulo del marco"} value={angle} min={-3.1} max={3.1} step={0.05} onChange={setAngle} />
      <Slider label={en?"Physical direction":"Dirección física"} value={signal} min={-3.1} max={3.1} step={0.05} onChange={setSignal} />
      <Slider label={en?"Point latitude":"Latitud del punto"} value={latitude} min={-1.4} max={1.4} step={0.05} onChange={setLatitude}/>
      <Slider label={en?"Point longitude":"Longitud del punto"} value={longitude} min={-3.1} max={3.1} step={0.05} onChange={setLongitude}/>
      <Segmented label={en?'Show vector':'Mostrar vector'} value={shown} onChange={setShown} options={[{value:'all',label:en?'All':'Todos'},{value:'e1',label:en?'Frame 1':'Marco 1'},{value:'e2',label:en?'Frame 2':'Marco 2'},{value:'v',label:en?'Physical':'Físico'},{value:'naive',label:en?'Fixed filter':'Filtro fijo'},{value:'covariant',label:en?'Transformed':'Transformado'}]}/>
      <Button onClick={()=>{setAngle(-3.1+6.2*rng(seed).uniform());setSeed(seed+1);}}>{en?'Random frame':'Marco aleatorio'}</Button></>}
    readouts={<><Readout label={en?"Coordinate 1":"Coordenada 1"} value={num(c1, 3)} /><Readout label={en?"Coordinate 2":"Coordenada 2"} value={num(c2, 3)} />
      <Readout label={en?"Difference between responses":"Diferencia entre respuestas"} value={num(Math.hypot(naive[0]-covariant[0],naive[1]-covariant[1]), 3)} /></>}>
    <Legend items={[{label:en?'frame 1':'marco 1',color:ROLE.e1,kind:'line'},{label:en?'frame 2':'marco 2',color:ROLE.e2,kind:'line'},{label:en?'physical vector':'vector físico',color:ROLE.w,kind:'line'},{label:en?'frame-fixed filter':'filtro fijo en marco',color:'var(--viz-8)',kind:'line'},{label:en?'transformed tensor':'tensor transformado',color:'var(--viz-7)',kind:'line'}]} />
    <svg viewBox="0 0 250 180" style={{display:'block',width:'100%',maxHeight:190}} role="img" aria-label={en?"Point and tangent responses on the sphere":"Punto y respuestas tangentes sobre la esfera"}>
      <circle cx="125" cy="90" r="65" fill="var(--brand-soft)" stroke="var(--ink-2)"/>
      {(shown==='all'||shown==='e1')&&<line x1={at[0]} y1={at[1]} x2={frame[0]} y2={frame[1]} stroke={ROLE.e1} strokeWidth="2"/>}
      {(shown==='all'||shown==='e2')&&<line x1={at[0]} y1={at[1]} x2={frame2[0]} y2={frame2[1]} stroke={ROLE.e2} strokeWidth="2"/>}
      {(shown==='all'||shown==='v')&&<line x1={at[0]} y1={at[1]} x2={physical[0]} y2={physical[1]} stroke={ROLE.w} strokeWidth="3"/>}
      {(shown==='all'||shown==='naive')&&<line x1={at[0]} y1={at[1]} x2={a[0]} y2={a[1]} stroke="var(--viz-8)" strokeWidth="3"/>}
      {(shown==='all'||shown==='covariant')&&<line x1={at[0]} y1={at[1]} x2={b[0]} y2={b[1]} stroke="var(--viz-7)" strokeWidth="3"/>}
      <circle cx={at[0]} cy={at[1]} r="4" fill="var(--ink)"/>
    </svg>
    <Plot x={[-2.2,2.2]} y={[-2.1,2.1]} height={290} ariaLabel={en?'Tangent frame and two filter responses':'Marco tangente y dos respuestas de filtro'}>
      {(shown==='all'||shown==='e1')&&<Arrow to={e1} color={ROLE.e1} />}{(shown==='all'||shown==='e2')&&<Arrow to={e2} color={ROLE.e2} />}{(shown==='all'||shown==='v')&&<Arrow to={v} color={ROLE.w} width={3} />}
      {(shown==='all'||shown==='naive')&&<Arrow to={naive} color="var(--viz-8)" width={3} />}{(shown==='all'||shown==='covariant')&&<Arrow to={covariant} color="var(--viz-7)" width={3} />}
    </Plot>
  </Widget>;
}
