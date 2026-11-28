import {useState} from 'react';
import {Widget,Plot,Curve,PointMark,Slider,Legend,Readout,num} from '@/widgets/kit';
import data from './data.json';
export default function MorrisPaths({locale='es'}:{locale?:'es'|'en'}){
 const en=locale==='en';
 const [n,setN]=useState(10),paths=data.morris.paths,ee=data.morris.effects.slice(0,n),colors=['var(--viz-1)','var(--viz-2)','var(--viz-3)'];
 const points=paths[n-1].map(p=>[p[0]+.35*p[2],p[1]+.25*p[2]] as [number,number]);
 const mu=Array.from({length:3},(_,j)=>ee.reduce((s,r)=>s+Math.abs(r[j]),0)/n);
 const mean=Array.from({length:3},(_,j)=>ee.reduce((s,r)=>s+r[j],0)/n);
 const sigma=mean.map((v,j)=>Math.sqrt(ee.reduce((s,r)=>s+(r[j]-v)**2,0)/(n-1)));
 const max=Math.max(1,...mu,...sigma)*1.2;
 return <Widget layout="bottom" hint={en?'50 four-level trajectories: f=x₁+x₂²+x₁x₂+0.01x₃ on [0,1]³; data calculated with seed 17.':'50 trayectorias de cuatro niveles: f=x₁+x₂²+x₁x₂+0,01x₃ en [0,1]³; datos calculados con semilla 17.'} onReset={()=>setN(10)} controls={<Slider label={en?'Accumulated trajectories':'Trayectorias acumuladas'} value={n} min={2} max={50} step={1} onChange={setN}/>} readouts={<><Readout label={en?'μ* per parameter':'μ* por parámetro'} value={mu.map(x=>num(x,3)).join(' / ')}/><Readout label={en?'σ per parameter':'σ por parámetro'} value={sigma.map(x=>num(x,3)).join(' / ')}/></>}>
 <Plot x={[-.1,1.5]} y={[-.1,1.4]} height={200} equal={false} margin={{left:35,right:12,top:10,bottom:20}} ariaLabel={en?'Trajectory projected into the cube':'Trayectoria proyectada en el cubo'}><Curve points={points} color="var(--viz-1)"/>{points.map((p,i)=><PointMark key={i} at={p} r={4} color="var(--viz-2)"/>)}</Plot>
 <p>{en?'A trajectory changes one coordinate per step; the oblique projection may overlap points.':'Una trayectoria cambia una coordenada por paso; la proyección oblicua puede superponer puntos.'}</p>
 <Legend items={colors.map((color,i)=>({label:'x'+(i+1),color,kind:'dot' as const}))}/><Plot x={[0,max]} y={[0,max]} height={200} equal={false} margin={{left:35,right:12,top:10,bottom:20}} ariaLabel={en?'Absolute mean versus effect deviation':'Media absoluta frente a desviación de efectos'}>{mu.map((v,i)=><PointMark key={i} at={[v,sigma[i]]} r={5} color={colors[i]}/>)}</Plot>
 <p>{en?'Horizontal axis μ*, vertical axis σ. Deviation combines nonlinearity and interaction and does not distinguish them alone.':'Eje horizontal μ* y vertical σ. La desviación combina no linealidad e interacción, no las distingue por sí sola.'}</p>
 </Widget>;
}
