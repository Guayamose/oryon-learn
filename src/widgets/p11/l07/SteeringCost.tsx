import type { Locale } from '@/lib/i18n';
import {useWidgetLocale} from '@/widgets/kit/locale';
import {useState} from 'react';
import {Widget, LineChart, Select, Readout, num} from '@/widgets/kit';
import data from './steering-results.json';

/** Coste en tokens fijos frente al cambio de la puntuación del juez. */
export default function SteeringCost({ locale: localeOverride }: { locale?: Locale } = {}) {
  const en = useWidgetLocale(localeOverride) === 'en';
  const labels: Record<string,string> = {mean_difference:en?'Difference of means':'Diferencia de medias',sae_decoder:en?'SAE decoder':'Decoder SAE',sae_ablation:en?'SAE ablation':'Ablación SAE'};
  const [selected,setSelected]=useState('0');
  const candidates=data.results.flatMap((record,i)=>{
    const baseline=data.results.find(r=>r.layer===record.layer&&r.source==='mean_difference'&&r.alpha===0);
    if(!baseline)return [];
    return [{index:i,record,baseline,effect:record.mean_positive-baseline.mean_positive,cost:record.heldout_loss-baseline.heldout_loss}];
  });
  if(!candidates.length)return <p>{en?'There is no zero-magnitude reference to compare.':'No hay una referencia de magnitud cero para comparar.'}</p>;
  const chosen=candidates.find(c=>String(c.index)===selected)??candidates[0];
  const title=(c:typeof chosen)=>`${labels[c.record.source]}, ${en?'layer':'capa'} ${c.record.layer}, α=${num(c.record.alpha,2)}`;
  const keys=[...new Set(candidates.map(c=>`${c.record.source}:${c.record.layer}`))];
  const series=keys.map(key=>{
    const rows=candidates.filter(c=>`${c.record.source}:${c.record.layer}`===key).sort((a,b)=>a.record.alpha-b.record.alpha);
    return {name:`${labels[rows[0].record.source]}, ${en?'layer':'capa'} ${rows[0].record.layer}`,points:rows.map(c=>[c.cost,c.effect] as [number,number])};
  });
  const padded=(values:number[]):[number,number]=>{
    const lo=Math.min(...values),hi=Math.max(...values),pad=(hi-lo||1)*0.05;
    return [lo-pad,hi+pad];
  };
  const xDomain=padded(candidates.map(c=>c.cost)),yDomain=padded(candidates.map(c=>c.effect));
  return <Widget locale={localeOverride} layout="bottom" hint={en?'Select a measurement and compare effect and cost with its layer control.':'Selecciona una medición y compara efecto y coste frente a su control de capa.'} onReset={()=>setSelected('0')}
    controls={<Select label={en?'Configuration':'Configuración'} value={String(chosen.index)} onChange={setSelected} options={candidates.map(c=>({value:String(c.index),label:title(c)}))} />}
    readouts={<><Readout label={en?'Magnitude α':'Magnitud α'} value={num(chosen.record.alpha,2)} /><Readout label={en?'Score change':'Cambio de puntuación'} value={num(chosen.effect,3)} emphasis /><Readout label={en?'Loss change':'Cambio de pérdida'} value={num(chosen.cost,3)} /><Readout label={en?'IOI margin':'Margen IOI'} value={num(chosen.record.ioi_logit_difference,3)} /></>}>
    <p>{en?'Each labeled panel uses the same scales; the vertical marker is the selected cost.':'Cada panel rotulado usa las mismas escalas; la marca vertical indica el coste seleccionado.'}</p>
    {series.map(s=><section key={s.name} aria-label={s.name}>
      <strong>{s.name}</strong>
      <LineChart series={[s]} marker={chosen.cost} x={{label:en?'Loss change on fixed tokens':'Cambio de pérdida en tokens fijos',domain:xDomain}} y={{label:en?'Judge score change':'Cambio de puntuación del juez',domain:yDomain}} height={180} />
    </section>)}
    <p style={{color:'var(--ink-2)',fontSize:'0.8rem'}}>{en?'Each point is a measured configuration compared with α=0 in the same layer; lines connect consecutive magnitudes and do not guarantee results between them. Negative loss values indicate a reduction on this set, not a general improvement.':'Cada punto es una configuración medida, comparada con α=0 en la misma capa; las líneas unen magnitudes consecutivas y no garantizan el resultado entre ellas. Valores negativos de pérdida indican una reducción en este conjunto, no una mejora general.'}</p>
  </Widget>;
}
