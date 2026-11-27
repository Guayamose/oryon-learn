import { useState } from 'react';
import { Widget, Slider, Segmented, Readout, BarChart, fmtBytes, num } from '@/widgets/kit';

type V='8192'|'32768'|'128256';
type Bytes='2'|'4';
/** Memoria de logits completa frente a una tesela de vocabulario, bajo un modelo explícito. */
export default function LogitsMemory() {
  const [batch,setBatch]=useState(8),[length,setLength]=useState(4096),[vocab,setVocab]=useState<V>('128256');
  const [bytes,setBytes]=useState<Bytes>('4'),[block,setBlock]=useState(1024);
  const tokens=batch*length,v=Number(vocab),b=Number(bytes);
  const dense=2*tokens*v*b, tiled=2*tokens*Math.min(block,v)*b+tokens*4;
  return <Widget layout="bottom" hint="Mueve lote y contexto; compara materialización completa y tesela." onReset={()=>{setBatch(8);setLength(4096);setVocab('128256');setBytes('4');setBlock(1024);}}
    controls={<><Slider label="Lote" min={1} max={16} step={1} value={batch} onChange={setBatch}/><Slider label="Tokens por secuencia" min={128} max={8192} step={128} value={length} onChange={setLength}/><Segmented label="Vocabulario" value={vocab} onChange={setVocab} options={(['8192','32768','128256'] as V[]).map(value=>({value,label:value}))}/><Segmented label="Bytes por logit" value={bytes} onChange={setBytes} options={[{value:'2',label:'2'},{value:'4',label:'4'}]}/><Slider label="Vocabulario por tesela" min={256} max={8192} step={256} value={block} onChange={setBlock}/></>}
    readouts={<><Readout label="Logits completos" value={fmtBytes(tokens*v*b)}/><Readout label="Logits y gradiente" value={fmtBytes(dense)} emphasis/><Readout label="Tesela y gradiente más LSE" value={fmtBytes(tiled)}/><Readout label="Relación del modelo" value={`${num(dense/tiled,1)}×`}/></>}>
    <BarChart data={[{label:'Completo',value:dense/2**30},{label:'Por tesela',value:tiled/2**30}]} y={{label:'GiB'}} height={230}/>
    <p style={{fontSize:'var(--text-xs)',color:'var(--ink-2)'}}>Modelo ilustrativo: dos matrices de logits o dos teselas de tamaño tokens × bloque, más un LSE FP32 por token. No incluye pesos, gradientes de pesos, activaciones, buffers ni el pico real de un kernel; una implementación puede no guardar ambas matrices.</p>
  </Widget>;
}
