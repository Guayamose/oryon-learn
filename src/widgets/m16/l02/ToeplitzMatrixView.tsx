import { useState } from 'react';
import { Legend, Readout, Segmented, Select, Slider, Widget } from '@/widgets/kit';
import { matrix, type Border } from './convModel';

type Dimension='1d'|'2d';
export default function ToeplitzMatrixView(){
 const [dim,setDim]=useState<Dimension>('1d'),[border,setBorder]=useState<Border>('zero'),[selected,setSelected]=useState('0'),[one,setOne]=useState([1,2,3]),[two,setTwo]=useState([1,2,3,4,5,6,7,8,9]);
 const dimension=dim==='1d'?1:2,size=dim==='1d'?4:3,kernel=dim==='1d'?one:two,index=Number(selected);const model=matrix(size,dimension,kernel,border),input=Array.from({length:model.a.length},(_,i)=>i+1),output=model.a.map(row=>row.reduce((s,v,i)=>s+v*input[i],0));
 return <Widget layout="bottom" hint="Selecciona un peso y observa dónde contribuye en la matriz." onReset={()=>{setDim('1d');setBorder('zero');setSelected('0');setOne([1,2,3]);setTwo([1,2,3,4,5,6,7,8,9]);}}
 controls={<><Segmented<Dimension> label="Dimensión" value={dim} onChange={v=>{setDim(v);setSelected('0');}} options={[{value:'1d',label:'1D'},{value:'2d',label:'2D'}]}/><Segmented<Border> label="Borde" value={border} onChange={setBorder} options={[{value:'zero',label:'Ceros'},{value:'circular',label:'Circular'}]}/><Select label="Peso del núcleo" value={selected} onChange={setSelected} options={kernel.map((_,i)=>({value:String(i),label:dim==='1d'?`Desplazamiento ${i-1}`:`(${Math.floor(i/3)-1}, ${i%3-1})`}))}/><Slider label="Valor del peso seleccionado" min={-3} max={9} step={1} value={kernel[index]} onChange={v=>(dim==='1d'?setOne:setTwo)(old=>old.map((x,i)=>i===index?v:x))}/></>}
 readouts={<><Readout label="Forma de la matriz" value={`${model.a.length} × ${model.a.length}`}/><Readout label="Copias destacadas" value={String(model.contributors.flat().filter(a=>a.includes(index)).length)}/></>}>
 <p style={{color:'var(--ink-2)',fontSize:'var(--text-sm)'}}>Correlación sin sesgo, stride 1 y núcleo centrado. Cada fila de la matriz representa una salida y cada columna una entrada, ambas en orden por filas. Cambiar un peso ilumina todas las celdas a las que contribuye.</p>
 <Legend items={[{label:'Contribución del peso elegido',color:'var(--viz-2)',kind:'dot'}]}/>
 <div style={{maxWidth:'100%',overflowX:'auto',marginTop:12}}><table aria-label="Matriz de la correlación" style={{borderCollapse:'collapse',fontSize:'var(--text-xs)'}}><tbody>{model.a.map((row,r)=><tr key={r}>{row.map((v,c)=>{const active=model.contributors[r][c].includes(index);return <td key={c} style={{minWidth:23,textAlign:'center',padding:4,background:active?'var(--viz-2)':'var(--surface-2)',color:active?'var(--ink-inverse)':'var(--ink)',border:'1px solid var(--line)'}}>{v}</td>;})}</tr>)}</tbody></table></div>
 <p style={{color:'var(--ink-2)',fontSize:'var(--text-sm)',overflowWrap:'anywhere'}}>Producto con x=(1, 2, …): {output.join(', ')}.</p>
 <p style={{color:'var(--ink-2)',fontSize:'var(--text-xs)'}}>{border==='circular'?'El borde circular da una matriz circulante en 1D y circulante por bloques en 2D.':'Con padding cero, la matriz es Toeplitz en 1D y bloque Toeplitz con bloques Toeplitz en 2D.'} Si varios desplazamientos llegan al mismo índice circular, sus coeficientes se suman. Con stride distinto de 1 se extraen filas y la forma Toeplitz simple puede perderse.</p>
 </Widget>;
}
