import { useMemo, useState, type PointerEvent } from 'react';
import { Readout, Segmented, Slider, Toggle, Widget, fmtBytes, fmtCount, num } from '@/widgets/kit';
import { DIMENSION, HEADS, cost, flattenedPatch, inputPixel, projectConv, projectLinear, type Patch, type Size } from './PatchifyModel';

type SizeChoice='32'|'224'|'384';
type PatchChoice='4'|'8'|'16'|'32';
type Method='linear'|'conv';
type Precision='fp16'|'fp32';
const clamp=(v:number,lo:number,hi:number)=>Math.max(lo,Math.min(hi,v));

export default function PatchifyExplorer({locale='es'}:{locale?:'es'|'en'}) {
 const en=locale==='en';
  const [sizeValue,setSize]=useState<SizeChoice>('224'),[patchValue,setPatch]=useState<PatchChoice>('16');
  const [method,setMethod]=useState<Method>('linear'),[precision,setPrecision]=useState<Precision>('fp32');
  const [cls,setCls]=useState(true),[row,setRow]=useState(2),[column,setColumn]=useState(2),[drag,setDrag]=useState(false);
  const size=Number(sizeValue) as Size,patch=Number(patchValue) as Patch;
  const data=cost(size,patch,cls,precision==='fp16'?2:4),selectedRow=clamp(row,0,data.rows-1),selectedColumn=clamp(column,0,data.rows-1);
  const index=selectedRow*data.rows+selectedColumn,sequencePosition=index+Number(cls);
  const vector=useMemo(()=>flattenedPatch(size,patch,selectedRow,selectedColumn),[size,patch,selectedRow,selectedColumn]);
  const linear=useMemo(()=>projectLinear(size,patch,selectedRow,selectedColumn),[size,patch,selectedRow,selectedColumn]);
  const convolution=useMemo(()=>projectConv(size,patch,selectedRow,selectedColumn),[size,patch,selectedRow,selectedColumn]);
  const selected=method==='linear'?linear:convolution;
  const preview=useMemo(()=>Array.from({length:16*16},(_,i)=>{
    const x=Math.floor((i%16+.5)*size/16),y=Math.floor((Math.floor(i/16)+.5)*size/16);
    return inputPixel(size,x,y);
  }),[size]);
  const move=(event:PointerEvent<SVGSVGElement>)=>{
    const matrix=event.currentTarget.getScreenCTM();if(!matrix)return;
    const p=event.currentTarget.createSVGPoint();p.x=event.clientX;p.y=event.clientY;
    const local=p.matrixTransform(matrix.inverse());
    setColumn(clamp(Math.floor(local.x*data.rows/100),0,data.rows-1));
    setRow(clamp(Math.floor(local.y*data.rows/100),0,data.rows-1));
  };
  const reset=()=>{setSize('224');setPatch('16');setMethod('linear');setPrecision('fp32');setCls(true);setRow(2);setColumn(2);setDrag(false);};
  const near=Array.from({length:3},(_,offset)=>index+offset-1).filter(i=>i>=0&&i<data.patches);
  return <Widget layout="bottom" ariaLabel={en?"From image to ViT patches":"De la imagen a los parches de un ViT"} onReset={reset}
    hint={en?"Choose a patch on the image or with sliders; change resolution and compare linear projection with convolution.":"Elige un parche en la imagen o con los deslizadores; cambia la resolución y compara la proyección lineal con la convolución."}
    controls={<>
      <Segmented<SizeChoice> label={en?"Image side in pixels":"Lado de la imagen en píxeles"} value={sizeValue} onChange={setSize} options={[{value:'32',label:'32'},{value:'224',label:'224'},{value:'384',label:'384'}]}/>
      <Segmented<PatchChoice> label={en?"Patch side P":"Lado del parche P"} value={patchValue} onChange={setPatch} options={[{value:'4',label:'4'},{value:'8',label:'8'},{value:'16',label:'16'},{value:'32',label:'32'}]}/>
      <Segmented<Method> label={en?"Patch projection":"Proyección del parche"} value={method} onChange={setMethod} options={[{value:'linear',label:(en?"Flatten and project":"Aplanar y proyectar")},{value:'conv',label:(en?"Convolution":"Convolución")}]}/>
      <Segmented<Precision> label={en?"Attention storage type":"Tipo para almacenar atención"} value={precision} onChange={setPrecision} options={[{value:'fp16',label:'FP16'},{value:'fp32',label:'FP32'}]}/>
      <Toggle label={en?"Add CLS token":"Añadir token CLS"} checked={cls} onChange={setCls}/>
      <Slider label={en?"Zero-based patch row":"Fila del parche desde cero"} min={0} max={Math.max(1,data.rows-1)} step={1} value={selectedRow} onChange={setRow} disabled={data.rows===1}/>
      <Slider label={en?"Zero-based patch column":"Columna del parche desde cero"} min={0} max={Math.max(1,data.rows-1)} step={1} value={selectedColumn} onChange={setColumn} disabled={data.rows===1}/>
    </>}
    readouts={<>
      <Readout label={en?"Patches":"Parches"} value={fmtCount(data.patches)}/><Readout label={en?"Total tokens":"Tokens totales"} value={fmtCount(data.tokens)} emphasis/>
      <Readout label="QKᵀ y AV" value={`${fmtCount(data.flops)} FLOP`}/>
      <Readout label={en?"Attention matrices":"Matrices de atención"} value={fmtBytes(data.bytes)}/>
    </>}>
    <p style={{fontSize:'var(--text-sm)',color:'var(--ink-2)'}}>{en ? <>The image is artificial and single-channel. Select a patch: the highlighted rectangle becomes a sequence position, scanning rows from left to right.</> : <>La imagen es artificial y de un canal. Selecciona un parche: el rectángulo destacado se transforma en una posición de la secuencia, con las filas recorridas de izquierda a derecha.</>}</p>
    <div style={{display:'flex',flexWrap:'wrap',gap:16,alignItems:'flex-start'}}>
      <div style={{flex:'1 1 200px',minWidth:0,maxWidth:360}}>
        <svg viewBox="0 0 100 100" role="img" aria-label={en ? `Image and ${data.rows} by ${data.rows} patch grid, selected row ${selectedRow}, column ${selectedColumn}` : `Imagen y rejilla de ${data.rows} por ${data.rows} parches, seleccionado fila ${selectedRow}, columna ${selectedColumn}`}
          onPointerDown={event=>{setDrag(true);event.currentTarget.setPointerCapture(event.pointerId);move(event);}}
          onPointerMove={event=>{if(drag)move(event);}} onPointerUp={()=>setDrag(false)} onPointerCancel={()=>setDrag(false)}
          style={{width:'100%',display:'block',touchAction:'none',cursor:'crosshair'}}>
          <rect width="100" height="100" fill="var(--surface-2)"/>
          {preview.map((value,i)=><rect key={i} x={(i%16)*6.25} y={Math.floor(i/16)*6.25} width="6.25" height="6.25" fill="var(--viz-1)" fillOpacity={value}/>)}
          {Array.from({length:data.rows+1},(_,i)=><g key={i}><line x1={100*i/data.rows} y1="0" x2={100*i/data.rows} y2="100" stroke="var(--line)" strokeWidth=".18"/><line x1="0" y1={100*i/data.rows} x2="100" y2={100*i/data.rows} stroke="var(--line)" strokeWidth=".18"/></g>)}
          <rect x={100*selectedColumn/data.rows} y={100*selectedRow/data.rows} width={100/data.rows} height={100/data.rows} fill="none" stroke="var(--viz-2)" strokeWidth="1" pointerEvents="none"/>
        </svg>
      </div>
      <div style={{flex:'1 1 230px',minWidth:0}}>
        <p style={{fontSize:'var(--text-sm)',margin:'0 0 8px'}}>{en ? <>Patch <strong>({selectedRow}, {selectedColumn})</strong>: rows {selectedRow*patch} to {(selectedRow+1)*patch-1}, columns {selectedColumn*patch} to {(selectedColumn+1)*patch-1}. Patch index {index}; sequence position {sequencePosition}, zero-based.</> : <>Parche <strong>({selectedRow}, {selectedColumn})</strong>: filas {selectedRow*patch} a {(selectedRow+1)*patch-1}, columnas {selectedColumn*patch} a {(selectedColumn+1)*patch-1}. Índice de parche {index}; posición de secuencia {sequencePosition}, contando desde cero.</>}</p>
        <div style={{display:'flex',flexWrap:'wrap',gap:6}}>
          {cls&&<span style={{padding:'4px 6px',background:'var(--surface-2)',border:'1px solid var(--line)',fontSize:'var(--text-sm)'}}>0: CLS</span>}
          {near.map(i=><span key={i} style={{padding:'4px 6px',background:'var(--surface-2)',border:`2px solid ${i===index?'var(--viz-2)':'var(--line)'}`,fontSize:'var(--text-sm)'}}>{i+Number(cls)}: ({Math.floor(i/data.rows)}, {i%data.rows})</span>)}
        </div>
        <p style={{fontSize:'var(--text-sm)',color:'var(--ink-2)'}}>{en ? <>Patch vector: {vector.length} values. Beginning: [{vector.slice(0,Math.min(6,vector.length)).map(v=>num(v,3)).join(", ")}{vector.length>6?", …":""}].</> : <>Vector del parche: {vector.length} valores. Inicio: [{vector.slice(0,Math.min(6,vector.length)).map(v=>num(v,3)).join(', ')}{vector.length>6?', …':''}].</>}</p>
        <p style={{fontSize:'var(--text-sm)',color:'var(--ink-2)'}}>{en ? <>{method === "linear" ? "Flattening and linear product" : "Convolution with kernel and stride P"}: [{selected.map(v=>num(v,5)).join(", ")}]. Both paths calculate the same output with the same weights and biases.</> : <>{method==='linear'?'Aplanado y producto lineal':'Convolución con núcleo y stride P'}: [{selected.map(v=>num(v,5)).join(', ')}]. Las dos rutas calculan la misma salida con los mismos pesos y sesgos.</>}</p>
      </div>
    </div>
    <p style={{fontSize:'var(--text-xs)',color:'var(--ink-2)'}}>{en ? <>Image of size H × H: the value at (x, y), zero-based, is ((x + 0.5)/H + 2(y + 0.5)/H)/3. The preview shows 16 × 16 samples of that image. For the demonstration the patch is projected to two channels with weight w(x, y, k) = (((x + 2y + 3k) mod 7) − 3)/7 and bias k/8, with k = 0, 1. The output is not from a trained ViT.</> : <>Imagen de tamaño H × H: el valor en (x, y), con índices desde cero, es ((x + 0,5)/H + 2(y + 0,5)/H)/3. La vista previa muestra 16 × 16 muestras de esa imagen. Para la demostración, se proyecta el parche a dos canales con peso w(x, y, k) = (((x + 2y + 3k) mod 7) − 3)/7 y sesgo k/8, con k = 0, 1. La salida no procede de un ViT entrenado.</>}</p>
    <p style={{fontSize:'var(--text-xs)',color:'var(--ink-2)'}}>{en ? <>The cost counter uses D = {DIMENSION}, {HEADS} heads and batch 1. There are {data.patches} patches and {data.tokens} tokens{cls ? " including CLS" : ""}. QKᵀ and AV cost 2N²D = {data.mac.toLocaleString("en-US")} MAC total, or {data.flops.toLocaleString("en-US")} FLOP counting one MAC as two operations. QKV and output projections, MLP, softmax and normalization are excluded.</> : <>En el contador de coste se usa D = {DIMENSION}, {HEADS} cabezas y lote 1. Hay {data.patches} parches y {data.tokens} tokens{cls?' incluido CLS':''}. QKᵀ y AV cuestan en total 2N²D = {data.mac.toLocaleString('es-ES')} MAC, o {data.flops.toLocaleString('es-ES')} FLOP al contar un MAC como dos operaciones. Se excluyen proyecciones QKV y de salida, MLP, softmax y normalización.</>}</p>
    <p style={{fontSize:'var(--text-xs)',color:'var(--ink-2)'}}>{en ? <>The {HEADS} N × N matrices, one per head, materialized for one batch element occupy {data.elements.toLocaleString("en-US")} values and {data.bytes.toLocaleString("en-US")} bytes in {precision.toUpperCase()}. This is not peak model or training memory; block-processing attention implementations can avoid materializing them.</> : <>Las {HEADS} matrices N × N, una por cabeza, materializadas para un solo elemento del lote ocupan en total {data.elements.toLocaleString('es-ES')} valores y {data.bytes.toLocaleString('es-ES')} bytes en {precision.toUpperCase()}. No es el pico de memoria del modelo ni del entrenamiento; implementaciones de atención que procesan bloques pueden evitar materializarlas.</>}</p>
  </Widget>;
}
