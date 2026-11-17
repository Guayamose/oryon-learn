import { useState } from 'react';
import { Widget, Slider, Readout, LineChart, num, fmtBytes } from '@/widgets/kit';
import { truncationData } from './truncationData';

/** Recall medido en un subconjunto explícito de SciFact frente a anchura. */
export default function Truncation() {
  const [index,setIndex] = useState(2);
  const dims = [32,64,128,256];
  const dim = dims[index];
  const mrl = truncationData.models['sentence-transformers/static-retrieval-mrl-en-v1'];
  const e5 = truncationData.models['intfloat/multilingual-e5-small'];
  const series = [
    {name:'Static MRL (1024 completo)', color:'var(--viz-1)', points:mrl.map(x=>[x.dim,x.recall10] as [number,number])},
    {name:'E5 estándar (384 completo)', color:'var(--viz-2)', points:e5.map(x=>[x.dim,x.recall10] as [number,number])},
  ];
  return <Widget layout="bottom" hint="Elige un ancho común. El coste mostrado cuenta solo los vectores en float32, sin índice ni metadatos." onReset={()=>setIndex(2)} controls={<Slider label="Ancho común, índice" value={index} min={0} max={3} step={1} onChange={setIndex} format={v=>String(dims[v])}/>} readouts={<><Readout label="Dimensiones" value={String(dim)}/><Readout label="Recall@10 MRL" value={num(mrl.find(x=>x.dim===dim)!.recall10,3)}/><Readout label="Recall@10 E5" value={num(e5.find(x=>x.dim===dim)!.recall10,3)}/><Readout label="2 millones de vectores float32" value={fmtBytes(2_000_000*dim*4)}/></>}>
    <LineChart series={series} x={{label:'Dimensiones (escala logarítmica)',domain:[32,1024],log:true}} y={{label:'Recall@10 medio',domain:[0,1]}} height={260}/>
    <p style={{padding:'0 1rem',color:'var(--ink-2)'}}>30 consultas, 532 documentos: todos sus documentos relevantes juzgados más 500 adicionales. Es una prueba pequeña, no una comparación concluyente de modelos.</p>
  </Widget>;
}
