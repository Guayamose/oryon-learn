import {useState} from 'react';
import {Widget, LineChart, Select, Readout, num} from '@/widgets/kit';
import data from './steering-results.json';

const labels: Record<string,string> = {
  mean_difference:'Diferencia de medias',sae_decoder:'Decoder SAE',sae_ablation:'Ablación SAE'
};
/** Coste en tokens fijos frente al cambio de la puntuación del juez. */
export default function SteeringCost() {
  const [selected,setSelected]=useState('0');
  const candidates=data.results.flatMap((record,i)=>{
    const baseline=data.results.find(r=>r.layer===record.layer&&r.source==='mean_difference'&&r.alpha===0);
    if(!baseline)return [];
    return [{index:i,record,baseline,effect:record.mean_positive-baseline.mean_positive,cost:record.heldout_loss-baseline.heldout_loss}];
  });
  if(!candidates.length)return <p>No hay una referencia de magnitud cero para comparar.</p>;
  const chosen=candidates.find(c=>String(c.index)===selected)??candidates[0];
  const title=(c:typeof chosen)=>`${labels[c.record.source]}, capa ${c.record.layer}, α=${num(c.record.alpha,2)}`;
  const keys=[...new Set(candidates.map(c=>`${c.record.source}:${c.record.layer}`))];
  const series=keys.map(key=>{
    const rows=candidates.filter(c=>`${c.record.source}:${c.record.layer}`===key).sort((a,b)=>a.record.alpha-b.record.alpha);
    return {name:`${labels[rows[0].record.source]}, capa ${rows[0].record.layer}`,points:rows.map(c=>[c.cost,c.effect] as [number,number])};
  });
  return <Widget layout="bottom" hint="Selecciona una medición y compara efecto y coste frente a su control de capa." onReset={()=>setSelected('0')}
    controls={<Select label="Configuración" value={String(chosen.index)} onChange={setSelected} options={candidates.map(c=>({value:String(c.index),label:title(c)}))} />}
    readouts={<><Readout label="Magnitud α" value={num(chosen.record.alpha,2)} /><Readout label="Cambio de puntuación" value={num(chosen.effect,3)} emphasis /><Readout label="Cambio de pérdida" value={num(chosen.cost,3)} /><Readout label="Margen IOI" value={num(chosen.record.ioi_logit_difference,3)} /></>}>
    <LineChart series={series} marker={chosen.cost} x={{label:'Cambio de pérdida en tokens fijos'}} y={{label:'Cambio de puntuación del juez'}} height={300} />
    <p style={{color:'var(--ink-2)',fontSize:'0.8rem'}}>Cada punto es una configuración medida, comparada con α=0 en la misma capa; las líneas unen magnitudes consecutivas y no garantizan el resultado entre ellas. Valores negativos de pérdida indican una reducción en este conjunto, no una mejora general.</p>
  </Widget>;
}
