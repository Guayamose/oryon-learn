import { useMemo, useState } from 'react';
import { Button, Readout, Segmented, Widget, num } from '@/widgets/kit';

// Sistema B Y + Γ Z = u: coeficientes disponibles si se marca la casilla.
const COEFFICIENTS=[
  [1,.2,-.15,1,2,1],
  [.1,1,.2,1,2,.5],
  [-.2,.15,1,.5,1,1.5],
];
const LABELS=['Y₁','Y₂','Y₃','Z₁','Z₂','Z₃'];
const EXAMPLE=[
  [true,true,true,false,false,true],
  [true,true,true,true,true,true],
  [true,true,true,true,true,true],
];
type Result={excluded:number[];matrix:number[][];rank:number;order:boolean;status:string};

/** Rango de una matriz de dos filas; escala relativa para el contraste numérico. */
export function rankTwoRows(matrix:number[][]):number {
  const n=matrix[0].length,scale=Math.max(0,...matrix.flat().map(Math.abs));
  if(n===0||scale<1e-12)return 0;
  for(let i=0;i<n;i++) for(let j=i+1;j<n;j++)
    if(Math.abs(matrix[0][i]*matrix[1][j]-matrix[0][j]*matrix[1][i])>1e-10*scale*scale)return 2;
  return 1;
}

export function identify(pattern:boolean[][],equation:number):Result {
  const excluded=LABELS.map((_,i)=>i).filter(i=>!pattern[equation][i]);
  const other=[0,1,2].filter(i=>i!==equation);
  const matrix=other.map(row=>excluded.map(col=>pattern[row][col]?COEFFICIENTS[row][col]:0));
  const rank=rankTwoRows(matrix),order=excluded.length>=2;
  const status=rank<2?'No identificada':excluded.length===2?'Exactamente identificada':'Sobreidentificada';
  return {excluded,matrix,rank,order,status};
}

export default function IdentificationMatrix() {
  const [pattern,setPattern]=useState<boolean[][]>(()=>EXAMPLE.map(row=>[...row]));
  const [selected,setSelected]=useState('0');
  const equation=Number(selected),results=useMemo(()=>[0,1,2].map(i=>identify(pattern,i)),[pattern]);
  const current=results[equation],other=[0,1,2].filter(i=>i!==equation);
  const change=(row:number,col:number)=>{
    if(row===col)return;
    setPattern(old=>old.map((values,i)=>i===row?values.map((value,j)=>j===col?!value:value):values));
  };
  const reset=()=>{setPattern(EXAMPLE.map(row=>[...row]));setSelected('0');};
  return <Widget layout="bottom" hint="Elige una ecuación y marca inclusiones: las columnas excluidas determinan la submatriz resaltada."
    onReset={reset}
    controls={<>
      <Segmented label="Ecuación examinada" value={selected} onChange={setSelected} options={['0','1','2'].map((value,i)=>({value,label:`Ecuación ${i+1}`}))} />
      <Button onClick={reset}>Cargar contraejemplo</Button>
    </>}
    readouts={<>
      <Readout label="Variables excluidas" value={String(current.excluded.length)} />
      <Readout label="Rango requerido" value="2" />
      <Readout label="Rango calculado" value={String(current.rank)} emphasis />
      <Readout label="Resultado" value={current.status} emphasis />
    </>}>
    <p style={{color:'var(--ink-2)',fontSize:'var(--text-sm)'}}>Sistema B·Y+Γ·Z=u, con tres variables endógenas Y y tres exógenas Z. Marca cada coeficiente para incluirlo o anularlo; las diagonales de B valen 1 y no se pueden cambiar. La ecuación seleccionada determina las columnas excluidas.</p>
    <div style={{display:'grid',gap:'.7rem'}} aria-label="Coeficientes estructurales editables">
      {pattern.map((row,i)=><div key={i} style={{padding:'.6rem',border:'1px solid var(--line)',borderRadius:'.5rem',background:i===equation?'var(--surface-2)':'var(--surface)'}}>
        <p style={{margin:'0 0 .4rem',fontWeight:600,color:'var(--ink)',fontSize:'var(--text-sm)'}}>Ecuación {i+1}{i===equation?' · seleccionada':''}</p>
        <div style={{display:'grid',gridTemplateColumns:'repeat(3, minmax(0, 1fr))',gap:'.35rem'}}>
          {row.map((included,j)=>{
            const fixed=i===j,highlight=i!==equation&&current.excluded.includes(j);
            return <button key={j} type="button" role="checkbox" aria-checked={included} disabled={fixed}
              aria-label={`Ecuación ${i+1}, ${LABELS[j]}${fixed?', coeficiente fijo':''}`}
              onClick={()=>change(i,j)} style={{minWidth:0,padding:'.38rem .15rem',border:`${highlight?2:1}px solid ${highlight?'var(--viz-2)':'var(--line)'}`,
                borderRadius:'.35rem',background:included?'var(--surface-3)':'var(--surface)',color:'var(--ink)',fontSize:'var(--text-xs)',cursor:fixed?'default':'pointer'}}>
              {LABELS[j]} {included?num(COEFFICIENTS[i][j],2):'0'}{fixed?' · fijo':''}
            </button>;
          })}
        </div>
      </div>)}
    </div>
    <p style={{color:'var(--ink-2)',fontSize:'var(--text-sm)'}}>En la ecuación {equation+1} se excluyen {current.excluded.length?current.excluded.map(i=>LABELS[i]).join(', '):'ninguna variable'}. El borde resaltado muestra esos coeficientes en las otras ecuaciones. La submatriz es:</p>
    {current.excluded.length===0?<p style={{color:'var(--ink-2)',fontSize:'var(--text-sm)'}}>Dos filas y ninguna columna: rango 0.</p>:
      <div style={{overflowX:'auto',maxWidth:'100%'}}>
        <table style={{borderCollapse:'collapse',fontSize:'var(--text-sm)',color:'var(--ink)',minWidth:'12rem'}}>
          <thead><tr><th scope="col" style={{padding:'.3rem .6rem'}}>Ecuación</th>{current.excluded.map(col=><th key={col} scope="col" style={{padding:'.3rem .6rem'}}>{LABELS[col]}</th>)}</tr></thead>
          <tbody>{current.matrix.map((row,i)=><tr key={other[i]}><th scope="row" style={{padding:'.3rem .6rem',textAlign:'left'}}>{other[i]+1}</th>{row.map((value,j)=><td key={j} style={{padding:'.3rem .6rem',textAlign:'right'}}>{num(value,2)}</td>)}</tr>)}</tbody>
        </table>
      </div>}
    <p style={{color:'var(--ink)',fontSize:'var(--text-sm)'}}>Orden: {current.order?'se cumple':'no se cumple'} ({current.excluded.length} excluidas; se necesitan al menos 2). Rango: {current.rank} de 2. {current.status}.</p>
    <div style={{display:'flex',flexWrap:'wrap',gap:'.45rem',color:'var(--ink-2)',fontSize:'var(--text-sm)'}}>
      {results.map((result,i)=><span key={i} style={{padding:'.25rem .5rem',border:'1px solid var(--line)',borderRadius:'.35rem'}}>Ecuación {i+1}: {result.status}</span>)}
    </div>
    <p style={{color:'var(--ink-2)',fontSize:'var(--text-sm)'}}>El caso inicial excluye Z₁ y Z₂ de la primera ecuación: las filas (1,2) y (0,5;1) son proporcionales. Hay dos exclusiones, pero el rango es 1. Desmarca Z₂ en la ecuación 3 para elevarlo a 2.</p>
    <p style={{color:'var(--ink-2)',fontSize:'var(--text-sm)'}}>La clasificación usa restricciones de exclusión, una normalización por ecuación y variación suficiente de Z, con exogeneidad y ausencia de restricciones adicionales entre ecuaciones. B es invertible en este ejemplo porque sus diagonales son 1 y la suma de valores absolutos fuera de cada diagonal es menor que 1. Un rango numérico completo no garantiza precisión en muestras finitas ni instrumentos fuertes.</p>
  </Widget>;
}
