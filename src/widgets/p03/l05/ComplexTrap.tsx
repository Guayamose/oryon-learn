import { useMemo,useState } from 'react';
import { Widget,Slider,Readout,Legend,Plot,Curve,num,type Vec2 } from '@/widgets/kit';
import { logArguments,type Params } from './heston';

const P:Params={v0:.04,theta:.04,kappa:1.5,xi:.7,rho:-.7};
/** Compara las fases principales de dos argumentos de logaritmo complejos. */
export default function ComplexTrap(){
 const [T,setT]=useState(5);
 const data=useMemo(()=>{
  const oldPlane:Vec2[]=[],stablePlane:Vec2[]=[],oldPhase:Vec2[]=[],stablePhase:Vec2[]=[];
  let jumps=0,previous:number|null=null;
  for(let i=0;i<=800;i++){
   const u=.05+i*39.95/800,{old,stable}=logArguments(u,T,P);
   const shrink=(z:Vec2):Vec2=>{const f=1+Math.hypot(...z);return [z[0]/f,z[1]/f]};
   const oldAngle=Math.atan2(old[1],old[0]),stableAngle=Math.atan2(stable[1],stable[0]);
   oldPlane.push(shrink(old));stablePlane.push(shrink(stable));
   if(previous!==null && Math.abs(oldAngle-previous)>Math.PI){jumps++;oldPhase.push([u,NaN]);}
   oldPhase.push([u,oldAngle]);stablePhase.push([u,stableAngle]);previous=oldAngle;
  }
  return {oldPlane,stablePlane,oldPhase,stablePhase,jumps};
 },[T]);
 return <Widget layout="bottom" hint="Aumenta T. En el plano se representa z/(1+|z|) para conservar dirección sin que la magnitud enorme oculte la trayectoria. En la fase principal, los saltos se interrumpen para no dibujar una conexión falsa." onReset={()=>setT(5)}
  controls={<Slider label="Vencimiento T" min={.5} max={10} step={.5} value={T} onChange={setT} format={v=>num(v,1)}/>}
  readouts={<Readout label="Saltos de fase original en la malla" value={String(data.jumps)}/> }>
  <Legend items={[{label:'Argumento original',color:'var(--viz-8)',kind:'line'},{label:'Argumento estable',color:'var(--viz-1)',kind:'line'}]}/>
  <strong>Plano complejo comprimido</strong>
  <div style={{maxWidth:420,margin:'0 auto'}}><Plot x={[-1.1,1.1]} y={[-1.1,1.1]} height={250} xLabel="Re" yLabel="Im" ariaLabel="Argumentos del logaritmo en el plano complejo"><Curve points={data.oldPlane} color="var(--viz-8)"/><Curve points={data.stablePlane} color="var(--viz-1)"/></Plot></div>
  <strong>Parte imaginaria del logaritmo principal</strong>
  <Plot x={[0,40]} y={[-3.3,3.3]} equal={false} height={220} xLabel="frecuencia u" yLabel="fase" ariaLabel="Fases principales de los logaritmos"><Curve points={data.oldPhase} color="var(--viz-8)"/><Curve points={data.stablePhase} color="var(--viz-1)"/></Plot>
 </Widget>;
}
