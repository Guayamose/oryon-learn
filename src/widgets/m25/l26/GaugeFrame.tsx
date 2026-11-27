import { useState } from 'react';
import { Widget, Slider, Button, Readout, Plot, Arrow, Legend, num, r2, rng, ROLE } from '@/widgets/kit';
import type { Vec2, Vec3 } from '@/widgets/kit';

/** Muestra cómo cambian las coordenadas de un vector al rotar el marco tangente. */
export default function GaugeFrame() {
  const [angle, setAngle] = useState(0.5);
  const [signal, setSignal] = useState(0.7);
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
  const a=tip(naive),b=tip(covariant),frame=tip(e1);
  return <Widget hint="Elige un punto de la esfera y gira su marco; compara el mismo tensor físico con un filtro fijo en coordenadas." onReset={() => {setAngle(0.5); setSignal(0.7);setLatitude(0.4);setLongitude(0.7);setSeed(6);}}
    controls={<><Slider label="Ángulo del marco" value={angle} min={-3.1} max={3.1} step={0.05} onChange={setAngle} />
      <Slider label="Dirección física" value={signal} min={-3.1} max={3.1} step={0.05} onChange={setSignal} />
      <Slider label="Latitud del punto" value={latitude} min={-1.4} max={1.4} step={0.05} onChange={setLatitude}/>
      <Slider label="Longitud del punto" value={longitude} min={-3.1} max={3.1} step={0.05} onChange={setLongitude}/>
      <Button onClick={()=>{setAngle(-3.1+6.2*rng(seed).uniform());setSeed(seed+1);}}>Marco aleatorio</Button></>}
    readouts={<><Readout label="Coordenada 1" value={num(c1, 3)} /><Readout label="Coordenada 2" value={num(c2, 3)} />
      <Readout label="Diferencia entre respuestas" value={num(Math.hypot(naive[0]-covariant[0],naive[1]-covariant[1]), 3)} /></>}>
    <Legend items={[{label:'marco 1',color:ROLE.e1,kind:'line'},{label:'marco 2',color:ROLE.e2,kind:'line'},{label:'vector físico',color:ROLE.w,kind:'line'},{label:'filtro fijo en marco',color:'var(--viz-8)',kind:'line'},{label:'tensor transformado',color:'var(--viz-7)',kind:'line'}]} />
    <svg viewBox="0 0 250 180" style={{display:'block',width:'100%',maxHeight:190}} role="img" aria-label="Punto y respuestas tangentes sobre la esfera">
      <circle cx="125" cy="90" r="65" fill="var(--brand-soft)" stroke="var(--ink-2)"/>
      <line x1={at[0]} y1={at[1]} x2={frame[0]} y2={frame[1]} stroke={ROLE.e1} strokeWidth="2"/>
      <line x1={at[0]} y1={at[1]} x2={a[0]} y2={a[1]} stroke="var(--viz-8)" strokeWidth="3"/>
      <line x1={at[0]} y1={at[1]} x2={b[0]} y2={b[1]} stroke="var(--viz-7)" strokeWidth="3"/>
      <circle cx={at[0]} cy={at[1]} r="4" fill="var(--ink)"/>
    </svg>
    <Plot x={[-2.2,2.2]} y={[-2.1,2.1]} height={290} ariaLabel="Marco tangente y dos respuestas de filtro">
      <Arrow to={e1} color={ROLE.e1} /><Arrow to={e2} color={ROLE.e2} /><Arrow to={v} color={ROLE.w} width={3} />
      <Arrow to={naive} color="var(--viz-8)" width={3} /><Arrow to={covariant} color="var(--viz-7)" width={3} />
    </Plot>
  </Widget>;
}
