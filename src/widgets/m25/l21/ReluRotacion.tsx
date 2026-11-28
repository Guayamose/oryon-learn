import { useState } from 'react';
import { Widget, Slider, Readout } from '@/widgets/kit';
type V=[number,number];
const rot=([x,y]:V,t:number):V=>[Math.cos(t)*x-Math.sin(t)*y,Math.sin(t)*x+Math.cos(t)*y];
const relu=([x,y]:V):V=>[Math.max(0,x),Math.max(0,y)];
const radial=([x,y]:V):V=>{const a=Math.tanh(Math.hypot(x,y));return [a*x,a*y];};
const dist=(a:V,b:V)=>Math.hypot(a[0]-b[0],a[1]-b[1]);
export default function ReluRotacion({locale='es'}:{locale?:'es'|'en'}) { const en=locale==='en';
 const [angle,setAngle]=useState(45),x:V=[1,-1],t=angle*Math.PI/180;
 const a=relu(rot(x,t)),b=rot(relu(x),t),c=radial(rot(x,t)),d=rot(radial(x),t);
 const points=(v:V)=>`${110+60*v[0]},${110-60*v[1]}`;
 return <Widget locale={locale} hint={en?"Rotate vector (1, −1) and compare applying each function before or after.":"Gira el vector (1, −1) y compara aplicar cada función antes o después."} onReset={()=>setAngle(45)} controls={<Slider label={en?"Rotation":"Giro"} value={angle} min={0} max={360} step={5} onChange={setAngle} format={v=>`${v}°`}/>} readouts={<><Readout label="Error ReLU" value={dist(a,b).toFixed(4)}/><Readout label="Error radial" value={dist(c,d).toExponential(1)}/></>}>
 <div style={{padding:'1rem',color:'var(--ink)'}}><svg viewBox="0 0 220 220" role="img" aria-label={en?"Vectors obtained by the two ReLU orders":"Vectores obtenidos por los dos órdenes de ReLU"} style={{width:'100%',height:'auto',maxHeight:'15rem'}}><path d="M 10 110 H 210 M 110 10 V 210" stroke="var(--ink-2)"/><line x1="110" y1="110" x2={points(a).split(',')[0]} y2={points(a).split(',')[1]} stroke="var(--viz-1)" strokeWidth="5"/><line x1="110" y1="110" x2={points(b).split(',')[0]} y2={points(b).split(',')[1]} stroke="var(--viz-2)" strokeWidth="3" strokeDasharray="6 3"/></svg><p>{en?"Blue: ReLU(gx). Dashed orange: g ReLU(x). The radial function is x·tanh(‖x‖), whose norm is unchanged by rotation; its two orders agree up to rounding.":"Azul: ReLU(gx). Naranja discontinua: g ReLU(x). La función radial es x·tanh(‖x‖), cuya norma no cambia con un giro; sus dos órdenes coinciden salvo redondeo."}</p></div>
 </Widget>;
}
