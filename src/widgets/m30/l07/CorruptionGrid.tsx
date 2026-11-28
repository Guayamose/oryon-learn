import {useState} from 'react';
import {Widget,Readout,num} from '@/widgets/kit';
import raw from './corruption-results.json';
type Row={severity:number;errors:number[];predictions:{label:number;confidence:number}[];png:string};
const data=raw as {clean:number[];n_test:number;sample_label:number;corruptions:Record<string,Row[]>};
const names=Object.keys(data.corruptions);
const labels=['Ruido gaussiano','Ruido de Poisson','Ruido impulsivo','Desenfoque','Vidrio','Movimiento','Zoom','Nieve','Escarcha','Niebla','Brillo','Contraste','Elástica','Pixelado','JPEG'];
/** Rejilla de corrupciones y mCE del MLP respecto a la logística, ambos ajustados en dígitos. */
export default function CorruptionGrid({locale='es'}:{locale?:'es'|'en'}){
 const en=locale==='en';
 const shownLabels=en?['Gaussian noise','Poisson noise','Impulse noise','Blur','Glass','Motion','Zoom','Snow','Frost','Fog','Brightness','Contrast','Elastic','Pixelation','JPEG']:labels;
 const [enabled,setEnabled]=useState<boolean[]>(names.map(()=>true));const [selected,setSelected]=useState<[number,number]>([0,0]);
 const chosen=names.filter((_,i)=>enabled[i]);
 const ratios=chosen.map(n=>{const rows=data.corruptions[n];return rows.reduce((s,r)=>s+r.errors[1],0)/rows.reduce((s,r)=>s+r.errors[0],0);});
 const mean=ratios.length?ratios.reduce((a,b)=>a+b,0)/ratios.length:NaN;
 const row=data.corruptions[names[selected[0]]][selected[1]];
 const toggle=(i:number)=>setEnabled(e=>e.map((v,j)=>i===j?!v:v));
 return <Widget layout="bottom" hint={en?"Select a cell to see predictions; deselect corruptions to recalculate the average. Both models use the same 450 held-out examples.":"Pulsa una celda para ver las predicciones; desmarca corrupciones para recalcular el promedio. Los dos modelos usan los mismos 450 ejemplos reservados."} onReset={()=>{setEnabled(names.map(()=>true));setSelected([0,0]);}} readouts={<><Readout label={en?"MLP / logistic mCE":"mCE del MLP / logística"} value={Number.isFinite(mean)?num(mean,3):(en?'no corruptions':'sin corrupciones')}/><Readout label={en?"Cell":"Celda"} value={`${shownLabels[selected[0]]}, ${en?'severity':'severidad'} ${selected[1]+1}`}/><Readout label={en?"True digit":"Dígito verdadero"} value={String(data.sample_label)}/><Readout label={en?"Logistic: prediction and confidence":"Logística: predicción y confianza"} value={`${row.predictions[0].label} · ${num(row.predictions[0].confidence,3)}`}/><Readout label={en?"MLP: prediction and confidence":"MLP: predicción y confianza"} value={`${row.predictions[1].label} · ${num(row.predictions[1].confidence,3)}`}/></>}>
 <div style={{display:'grid',gap:'0.8rem'}}>{names.map((name,i)=><div key={name} style={{minWidth:0}}>
  <label style={{display:'flex',gap:'.4rem',alignItems:'center',fontSize:'var(--text-sm)',color:'var(--ink-2)'}}><input type="checkbox" checked={enabled[i]} onChange={()=>toggle(i)}/>{shownLabels[i]}</label>
  <div style={{display:'grid',gridTemplateColumns:'repeat(5,minmax(0,1fr))',gap:'.35rem',maxWidth:440}}>{data.corruptions[name].map((r,j)=><button key={j} type="button" aria-label={`${shownLabels[i]}, ${en?'severity':'severidad'} ${j+1}`} aria-pressed={selected[0]===i&&selected[1]===j} onMouseEnter={()=>setSelected([i,j])} onFocus={()=>setSelected([i,j])} onClick={()=>setSelected([i,j])} style={{minWidth:0,padding:3,border:'1px solid var(--line)',borderRadius:'var(--r-xs)',background:selected[0]===i&&selected[1]===j?'var(--accent-soft)':'var(--surface)'}}><img src={`data:image/png;base64,${r.png}`} alt="" style={{display:'block',width:'100%',maxWidth:64,margin:'0 auto',imageRendering:'pixelated'}}/><span style={{fontSize:'var(--text-xs)',color:'var(--ink-2)'}}>{j+1}</span></button>)}</div>
 </div>)}</div>
 <div style={{position:'sticky',bottom:'1rem',zIndex:1,pointerEvents:'none',background:'var(--surface)',border:'1px solid var(--line)',borderRadius:'var(--r-xs)',padding:'.5rem',marginTop:'.8rem',fontSize:'var(--text-sm)'}}>
  <strong>{shownLabels[selected[0]]}, {en?'severity':'severidad'} {selected[1]+1}</strong> · {en?'digit':'dígito'} {data.sample_label} · mCE {Number.isFinite(mean)?num(mean,3):(en?'no selection':'sin selección')}<br/>
  {en?'Logistic':'Logística'}: {row.predictions[0].label} ({num(row.predictions[0].confidence,3)}) · MLP: {row.predictions[1].label} ({num(row.predictions[1].confidence,3)})
 </div>
 <p>{en?"Each cell shows the same test digit; mCE uses all held-out images. The MLP reached the 250-iteration limit, so this result corresponds to that particular budget.":"Cada celda muestra el mismo dígito de prueba; el mCE usa todas las imágenes reservadas. El MLP alcanzó el límite de 250 iteraciones, por lo que este resultado corresponde a ese presupuesto concreto."}</p>
 </Widget>;
}
