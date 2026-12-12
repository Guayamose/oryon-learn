import {useState} from 'react';
import {Widget, Readout, num} from '@/widgets/kit';
import data from './phase-data.json';

/** Selecciona un entrenamiento real entre cuatro reinicios por celda. */
export default function PhaseMap({locale='es'}:{locale?:'es'|'en'}){const en=locale==='en';
 const [selected,setSelected]=useState(35); const row=data.rows[selected];
 const type=(w:number[])=> Math.min(Math.abs(w[0]),Math.abs(w[1]))<.2 ? 'una dirección' : w[0]*w[1]<0 ? 'antipodal' : 'mismo signo';
 const p=1-row.s, dedicated=row.ratio*p/3, antipodal=p*p*(1+row.ratio)/6;
 return <Widget layout="bottom" hint={en?"Select a cell; compare learned weights with two analytical candidates without bias terms.":"Selecciona una celda; compara los pesos aprendidos con dos candidatos analíticos sin término de sesgo."} onReset={()=>setSelected(35)} readouts={<><Readout label={en?"Learned W":"W aprendida"} value={`${num(row.w[0],2)}, ${num(row.w[1],2)}`}/><Readout label={en?"Selection loss":"Pérdida de selección"} value={num(row.loss,4)}/><Readout label={en?"Candidates: dedicated / antipodal":"Candidatos: dedicada / antipodal"} value={`${num(dedicated,4)} / ${num(antipodal,4)}`}/></>}>
  <div style={{padding:'0.5rem'}}><p>{en?"Rows: zero probability S. Columns: relative importance I₂/I₁.":"Filas: probabilidad de cero S. Columnas: importancia relativa I₂/I₁."}</p><div style={{display:'grid',gridTemplateColumns:'2.8rem repeat(6,minmax(0,1fr))',gap:'.15rem',fontSize:'.8rem'}}>
   <span>S / I₂</span>{[.1,.2,.4,.6,.8,1].map(v=><span key={v} style={{textAlign:'center'}}>{v}</span>)}
   {[0,.25,.5,.7,.8,.9,.95].map((s,i)=><div key={s} style={{display:'contents'}}><span>{s}</span>{data.rows.slice(i*6,i*6+6).map((r,j)=>{const k=i*6+j; return <button key={k} type="button" onClick={()=>setSelected(k)} aria-label={en ? `S ${s}, importance ${r.ratio}, ${type(r.w) === "una dirección" ? "one direction" : type(r.w) === "mismo signo" ? "same sign" : "antipodal"}` : `S ${s}, importancia ${r.ratio}, ${type(r.w)}`} aria-pressed={selected===k} style={{padding:'.5rem 0',borderWidth:selected===k?'2px 2px 4px':'1px 1px 4px',borderStyle:'solid',borderColor:`${selected===k?'var(--ink)':'var(--line)'} ${selected===k?'var(--ink)':'var(--line)'} ${type(r.w)==='antipodal'?'var(--viz-3)':type(r.w)==='una dirección'?'var(--viz-2)':'var(--line-strong)'}`,background:'var(--surface-2)',color:'var(--ink)',cursor:'pointer'}}>{type(r.w)==='antipodal'?'±':type(r.w)==='una dirección'?'1':'++'}</button>})}</div>)}
  </div><p>{en?"± antipodal; 1 one small column; ++ same sign. Classification uses |Wᵢ| &lt; 0.2 and does not certify the optimum.":"± antipodal; 1 una columna pequeña; ++ mismo signo. La clasificación usa |Wᵢ| &lt; 0.2 y no certifica el óptimo."}</p></div>
 </Widget>;
}
