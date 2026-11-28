import { useState } from 'react';
import { Widget, Slider, Segmented, Readout, BarChart, num, useNarrow } from '@/widgets/kit';

/** Presupuesta pesos ideales y caché KV sin confundirlos con la memoria real medida. */
export default function VramBudget({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const narrow = useNarrow();
  const [billions, setBillions] = useState(7);
  const [format, setFormat] = useState('4.5');
  const [context, setContext] = useState(8192);
  const [layers, setLayers] = useState(32);
  const [heads, setHeads] = useState(8);
  const [parallel, setParallel] = useState(1);
  const [bandwidth, setBandwidth] = useState(200);
  const bits = Number(format);
  const weights = billions * bits / 8;
  const kv = 2 * layers * heads * 128 * context * parallel * 2 / 1e9;
  const total = weights + kv + 1;
  return <Widget locale={locale} layout="bottom" hint={en ? "Change context length or parallel sequences. Memory uses dimension 128 and an assumed margin; the ideal rate divides hypothetical bandwidth by weight size, excluding attention and other costs." : "Cambia la longitud o las secuencias paralelas. La memoria usa dimensión 128 y margen supuesto; la tasa ideal divide un ancho de banda hipotético entre el tamaño de pesos, sin atención ni otros costes."} onReset={() => {setBillions(7); setFormat('4.5'); setContext(8192); setLayers(32); setHeads(8); setParallel(1); setBandwidth(200);}}
    controls={<>
      <Slider label={en ? "Parameters (billions)" : "Parámetros (miles de millones)"} value={billions} min={0.5} max={8} step={0.5} onChange={setBillions} />
      <Segmented label={en ? "Effective bits per weight" : "Bits efectivos por peso"} value={format} onChange={setFormat} options={[{value:'16',label:'bf16'}, {value:'8.5',label:'8.5 bits'}, {value:'4.5',label:'4.5 bits'}]} />
      <Slider label={en ? "Context tokens" : "Tokens de contexto"} value={context} min={1024} max={32768} step={1024} onChange={setContext} />
      <Slider label={en ? "Layers" : "Capas"} value={layers} min={8} max={48} step={1} onChange={setLayers} />
      <Slider label={en ? "KV heads" : "Cabezas KV"} value={heads} min={1} max={16} step={1} onChange={setHeads} />
      <Slider label={en ? "Parallel sequences" : "Secuencias en paralelo"} value={parallel} min={1} max={8} step={1} onChange={setParallel} />
      <Slider label={en ? "Assumed bandwidth (GB/s)" : "Ancho de banda supuesto (GB/s)"} value={bandwidth} min={50} max={600} step={10} onChange={setBandwidth} />
    </>}
    readouts={<><Readout label={en ? "Ideal weights (GB)" : "Pesos ideales (GB)"} value={num(weights,2)} /><Readout label="KV fp16 (GB)" value={num(kv,2)} /><Readout label={en ? "Total with margin (GB)" : "Total con margen (GB)"} value={num(total,2)} emphasis /><Readout label={en ? "8 GB budget" : "Presupuesto de 8 GB"} value={total <= 8 ? (en ? 'Within budget' : 'Por debajo') : (en ? 'Exceeded' : 'Excedido')} /><Readout label={en ? "Ideal model (tokens/s, one sequence)" : "Modelo ideal (tokens/s, una secuencia)"} value={num(bandwidth/weights,1)} /></>}>
    <BarChart data={[{label:en ? 'Weights' : 'Pesos',value:weights},{label:'KV',value:kv},{label:en ? (narrow ? 'Margin' : 'Assumed margin') : (narrow ? 'Margen' : 'Margen supuesto'),value:1},{label:'Total',value:total},{label:en ? 'Limit' : 'Límite',value:8}]} />
  </Widget>;
}
