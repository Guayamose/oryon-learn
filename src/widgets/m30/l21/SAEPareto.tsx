import {useState} from 'react';
import {Widget,Select,Readout,num,r2} from '@/widgets/kit';
import data from './sae-results.json';

/** Resultados reservados de seis SAEs entrenados sobre GPT-2. */
export default function SAEPareto(){
 const [index,setIndex]=useState('0');const row=data.rows[Number(index)];
 const color=(kind:string)=>kind==='l1'?'var(--viz-1)':kind==='topk'?'var(--viz-2)':'var(--viz-3)';
 return <Widget layout="bottom" hint="Elige una ejecución y compara recuperación de pérdida, dispersión y latentes muertos." onReset={()=>setIndex('0')} controls={<Select label="SAE entrenado" value={index} onChange={setIndex} options={data.rows.map((r,i)=>({value:String(i),label:`${r.kind} ${r.param}`}))}/>} readouts={<><Readout label="L0 medio" value={num(row.l0,1)}/><Readout label="CE recuperada" value={num(row.recovered,3)}/><Readout label="Latentes muertos en test" value={`${row.dead} / 1024`}/><Readout label="FVU" value={num(row.fvu,3)}/></>}>
 <div style={{padding:'1rem'}}><svg viewBox="0 0 500 250" role="img" aria-label="L0 frente a entropía cruzada recuperada" style={{width:'100%'}}><line x1="55" y1="200" x2="475" y2="200" stroke="var(--ink)"/><line x1="55" y1="20" x2="55" y2="200" stroke="var(--ink)"/><text x="50" y="220" fill="var(--ink)" fontSize="18">0</text><text x="440" y="220" fill="var(--ink)" fontSize="18">600</text><text x="180" y="246" fill="var(--ink)" fontSize="18">L0 medio</text><text x="5" y="25" fill="var(--ink)" fontSize="18">1</text><text x="5" y="201" fill="var(--ink)" fontSize="18">0</text>{data.rows.map((r,i)=><circle key={i} cx={r2(55+420*r.l0/600)} cy={r2(200-180*r.recovered)} r={Number(index)===i?10:7} fill={color(r.kind)} stroke="var(--surface)" strokeWidth="2"/>)}</svg><p>CE recuperada en vertical. <span style={{borderBottom:'3px solid var(--viz-1)'}}>L1</span> · <span style={{borderBottom:'3px solid var(--viz-2)'}}>TopK</span> · <span style={{borderBottom:'3px solid var(--viz-3)'}}>JumpReLU</span></p><p>Primeras cuatro coordenadas de una activación reservada, divididas por la escala de entrenamiento:</p><p>Original: {row.example_input.map(x=>num(x,2)).join(' · ')}</p><p>Reconstrucción: {row.example_rec.map(x=>num(x,2)).join(' · ')}</p></div>
 </Widget>;
}
