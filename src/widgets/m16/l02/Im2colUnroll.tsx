import { useEffect, useState } from 'react';
import { Button, Readout, Select, Widget, fmtBytes } from '@/widgets/kit';
import { dot, filters, source, windowAt } from './convModel';

export default function Im2colUnroll(){
 const [pos,setPos]=useState('0'),[filter,setFilter]=useState('0'),[playing,setPlaying]=useState(false);const q=Number(pos),f=Number(filter);
 useEffect(()=>{if(!playing)return;const id=setInterval(()=>setPos(old=>String((Number(old)+1)%9)),900);return()=>clearInterval(id);},[playing]);
 const windows=Array.from({length:9},(_,i)=>windowAt(i)),w=windows[q],weights=filters[f],result=dot(w,weights);const oy=Math.floor(q/3),ox=q%3;
 return <Widget layout="bottom" hint="Avanza por las ventanas y compara la columna con el producto escalar." onReset={()=>{setPos('0');setFilter('0');setPlaying(false);}}
 controls={<><Select label="Ventana de salida" value={pos} onChange={v=>{setPlaying(false);setPos(v);}} options={windows.map((_,i)=>({value:String(i),label:`(${Math.floor(i/3)}, ${i%3})`}))}/><Select label="Filtro" value={filter} onChange={setFilter} options={[{value:'0',label:'Filtro 0'},{value:'1',label:'Filtro 1'}]}/><Button onClick={()=>setPlaying(v=>!v)}>{playing?'Pausar':'Reproducir'}</Button></>}
 readouts={<><Readout label="Salida elegida" value={String(result)} emphasis/><Readout label="Columnas materializadas float32" value={fmtBytes(4*9*4)}/><Readout label="Entrada float32" value={fmtBytes(16*4)}/><Readout label="Duplicación de elementos" value="36 / 16 = 2,25"/></>}>
 <p style={{color:'var(--ink-2)',fontSize:'var(--text-sm)'}}>Entrada 4×4 con números del 1 al 16; ventanas 2×2, stride 1 y sin padding. Cada columna contiene una ventana aplanada por filas: la matriz tiene forma 4×9. El color naranja vincula la ventana con su columna.</p>
 <div style={{display:'flex',flexWrap:'wrap',gap:20,alignItems:'start',margin:'1rem 0'}}><div><div>Entrada</div><div style={{display:'grid',gridTemplateColumns:'repeat(4,2.1rem)',gap:2}}>{source.map((v,i)=>{const y=Math.floor(i/4),x=i%4,active=y>=oy&&y<oy+2&&x>=ox&&x<ox+2;return <div key={i} style={{textAlign:'center',padding:4,background:active?'var(--viz-2)':'var(--surface-2)',color:active?'var(--ink-inverse)':'var(--ink)'}}>{v}</div>;})}</div></div>
 <div style={{maxWidth:'100%',overflowX:'auto'}}><div>Columnas, en orden de salida</div><table style={{borderCollapse:'collapse',fontSize:'var(--text-xs)'}}><tbody>{Array.from({length:4},(_,r)=><tr key={r}>{windows.map((column,c)=><td key={c} style={{textAlign:'center',padding:'4px 6px',background:c===q?'var(--viz-2)':'var(--surface-2)',color:c===q?'var(--ink-inverse)':'var(--ink)'}}>{column[r]}</td>)}</tr>)}</tbody></table></div></div>
 <p style={{color:'var(--ink-2)',fontSize:'var(--text-sm)'}}>La matriz de filtros 2×4 tiene filas [{filters[0].join(', ')}] y [{filters[1].join(', ')}]. Sus productos con esta columna son {filters.map(v=>dot(w,v)).join(' y ')}. Para el filtro {f}: [{weights.join(', ')}] · [{w.join(', ')}] = {w.map((v,i)=>`${weights[i]}×${v}`).join(' + ')} = {result}. Cada filtro produce un mapa.</p>
 <p style={{color:'var(--ink-2)',fontSize:'var(--text-xs)'}}>Los bytes cuentan solo la copia de columnas float32; excluyen pesos, salida y memoria del padding. Las ventanas pueden ser vistas solapadas; aplanarlas para una multiplicación matricial puede requerir una copia. GEMM implícito puede evitar materializar todas las columnas.</p>
 </Widget>;
}
