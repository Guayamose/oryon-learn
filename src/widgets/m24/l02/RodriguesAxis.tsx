import { useState } from 'react';
import { Widget, Slider, Readout, Legend, Plot, Curve, Draggable, num, useThemeTokens, type Vec2, type Vec3 } from '@/widgets/kit';
import { Scene3D, Arrow3D, Curve3D } from '@/widgets/kit/Scene3D';
import { add, scale, dot, cross } from './lib';

/** Descompone Rodrigues en sus tres términos y traza la órbita del punto. */
export default function RodriguesAxis({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const english = locale === 'en';
  const [az, setAz] = useState(30), [el, setEl] = useState(45), [angle, setAngle] = useState(70);
  const t = useThemeTokens(), rad = Math.PI/180, a=az*rad, e=el*rad, theta=angle*rad;
  const axis: Vec3 = [Math.cos(e)*Math.cos(a), Math.cos(e)*Math.sin(a), Math.sin(e)];
  const v: Vec3 = [1, 0, 0.5];
  const first = scale(v,Math.cos(theta));
  const second = scale(cross(axis,v),Math.sin(theta));
  const third = scale(axis,dot(axis,v)*(1-Math.cos(theta)));
  const result = add(add(first,second),third);
  const orbit: Vec3[] = Array.from({length: 97}, (_, i) => {
    const q=2*Math.PI*i/96;
    return add(add(scale(v,Math.cos(q)),scale(cross(axis,v),Math.sin(q))),scale(axis,dot(axis,v)*(1-Math.cos(q))));
  });
  return <Widget hint={english ? 'Drag the point on the disc to change the axis. Elevation selects the hemisphere; drag the scene to orbit.' : 'Arrastra el punto en el disco para cambiar el eje. La elevación escoge el hemisferio; arrastra la escena para orbitar.'} onReset={() => {setAz(30);setEl(45);setAngle(70);}}
    controls={<><Slider label={english ? 'Axis azimuth (degrees)' : 'Azimut del eje (grados)'} value={az} min={-180} max={180} step={5} onChange={setAz}/><Slider label={english ? 'Axis elevation (degrees)' : 'Elevación del eje (grados)'} value={el} min={-90} max={90} step={5} onChange={setEl}/><Slider label={english ? 'Angle (degrees)' : 'Ángulo (grados)'} value={angle} min={-180} max={180} step={5} onChange={setAngle}/></>}
    readouts={<><Readout label={english ? 'Parallel component' : 'Componente paralela'} value={num(dot(axis,v),2)}/><Readout label={english ? 'Rotated norm' : 'Norma rotada'} value={num(Math.hypot(...result),2)}/></>}>
    <Legend items={[{label:english ? 'Axis' : 'Eje',color:'var(--viz-1)',kind:'line'},{label:english ? 'First term' : 'Primer término',color:'var(--viz-2)',kind:'line'},{label:english ? 'Second' : 'Segundo',color:'var(--viz-3)',kind:'line'},{label:english ? 'Third' : 'Tercero',color:'var(--viz-4)',kind:'line'},{label:english ? 'Result' : 'Resultado',color:'var(--viz-5)',kind:'line'}]}/>
    <Scene3D height={330} camera={[3,-4,3]} extent={1} grid={false} ariaLabel={english ? 'Axis and orbit of a point under rotation' : 'Eje y órbita de un punto bajo rotación'}><Curve3D points={orbit} color={t.ink2}/><Arrow3D to={scale(axis,1.8)} color={t.viz[0]}/><Arrow3D to={v} color={t.ink2}/><Arrow3D to={first} color={t.viz[1]}/><Arrow3D from={first} to={add(first,second)} color={t.viz[2]}/><Arrow3D from={add(first,second)} to={result} color={t.viz[3]}/><Arrow3D to={result} color={t.viz[4]}/></Scene3D>
    <div style={{maxWidth:320,margin:'auto'}}>
    <Plot x={[-1.2,1.2]} y={[-1.2,1.2]} height={190} xLabel={english ? 'x axis' : 'eje x'} yLabel={english ? 'y axis' : 'eje y'} ariaLabel={english ? 'Projection of the unit axis onto the xy disc' : 'Proyección del eje unitario sobre el disco xy'}>
      <Curve points={Array.from({length:97},(_,i)=>[Math.cos(i*Math.PI/48),Math.sin(i*Math.PI/48)] as Vec2)} color="var(--ink-2)"/>
      <Draggable value={[axis[0],axis[1]]} name="proyección del eje" color="var(--viz-1)" constrain={([x,y])=>{const n=Math.hypot(x,y); return n>1 ? [x/n,y/n] : [x,y];}} onChange={([x,y])=>{setAz(Math.atan2(y,x)/rad); setEl((el<0?-1:1)*Math.acos(Math.min(1,Math.hypot(x,y)))/rad);}}/>
    </Plot>
    </div>
  </Widget>;
}
