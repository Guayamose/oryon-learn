import { useState } from 'react';
import { Widget, Segmented, Readout } from '@/widgets/kit';
import data from './pose-data.json';
type Order='natural'|'aleatorio'|'COLAMD'|'landmarks primero';
export default function SparseElimination(){
 const [order,setOrder]=useState<Order>('natural');const result=data.sparsity[order];
 const matrix=(a:number[][],label:string)=><svg viewBox="0 0 260 260" role="img" aria-label={label} style={{flex:'1 1 240px',width:'100%',maxHeight:290}}>
  {a.flatMap((row,i)=>row.map((v,j)=><rect key={`${i}-${j}`} x={10+j*12} y={10+i*12} width="11" height="11" fill={v?'var(--viz-1)':'var(--surface-2)'}/>))}
 </svg>;
 return <Widget layout="bottom" hint="Patrones de una matriz SPD numérica de 12 poses y 8 landmarks. El orden COLAMD viene de SuperLU; luego se calcula Cholesky en ese orden." onReset={()=>setOrder('natural')}
  controls={<Segmented label="Orden de eliminación" value={order} onChange={setOrder} options={[{value:'natural',label:'Natural'},{value:'aleatorio',label:'Aleatorio'},{value:'COLAMD',label:'COLAMD'},{value:'landmarks primero',label:'Landmarks primero'}]}/>}
  readouts={<Readout label="No ceros en L" value={String(result.nonzeros)}/> }>
  <div style={{display:'flex',flexWrap:'wrap',gap:12}}><div style={{flex:'1 1 240px'}}><p>Información original</p>{matrix(data.adjacency,'Patrón de la matriz de información original')}</div><div style={{flex:'1 1 240px'}}><p>Cholesky L en el orden elegido</p>{matrix(result.pattern,'Patrón del factor triangular L')}</div></div>
  <p>Azul: elemento no nulo. El ejemplo cuenta no ceros en un problema pequeño; no mide tiempos ni predice una mejora para todos los grafos.</p>
 </Widget>;
}
