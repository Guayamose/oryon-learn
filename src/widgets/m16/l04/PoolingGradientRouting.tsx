import { useState } from 'react';
import { Readout, Segmented, Select, Slider, Widget, num } from '@/widgets/kit';
import { pool, type PoolMode } from './models';
import { PoolGrid } from './PoolGrid';

const initial=[1,4,4,-2,3,4,0,2,1,1,5,5,-1,3,5,0];
export default function PoolingGradientRouting(){
 const [input,setInput]=useState(initial),[index,setIndex]=useState('0'),[mode,setMode]=useState<PoolMode>('max'),[stride,setStride]=useState('2'),[out,setOut]=useState('0');
 const m=pool(input,Number(stride),mode),q=Math.min(Number(out),m.output.length-1),chosen=Number(index),route=m.winners[q],share=mode==='max'?1:.25;
 return <Widget layout="bottom" hint="Edita un valor y sigue el gradiente de una ventana; compara solapamientos." onReset={()=>{setInput(initial);setIndex('0');setMode('max');setStride('2');setOut('0');}}
 controls={<><Segmented<PoolMode> label="Pooling" value={mode} onChange={setMode} options={[{value:'max',label:'Máximo'},{value:'average',label:'Media'}]}/><Segmented<'1'|'2'> label="Stride" value={stride as '1'|'2'} onChange={setStride} options={[{value:'1',label:'1'},{value:'2',label:'2'}]}/><Select label="Entrada para editar" value={index} onChange={setIndex} options={input.map((_,i)=>({value:String(i),label:`(${Math.floor(i/4)}, ${i%4})`}))}/><Slider label="Valor de esa entrada" min={-5} max={9} step={1} value={input[chosen]} onChange={v=>setInput(old=>old.map((x,i)=>i===chosen?v:x))}/><Select label="Ventana de salida" value={String(q)} onChange={setOut} options={m.output.map((_,i)=>({value:String(i),label:`(${Math.floor(i/m.size)}, ${i%m.size})`}))}/></>}
 readouts={<><Readout label="Salida seleccionada" value={num(m.output[q],2)} emphasis/><Readout label="Gradiente total de entrada elegida" value={num(m.grad[chosen],2)}/><Readout label="Destinos de esta ventana" value={String(route.length)}/></>}>
 <p style={{color:'var(--ink-2)',fontSize:'var(--text-sm)'}}>Pooling 2×2 sin padding, δ=1 en cada salida. En naranja se ven los destinos del gradiente de la ventana elegida; los números de la última rejilla acumulan contribuciones de todas las ventanas. Pulsa entrada o salida para seleccionarla.</p>
 <div style={{display:'grid',gridTemplateColumns:'repeat(auto-fit,minmax(140px,1fr))',gap:16,margin:'1rem 0'}}><PoolGrid title="Entrada" size={4} values={input} highlight={route} selected={chosen} onSelect={i=>setIndex(String(i))}/><PoolGrid title="Salida" size={m.size} values={m.output} highlight={[q]} selected={q} onSelect={i=>setOut(String(i))}/><PoolGrid title="Gradiente acumulado" size={4} values={m.grad} highlight={route}/></div>
 <p style={{color:'var(--ink-2)',fontSize:'var(--text-sm)'}}>Ventana ({Math.floor(q/m.size)}, {q%m.size}): [{m.windows[q].map(i=>input[i]).join(', ')}]. Aporta {num(share,2)} a {route.map(i=>`(${Math.floor(i/4)}, ${i%4})`).join(', ')}.</p>
 <p style={{color:'var(--ink-2)',fontSize:'var(--text-xs)'}}>En máximo, un empate se resuelve eligiendo el primer máximo por filas: es un subgradiente válido, no una derivada única. En media se reparte 1/4 a cada entrada. Con stride 1 las ventanas se solapan y sus aportes se suman.</p>
 </Widget>;
}
