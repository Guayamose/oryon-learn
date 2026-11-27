import { useState } from 'react';
import { Widget, Segmented, Slider, Readout, BarChart, num, fmtBytes } from '@/widgets/kit';

type Size='16'|'32'|'64'|'128';
const choices=(['16','32','64','128'] as Size[]).map(value=>({value,label:value}));
/** Un cálculo por tesela y roofline explícito, no una medición del kernel. */
export default function TileRoofline() {
  const [bm,setBm]=useState<Size>('64'), [bn,setBn]=useState<Size>('64'), [bk,setBk]=useState<Size>('32');
  const [peak,setPeak]=useState(20), [bandwidth,setBandwidth]=useState(63);
  const m=Number(bm),n=Number(bn),k=Number(bk);
  const flops=2*m*n*k, bytes=2*(m*k+k*n), intensity=flops/bytes;
  const bandwidthLimit=intensity*bandwidth/1000, limit=Math.min(peak,bandwidthLimit);
  return <Widget layout="bottom" hint="Cambia la tesela y los techos supuestos." onReset={()=>{setBm('64');setBn('64');setBk('32');setPeak(20);setBandwidth(63);}}
    controls={<><Segmented label="BLOCK_M" value={bm} onChange={setBm} options={choices}/><Segmented label="BLOCK_N" value={bn} onChange={setBn} options={choices}/><Segmented label="BLOCK_K" value={bk} onChange={setBk} options={choices}/><Slider label="Pico supuesto TFLOP/s" value={peak} min={1} max={50} step={1} onChange={setPeak}/><Slider label="Ancho supuesto GB/s" value={bandwidth} min={10} max={400} step={1} onChange={setBandwidth}/></>}
    readouts={<><Readout label="Intensidad por iteración" value={`${num(intensity,2)} FLOP/byte`} emphasis/><Readout label="A y B: una etapa en compartida" value={fmtBytes(bytes)}/><Readout label="Acumulador lógico FP32" value={fmtBytes(4*m*n)}/><Readout label="Techo del modelo" value={`${num(limit,2)} TFLOP/s`}/></>}>
    <BarChart data={[{label:'Cómputo',value:peak},{label:'Memoria',value:bandwidthLimit},{label:'Mínimo',value:limit}]} y={{label:'TFLOP/s'}} height={220} highlight="Mínimo"/>
    <p style={{fontSize:'var(--text-xs)',color:'var(--ink-2)'}}>Una iteración K carga una tesela A y una B FP16 una vez, sin contar escritura C ni reutilización entre programas. La cantidad de A y B es el espacio de una etapa hipotética en memoria compartida; el compilador puede usar más etapas o una disposición distinta. El acumulador es una cantidad lógica, no un conteo de registros físicos. La tasa de copia observada en la lección anterior, 62.74 GB/s, se redondea a 63; el pico inicial de 20 TFLOP/s es una hipótesis editable.</p>
  </Widget>;
}
