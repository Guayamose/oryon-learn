import { useState } from 'react';
import { Widget, Button, Slider, Toggle, Readout, num } from '@/widgets/kit';

const n=6, edges=[[0,1],[0,2],[1,2],[2,3],[3,4],[4,5],[3,5]],perm=[2,5,1,4,0,3];
const adjacency=(directed:boolean,loops:boolean):number[][]=>Array.from({length:n},(_,i)=>Array.from({length:n},(_,j)=>i===j&&loops?1:edges.some(([u,v])=>(u===i&&v===j)||(!directed&&u===j&&v===i))?1:0));
function partitions(len:number){const result:number[][]=[];function rec(x:number[],max:number){if(x.length===len){result.push(x);return;}for(let i=0;i<=max+1;i++)rec([...x,i],Math.max(max,i));}rec([0],0);return result;}
export const patterns=partitions(4);
export function apply(a:number[][],pattern:number[]){return a.map((_,i)=>a.map((_,j)=>{let value=0;for(let k=0;k<n;k++)for(let l=0;l<n;l++){const indices=[i,j,k,l];let match=true;for(let u=0;u<4;u++)for(let v=u+1;v<4;v++)if((indices[u]===indices[v])!==(pattern[u]===pattern[v]))match=false;if(match)value+=a[k][l];}return value;}));}
const reorder=(a:number[][])=>perm.map(i=>perm.map(j=>a[i][j]));
export default function GraphBasis(){
 const [idx,setIdx]=useState(1),[permuted,setPermuted]=useState(false),[directed,setDirected]=useState(false),[loops,setLoops]=useState(false),A=adjacency(directed,loops),pattern=patterns[idx-1],input=permuted?reorder(A):A,out=apply(input,pattern),expected=permuted?reorder(apply(A,pattern)):apply(A,pattern),err=Math.max(...out.flatMap((row,i)=>row.map((v,j)=>Math.abs(v-expected[i][j]))));
 const mat=(m:number[][],label:string)=><div><strong>{label}</strong><div style={{display:'grid',gridTemplateColumns:'repeat(6, 35px)',gap:2,marginTop:8}}>{m.flatMap((row,i)=>row.map((v,j)=><div key={`${i}-${j}`} style={{width:35,height:30,display:'grid',placeItems:'center',background:v?'color-mix(in srgb, var(--viz-1) 30%, var(--surface))':'var(--surface-2)',color:'var(--ink)',border:'1px solid var(--line)'}}>{v}</div>))}</div></div>;
 return <Widget layout="bottom" hint="Cada patrón exige exactamente las igualdades indicadas entre fila i, columna j y los índices k,l de la entrada. Los patrones son disjuntos y suman los elementos correspondientes." onReset={()=>{setIdx(1);setPermuted(false);setDirected(false);setLoops(false);}} controls={<><Slider label="Operador" min={1} max={15} step={1} value={idx} onChange={setIdx}/><Toggle label="Grafo dirigido" checked={directed} onChange={setDirected}/><Toggle label="Añadir lazos" checked={loops} onChange={setLoops}/><Button onClick={()=>setPermuted(!permuted)}>{permuted?'Restaurar orden':'Permutar nodos'}</Button></>} readouts={<><Readout label="Patrón (i,j,k,l)" value={pattern.map(x=>String.fromCharCode(97+x)).join(' ')}/><Readout label="Error de equivariancia" value={num(err,4)}/></>}>
 <div style={{display:'flex',flexWrap:'wrap',gap:'1.5rem'}}>{mat(input,'Adyacencia')}{mat(out,'Salida')}</div><p>Letras iguales significan índices iguales; letras distintas, índices distintos. Sin lazos, los patrones que necesitan entradas diagonales producen cero. Algunas salidas agregan aristas globales y no son locales.</p>
 </Widget>;
}
