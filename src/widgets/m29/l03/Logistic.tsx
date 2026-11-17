import {useMemo,useState} from 'react';
import {Widget,Plot,Curve,Slider,Readout,num} from '@/widgets/kit';
import {usePlot} from '@/widgets/kit/Plot';

function Dots({points}:{points:[number,number][]}){
 const {sx,sy}=usePlot();const d=points.map(([x,y])=>`M${sx(x).toFixed(1)},${sy(y).toFixed(1)}h.1`).join('');
 return <path d={d} fill="none" stroke="var(--viz-1)" strokeWidth="1.2" strokeLinecap="round" opacity=".5"/>;
}
export default function Logistic(){
 const [center,setCenter]=useState(3.5),[zoom,setZoom]=useState(0),[selected,setSelected]=useState(3.83);
 const width=1.4/10**zoom,lo=Math.max(2.6,Math.min(4-width,center-width/2)),hi=lo+width;
 const data=useMemo(()=>{
  const dots:[number,number][]=[],curve:[number,number][]=[];
  for(let i=0;i<260;i++){
   const r=lo+(hi-lo)*i/259;let x=.1234567;
   for(let k=0;k<700;k++)x=r*x*(1-x);
   let sum=0;for(let k=0;k<180;k++){x=r*x*(1-x);sum+=Math.log(Math.max(Math.abs(r*(1-2*x)),1e-14));if(k%3===0)dots.push([r,x]);}
   curve.push([r,sum/180]);
  }return {dots,curve};
 },[lo,hi]);
 const rate=useMemo(()=>{let x=.1234567,sum=0;for(let k=0;k<1000;k++)x=selected*x*(1-x);for(let k=0;k<500;k++){sum+=Math.log(Math.max(Math.abs(selected*(1-2*x)),1e-14));x=selected*x*(1-x);}return sum/500;},[selected]);
 return <Widget layout="bottom" hint="Desplaza el intervalo y aumenta el zoom; selecciona un parámetro para estimar su exponente." onReset={()=>{setCenter(3.5);setZoom(0);setSelected(3.83)}} controls={<><Slider label="Centro del intervalo" value={center} min={2.6} max={4} step={.000001} format={v=>v.toFixed(6)} onChange={setCenter}/><Slider label="Nivel decimal de zoom" value={zoom} min={0} max={4} step={1} onChange={setZoom}/><Slider label="Parámetro seleccionado" value={selected} min={2.6} max={4} step={.0001} format={v=>v.toFixed(4)} onChange={setSelected}/></>} readouts={<><Readout label="Intervalo visible" value={`${num(lo,6)} a ${num(hi,6)}`}/><Readout label="Exponente finito seleccionado" value={num(rate,4)}/></>}>
 <Plot x={[lo,hi]} y={[0,1]} equal={false} height={260} margin={{left:35,right:16,bottom:28,top:12}} xLabel="r" yLabel="x" ariaLabel="Diagrama de bifurcación logístico"><Dots points={data.dots}/></Plot>
 <Plot x={[lo,hi]} y={[-2,1]} equal={false} height={180} margin={{left:35,right:16,bottom:28,top:12}} xLabel="r" yLabel="λ" ariaLabel="Exponente de Lyapunov del mapa logístico"><Curve points={data.curve} color="var(--viz-2)"/><Curve points={[[lo,0],[hi,0]]} color="var(--ink-3)" dashed/></Plot>
 <p>Cada columna descarta 700 iteraciones y muestra 60 de las siguientes 180. Cerca de bifurcaciones la convergencia es lenta; el zoom y los exponentes tienen resolución finita.</p>
 </Widget>;
}
