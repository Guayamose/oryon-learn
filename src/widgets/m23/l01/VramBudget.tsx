import { useState } from 'react';
import { Widget, Slider, Segmented, Readout, BarChart, num, useNarrow } from '@/widgets/kit';

/** Presupuesta pesos ideales y caché KV sin confundirlos con la memoria real medida. */
export default function VramBudget() {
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
  return <Widget layout="bottom" hint="Cambia la longitud o las secuencias paralelas. La memoria usa dimensión 128 y margen supuesto; la tasa ideal divide un ancho de banda hipotético entre el tamaño de pesos, sin atención ni otros costes." onReset={() => {setBillions(7); setFormat('4.5'); setContext(8192); setLayers(32); setHeads(8); setParallel(1); setBandwidth(200);}}
    controls={<>
      <Slider label="Parámetros (miles de millones)" value={billions} min={0.5} max={8} step={0.5} onChange={setBillions} />
      <Segmented label="Bits efectivos por peso" value={format} onChange={setFormat} options={[{value:'16',label:'bf16'}, {value:'8.5',label:'8.5 bits'}, {value:'4.5',label:'4.5 bits'}]} />
      <Slider label="Tokens de contexto" value={context} min={1024} max={32768} step={1024} onChange={setContext} />
      <Slider label="Capas" value={layers} min={8} max={48} step={1} onChange={setLayers} />
      <Slider label="Cabezas KV" value={heads} min={1} max={16} step={1} onChange={setHeads} />
      <Slider label="Secuencias en paralelo" value={parallel} min={1} max={8} step={1} onChange={setParallel} />
      <Slider label="Ancho de banda supuesto (GB/s)" value={bandwidth} min={50} max={600} step={10} onChange={setBandwidth} />
    </>}
    readouts={<><Readout label="Pesos ideales (GB)" value={num(weights,2)} /><Readout label="KV fp16 (GB)" value={num(kv,2)} /><Readout label="Total con margen (GB)" value={num(total,2)} emphasis /><Readout label="Presupuesto de 8 GB" value={total <= 8 ? 'Por debajo' : 'Excedido'} /><Readout label="Modelo ideal (tokens/s, una secuencia)" value={num(bandwidth/weights,1)} /></>}>
    <BarChart data={[{label:'Pesos',value:weights},{label:'KV',value:kv},{label:narrow ? 'Margen' : 'Margen supuesto',value:1},{label:'Total',value:total},{label:'Límite',value:8}]} />
  </Widget>;
}
