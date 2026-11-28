import type { Locale } from '@/lib/i18n';
import { useState } from 'react';
import { Widget, Slider, Segmented, Readout, LineChart, num } from '@/widgets/kit';

/** Calcula el tamaño KV teórico en función del número de grupos, lote y contexto. */
export default function CacheBudget({ locale = 'es' }: { locale?: Locale } = {}) {
  const en = locale === 'en';
  const tr = (spanish: string, english: string) => en ? english : spanish;

  const [groups,setGroups] = useState('8');
  const [batch,setBatch] = useState(4);
  const [length,setLength] = useState(8192);
  const g = Number(groups), L=32, dk=128, bytes=2;
  const memory = (t: number, heads: number) => 2*L*heads*dk*t*batch*bytes/2**30;
  const points = (heads: number) => Array.from({length:17},(_,i) => [i*1024,memory(i*1024,heads)] as [number,number]);
  return <Widget locale={locale} hint={tr("Cambia grupos, lote o contexto; todas las curvas usan 32 capas y claves y valores de 128 componentes BF16.", "Change groups, batch or context; all curves use 32 layers and 128-component BF16 keys and values.")} onReset={() => {setGroups('8');setBatch(4);setLength(8192);}}
    controls={<><Segmented label={tr("Cabezas KV", "KV heads")} value={groups} onChange={setGroups} options={[{value:'1',label:'1'},{value:'8',label:'8'},{value:'16',label:'16'},{value:'32',label:'32'}]} /><Slider label={tr("Lote", "Batch")} value={batch} min={1} max={8} step={1} onChange={setBatch} /><Slider label={tr("Contexto", "Context")} value={length} min={1024} max={16384} step={1024} onChange={setLength} /></>}
    readouts={<><Readout label={tr("Caché en el contexto elegido", "Cache at selected context")} value={`${num(memory(length,g),2)} GiB`} emphasis /><Readout label={tr("Fracción frente a 32 cabezas KV", "Fraction relative to 32 KV heads")} value={`${num(g/32*100,1)} %`} /></>}>
    <LineChart series={[{name:tr("Cabezas KV elegidas", "Selected KV heads"),points:points(g),color:'var(--viz-1)'},{name:tr("32 cabezas KV", "32 KV heads"),points:points(32),color:'var(--ink-2)',dashed:true}]} x={{label:tr("Tokens", "Tokens"),format:(v)=>v===0?'0':`${v/1000}k`}} y={{label:tr("GiB de caché", "GiB of cache")}} height={260} />
  </Widget>;
}
