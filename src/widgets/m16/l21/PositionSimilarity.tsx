import { useMemo, useState } from 'react';
import { Legend, Readout, Slider, Widget, num, r2 } from '@/widgets/kit';
import data from './vit-analysis.json';

type Exported = { grid:number[]; positions:number[][][]; source:string; revision:string; short:boolean };
const run = data as Exported;
const original = run.positions[0].slice(1);
const [oldH,oldW] = run.grid;
const dimensions = original[0].length;
const clamp = (v:number,a:number,b:number) => Math.max(a,Math.min(b,v));

// Bicúbica de PyTorch con a=-0,75, align_corners=false y borde replicado.
function kernel(t:number) {
  const x=Math.abs(t),a=-.75;
  if (x<=1) return (a+2)*x*x*x-(a+3)*x*x+1;
  if (x<2) return a*x*x*x-5*a*x*x+8*a*x-4*a;
  return 0;
}
function interpolate(side:number) {
  const result:number[][]=[];
  for (let row=0;row<side;row++) for (let col=0;col<side;col++) {
    const yy=(row+.5)*oldH/side-.5,xx=(col+.5)*oldW/side-.5;
    const y0=Math.floor(yy),x0=Math.floor(xx),v=new Array<number>(dimensions).fill(0);
    for (let dy=-1;dy<=2;dy++) for (let dx=-1;dx<=2;dx++) {
      const source=original[clamp(y0+dy,0,oldH-1)*oldW+clamp(x0+dx,0,oldW-1)];
      const weight=kernel(yy-(y0+dy))*kernel(xx-(x0+dx));
      for (let d=0;d<dimensions;d++) v[d]+=weight*source[d];
    }
    result.push(v);
  }
  return result;
}
function cosine(a:number[],b:number[]):number|null {
  let dot=0,aa=0,bb=0;
  for(let i=0;i<a.length;i++){dot+=a[i]*b[i];aa+=a[i]*a[i];bb+=b[i]*b[i];}
  return aa&&bb?clamp(dot/Math.sqrt(aa*bb),-1,1):null;
}

export default function PositionSimilarity() {
  const [side,setSide]=useState(oldH),[row,setRow]=useState(Math.floor(oldH/2)),[col,setCol]=useState(Math.floor(oldW/2));
  const positions=useMemo(()=>interpolate(side),[side]);
  const values=useMemo(()=>positions.map(v=>cosine(positions[row*side+col],v)),[positions,row,col,side]);
  const valid=values.filter((value):value is number=>value!==null);
  const changeSide=(n:number)=>{setSide(n);setRow(r=>Math.min(r,n-1));setCol(c=>Math.min(c,n-1));};
  const reset=()=>{setSide(oldH);setRow(Math.floor(oldH/2));setCol(Math.floor(oldW/2));};
  const size=400/side;
  return <Widget layout="bottom" ariaLabel="Similitud de posiciones aprendidas" onReset={reset}
    hint="Selecciona un parche y cambia la resolución de la rejilla. Se interpolan vectores y después se calculan sus cosenos."
    controls={<><Slider label="Lado de la rejilla interpolada" min={7} max={21} step={1} value={side} onChange={changeSide}/>
      <Slider label="Fila del parche de referencia" min={0} max={side-1} step={1} value={row} onChange={setRow}/>
      <Slider label="Columna del parche de referencia" min={0} max={side-1} step={1} value={col} onChange={setCol}/></>}
    readouts={<><Readout label="Rejilla" value={`${side} × ${side}`}/><Readout label="Referencia (fila, columna)" value={`${row}, ${col}`}/>
      <Readout label="Coseno mínimo" value={valid.length?num(Math.min(...valid),3):'No definido'}/><Readout label="Coseno máximo" value={valid.length?num(Math.max(...valid),3):'No definido'}/></>}>
    <p style={{fontSize:'var(--text-sm)',color:'var(--ink-2)'}}>Cada celda representa el coseno con la posición seleccionada. El brillo indica similitud: fondo para cero y color para uno; los valores negativos usan un segundo color. El contorno señala la referencia.</p>
    <svg viewBox="0 0 400 400" role="img" aria-label="Mapa de similitud coseno entre vectores posicionales" style={{display:'block',width:'100%',maxWidth:450,height:'auto',margin:'auto'}}>
      {values.map((value,i)=><rect key={i} x={(i%side)*size} y={Math.floor(i/side)*size} width={size} height={size}
        fill={value===null?'var(--surface-2)':value<0?'var(--viz-2)':'var(--viz-1)'} fillOpacity={value===null?1:r2(Math.abs(value))} stroke="var(--surface)" strokeWidth=".3"
        onClick={()=>{setRow(Math.floor(i/side));setCol(i%side);}} style={{cursor:'pointer'}}/>)}
      <rect x={col*size+1} y={row*size+1} width={size-2} height={size-2} fill="none" stroke="var(--ink)" strokeWidth="2" pointerEvents="none"/>
    </svg>
    <Legend items={[{label:'Coseno positivo',color:'var(--viz-1)'},{label:'Coseno negativo',color:'var(--viz-2)'},{label:'Norma cero: no definido',color:'var(--surface-2)'}]}/>
    <p style={{fontSize:'var(--text-xs)',color:'var(--ink-2)'}}>Pesos: {run.source}, revisión {run.revision}{run.short?', exportación corta':''}. Se excluye CLS. Interpolación bicúbica sin antialias y con align_corners=false, igual que el laboratorio propio; otras bibliotecas pueden usar otra convención. Si un vector tiene norma cero, su coseno no está definido. Selecciona también mediante los deslizadores.</p>
  </Widget>;
}
