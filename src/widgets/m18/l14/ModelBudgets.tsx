import type { Locale } from '@/lib/i18n';
import { useState } from 'react';
import { Widget, Slider, Segmented, Readout, BarChart, num } from '@/widgets/kit';

// Dimensiones arquitectónicas de las fuentes primarias enlazadas en la lección.
const models = {
  gpt: {name:'GPT-2 pequeño',layers:12,kv:12,dim:64,params:124e6,max:1024,mla:false},
  l2: {name:'Llama 2 7B',layers:32,kv:32,dim:128,params:7e9,max:4096,mla:false},
  l3: {name:'Llama 3 8B',layers:32,kv:8,dim:128,params:8e9,max:8192,mla:false},
  ds: {name:'DeepSeek-V2',layers:60,kv:1,dim:576,params:236e9,max:8192,mla:true},
};
type Model = keyof typeof models;

/** Compara presupuestos teóricos de caché y pesos sin otros costes de ejecución. */
export default function ModelBudgets({ locale = 'es' }: { locale?: Locale } = {}) {
  const en = locale === 'en';
  const tr = (spanish: string, english: string) => en ? english : spanish;

  const [model,setModel]=useState<Model>('l3');
  const [batch,setBatch]=useState(1);
  const [length,setLength]=useState(1024);
  const [bytes,setBytes]=useState('2');
  const m=models[model], b=Number(bytes), factor=m.mla ? m.dim : 2*m.kv*m.dim;
  const cache=m.layers*factor*length*batch*b/2**30;
  const weights=m.params*b/2**30;
  const choose=(value:Model)=>{setModel(value);setLength(old=>Math.min(old,models[value].max));};
  return <Widget locale={locale} hint={tr("Elige una arquitectura y supuestos de tamaño. Los pesos son aproximados y el presupuesto de 8 GiB es hipotético.", "Choose an architecture and size assumptions. Weights are approximate and the 8 GiB budget is hypothetical.")} onReset={() => {setModel('l3');setBatch(1);setLength(1024);setBytes('2');}}
    controls={<><Segmented label={tr("Modelo", "Model")} value={model} onChange={choose} options={[{value:'gpt',label:'GPT-2'},{value:'l2',label:'L2 7B'},{value:'l3',label:'L3 8B'},{value:'ds',label:'DS-V2'}]} /><Segmented label={tr("Bytes por valor", "Bytes per value")} value={bytes} onChange={setBytes} options={[{value:'2',label:'2'},{value:'4',label:'4'}]} /><Slider label={tr("Lote", "Batch")} value={batch} min={1} max={8} step={1} onChange={setBatch} /><Slider label={tr("Tokens de contexto", "Context tokens")} value={length} min={512} max={m.max} step={512} onChange={setLength} /></>}
    readouts={<><Readout label={tr("Arquitectura", "Architecture")} value={en && model === 'gpt' ? 'GPT-2 small' : m.name} /><Readout label={tr("Caché", "Cache")} value={`${num(cache,3)} GiB`} /><Readout label={tr("Pesos más caché", "Weights plus cache")} value={`${num(weights+cache,2)} GiB`} /><Readout label={tr("¿Menos de 8 GiB?", "Less than 8 GiB?")} value={weights+cache<8?tr("Sí, sin temporales", "Yes, without temporary buffers"):'No'} /></>}>
    <BarChart data={[{label:tr("Pesos", "Weights"),value:weights},{label:tr("Caché", "Cache"),value:cache}]} y={{label:tr("GiB estimados", "Estimated GiB")}} height={250} />
  </Widget>;
}
