import type { Locale } from '@/lib/i18n';
import { useState } from 'react';
import { Widget, Slider, Button, Readout, BarChart, fmtCount } from '@/widgets/kit';

/** Contabilidad explícita de un decoder GPT con embeddings atados. */
export default function CostCounter({ locale = 'es' }: { locale?: Locale } = {}){
  const en = locale === 'en';
  const tr = (spanish: string, english: string) => en ? english : spanish;

  const [L,setL]=useState(12),[d,setD]=useState(768),[h,setH]=useState(12),[ff,setFf]=useState(3072),[v,setV]=useState(50257),[t,setT]=useState(1024);
  const attention=L*(4*d*d+4*d),mlp=L*(2*d*ff+ff+d),norm=L*4*d+2*d,emb=v*d+t*d,total=attention+mlp+norm+emb;
  const flops=2*(L*(4*d*d+2*d*ff)+v*d)+2*L*t*d;
  return <Widget locale={locale} layout="bottom" hint={tr("Modifica tamaños. Se cuenta la tabla de tokens una sola vez; FLOPs aproximados con atención causal triangular.", "Change sizes. The token table is counted once; FLOPs are approximate with triangular causal attention.")} onReset={()=>{setL(12);setD(768);setH(12);setFf(3072);setV(50257);setT(1024);}}
    controls={<><Button onClick={()=>{setL(12);setD(768);setH(12);setFf(3072);setV(50257);setT(1024);}}>GPT-2 small</Button><Button onClick={()=>{setL(24);setD(1024);setH(16);setFf(4096);setV(50257);setT(1024);}}>GPT-2 medium</Button><Slider label={tr("Capas L", "Layers L")} min={1} max={48} step={1} value={L} onChange={setL}/><Slider label={tr("Anchura d", "Width d")} min={128} max={2048} step={64} value={d} onChange={setD}/><Slider label={tr("Cabezas H", "Heads H")} min={1} max={32} step={1} value={h} onChange={setH}/><Slider label={tr("Anchura FFN", "FFN width")} min={512} max={8192} step={128} value={ff} onChange={setFf}/><Slider label={tr("Vocabulario V", "Vocabulary V")} min={1000} max={100000} step={1} value={v} onChange={setV}/><Slider label={tr("Contexto T", "Context T")} min={128} max={8192} step={128} value={t} onChange={setT}/></>}
    readouts={<><Readout label={tr("Parámetros", "Parameters")} value={fmtCount(total)}/><Readout label={tr("FLOPs forward por token, aproximados", "Approximate forward FLOPs per token")} value={fmtCount(flops)}/><Readout label={tr("Cabezas", "Heads")} value={d%h===0?`d/H = ${d/h}`:tr("d no divisible por H", "d not divisible by H")}/></>}>
    <BarChart data={[{label:tr("Atención", "Attention"),value:attention},{label:'MLP',value:mlp},{label:tr("Normas", "Norms"),value:norm},{label:'Embeddings',value:emb}]} format={fmtCount} height={240}/>
  </Widget>;
}
