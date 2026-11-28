import { useState } from 'react';
import { Widget, Segmented, Readout } from '@/widgets/kit';
import data from './pose-data.json';
type Order='natural'|'aleatorio'|'COLAMD'|'landmarks primero';
export default function SparseElimination({ locale = 'es' }: { locale?: 'es' | 'en' }){
 const english = locale === 'en';
 const [order,setOrder]=useState<Order>('natural');const result=data.sparsity[order];
 const matrix=(a:number[][],label:string)=><svg viewBox="0 0 260 260" role="img" aria-label={label} style={{flex:'1 1 240px',width:'100%',maxHeight:290}}>
  {a.flatMap((row,i)=>row.map((v,j)=><rect key={`${i}-${j}`} x={10+j*12} y={10+i*12} width="11" height="11" fill={v?'var(--viz-1)':'var(--surface-2)'}/>))}
 </svg>;
 return <Widget layout="bottom" hint={english ? "Patterns of a numeric SPD matrix with 12 poses and 8 landmarks. COLAMD order comes from SuperLU; Cholesky is then computed in that order." : "Patrones de una matriz SPD numérica de 12 poses y 8 landmarks. El orden COLAMD viene de SuperLU; luego se calcula Cholesky en ese orden."} onReset={()=>setOrder('natural')}
  controls={<Segmented label={english ? "Elimination order" : "Orden de eliminación"} value={order} onChange={setOrder} options={[{value:'natural',label:'Natural'},{value:'aleatorio',label:(english ? 'Random' : 'Aleatorio')},{value:'COLAMD',label:'COLAMD'},{value:'landmarks primero',label:(english ? 'Landmarks first' : 'Landmarks primero')}]}/>}
  readouts={<Readout label={english ? "Nonzeros in L" : "No ceros en L"} value={String(result.nonzeros)}/> }>
  <div style={{display:'flex',flexWrap:'wrap',gap:12}}><div style={{flex:'1 1 240px'}}><p>{english ? "Original information" : "Información original"}</p>{matrix(data.adjacency,english ? 'Original information matrix pattern' : 'Patrón de la matriz de información original')}</div><div style={{flex:'1 1 240px'}}><p>{english ? "Cholesky L in selected order" : "Cholesky L en el orden elegido"}</p>{matrix(result.pattern,english ? 'Triangular factor L pattern' : 'Patrón del factor triangular L')}</div></div>
  <p>{english ? "Blue: nonzero element. The example counts nonzeros in a small problem; it does not measure time or predict improvement for all graphs." : "Azul: elemento no nulo. El ejemplo cuenta no ceros en un problema pequeño; no mide tiempos ni predice una mejora para todos los grafos."}</p>
 </Widget>;
}
