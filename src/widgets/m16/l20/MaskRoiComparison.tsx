import { useMemo, useState } from 'react';
import { Legend, Readout, Segmented, Slider, Widget, num, r2 } from '@/widgets/kit';
import { align, grid, pool, roi, type Bin, type Box } from './MaskRoiModel';

type Stride = '8'|'16'|'32';
const p=(v:number)=>r2(40*(v+.5));
const fmtBox=(b:Box)=>`(${b.map(x=>num(x,2)).join(', ')})`;

function MapScene({kind,box,bin}:{kind:'align'|'pool';box:Box;bin:Bin}) {
  const x1=box[0]-.5,y1=box[1]-.5,x2=box[2]-.5,y2=box[3]-.5;
  const bx=x1+(x2-x1)*bin.column/2,by=y1+(y2-y1)*bin.row/2;
  const labelPosition=(x:number,y:number)=>{
    const options=[[2,2],[21,2],[2,25],[21,25]];
    if(kind!=='align') return {offset:options[0],visible:true};
    const clearance=([dx,dy]:number[])=>Math.min(...bin.samples.map(sample=>{
      const sx=p(sample.x),sy=p(sample.y),left=x*40+dx,top=y*40+dy;
      const ex=Math.max(left-sx,0,sx-(left+17)),ey=Math.max(top-sy,0,sy-(top+13));
      return ex*ex+ey*ey;
    }));
    const offset=options.reduce((best,option)=>clearance(option)>clearance(best)?option:best,options[0]);
    // El punto tiene radio 4 y borde 1,4: reservar también medio borde.
    return {offset,visible:clearance(offset)>=4.7**2};
  };
  const hidden=kind==='align' ? grid.reduce((sum,row,y)=>sum+row.filter((_,x)=>!labelPosition(x,y).visible).length,0) : 0;
  return <><svg viewBox="-10 -10 260 260" role="img" aria-label={`${kind==='align'?'Muestras bilineales':'Celdas con máximo'} del bin ${bin.row+1}, ${bin.column+1}`} style={{display:'block',width:'100%',height:'auto',maxWidth:320,margin:'8px auto'}}>
    {grid.flatMap((row,y)=>row.map((_,x)=><rect key={`${x}-${y}`} x={x*40} y={y*40} width="40" height="40" fill="var(--surface-2)" stroke="var(--line)" strokeWidth=".8"/>))}
    {kind==='pool' && bin.cells.map(([x,y])=><rect key={`${x}-${y}`} x={x*40+1} y={y*40+1} width="38" height="38" fill="var(--viz-1)" fillOpacity=".18" stroke="var(--viz-1)" strokeWidth="1"/>)}
    {kind==='align' && <><rect x={p(x1)} y={p(y1)} width={r2((x2-x1)*40)} height={r2((y2-y1)*40)} fill="none" stroke="var(--ink)" strokeWidth="1.6" strokeDasharray="4 3"/><rect x={p(bx)} y={p(by)} width={r2((x2-x1)*20)} height={r2((y2-y1)*20)} fill="none" stroke="var(--viz-3)" strokeWidth="2"/></>}
    {grid.flatMap((row,y)=>row.map((value,x)=>{const label=labelPosition(x,y),[dx,dy]=label.offset;return label.visible?<g key={`label-${x}-${y}`}><rect x={x*40+dx} y={y*40+dy} width="17" height="13" fill="var(--surface-2)"/><text x={x*40+dx+3} y={y*40+dy+10} fontSize="10" fill="var(--ink-2)">{value}</text></g>:null;}))}
    {kind==='align' && bin.samples.map((sample,i)=><circle key={i} cx={p(sample.x)} cy={p(sample.y)} r="4" fill="var(--viz-2)" stroke="var(--surface)" strokeWidth="1.4"/>)}
  </svg>{hidden>0 && <details style={{fontSize:'var(--text-xs)',color:'var(--ink-2)'}}><summary>Valores del mapa: {hidden} cifras ocultas para no tapar muestras</summary><div style={{overflowX:'auto'}}><table style={{borderCollapse:'collapse',textAlign:'right'}}><caption>Fila y, columna x</caption><thead><tr><th scope="col">y / x</th>{grid[0].map((_,x)=><th scope="col" key={x} style={{padding:'2px 5px'}}>{x}</th>)}</tr></thead><tbody>{grid.map((row,y)=><tr key={y}><th scope="row" style={{padding:'2px 5px'}}>{y}</th>{row.map((value,x)=><td key={x} style={{padding:'2px 5px'}}>{value}</td>)}</tr>)}</tbody></table></div></details>}</>;
}

export default function MaskRoiComparison() {
  const [x,setX]=useState(1.15),[y,setY]=useState(1.2),[stride,setStride]=useState<Stride>('16'),[binIndex,setBinIndex]=useState(0);
  const box=roi(x,y), aligned=useMemo(()=>align(box),[x,y]), pooled=useMemo(()=>pool(box),[x,y]);
  const alignBin=aligned[binIndex], poolBin=pooled[binIndex], step=Number(stride);
  const imageBox:Box=[box[0]*step,box[1]*step,box[2]*step,box[3]*step];
  const dx=(Math.floor(x+.5)-x)*step,dy=(Math.floor(y+.5)-y)*step;
  const reset=()=>{setX(1.15);setY(1.2);setStride('16');setBinIndex(0);};
  return <Widget layout="bottom" hint="Desplaza la RoI y elige un bin para comparar las operaciones." onReset={reset}
    controls={<>
      <Slider label="RoI x inicial en el mapa" min={.6} max={2.6} step={.05} value={x} onChange={v=>setX(r2(v))}/>
      <Slider label="RoI y inicial en el mapa" min={.6} max={2.6} step={.05} value={y} onChange={v=>setY(r2(v))}/>
      <Segmented<Stride> label="Stride, píxeles por unidad del mapa" value={stride} onChange={setStride} options={[{value:'8',label:'8 px'},{value:'16',label:'16 px'},{value:'32',label:'32 px'}]}/>
      <Slider label="Bin seleccionado, orden por filas" min={0} max={3} step={1} value={binIndex} onChange={setBinIndex}/>
    </>}
    readouts={<>
      <Readout label="Bin, fila y columna desde cero" value={`${alignBin.row}, ${alignBin.column}`}/>
      <Readout label="RoIAlign, promedio bilineal" value={num(alignBin.value,3)} emphasis/>
      <Readout label="RoIPool, máximo" value={num(poolBin.value,3)}/>
      <Readout label="Redondeo x de esquina inicial" value={`${num(dx,2)} px`}/>
      <Readout label="Redondeo y de esquina inicial" value={`${num(dy,2)} px`}/>
    </>}>
    <p style={{fontSize:'var(--text-sm)',color:'var(--ink-2)'}}><strong>Ahora observa el muestreo de la región.</strong> Un mapa sintético de 6 × 6 valores alimenta dos operadores con salida 2 × 2. Se resalta el mismo bin en ambos. RoIAlign promedia cuatro muestras bilineales; RoIPool toma el máximo de las celdas resaltadas.</p>
    <div style={{display:'flex',flexWrap:'wrap',gap:20}}>
      <div style={{flex:'1 1 250px',minWidth:0}}><strong style={{fontSize:'var(--text-sm)'}}>RoIAlign, aligned=True</strong><MapScene kind="align" box={box} bin={alignBin}/><Legend items={[{label:'RoI desplazada −0,5',color:'var(--ink)'},{label:'Bin',color:'var(--viz-3)'},{label:'Muestras bilineales',color:'var(--viz-2)'}]}/><p style={{fontSize:'var(--text-xs)',color:'var(--ink-2)'}}>Cuatro muestras (x, y): {alignBin.samples.map(s=>`(${num(s.x,2)}, ${num(s.y,2)})`).join('; ')}. Sus valores se interpolan y se promedian.</p></div>
      <div style={{flex:'1 1 250px',minWidth:0}}><strong style={{fontSize:'var(--text-sm)'}}>RoIPool</strong><MapScene kind="pool" box={box} bin={poolBin}/><Legend items={[{label:'Celdas del bin',color:'var(--viz-1)'}]}/><p style={{fontSize:'var(--text-xs)',color:'var(--ink-2)'}}>Celdas (x, y): {poolBin.cells.length?poolBin.cells.map(([cx,cy])=>`(${cx}, ${cy})`).join('; '):'ninguna'}. El valor es su máximo.</p></div>
    </div>
    <p style={{fontSize:'var(--text-sm)',color:'var(--ink-2)'}}>Salidas en orden por filas: RoIAlign [{aligned.map(b=>num(b.value,3)).join(', ')}]; RoIPool [{pooled.map(b=>num(b.value,3)).join(', ')}]. RoI original en imagen: {fmtBox(imageBox)} píxeles, formato xyxy.</p>
    <p style={{fontSize:'var(--text-xs)',color:'var(--ink-2)'}}>El valor en la columna x y fila y del mapa es (x + 1) + 2(y + 1) + ((x + 2y) mod 3), con x e y de 0 a 5. La RoI en coordenadas del mapa es {fmtBox(box)}; al trasladarla en la imagen se multiplican sus coordenadas por el stride. Este ejemplo no mide una red ni una imagen real.</p>
    <p style={{fontSize:'var(--text-xs)',color:'var(--ink-2)'}}>En RoIAlign se resta 0,5 a las cuatro coordenadas del mapa, como en aligned=True de torchvision, y se usan dos muestras por eje en cada bin. RoIPool redondea ambos extremos al entero más cercano, los trata como inclusivos y usa floor/ceil para cada bin; los bins pueden compartir celdas. Los desplazamientos mostrados son (extremo redondeado − extremo original) × stride, solo para la esquina inicial de RoIPool; no son una medida del error de todo el operador.</p>
    <p style={{fontSize:'var(--text-xs)',color:'var(--ink-2)'}}>Las salidas también difieren porque aquí RoIPool usa máximo y RoIAlign promedia. No atribuyas toda la diferencia numérica al redondeo. El ajuste de medio píxel define una convención de coordenadas y no implica por sí solo un fallo de todas las implementaciones.</p>
  </Widget>;
}
