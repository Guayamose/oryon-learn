import { useState } from 'react';
import { Widget, Slider, Readout, Legend, num, useThemeTokens, useNarrow, type Vec3 } from '@/widgets/kit';
import { Scene3D, Arrow3D, Curve3D } from '@/widgets/kit/Scene3D';
import { circle, rotate, ry, rz } from './lib';

/** Ejes instantáneos y anillos de Euler ZYX; el rango cae en pitch igual a 90 grados. */
export default function GimbalRig({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const english = locale === 'en';
  const [yaw, setYaw] = useState(20), [pitch, setPitch] = useState(30), [roll, setRoll] = useState(25);
  const t = useThemeTokens(), narrow = useNarrow(), rad = Math.PI/180, y = yaw*rad, p = pitch*rad, r = roll*rad;
  const ex: Vec3 = [1,0,0], ey: Vec3 = [0,1,0], ez: Vec3 = [0,0,1];
  const pitchAxis = rz(ey,y), rollAxis = rz(ry(ex,p),y);
  const outer = circle(ex,ey,2.4);
  const middle = circle(rz(ex,y),ez,1.9);
  const inner = circle(rz(ry(ey,p),y),rz(ry(ez,p),y),1.4);
  return <Widget hint={english ? 'Move pitch to 90 degrees and compare the yaw and roll axes. Drag to orbit the camera.' : 'Lleva el cabeceo a 90 grados y compara los ejes de yaw y roll. Arrastra para girar la cámara.'} onReset={() => {setYaw(20);setPitch(30);setRoll(25);}}
    controls={<><Slider label={english ? 'Yaw (degrees)' : 'Yaw (grados)'} value={yaw} min={-180} max={180} step={1} onChange={setYaw}/><Slider label={english ? 'Pitch (degrees)' : 'Pitch (grados)'} value={pitch} min={-90} max={90} step={1} onChange={setPitch}/><Slider label={english ? 'Roll (degrees)' : 'Roll (grados)'} value={roll} min={-180} max={180} step={1} onChange={setRoll}/></>}
    readouts={<><Readout label={english ? 'Axis separation: |cos pitch|' : 'Separación de ejes: |cos pitch|'} value={num(Math.abs(Math.cos(p)),3)}/><Readout label={english ? 'Jacobian rank' : 'Rango del jacobiano'} value={Math.abs(Math.cos(p)) < 1e-9 ? '2' : '3'}/></>}>
    <Legend items={[{label:'Yaw',color:'var(--viz-1)',kind:'line'},{label:'Pitch',color:'var(--viz-2)',kind:'line'},{label:'Roll',color:'var(--viz-3)',kind:'line'},{label:english ? 'Body vector' : 'Vector del cuerpo',color:'var(--viz-5)',kind:'line'}]}/>
    <Scene3D height={330} camera={narrow ? [8,-1.33,4] : [6,-1,3]} extent={2} grid={false} axes={false} ariaLabel={english ? 'Three gimbal rings and rotation axes' : 'Tres anillos de cardán y ejes de giro'}><Curve3D points={outer} color={t.viz[0]}/><Curve3D points={middle} color={t.viz[1]}/><Curve3D points={inner} color={t.viz[2]}/><Arrow3D to={ez} color={t.viz[0]}/><Arrow3D to={pitchAxis} color={t.viz[1]}/><Arrow3D to={rollAxis} color={t.viz[2]}/><Arrow3D to={rotate([1,0.4,0.3],y,p,r)} color={t.viz[4]}/></Scene3D>
  </Widget>;
}
