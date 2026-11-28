import type { Locale } from '@/lib/i18n';
import { english } from './translations';
import { useState } from 'react';
import { Widget, Slider, Readout, useNarrow, r2 } from '@/widgets/kit';

/** Construye un árbol regular y muestra qué ancestros ve cada nodo aplanado. */
export default function TreeMask({ locale = 'es' }: { locale?: Locale } = {}) {
const en = locale === 'en'; const tr = (text: string) => en ? (english[text] ?? text) : text;

  const [branch,setBranch]=useState(2), [depth,setDepth]=useState(2), [chosen,setChosen]=useState(3);
  const parent=[-1], levels=[0];
  for (let d=1;d<=depth;d++) {
    const previous=levels.map((v,i)=>v===d-1?i:-1).filter(i=>i>=0);
    for (const p of previous) for (let j=0;j<branch;j++) {parent.push(p);levels.push(d);}
  }
  const visible=(row:number,col:number) => {let x=row; while(x>=0){if(x===col)return true;x=parent[x];} return false;};
  const selected=Math.min(chosen,parent.length-1), path:number[]=[]; let current=selected;
  while(current>=0){path.unshift(current);current=parent[current];}
  const narrow=useNarrow(), width=narrow?400:640, height=55*depth+55;
  const coords=parent.map((_,i)=>{const siblings=levels.map((v,j)=>v===levels[i]?j:-1).filter(j=>j>=0);return [r2((siblings.indexOf(i)+0.5)*width/siblings.length),r2(25+55*levels[i])];});
  return <Widget locale={locale} hint={tr("Cambia el árbol y selecciona un nodo como extremo del camino aceptado hipotético. La máscara nunca deja ver hermanos.")} onReset={()=>{setBranch(2);setDepth(2);setChosen(3);}}
    controls={<><Slider label={tr("Hijos por nodo")} min={1} max={2} step={1} value={branch} onChange={v=>{setBranch(v);setChosen(0);}}/><Slider label={tr("Profundidad")} min={1} max={3} step={1} value={depth} onChange={v=>{setDepth(v);setChosen(0);}}/><Slider label={tr("Extremo de camino hipotético")} min={0} max={parent.length-1} step={1} value={selected} onChange={setChosen}/></>}
    readouts={<><Readout label={tr("Nodos")} value={String(parent.length)} /><Readout label={tr("Profundidad máxima")} value={String(depth)} /><Readout label={tr("Camino")} value={path.join(' → ')} /></>}>
    <div style={{padding:'1rem',overflowX:'auto'}}><svg viewBox={`0 0 ${width} ${height}`} role="img" aria-label={tr("Árbol de nodos con camino hipotético resaltado")} style={{width:'100%',display:'block'}}>
      {parent.map((p,i)=>p<0?null:<line key={`e${i}`} x1={coords[p][0]} y1={coords[p][1]} x2={coords[i][0]} y2={coords[i][1]} stroke={path.includes(i)?'var(--viz-1)':'var(--line-strong)'} strokeWidth={path.includes(i)?2.5:1.2}/>)}
      {coords.map(([x,y],i)=><g key={`n${i}`}><circle cx={x} cy={y} r={14} fill={path.includes(i)?'var(--accent-soft)':'var(--surface)'} stroke={path.includes(i)?'var(--viz-1)':'var(--line-strong)'} strokeWidth={1.5}/><text x={x} y={y+4} textAnchor="middle" fill="var(--ink)" fontSize={12}>{i}</text></g>)}
      </svg><p>{""}{tr("Índice, padre y posición relativa (profundidad):")}{""}</p>
      <div style={{display:'flex',flexWrap:'wrap',gap:'.35rem'}}>{parent.map((p,i)=><span key={i} style={{padding:'.25rem',border:'1px solid var(--line)',background:path.includes(i)?'var(--accent-soft)':'var(--surface)'}}>{i}: {p===-1?tr("raíz"):`${en ? "parent " : "padre "}${p}`}, pos {levels[i]}</span>)}</div>
      <p>{""}{tr("Máscara: fila consulta, columna clave. ■ visible; · bloqueada.")}{""}</p>
      <table style={{borderCollapse:'collapse',fontFamily:'var(--font-mono)',fontSize:'.75rem'}}><thead><tr><th></th>{parent.map((_,i)=><th key={i} style={{padding:'.2rem'}}>{i}</th>)}</tr></thead><tbody>{parent.map((_,i)=><tr key={i}><th style={{padding:'.2rem'}}>{i}</th>{parent.map((_,j)=><td key={j} style={{textAlign:'center',padding:'.2rem',color:'var(--ink)'}}>{visible(i,j)?'■':'·'}</td>)}</tr>)}</tbody></table>
    </div>
  </Widget>;
}
