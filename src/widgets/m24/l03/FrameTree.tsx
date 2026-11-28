import { useState } from 'react';
import { Widget, Slider, Toggle, Readout, Legend, num, useThemeTokens, type Vec3 } from '@/widgets/kit';
import { Scene3D, Arrow3D, Points3D } from '@/widgets/kit/Scene3D';

/** Compone mundo, base, muñeca y cámara para localizar un objeto observado. */
export default function FrameTree({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const english = locale === 'en';
  const [base, setBase]=useState(20), [baseX,setBaseX]=useState(0.5), [joint,setJoint]=useState(40), [wrong,setWrong]=useState(false);
  const t=useThemeTokens(), r=Math.PI/180, a=base*r, b=joint*r;
  const origin:Vec3=[0,0,0], body:Vec3=[baseX,-0.5,0];
  const wrist:Vec3=[body[0]+1.3*Math.cos(a+b),body[1]+1.3*Math.sin(a+b),0];
  const object:Vec3=[wrist[0]+0.8*Math.cos(a+b)-0.4*Math.sin(a+b),wrist[1]+0.8*Math.sin(a+b)+0.4*Math.cos(a+b),0.3];
  const incorrect:Vec3=[wrist[0]+0.8*Math.cos(a+b)+0.4*Math.sin(a+b),wrist[1]-0.8*Math.sin(a+b)+0.4*Math.cos(a+b),0.3];
  return <Widget hint={english ? 'Move and rotate the base and joint. Enable the inverted convention to compare the computed object.' : 'Mueve y gira la base y la articulación. Activa la convención invertida para comparar el objeto calculado.'} onReset={()=>{setBase(20);setBaseX(0.5);setJoint(40);setWrong(false)}}
    controls={<><Slider label={english ? 'Base x position' : 'Posición x de base'} value={baseX} min={-1} max={1} step={0.1} onChange={setBaseX}/><Slider label={english ? 'Base yaw (degrees)' : 'Yaw de base (grados)'} value={base} min={-90} max={90} step={5} onChange={setBase}/><Slider label={english ? 'Joint (degrees)' : 'Articulación (grados)'} value={joint} min={-90} max={90} step={5} onChange={setJoint}/><Toggle label={english ? 'Show inverted convention' : 'Mostrar convención invertida'} checked={wrong} onChange={setWrong}/></>}
    readouts={<><Readout label={english ? 'Object world x' : 'Objeto en mundo x'} value={num(object[0],2)}/><Readout label={english ? 'Object world y' : 'Objeto en mundo y'} value={num(object[1],2)}/><Readout label={english ? 'Object world z' : 'Objeto en mundo z'} value={num(object[2],2)}/><Readout label={english ? 'Object yaw (degrees)' : 'Yaw del objeto (grados)'} value={num(base+joint,0)}/></>}>
    <Legend items={[{label:(english ? 'World to base' : 'Mundo a base'),color:'var(--viz-1)',kind:'line'},{label:(english ? 'Arm to camera' : 'Brazo a cámara'),color:'var(--viz-2)',kind:'line'},{label:(english ? 'Correct observation' : 'Observación correcta'),color:'var(--viz-5)',kind:'dot'},...(wrong?[{label:(english ? 'Inverted rotation' : 'Rotación invertida'),color:'var(--viz-8)',kind:'dot' as const}]:[])]}/>
    <Scene3D height={330} camera={[4,-5,4]} extent={2} ariaLabel={english ? 'World, base, wrist and object frames' : 'Marcos mundo, base, muñeca y objeto'}><Arrow3D from={origin} to={body} color={t.viz[0]}/><Arrow3D from={body} to={wrist} color={t.viz[1]}/><Arrow3D from={body} to={[body[0]+0.5*Math.cos(a),body[1]+0.5*Math.sin(a),0]} color={t.viz[0]} width={0.025}/><Arrow3D from={wrist} to={[wrist[0]+0.5*Math.cos(a+b),wrist[1]+0.5*Math.sin(a+b),0]} color={t.viz[1]} width={0.025}/><Arrow3D from={wrist} to={object} color={t.viz[4]}/><Points3D points={[object]} color={t.viz[4]} size={0.1}/>{wrong&&<Points3D points={[incorrect]} color={t.viz[7]} size={0.1}/>}</Scene3D>
  </Widget>;
}
