import { useState } from 'react';
import { Widget, Slider, Readout, LineChart, Plot, Curve, PointMark, num, useThemeTokens, type Vec2 } from '@/widgets/kit';
import { Scene3D, Arrow3D, Curve3D } from '@/widgets/kit/Scene3D';
import { circle } from './lib';

/** Doble cobertura y los dos arcos de interpolación entre representantes. */
export default function QuaternionCover({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const english = locale === 'en';
  const [angle, setAngle] = useState(240);
  const t = useThemeTokens(), half = angle*Math.PI/360;
  const q = [Math.cos(half), Math.sin(half)];
  const longAngle = 2*Math.atan2(q[1],q[0])*180/Math.PI;
  const shortAngle = ((angle+180)%360)-180;
  const line = (v: number): [number,number][] => Array.from({length: 21},(_,i)=>[i/20,v*i/20]);
  return <Widget layout="bottom" hint={english ? 'Rotate through 360 and 720 degrees. Compare the arc with the original sign and the hemisphere-corrected arc.' : 'Gira hasta 360 y 720 grados. Compara el arco con el signo original y el que corrige hemisferio.'} onReset={() => setAngle(240)}
    controls={<Slider label={english ? 'Accumulated angle (degrees)' : 'Ángulo acumulado (grados)'} value={angle} min={0} max={720} step={5} onChange={setAngle}/>}
    readouts={<><Readout label={english ? 'Scalar component w' : 'Componente escalar w'} value={num(q[0],2)}/><Readout label={english ? 'Component z' : 'Componente z'} value={num(q[1],2)}/><Readout label={english ? 'Corrected arc (degrees)' : 'Arco corregido (grados)'} value={num(shortAngle,1)}/></>}>
    <Scene3D height={250} camera={[3,-4,3]} extent={1} grid={false} ariaLabel={english ? 'Arrow rotated about the z axis' : 'Flecha girada alrededor del eje z'}><Curve3D points={circle([1,0,0],[0,1,0],1.5)} color={t.ink2}/><Arrow3D to={[1.5*Math.cos(2*half),1.5*Math.sin(2*half),0]} color={t.viz[0]}/><Arrow3D to={[0,0,1.5]} color={t.viz[1]}/></Scene3D>
    <div style={{maxWidth:320,margin:'auto'}}>
    <Plot x={[-1.3,1.3]} y={[-1.3,1.3]} height={220} xLabel="w" yLabel="z" ariaLabel={english ? 'Unit quaternion cross-section in w and z coordinates' : 'Sección del cuaternión unidad en las coordenadas w y z'}><Curve points={Array.from({length:97},(_,i)=>[Math.cos(i*Math.PI/48),Math.sin(i*Math.PI/48)] as Vec2)} color="var(--ink-2)"/><PointMark at={[q[0],q[1]]} color="var(--viz-1)" r={5}/></Plot>
    </div>
    <LineChart series={[{name:english ? 'Without sign correction' : 'Sin corregir signo',points:line(longAngle),color:'var(--viz-1)'},{name:english ? 'With correction' : 'Con corrección',points:line(shortAngle),color:'var(--viz-2)'}]} x={{label:english ? 'interpolation fraction' : 'fracción de interpolación',domain:[0,1]}} y={{label:english ? 'angle (degrees)' : 'ángulo (grados)'}} height={210}/>
  </Widget>;
}
