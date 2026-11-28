import { useState } from 'react';
import { Widget, Segmented, Slider, Readout } from '@/widgets/kit';
type Model='mlp'|'cnn'|'gcnn'|'egnn'|'relu'; type V=[number,number];
const rotate=([x,y]:V,t:number):V=>[Math.cos(t)*x-Math.sin(t)*y,Math.sin(t)*x+Math.cos(t)*y];
const relu=([x,y]:V):V=>[Math.max(0,x),Math.max(0,y)];
function f(v:V,m:Model):V{
 const [x,y]=v;
 if(m==='mlp')return [2*x,y];
 if(m==='relu')return relu(v);
 if(m==='egnn'){const c=1+.2/(1+Math.exp(-(x*x+y*y)));return [c*x,c*y];}
 if(m==='cnn'){
  // Imagen gaussiana 3×3 centrada en v y un filtro direccional válido; salida escalar.
  let sum=0;for(let row=-1;row<=1;row++)for(let col=-1;col<=1;col++)sum+=col*(row===0?2:1)*Math.exp(-((col-x)**2+(row-y)**2));
  return [Math.max(0,sum),0];
 }
 // Levanta x a C4, convoluciona con pesos compartidos [1,.5], aplica ReLU al cuadrado y proyecta de vuelta.
 const lift=[0,1,2,3].map(k=>rotate(v,-k*Math.PI/2));let out:V=[0,0];
 for(let k=0;k<4;k++){const next=lift[(k+1)%4],z=relu([lift[k][0]+.5*next[0],lift[k][1]+.5*next[1]]),r=rotate([z[0]*z[0],z[1]*z[1]],k*Math.PI/2);out=[out[0]+r[0]/4,out[1]+r[1]/4];}
 return out;
}
export default function Cuadrado({locale='es'}:{locale?:'es'|'en'}) { const en=locale==='en';
 const [model,setModel]=useState<Model>('mlp');const [angle,setAngle]=useState(45);const x:V=[1,-.5], t=angle*Math.PI/180;
 const left=f(rotate(x,t),model),right=model==='cnn'?f(x,model):rotate(f(x,model),t),error=Math.hypot(left[0]-right[0],left[1]-right[1]);
 const print=(v:V)=>model==='cnn'?v[0].toFixed(3):`(${v[0].toFixed(3)}, ${v[1].toFixed(3)})`;
 return <Widget locale={locale} hint={en?"Change model and angle; the small networks are untrained.":"Cambia el modelo y el ángulo; las redes pequeñas no están entrenadas."} onReset={()=>{setModel('mlp');setAngle(45);}}
 controls={<><Segmented label={en?"Model":"Modelo"} value={model} onChange={setModel} options={[{value:'mlp',label:'MLP'},{value:'cnn',label:'CNN'},{value:'gcnn',label:'G-CNN C₄'},{value:'egnn',label:'EGNN'},{value:'relu',label:'ReLU'}]}/><Slider label={en?"Angle":"Ángulo"} min={0} max={360} step={15} value={angle} onChange={setAngle} format={v=>`${v}°`}/></>}
 readouts={<><Readout label="f(gx)" value={print(left)}/><Readout label={en?'ρout(g) f(x)':'ρsalida(g) f(x)'} value={print(right)}/><Readout label={en?"L2 difference":"Diferencia L2"} value={error.toFixed(4)}/></>}>
 <div style={{padding:'1rem',color:'var(--ink)'}}><svg viewBox="0 0 440 180" role="img" aria-label={en?"Commuting square: transform before or after the function":"Cuadrado conmutativo: transformar antes o después de la función"} style={{width:'100%',height:'auto'}}><path d="M 100 45 H 325 M 110 135 H 295 M 80 60 V 120 M 345 60 V 120" stroke="var(--ink-2)" strokeWidth="2" fill="none"/><text x="80" y="45" textAnchor="middle" fill="var(--ink)" fontSize="22">x</text><text x="345" y="45" textAnchor="middle" fill="var(--ink)" fontSize="22">gx</text><text x="80" y="150" textAnchor="middle" fill="var(--ink)" fontSize="22">f(x)</text><text x="345" y="150" textAnchor="middle" fill="var(--ink)" fontSize="22">{en?'equal?':'¿igual?'}</text><text x="210" y="30" textAnchor="middle" fill="var(--ink-2)" fontSize="19">g</text><text x="210" y="155" textAnchor="middle" fill="var(--ink-2)" fontSize="19">{en?'ρout(g)':'ρsalida(g)'}</text><text x="53" y="95" textAnchor="middle" fill="var(--ink-2)" fontSize="19">f</text><text x="370" y="95" textAnchor="middle" fill="var(--ink-2)" fontSize="19">f</text></svg><p>{en?"Anisotropic linear MLP; CNN with directional filter on a Gaussian image and scalar output; G-CNN with four-orientation circular convolution; two-point EGNN with radial message. These are minimal untrained models. CNN output is scalar and others are vectors; C₄ guarantees only quarter turns.":"MLP lineal anisótropo; CNN con un filtro direccional sobre una imagen gaussiana y salida escalar; G-CNN con convolución circular de cuatro orientaciones; EGNN de dos puntos con mensaje radial. Son modelos mínimos sin entrenar. La salida de CNN es escalar y las otras son vectores; C₄ garantiza solo cuartos de vuelta."}</p></div>
 </Widget>;
}
