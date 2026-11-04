import { useState } from 'react';
import { Readout, Select, Slider, Widget } from '@/widgets/kit';
import { coverage } from './models';
import { ValueGrid } from './ValueGrid';

export default function TransposedConvOverlap(){
 const [k,setK]=useState(3),[stride,setStride]=useState(2),[pos,setPos]=useState('4');const m=coverage(k,stride),py=Math.floor(Number(pos)/3),px=Number(pos)%3,max=Math.max(...m.values,1);
 const inside=m.values.filter((_,i)=>{const y=Math.floor(i/m.size),x=i%m.size;return y>=k-1&&x>=k-1&&y<m.size-(k-1)&&x<m.size-(k-1);});
 return <Widget layout="bottom" hint="Elige un punto de entrada y observa su huella y las sumas de cobertura." onReset={()=>{setK(3);setStride(2);setPos('4');}}
 controls={<><Slider label="Lado del núcleo" min={2} max={5} step={1} value={k} onChange={setK}/><Slider label="Stride" min={1} max={4} step={1} value={stride} onChange={setStride}/><Select label="Entrada elegida" value={pos} onChange={setPos} options={Array.from({length:9},(_,i)=>({value:String(i),label:`(${Math.floor(i/3)}, ${i%3})`}))}/></>}
 readouts={<><Readout label="Lado de salida" value={String(m.size)}/><Readout label="Cobertura mínima y máxima" value={`${Math.min(...m.values)}; ${max}`}/><Readout label="Interior recortado" value={inside.length?`${Math.min(...inside)} a ${Math.max(...inside)}`:'Vacío'}/></>}>
 <p style={{color:'var(--ink-2)',fontSize:'var(--text-sm)'}}>Entrada 3×3 de unos, núcleo de unos, padding cero y dilatación 1. Cada entrada añade una huella {k}×{k}; el número en cada celda cuenta cuántas huellas coinciden. El borde naranja indica la huella de la entrada elegida.</p>
 <div style={{display:'flex',flexWrap:'wrap',gap:20,alignItems:'start',marginTop:12}}><ValueGrid title="Entrada elegida" size={3} values={Array(9).fill(1)} selected={Number(pos)} highlight={[Number(pos)]} onSelect={i=>setPos(String(i))}/><div style={{width:'100%',maxWidth:360}}><div style={{fontSize:'var(--text-sm)'}}>Conteos de cobertura</div><svg viewBox={`0 0 ${m.size} ${m.size}`} role="img" aria-label="Mapa de conteos de solapamiento y huella seleccionada" style={{width:'100%',height:'auto'}}>{m.values.map((v,i)=>{const y=Math.floor(i/m.size),x=i%m.size,inFootprint=y>=py*stride&&y<py*stride+k&&x>=px*stride&&x<px*stride+k;return <g key={i}><rect x={x+.03} y={y+.03} width=".94" height=".94" fill="var(--viz-1)" opacity={v?(.18+.82*v/max):.05}/>{inFootprint&&<rect x={x+.07} y={y+.07} width=".86" height=".86" fill="none" stroke="var(--viz-2)" strokeWidth=".12"/>}<text x={x+.5} y={y+.64} textAnchor="middle" fontSize=".45" fill={v>max*.55?'var(--ink-inverse)':'var(--ink)'}>{v}</text></g>;})}</svg></div></div>
 <p style={{color:'var(--ink-2)',fontSize:'var(--text-xs)'}}>El interior excluye k−1 celdas en cada borde; puede quedar vacío. Cobertura uniforme en el interior no implica valores uniformes con pesos arbitrarios, y las fronteras pueden diferir. Esto es geometría de solapamiento, no una medición de calidad de imagen.</p>
 </Widget>;
}
