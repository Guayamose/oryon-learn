import { useState } from 'react';
import { Widget, Slider, Segmented, Readout, num } from '@/widgets/kit';
export default function VolumeRay({ locale = 'es' }: { locale?: 'es' | 'en' }){
 const english = locale === 'en';
 const [a,setA]=useState(1),[b,setB]=useState(1.5),[c,setC]=useState(1),[selected,setSelected]=useState<'0'|'1'|'2'>('0');
 const [deltas,setDeltas]=useState([.5,.5,.5]),[colors,setColors]=useState([[.9,.2,.1],[.2,.7,.3],[.2,.4,.95]]);const index=Number(selected);
 const changeColor=(channel:number,value:number)=>setColors(old=>old.map((rgb,i)=>i===index?rgb.map((v,k)=>k===channel?value:v):rgb));
 const density=[a,b,c];let trans=1;const T:number[]=[],weights:number[]=[];
 density.forEach((sigma,i)=>{T.push(trans);const alpha=1-Math.exp(-sigma*deltas[i]);weights.push(trans*alpha);trans*=1-alpha;});
 const rgb=[0,1,2].map(k=>weights.reduce((sum,w,i)=>sum+w*colors[i][k],0));
 const color=`rgb(${rgb.map(x=>Math.round(x*255)).join(' ')})`;
 return <Widget layout="bottom" hint={english ? "Edit the selected sample’s interval and color. The background is black; remaining transmittance indicates the fraction that would reach it." : "Edita el intervalo y color de la muestra seleccionada. El fondo es negro; la transmitancia restante indica la fracción que lo alcanzaría."} onReset={()=>{setA(1);setB(1.5);setC(1);setSelected('0');setDeltas([.5,.5,.5]);setColors([[.9,.2,.1],[.2,.7,.3],[.2,.4,.95]]);}}
  controls={<><Slider label={english ? "First density" : "Densidad primera"} value={a} min={0} max={8} step={.1} onChange={setA}/><Slider label={english ? "Second density" : "Densidad segunda"} value={b} min={0} max={8} step={.1} onChange={setB}/><Slider label={english ? "Third density" : "Densidad tercera"} value={c} min={0} max={8} step={.1} onChange={setC}/><Segmented label={english ? "Selected sample" : "Muestra seleccionada"} value={selected} onChange={setSelected} options={[{value:'0',label:'1'},{value:'1',label:'2'},{value:'2',label:'3'}]}/><Slider label={english ? "Interval length" : "Longitud de intervalo"} value={deltas[index]} min={.1} max={1} step={.1} onChange={v=>setDeltas(old=>old.map((d,i)=>i===index?v:d))}/>{(english ? ['Red','Green','Blue'] : ['Rojo','Verde','Azul']).map((name,k)=><Slider key={name} label={name} value={colors[index][k]} min={0} max={1} step={.05} onChange={v=>changeColor(k,v)}/>)}</>}
  readouts={<><Readout label={english ? "Final transmittance" : "Transmitancia final"} value={num(trans,3)}/><Readout label={english ? "Sum of weights" : "Suma de pesos"} value={num(weights.reduce((x,y)=>x+y,0),3)}/><Readout label={english ? "Linear RGB" : "RGB lineal"} value={rgb.map(x=>num(x,2)).join(', ')}/></>}>
  <svg viewBox="0 0 450 180" role="img" aria-label={english ? "Three samples and composited ray color" : "Tres muestras y color compuesto de un rayo"} style={{width:'100%',maxHeight:240}}>
   <line x1="15" y1="85" x2="415" y2="85" stroke="var(--ink-2)" strokeWidth="3"/>
   {density.map((s,i)=><g key={i}><rect x={40+i*100} y="50" width={30+35*deltas[i]} height="70" rx="5" fill={`rgb(${colors[i].map(x=>Math.round(x*255)).join(' ')})`} opacity={.12+.88*(1-Math.exp(-s*deltas[i]))}/><text x={72+i*100} y="150" textAnchor="middle" fill="var(--ink)">w={num(weights[i],2)}</text></g>)}
   <rect x="370" y="45" width="55" height="80" fill={color} stroke="var(--ink-2)"/><text x="397" y="150" textAnchor="middle" fill="var(--ink)">color</text>
  </svg>
  <p>{english ? "The ray composites left to right; transmittance before each sample is " : "El rayo se compone de izquierda a derecha; la transmitancia antes de cada muestra es "}{T.map(v=>num(v,2)).join(', ')}{english ? ". The box shows composited RGB." : ". El recuadro muestra el RGB compuesto."}</p>
 </Widget>;
}
