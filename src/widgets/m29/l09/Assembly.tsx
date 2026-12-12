import { useState } from 'react';
import { Widget, Plot, Polygon, PointMark, Label, MatrixInput, Slider, Readout } from '@/widgets/kit';
import { triangle, type Point } from './lib';

const nodes:Point[]=[[0,0],[1,0],[1,1],[0,1]];
const elements=[[0,1,2],[0,2,3]];
/** Ensambla las matrices locales de dos triángulos en la matriz global. */
export default function Assembly({locale='es'}:{locale?:'es'|'en'}){
  const en=locale==='en';
  const [step,setStep]=useState(1);const K=Array.from({length:4},()=>Array(4).fill(0));
  for(let t=0;t<step;t++){const ids=elements[t], local=triangle(ids.map(i=>nodes[i]))!.K;ids.forEach((i,a)=>ids.forEach((j,b)=>K[i][j]+=local[a][b]));}
  return <Widget layout="bottom" hint={en?'Advance through the steps and observe where entries from each triangle are added.':'Avanza los pasos y observa dónde se suman las entradas de cada triángulo.'} onReset={()=>setStep(1)}
    controls={<><Slider label={en?'Assembled elements':'Elementos ensamblados'} value={step} min={0} max={2} step={1} onChange={setStep}/><p>{en?'Global matrix, rows and columns in node order 1 to 4:':'Matriz global, con filas y columnas en orden de nodos 1 a 4:'}</p><MatrixInput value={K} name={en?'global matrix':'matriz global'}/></>}
    readouts={<Readout label={en?'Accumulated elements':'Elementos acumulados'} value={`${step} / 2`}/> }>
    <Plot x={[-.25,1.25]} y={[-.25,1.25]} equal height={300} ariaLabel={en?'Two triangles and four nodes':'Dos triángulos y cuatro nodos'}>
      {elements.map((ids,i)=><Polygon key={i} points={ids.map(j=>nodes[j])} fill={i<step?'var(--viz-1)':'var(--surface-2)'} fillOpacity={i<step ? 0.2 : 0.08} stroke="var(--viz-1)" width={2}/>)}
      <Label at={[2/3,1/3]} text="T1" color="var(--ink)" />
      <Label at={[1/3,2/3]} text="T2" color="var(--ink)" />
      {nodes.map((p,i)=><g key={i}><PointMark at={p} color="var(--viz-2)" r={5}/><Label at={p} text={String(i+1)} color="var(--ink)" offset={[10,-14]}/></g>)}
    </Plot>
    <p>{en ? `Included: ${step===0?'none':step===1?'T1':'T1, T2'}.` : `Incluidos: ${step===0?'ninguno':step===1?'T1':'T1, T2'}.`}</p>
  </Widget>;
}
