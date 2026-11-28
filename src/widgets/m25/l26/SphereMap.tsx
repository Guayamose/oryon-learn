import { useRef, useState } from 'react';
import type { PointerEvent } from 'react';
import { Widget, Slider, Readout, num, r2 } from '@/widgets/kit';
import type { Vec3 } from '@/widgets/kit';

/** Proyección ortográfica de la geodésica y del vector tangente en la esfera. */
export default function SphereExp({locale='es'}:{locale?:'es'|'en'}) { const en=locale==='en';
  const [latitude, setLatitude] = useState(0.5);
  const [direction, setDirection] = useState(0.6);
  const [distance, setDistance] = useState(1.3);
  const [view, setView] = useState(-0.8);
  const dragging=useRef(false);
  const p: Vec3 = [Math.cos(latitude), 0, Math.sin(latitude)];
  const e: Vec3 = [-Math.sin(latitude), 0, Math.cos(latitude)];
  const f: Vec3 = [0, 1, 0];
  const d = e.map((x, i) => Math.cos(direction) * x + Math.sin(direction) * f[i]) as Vec3;
  const at = (s: number): Vec3 => p.map((x, i) => Math.cos(s) * x + Math.sin(s) * d[i]) as Vec3;
  const tip = p.map((x, i) => x + distance * d[i]) as Vec3;
  const project = ([x, y, z]: Vec3) => {
    const horizontal = -Math.sin(view)*x + Math.cos(view)*y;
    const depth = Math.cos(view)*x + Math.sin(view)*y;
    return [r2(250 + 100*horizontal), r2(165 - 100*(0.8*z - 0.6*depth))];
  };
  const points = Array.from({length: 81}, (_, i) => project(at(distance*i/80)).join(',')).join(' ');
  const [px, py] = project(p), [qx, qy] = project(at(distance)), [tx, ty] = project(tip);
  const extent = r2(Math.max(165, 100 * (1 + distance)));
  const move=(event:PointerEvent<SVGSVGElement>)=>{
    const box=event.currentTarget.getBoundingClientRect();
    const x=250-extent+2*extent*(event.clientX-box.left)/box.width;
    const y=165-extent+2*extent*(event.clientY-box.top)/box.height;
    const pe=project(p.map((a,i)=>a+e[i]) as Vec3),pf=project(p.map((a,i)=>a+f[i]) as Vec3);
    const ex=pe[0]-px,ey=pe[1]-py,fx=pf[0]-px,fy=pf[1]-py,det=ex*fy-ey*fx;
    if(Math.abs(det)<10)return; // Proyección degenerada de un plano visto de canto.
    const dx=x-px,dy=y-py,u=(dx*fy-dy*fx)/det,v=(ex*dy-ey*dx)/det;
    setDirection(Math.max(-3.1,Math.min(3.1,Math.atan2(v,u))));setDistance(Math.max(0.1,Math.min(3.1,Math.hypot(u,v))));
  };
  return <Widget locale={locale} hint={en?"Move point, direction and length; rotate the camera to distinguish depth.":"Mueve punto, dirección y longitud; gira la cámara para distinguir las profundidades."} onReset={() => { setLatitude(0.5); setDirection(0.6); setDistance(1.3); setView(-0.8); }}
    controls={<><Slider label={en?"Latitude of p":"Latitud de p"} min={-1.3} max={1.3} step={0.05} value={latitude} onChange={setLatitude} />
      <Slider label={en?"Tangent direction":"Dirección tangente"} min={-3.1} max={3.1} step={0.05} value={direction} onChange={setDirection} />
      <Slider label={en?"Vector length":"Longitud del vector"} min={0.1} max={3.1} step={0.05} value={distance} onChange={setDistance} />
      <Slider label={en?"Camera rotation":"Giro de cámara"} min={-3.1} max={3.1} step={0.05} value={view} onChange={setView} /></>}
    readouts={<><Readout label={en?"Geodesic length":"Longitud geodésica"} value={num(distance, 2)} /><Readout label="p · q" value={num(Math.cos(distance), 3)} /></>}>
    <svg viewBox={`${r2(250-extent)} ${r2(165-extent)} ${r2(2*extent)} ${r2(2*extent)}`} style={{width:'100%', display:'block',touchAction:'none'}} role="img" aria-label={en?"Orthographic projection of a sphere with tangent vector and geodesic":"Proyección ortográfica de una esfera con vector tangente y geodésica"}
      onPointerDown={event=>{dragging.current=true;event.currentTarget.setPointerCapture(event.pointerId);move(event);}}
      onPointerMove={event=>{if(dragging.current)move(event);}}
      onPointerUp={()=>{dragging.current=false;}} onPointerCancel={()=>{dragging.current=false;}}>
      <circle cx="250" cy="165" r="100" fill="var(--brand-soft)" stroke="var(--ink-2)" strokeWidth="1.5" />
      <ellipse cx="250" cy="165" rx="100" ry="60" fill="none" stroke="var(--viz-grid)" strokeWidth="1" />
      <polyline points={points} fill="none" stroke="var(--viz-5)" strokeWidth="3" />
      <line x1={px} y1={py} x2={tx} y2={ty} stroke="var(--viz-2)" strokeWidth="3" />
      <circle cx={px} cy={py} r="5" fill="var(--viz-2)" /><circle cx={qx} cy={qy} r="5" fill="var(--viz-5)" />
      <text x={r2(px+8)} y={r2(py-8)} fill="var(--ink)" fontSize="14">p</text>
      <text x={r2(qx+8)} y={r2(qy-8)} fill="var(--ink)" fontSize="14">q</text>
    </svg>
  </Widget>;
}
