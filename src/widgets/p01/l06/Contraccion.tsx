import {useState} from 'react';
import {Widget,Slider,Readout,num,r2} from '@/widgets/kit';
const c=Math.cos(-.5),s=Math.sin(-.5);
const vectors=[[c,s,0],[-s,c,0],[0,0,1]];
const original=[.0001,.004,.03],mean=original.reduce((a,b)=>a+b,0)/3;
export default function Contraccion(){
 const [alpha,setAlpha]=useState(0);
 const eig=original.map(v=>(1-alpha)*v+alpha*mean);
 const invTimesOne=[0,1,2].map(i=>vectors.reduce((sum,q,j)=>sum+q[i]*(q[0]+q[1]+q[2])/eig[j],0));
 const den=invTimesOne.reduce((a,b)=>a+b,0),w=invTimesOne.map(v=>v/den),gross=w.reduce((a,b)=>a+Math.abs(b),0);
 return <Widget layout="bottom" hint="La contracción hacia identidad estabiliza este ejemplo; no garantiza menor riesgo fuera de muestra." onReset={()=>setAlpha(0)} controls={<Slider label="Intensidad de contracción" value={alpha} min={0} max={1} step={.05} onChange={setAlpha}/>} readouts={<><Readout label="Condición" value={num(eig[2]/eig[0],1)}/><Readout label="Exposición bruta" value={num(gross,2)}/><Readout label="Suma de pesos" value={num(w.reduce((a,b)=>a+b,0),2)}/></>}>
 <p>Matriz sintética de tres activos. Espectro contraído: {eig.map(v=>num(v,5)).join(' · ')}; media de autovalores {num(mean,5)}.</p>
 <p>Pesos de mínima varianza sin restricciones: A {num(w[0],2)}, B {num(w[1],2)}, C {num(w[2],2)}. Los valores negativos representan cortos.</p>
 <svg viewBox="0 0 500 150" style={{width:'100%',maxWidth:600}} role="img" aria-label="Autovalores de la covarianza estimada">{eig.map((v,i)=><rect key={i} x={80+i*130} y={r2(130-v/.03*115)} width="75" height={r2(v/.03*115)} fill={i===0?'var(--viz-2)':'var(--viz-1)'}/>)}</svg>
 <p>Las tres barras muestran autovalores en orden creciente, con escala común de 0 a 0,03. A intensidad 1 los tres coinciden.</p>
 </Widget>
}
