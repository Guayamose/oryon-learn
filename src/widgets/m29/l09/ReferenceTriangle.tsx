import { useState } from 'react';
import { Widget, Plot, Polygon, Draggable, Arrow, Label, MatrixInput, Readout, Callout, num } from '@/widgets/kit';
import { triangle, type Point } from './lib';

/** Transformación afín, gradientes y condicionamiento de un elemento P1. */
export default function ReferenceTriangle({locale='es'}:{locale?:'es'|'en'}){
  const en=locale==='en';
  const [p,setP]=useState<Point[]>([[-1,-.8],[1,-.8],[-.5,1]]);
  const e=triangle(p), center:Point=[(p[0][0]+p[1][0]+p[2][0])/3,(p[0][1]+p[1][1]+p[2][1])/3];
  const scale=e?Math.min(.45,1/Math.max(...e.grads.map(g=>Math.hypot(...g)))):0;
  return <Widget hint={en?'Drag the three vertices. Gradients are scaled together to fit; observe conditioning as the element flattens.':'Arrastra los tres vértices. Los gradientes se escalan juntos para caber; observa el condicionamiento al aplanar el elemento.'} onReset={()=>setP([[-1,-.8],[1,-.8],[-.5,1]])}
    controls={<><p>{en?'Transformation Jacobian:':'Jacobiano de la transformación:'}</p><MatrixInput value={[[p[1][0]-p[0][0],p[2][0]-p[0][0]],[p[1][1]-p[0][1],p[2][1]-p[0][1]]]} name={en?'Jacobian':'jacobiano'}/><p>{en?'The local matrix has a constant direction with zero energy; the ratio uses only its two positive eigenvalues.':'La matriz local tiene una dirección constante de energía cero; el cociente usa solo sus dos autovalores positivos.'}</p>{e&&<MatrixInput value={e.K} name={en?'local stiffness':'rigidez local'}/>}</>}
    readouts={<><Readout label={en?'Signed determinant':'Determinante con signo'} value={num(e?.det??0,3)}/><Readout label={en?'Area':'Área'} value={num(e?.area??0,3)}/><Readout label={en?'Condition in nonzero subspace':'Condición en el subespacio no nulo'} value={e?num(e.condition,2):(en?'undefined':'indefinida')}/>{!e&&<Callout tone="warn">{en?'Degenerate element: Jacobian has no inverse.':'Elemento degenerado: no hay inversa del jacobiano.'}</Callout>}</>}>
    <div style={{display:'grid',gridTemplateColumns:'repeat(auto-fit,minmax(min(100%, 18rem),1fr))',gap:'1rem',minWidth:0}}>
    <div style={{minWidth:0}}><Plot x={[-.2,1.2]} y={[-.2,1.2]} equal height={250} ariaLabel={en?'Reference triangle':'Triángulo de referencia'}>
      <Polygon points={[[0,0],[1,0],[0,1]]} fill="var(--viz-1)" fillOpacity={.12} stroke="var(--viz-1)"/>
    </Plot><p>{en?'Reference: vertices (0,0), (1,0), (0,1).':'Referencia: vértices (0,0), (1,0), (0,1).'}</p></div>
    <div style={{minWidth:0}}><Plot x={[-2.3,2.3]} y={[-2,2]} equal height={250} ariaLabel={en?'Physical triangle and basis gradients':'Triángulo físico y gradientes de sus bases'}>
      <Polygon points={p} fill="var(--viz-1)" fillOpacity={.12} stroke="var(--viz-1)"/>
      {e&&e.grads.map((g,i)=>{const tip:Point=[center[0]+scale*g[0],center[1]+scale*g[1]],offset:Point=[[-40,6],[8,-5],[-16,-28]][i] as Point;return <g key={i}><Arrow from={center} to={tip} color={['var(--viz-2)','var(--viz-3)','var(--viz-7)'][i]} width={2}/><Label at={tip} text={`∇φ${i+1}`} offset={offset} color="var(--ink)"/></g>})}
      {p.map((v,i)=><g key={i}><Draggable value={v} color={['var(--viz-2)','var(--viz-3)','var(--viz-7)'][i]} name={en?`vertex ${i+1}`:`vértice ${i+1}`} onChange={q=>setP(old=>old.map((x,j)=>j===i?[Math.max(-2,Math.min(2,q[0])),Math.max(-1.8,Math.min(1.8,q[1]))]:x) as Point[])}/><Label at={v} text={String(i+1)} offset={[9,-12]} color="var(--ink)"/></g>)}
    </Plot><p>{en?'Physical: arrow ∇φᵢ belongs to vertex i; gradients share one scale.':'Físico: la flecha ∇φᵢ corresponde al vértice i; los gradientes usan una escala común.'}</p></div>
    </div>
  </Widget>;
}
