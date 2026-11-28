import type { Locale } from '@/lib/i18n';
import { useState } from 'react';
import { Widget, Slider, Segmented, Readout, BarChart, fmtBytes, num } from '@/widgets/kit';

type V='8192'|'32768'|'128256';
type Bytes='2'|'4';
/** Memoria de logits completa frente a una tesela de vocabulario, bajo un modelo explícito. */
export default function LogitsMemory({ locale = 'es' }: { locale?: Locale }) {
  const en = locale === 'en';
  const [batch,setBatch]=useState(8),[length,setLength]=useState(4096),[vocab,setVocab]=useState<V>('128256');
  const [bytes,setBytes]=useState<Bytes>('4'),[block,setBlock]=useState(1024);
  const tokens=batch*length,v=Number(vocab),b=Number(bytes);
  const dense=2*tokens*v*b, tiled=2*tokens*Math.min(block,v)*b+tokens*4;
  return <Widget layout="bottom" hint={en ? "Adjust batch size and context length to compare full materialization with tiling." : "Mueve lote y contexto; compara materialización completa y tesela."} onReset={()=>{setBatch(8);setLength(4096);setVocab('128256');setBytes('4');setBlock(1024);}}
    controls={<><Slider label={en ? "Batch size" : "Lote"} min={1} max={16} step={1} value={batch} onChange={setBatch}/><Slider label={en ? "Tokens per sequence" : "Tokens por secuencia"} min={128} max={8192} step={128} value={length} onChange={setLength}/><Segmented label={en ? "Vocabulary" : "Vocabulario"} value={vocab} onChange={setVocab} options={(['8192','32768','128256'] as V[]).map(value=>({value,label:value}))}/><Segmented label={en ? "Bytes per logit" : "Bytes por logit"} value={bytes} onChange={setBytes} options={[{value:'2',label:'2'},{value:'4',label:'4'}]}/><Slider label={en ? "Vocabulary per tile" : "Vocabulario por tesela"} min={256} max={8192} step={256} value={block} onChange={setBlock}/></>}
    readouts={<><Readout label={en ? "Full logits" : "Logits completos"} value={fmtBytes(tokens*v*b)}/><Readout label={en ? "Logits and gradient" : "Logits y gradiente"} value={fmtBytes(dense)} emphasis/><Readout label={en ? "Tile and gradient plus LSE" : "Tesela y gradiente más LSE"} value={fmtBytes(tiled)}/><Readout label={en ? "Ratio in this model" : "Relación del modelo"} value={`${num(dense/tiled,1)}×`}/></>}>
    <BarChart data={[{label:en ? "Full" : "Completo",value:dense/2**30},{label:en ? "Tiled" : "Por tesela",value:tiled/2**30}]} y={{label:'GiB'}} height={230}/>
    <p style={{fontSize:'var(--text-xs)',color:'var(--ink-2)'}}>{en ? "The example models two logit matrices or two tiles of size tokens × block, plus one FP32 LSE per token. It counts only those tensors and leaves actual peak kernel memory unmeasured. An implementation may store fewer matrices." : "Modelo ilustrativo: dos matrices de logits o dos teselas de tamaño tokens × bloque, más un LSE FP32 por token. No incluye pesos, gradientes de pesos, activaciones, buffers ni el pico real de un kernel; una implementación puede no guardar ambas matrices."}</p>
  </Widget>;
}
