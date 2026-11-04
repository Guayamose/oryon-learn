import {useState} from 'react';
import {Segmented, num} from '@/widgets/kit';
import data from './ablation-widget-v2.json';

const seeds=Array.from(new Set(data.outcomes.map(x=>x.seed)));
export default function QuickAblation(){
 const [seed,setSeed]=useState(String(seeds[0]));
 const rows=data.outcomes.filter(x=>String(x.seed)===seed),raw=rows.find(x=>x.condition==='sin_filtro')!,filtered=rows.find(x=>x.condition==='filtrado')!;
 const lo=Math.min(...data.outcomes.map(x=>x.test.bits_per_byte))-.002,hi=Math.max(...data.outcomes.map(x=>x.test.bits_per_byte))+.002;
 const position=(value:number)=>100*(value-lo)/(hi-lo);
 return <div style={{border:'1px solid var(--line)',borderRadius:'.5rem',padding:'.8rem',marginTop:'1rem'}}>
  <h4 style={{margin:'0 0 .4rem'}}>Ablación local breve: sin filtro frente a corte 0,5</h4>
  <p style={{fontSize:'var(--text-sm)',color:'var(--ink-2)'}}>Los cuatro modelos usaron el mismo presupuesto y test; dentro de cada semilla, las condiciones parten de pesos iniciales idénticos. El corte 0,5 se fijó para este experimento; el umbral de la parte superior no modifica estos resultados ya medidos.</p>
  <Segmented label="Semilla de entrenamiento" value={seed} onChange={setSeed} options={seeds.map(s=>({value:String(s),label:String(s)}))}/>
  <div style={{position:'relative',height:'3rem',margin:'.8rem .6rem .2rem',borderBottom:'1px solid var(--line)'}} role="img" aria-label={`Semilla ${seed}: sin filtro ${num(raw.test.bits_per_byte,5)} bits por byte y filtrado ${num(filtered.test.bits_per_byte,5)} bits por byte`}>
   {[{name:'Sin filtro',v:raw.test.bits_per_byte,color:'var(--viz-1)'},{name:'Corte 0,5',v:filtered.test.bits_per_byte,color:'var(--viz-2)'}].map((x,i)=><span key={x.name} title={`${x.name}: ${num(x.v,6)} bits/byte`} style={{position:'absolute',left:`${position(x.v)}%`,top:i?'1.5rem':'.3rem',transform:'translateX(-50%)',background:x.color,borderRadius:'50%',width:'.8rem',height:'.8rem'}}/>)}
  </div>
  <div style={{display:'flex',justifyContent:'space-between',fontSize:'var(--text-xs)',color:'var(--ink-2)'}}><span>{num(lo,4)} bits/byte</span><span>{num(hi,4)} bits/byte</span></div>
  <p style={{fontSize:'var(--text-sm)',color:'var(--ink-2)'}}><span style={{color:'var(--viz-1)'}}>●</span> Sin filtro {num(raw.test.bits_per_byte,6)} · <span style={{color:'var(--viz-2)'}}>●</span> corte 0,5 {num(filtered.test.bits_per_byte,6)} · diferencia {num(filtered.test.bits_per_byte-raw.test.bits_per_byte,6)} bits/byte. ARC-Easy: {raw.arc_correct}/{raw.arc_total} frente a {filtered.arc_correct}/{filtered.arc_total}.</p>
  <div style={{display:'grid',gap:'.3rem',fontSize:'var(--text-xs)',color:'var(--ink-2)'}}>{seeds.map(s=>{const a=data.outcomes.find(x=>x.seed===s&&x.condition==='sin_filtro')!,b=data.outcomes.find(x=>x.seed===s&&x.condition==='filtrado')!;return <div key={s}>Semilla {s}: {num(a.test.bits_per_byte,6)} → {num(b.test.bits_per_byte,6)} bits/byte · ARC-Easy {a.arc_correct}/{a.arc_total} → {b.arc_correct}/{b.arc_total}</div>})}</div>
  <p style={{fontSize:'var(--text-xs)',color:'var(--ink-2)'}}>Cada red tiene {num(raw.parameters,0)} parámetros y vio {num(raw.train_tokens_seen,0)} tokens en {data.config.steps} actualizaciones; test contiene {data.test_documents} documentos y ARC solo {raw.arc_total} preguntas. Los {data.test_retained_documents} documentos de test quedaron retenidos y el estrato excluido está vacío, por lo que no tiene métrica. El tokenizador se entrenó solo con documentos de train sin filtrar. Los cambios de pérdida tienen signos opuestos en las dos semillas, y la escala horizontal está ampliada: no son evidencia de superioridad de un filtro. El corte de calidad seleccionado en validación fue {num(data.validation_selected_cutoff,2)}, distinto del corte 0,5 usado en esta ablación.</p>
 </div>;
}
