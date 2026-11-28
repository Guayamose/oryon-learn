import {useState} from 'react';
import {Widget,Slider,Readout,num,Plot,Curve,PointMark,Legend} from '@/widgets/kit';
/** Solución exacta de un problema escalar; no es un SAE entrenado. */
export default function Shrinkage({locale='es'}:{locale?:'es'|'en'}){const en=locale==='en';
 const [x,setX]=useState(2),[lambda,setLambda]=useState(1);
 const soft=Math.sign(x)*Math.max(Math.abs(x)-lambda/2,0);
 const hard=Math.abs(x)>lambda/2?x:0;
 const objective=(z:number)=>(x-z)**2+lambda*Math.abs(z);
 return <Widget layout="bottom" hint={en?"The threshold is λ/2 because the quadratic term has no 1/2 factor.":"El umbral es λ/2 porque el término cuadrático no lleva factor 1/2."} onReset={()=>{setX(2);setLambda(1);}}
  controls={<><Slider label={en?"Input x":"Entrada x"} value={x} min={-3} max={3} step={0.1} onChange={setX}/><Slider label={en?"Penalty λ":"Penalización λ"} value={lambda} min={0} max={4} step={0.1} onChange={setLambda}/></>}
  readouts={<><Readout label={en?"L1 solution":"Solución L1"} value={num(soft,2)}/><Readout label={en?"Illustrative hard threshold":"Umbral duro ilustrativo"} value={num(hard,2)}/><Readout label={en?"L1 objective at its solution":"Objetivo L1 en su solución"} value={num(objective(soft),2)}/></>}>
  <div style={{padding:'1rem',display:'grid',gap:'0.6rem'}}>
   <Plot x={[-3.2,3.2]} y={[-3.2,3.2]} xLabel="x" yLabel="z" height={280} equal={false}>
    <Curve points={Array.from({length:121},(_,i)=>{const u=-3+i*.05;return [u,Math.sign(u)*Math.max(Math.abs(u)-lambda/2,0)] as [number,number]})} color="var(--viz-1)" />
    <Curve points={[[-3,-3],[-lambda/2,-lambda/2]]} color="var(--viz-2)" />
    <Curve points={[[lambda/2,lambda/2],[3,3]]} color="var(--viz-2)" />
    <Curve points={[[-lambda/2,0],[lambda/2,0]]} color="var(--viz-2)" />
    <PointMark at={[x,soft]} color="var(--viz-1)"/><PointMark at={[x,hard]} color="var(--viz-2)" />
   </Plot>
   <Legend items={[{label:(en?"L1 soft threshold":"Umbral suave L1"),color:'var(--viz-1)'},{label:(en?"Hard threshold":"Umbral duro"),color:'var(--viz-2)'}]}/>
   <div>{en?"Minimizes (x − z)² + λ|z|. The soft solution removes small signals and shrinks large ones by λ/2.":"Minimiza (x − z)² + λ|z|. La solución suave elimina señales pequeñas y reduce las grandes en λ/2."}</div>
   <div>{en?"The hard threshold preserves magnitude when it exceeds λ/2; it illustrates a discontinuous jump but does not minimize this L1 objective or equal multidimensional TopK.":"El umbral duro conserva la magnitud cuando supera λ/2; ilustra la forma de salto, pero no minimiza este mismo objetivo L1 ni equivale a TopK en varias dimensiones."}</div>
  </div>
 </Widget>;
}
