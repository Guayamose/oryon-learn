import type { Locale } from '@/lib/i18n';
import { english } from './translations';
import { useState } from 'react';
import { Widget, Readout } from '@/widgets/kit';
import experiment from './cifar_results.json';

const rates=[.0003,.001,.003], decays=[0,.01,.1], methods=['Adam+L2','AdamW'];
export default function CifarHeatmap({ locale = 'es' }: { locale?: Locale } = {}){
const en = locale === 'en'; const tr = (text: string) => en ? (english[text] ?? text) : text;

 const [chosen,setChosen]=useState({method:methods[0],lr:rates[0],decay:decays[0]});
 const find=(method:string,lr:number,decay:number)=>experiment.rows.filter(r=>r.method===method&&r.lr===lr&&r.weight_decay===decay);
 const average=(method:string,lr:number,decay:number)=>{const rows=find(method,lr,decay);return rows.reduce((a,r)=>a+r.validation_accuracy,0)/rows.length;};
 const values=methods.flatMap(method=>rates.flatMap(lr=>decays.map(decay=>average(method,lr,decay))));const low=Math.min(...values),high=Math.max(...values);
 const selected=find(chosen.method,chosen.lr,chosen.decay);
 return <Widget locale={locale} layout="bottom" hint={tr("Selecciona una celda para ver las dos semillas. El color es accuracy de validación; no es una prueba causal ni un resultado universal.")} onReset={()=>setChosen({method:methods[0],lr:rates[0],decay:decays[0]})} readouts={<Readout label={tr("Media seleccionada")} value={average(chosen.method,chosen.lr,chosen.decay).toFixed(3)}/> }>
  <div style={{display:'flex',gap:'1rem',flexWrap:'wrap'}}>{methods.map(method=><div key={method} style={{flex:'1 1 260px',minWidth:0}}><strong>{method}</strong><table style={{width:'100%',borderCollapse:'collapse',fontSize:'.85rem'}}><thead><tr><th scope="col">η / λ</th>{decays.map(d=><th scope="col" key={d}>{d}</th>)}</tr></thead><tbody>{rates.map(lr=><tr key={lr}><th scope="row">{lr}</th>{decays.map(decay=>{const value=average(method,lr,decay);const intensity=high===low?0:(value-low)/(high-low);return <td key={decay}><button type="button" aria-label={`${method}${en ? ", rate " : ", tasa "}${lr}, decay ${decay}, accuracy ${value.toFixed(3)}`} aria-pressed={chosen.method===method&&chosen.lr===lr&&chosen.decay===decay} onClick={()=>setChosen({method,lr,decay})} style={{width:'100%',padding:'.45rem .15rem',background:`rgba(53,132,215,${.08+.55*intensity})`,color:'var(--ink)',border:'1px solid var(--line)'}}>{value.toFixed(3)}</button></td>;})}</tr>)}</tbody></table></div>)}</div>
  <p>{""}{tr("Filas: tasa de aprendizaje η; columnas: decay λ. Color más intenso indica mayor accuracy media de validación; escala común")}{" "}{low.toFixed(3)} {en ? "to" : "a"} {high.toFixed(3)}{""}{tr(". Dos semillas. Seleccionada:")}{" "}{chosen.method}, η={chosen.lr}, λ={chosen.decay}; {selected.map(r=>`${en ? "seed " : "semilla "}${r.seed}: ${r.validation_accuracy.toFixed(3)}`).join('; ')}.</p>
 </Widget>;
}
