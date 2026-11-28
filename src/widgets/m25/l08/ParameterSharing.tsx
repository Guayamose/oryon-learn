import { useState } from 'react';
import { Widget, Button, Readout, num } from '@/widgets/kit';

const n=5, input=[1,2,-1,.5,3], perm=[2,4,0,3,1];
const initial=():number[][]=>Array.from({length:n},(_,i)=>Array.from({length:n},(_,j)=>i===j?1:0));
const multiply=(w:number[][],x:number[])=>w.map(row=>row.reduce((s,a,j)=>s+a*x[j],0));
export default function ParameterSharing({ locale = 'es' }: { locale?: 'es' | 'en' }){
 const en=locale==='en';
 const [w,setW]=useState(initial), [reordered,setReordered]=useState(false);
 const x=reordered?perm.map(i=>input[i]):input, actual=multiply(w,x), expected=reordered?perm.map(i=>multiply(w,input)[i]):multiply(w,input);
 const error=Math.max(...actual.map((v,i)=>Math.abs(v-expected[i])));
 const edit=(i:number,j:number)=>setW(w.map((row,r)=>row.map((v,c)=>r===i&&c===j?Math.floor(v)>=2?-2:Math.floor(v)+1:v)));
 const impose=()=>{const diagonal=w.reduce((s,row,i)=>s+row[i],0)/n, off=w.reduce((s,row,i)=>s+row.reduce((a,v,j)=>a+(i===j?0:v),0),0)/(n*(n-1));setW(w.map((row,i)=>row.map((_,j)=>i===j?diagonal:off)));};
 return <Widget locale={locale} layout="bottom" hint={en ? 'Editing a cell breaks equality between positions in the same orbit. Enforcing equivariance averages diagonal and off-diagonal entries separately.' : 'Editar una celda rompe la igualdad entre posiciones de la misma órbita. Imponer equivariancia promedia por separado diagonal y fuera de la diagonal.'} onReset={()=>{setW(initial());setReordered(false);}} controls={<><Button onClick={()=>setReordered(!reordered)}>{reordered?(en?'Restore order':'Restaurar orden'):(en?'Permute input':'Permutar entrada')}</Button><Button variant="primary" onClick={impose}>{en?'Enforce equivariance':'Imponer equivariancia'}</Button></>} readouts={<Readout label={en ? 'Maximum error' : 'Error máximo'} value={num(error,4)}/> }>
 <p>{en?'Click a cell to cycle through values from −2 to 2. Blue marks the diagonal; orange marks other positions.':'Pulsa una celda para recorrer valores de −2 a 2. El azul señala la diagonal; el naranja, las demás posiciones.'}</p><div style={{overflowX:'auto'}}><div style={{display:'grid',gridTemplateColumns:'repeat(5, 48px)',gap:4,width:'max-content',margin:'auto'}}>{w.flatMap((row,i)=>row.map((v,j)=><button key={`${i}-${j}`} aria-label={en ? `Weight row ${i+1} column ${j+1}: ${num(v,2)}` : `Peso fila ${i+1} columna ${j+1}: ${num(v,2)}`} onClick={()=>edit(i,j)} style={{height:42,border:'1px solid var(--line-strong)',borderRadius:4,background:`color-mix(in srgb, var(${i===j?'--viz-1':'--viz-2'}) 30%, var(--surface))`,color:'var(--ink)',cursor:'pointer'}}>{num(v,2)}</button>))}</div></div><p>{en?'Input':'Entrada'}: {x.map(v=>num(v,1)).join(', ')}<br/>{en?'Actual output':'Salida real'}: {actual.map(v=>num(v,2)).join(', ')}<br/>{en?'Expected output':'Salida esperada'}: {expected.map(v=>num(v,2)).join(', ')}</p><p>{en?'One permutation is a partial test; equality within both orbits guarantees the property for all.':'Una permutación es una prueba parcial; la igualdad de las dos órbitas garantiza la propiedad para todas.'}</p>
 </Widget>;
}
