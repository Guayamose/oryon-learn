import type { Locale } from '@/lib/i18n';
import {useState} from 'react';
import {Widget,Slider,Readout,num,r2} from '@/widgets/kit';
import data from './synthetic-patch.json';
export default function InductionPatch({ locale = 'es' }: { locale?: Locale }) {
 const en = locale === 'en';
 const [pos,setPos]=useState(21);const rows=data.rows.filter(r=>r.position===pos);const max=Math.max(...data.rows.map(r=>Math.abs(r.effect)),.01)*1.1;const x=(v:number)=>150+120*v/max;
 return <Widget locale={locale} layout="bottom" hint={en ? "Means over 64 new synthetic pairs, with one seed and a task trained to repeat." : "Medias de 64 pares sintéticos nuevos; una única semilla y una tarea entrenada para repetir."} onReset={()=>setPos(21)}
  controls={<Slider label={en ? "Restored position" : "Posición restaurada"} value={pos} min={0} max={30} step={1} onChange={setPos}/>}
  readouts={<><Readout label={en ? "Clean difference" : "Diferencia limpia"} value={num(data.clean_metric,3)}/><Readout label={en ? "Corrupted difference" : "Diferencia corrupta"} value={num(data.corrupt_metric,3)}/><Readout label={en ? "Largest effect at this position" : "Mayor efecto en esta posición"} value={num(Math.max(...rows.map(r=>r.effect)),3)}/></>}>
  <div style={{padding:'1rem',display:'grid',gap:'.5rem'}}><div>{en?'One successor token in the first copy changes; the second is preserved up to the query. Each bar restores one head output at a position and measures the mean change in logit difference for the original versus replaced successor.':'Un token sucesor de la primera copia cambia; se conserva la segunda copia hasta la consulta. Cada barra restaura una salida de cabeza en una posición y mide el cambio medio en logits del sucesor original frente al sustituido.'}</div>
   <svg viewBox="0 0 300 190" role="img" aria-label={en ? "Mean effect by head at the selected position" : "Efecto medio por cabeza en la posición elegida"} style={{width:'100%',maxWidth:'30rem'}}><line x1="150" y1="4" x2="150" y2="185" stroke="var(--ink-3)"/>{rows.map((v,i)=>{const end=x(v.effect);return <g key={`${v.layer}-${v.head}`}><text x="3" y={15+i*22} fontSize="10" fill="var(--ink)">{v.layer}.{v.head}</text><rect x={r2(Math.min(150,end))} y={5+i*22} width={r2(Math.abs(end-150))} height="12" fill={v.effect>=0?'var(--viz-1)':'var(--viz-2)'}/></g>})}</svg>
   <div>{en?'Heads use the label layer.head. A bar to the right increases the metric; one to the left decreases it. The second-copy query is at position 21 and the changed successor at position 6.':'Cabezas «capa.cabeza»; barra a la derecha aumenta la métrica, a la izquierda la reduce. La consulta de la segunda copia está en la posición 21 y el sucesor modificado en la posición 6.'}</div></div>
 </Widget>;
}
