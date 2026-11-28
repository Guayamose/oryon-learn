import { useState } from 'react';
import { Widget, Slider, Segmented, Readout, Legend, num, useThemeTokens, type Vec3 } from '@/widgets/kit';
import { Scene3D, Points3D, Arrow3D, Curve3D } from '@/widgets/kit/Scene3D';
import type {Locale} from '@/lib/i18n';

type Mode='equivariante'|'ingenua';
const original:Vec3[]=[[0,0,0],[1,0,0],[0,1,.5]];
function rotate(v:Vec3,a:number):Vec3{return [v[0]*Math.cos(a)-v[1]*Math.sin(a),v[0]*Math.sin(a)+v[1]*Math.cos(a),v[2]];}
function baseVector(p:Vec3[]):Vec3{
  const v:Vec3=[0,0,0]; for(let j=1;j<p.length;j++){
    const d:Vec3=[p[0][0]-p[j][0],p[0][1]-p[j][1],p[0][2]-p[j][2]];
    const w=Math.exp(-(d[0]**2+d[1]**2+d[2]**2)); for(let k=0;k<3;k++)v[k]+=d[k]*w;
  } return v;
}
const diagonal=(v:Vec3):Vec3=>[v[0],2*v[1],.5*v[2]];
const scale=(v:Vec3,s:number):Vec3=>[s*v[0],s*v[1],s*v[2]];

/** Compara una función de vectores relativos equivariante con una matriz fija de ejes. */
export default function Equivariance3D({locale='es'}:{locale?:Locale}){
  const english=locale==='en';
  const [degrees,setDegrees]=useState(60),[mode,setMode]=useState<Mode>('equivariante');
  const t=useThemeTokens(),angle=degrees*Math.PI/180, positions=original.map(p=>rotate(p,angle));
  const originalVector=mode==='equivariante'?baseVector(original):diagonal(baseVector(original));
  const expected=rotate(originalVector,angle);
  const actual=mode==='equivariante'?baseVector(positions):diagonal(baseVector(positions));
  const error=Math.hypot(...actual.map((v,i)=>v-expected[i]));
  return <Widget hint={english?'Rotate the atoms; change function and compare prediction with the expected rotation.':'Gira los átomos; cambia de función y compara la predicción con la rotación esperada.'} onReset={()=>{setDegrees(60);setMode('equivariante');}}
    controls={<><Slider label={english?'Rotation around z':'Rotación alrededor de z'} value={degrees} min={-180} max={180} step={15} onChange={setDegrees}/><Segmented label={english?'Vector function':'Función vectorial'} value={mode} onChange={setMode} options={[{value:'equivariante',label:english?'Equivariant':'Equivariante'},{value:'ingenua',label:english?'Fixed axes':'Ejes fijos'}]}/></>}
    readouts={<Readout label={english?'Equivariance error norm':'Norma del error de equivariancia'} value={num(error,5)}/> }>
    <Legend items={[{label:english?'Prediction after rotation':'Predicción tras rotar',color:'var(--viz-1)',kind:'line'},{label:english?'Original prediction rotated':'Predicción original rotada',color:'var(--viz-2)',kind:'line'}]}/>
    <Scene3D height={300} extent={1.8} camera={[3,-4,3]} axisLabels={false} ariaLabel={english?'Three atoms and comparison of two vectors':'Tres átomos y comparación de dos vectores'}>
      <Points3D points={positions} color={t.ink2} size={.1}/>
      <Curve3D points={[positions[1],positions[0],positions[2]]} color={t.ink3} width={2}/>
      <Arrow3D from={positions[0]} to={scale(actual,2.5)} color={t.viz[0]} width={.04}/>
      <Arrow3D from={positions[0]} to={scale(expected,2.5)} color={t.viz[1]} width={.018}/>
    </Scene3D>
    <div style={{color:'var(--ink-2)',fontSize:'var(--text-xs)',textAlign:'center'}}>{english?'Arrows enlarged 2.5 times; explicit model, not trained forces.':'Flechas ampliadas 2.5 veces; modelo explícito, no fuerzas entrenadas.'}</div>
  </Widget>;
}
