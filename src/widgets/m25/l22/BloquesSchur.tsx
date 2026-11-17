import { useState } from 'react';
import { Widget, Segmented, Slider, Readout, useNarrow } from '@/widgets/kit';
type Mode='original'|'adaptada';type M=number[][];
const eye=(n:number):M=>Array.from({length:n},(_,i)=>Array.from({length:n},(_,j)=>Number(i===j)));
const transpose=(a:M)=>a[0].map((_,j)=>a.map(row=>row[j]));
const mul=(a:M,b:M)=>a.map(row=>b[0].map((_,j)=>row.reduce((s,v,k)=>s+v*b[k][j],0)));
function mix(n:number):M{let q=eye(n);for(let k=0;k<n-1;k++){const g=eye(n),c=Math.cos(.37+.11*k),s=Math.sin(.37+.11*k);g[k][k]=g[k+1][k+1]=c;g[k][k+1]=-s;g[k+1][k]=s;q=mul(q,g);}return q;}
function block(e:number):M{const b=Array.from({length:5},()=>Array(7).fill(0));b[0][0]=.7;b[0][1]=-.4;b[1][2]=.5;b[2][2]=-.3;b[3][3]=b[4][4]=e;b[3][5]=b[4][6]=-.2;return b;}
export default function BloquesSchur(){const [mode,setMode]=useState<Mode>('original'),[e,setE]=useState(.6),narrow=useNarrow();const B=block(e),W=mode==='adaptada'?B:mul(mul(mix(5),B),transpose(mix(7)));
 return <Widget hint="Cambia de base o mueve un coeficiente de mezcla: la misma capa mantiene sus seis parámetros." onReset={()=>{setMode('original');setE(.6);}}
 controls={<><Segmented label="Base" value={mode} onChange={setMode} options={[{value:'original',label:'Original'},{value:'adaptada',label:'Irreps'}]}/><Slider label="Mezcla del bloque E" value={e} min={-1} max={1} step={.1} onChange={setE} format={v=>v.toFixed(1)}/></>}
 readouts={<><Readout label="Forma" value="5 × 7"/><Readout label="Parámetros libres" value="6"/></>}>
 <div style={{padding:'1rem',color:'var(--ink)'}}><p>Entrada: 2A₁ ⊕ A₂ ⊕ 2E. Salida: A₁ ⊕ 2A₂ ⊕ E. Cada E tiene dimensión 2 y su bloque es una mezcla escalar repetida en las dos coordenadas.</p><table aria-label="Matriz equivariante entre representaciones D4" style={{borderCollapse:'collapse',textAlign:'center',width:'100%'}}><tbody>{W.map((row,i)=><tr key={i}>{row.map((x,j)=><td key={j} style={{padding:'.3rem .1rem',fontSize:narrow?'0.72rem':'0.85rem',border:'1px solid var(--line-strong)',fontVariantNumeric:'tabular-nums',background:`color-mix(in srgb, var(${x<0?'--viz-2':'--viz-1'}) ${Math.min(60,Math.round(55*Math.abs(x)))}%, var(--viz-surface))`}}>{Math.abs(x)<.0005?'0.00':x.toFixed(2)}</td>)}</tr>)}</tbody></table><p style={{color:'var(--ink-2)'}}>Azul indica signo positivo y naranja negativo. En la base adaptada aparecen ceros entre tipos; los bloques A₁, A₂ y E aportan 2 + 2 + 2 parámetros. El cambio de base ortogonal mezcla los tipos visualmente sin cambiar la capa.</p></div>
 </Widget>;
}
