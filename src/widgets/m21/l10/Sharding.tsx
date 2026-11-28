import type { Locale } from '@/lib/i18n';
import { english } from './translations';
import { useState } from 'react';
import { Widget, Slider, Toggle, Readout, Legend, num } from '@/widgets/kit';

/** Contabilidad de estados del modelo con fracciones iguales y precisión mixta explícita. */
export default function Sharding({ locale = 'es' }: { locale?: Locale } = {}) {
const en = locale === 'en'; const tr = (text: string) => en ? (english[text] ?? text) : text;

  const [stage,setStage]=useState(0);
  const [offload,setOffload]=useState(false);
  const p=4, weights=stage===3?2/p:2, gradients=stage>=2?2/p:2, optim=offload?0:(stage>=1?12/p:12);
  const parts=[{label:tr("Parámetros"),value:weights,color:'var(--viz-1)'},{label:tr("Gradientes"),value:gradients,color:'var(--viz-2)'},{label:tr("Estado AdamW"),value:optim,color:'var(--viz-3)'}];
  const volume=(stage===3?3:2)*(p-1)/p*2;
  return <Widget locale={locale} hint={tr("Cambia la etapa y el offloading. Las barras usan bytes por parámetro y no incluyen activaciones ni picos temporales.")} onReset={()=>{setStage(0);setOffload(false);}}
    controls={<><Slider label={tr("Etapa ZeRO")} value={stage} min={0} max={3} step={1} onChange={setStage}/><Toggle label={tr("Estado del optimizador en CPU")} checked={offload} onChange={setOffload}/></>}
    readouts={<><Readout label={tr("Estados por GPU (bytes/parámetro)")} value={num(weights+gradients+optim,2)}/><Readout label={tr("Bytes enviados por parámetro y GPU")} value={num(volume,2)}/></>}>
    <div style={{padding:'1rem'}}><Legend items={parts.map(p=>({label:p.label,color:p.color,kind:'area' as const}))}/>
      {[0,1,2,3].map(rank=>{
        const shard=['A','B','C','D'][rank];
        const identity=(fragmented:boolean)=>fragmented?shard:'A+B+C+D';
        return <div key={rank} style={{marginTop:'1rem'}}>
          <div style={{display:'flex',alignItems:'center',gap:'0.75rem'}}><span style={{width:'4rem',flexShrink:0}}>GPU {rank}</span><div style={{display:'flex',width:'100%',height:'1.5rem',background:'var(--surface-2)'}}>{parts.map(part=><div key={part.label} title={`${part.label}: ${num(part.value,2)}${en ? " bytes per parameter" : " bytes por parámetro"}`} style={{width:`${part.value/16*100}%`,background:part.color}} />)}</div></div>
          <div style={{marginTop:'0.35rem',lineHeight:1.5}}>{""}{tr("Parámetros:")}{" "}{identity(stage===3)} {" "}{tr("· Gradientes:")}{" "}{identity(stage>=2)} · AdamW ({offload?'CPU':'GPU'}): {identity(stage>=1)}</div>
        </div>;
      })}
      <p>{""}{tr("A–D son fragmentos distintos; A+B+C+D indica una copia completa. El estado en CPU no aparece en las barras de memoria GPU.")}{""}</p>
    </div>
  </Widget>;
}
