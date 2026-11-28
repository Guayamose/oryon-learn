import type { Locale } from '@/lib/i18n';
import { useState } from 'react';
import { Widget, Segmented, Slider, Readout, BarChart, num, fmtBytes } from '@/widgets/kit';

type Size='16'|'32'|'64'|'128';
const choices=(['16','32','64','128'] as Size[]).map(value=>({value,label:value}));
/** Un cálculo por tesela y roofline explícito, no una medición del kernel. */
export default function TileRoofline({ locale = 'es' }: { locale?: Locale }) {
  const en = locale === 'en';
  const [bm,setBm]=useState<Size>('64'), [bn,setBn]=useState<Size>('64'), [bk,setBk]=useState<Size>('32');
  const [peak,setPeak]=useState(20), [bandwidth,setBandwidth]=useState(63);
  const m=Number(bm),n=Number(bn),k=Number(bk);
  const flops=2*m*n*k, bytes=2*(m*k+k*n), intensity=flops/bytes;
  const bandwidthLimit=intensity*bandwidth/1000, limit=Math.min(peak,bandwidthLimit);
  return <Widget layout="bottom" hint={en ? "Adjust the tile and the assumed limits." : "Cambia la tesela y los techos supuestos."} onReset={()=>{setBm('64');setBn('64');setBk('32');setPeak(20);setBandwidth(63);}}
    controls={<><Segmented label="BLOCK_M" value={bm} onChange={setBm} options={choices}/><Segmented label="BLOCK_N" value={bn} onChange={setBn} options={choices}/><Segmented label="BLOCK_K" value={bk} onChange={setBk} options={choices}/><Slider label={en ? "Assumed peak TFLOP/s" : "Pico supuesto TFLOP/s"} value={peak} min={1} max={50} step={1} onChange={setPeak}/><Slider label={en ? "Assumed bandwidth GB/s" : "Ancho supuesto GB/s"} value={bandwidth} min={10} max={400} step={1} onChange={setBandwidth}/></>}
    readouts={<><Readout label={en ? "Intensity per iteration" : "Intensidad por iteración"} value={`${num(intensity,2)} FLOP/byte`} emphasis/><Readout label={en ? "A and B: one shared-memory stage" : "A y B: una etapa en compartida"} value={fmtBytes(bytes)}/><Readout label={en ? "Logical FP32 accumulator" : "Acumulador lógico FP32"} value={fmtBytes(4*m*n)}/><Readout label={en ? "Model limit" : "Techo del modelo"} value={`${num(limit,2)} TFLOP/s`}/></>}>
    <BarChart data={[{label:en ? "Compute" : "Cómputo",value:peak},{label:en ? "Memory" : "Memoria",value:bandwidthLimit},{label:en ? "Minimum" : "Mínimo",value:limit}]} y={{label:'TFLOP/s'}} height={220} highlight={en ? "Minimum" : "Mínimo"}/>
    <p style={{fontSize:'var(--text-xs)',color:'var(--ink-2)'}}>{en ? "One K iteration loads one FP16 tile from A and one from B. The model omits writes to C and reuse across programs. The A and B sizes describe one hypothetical shared-memory stage. The compiler can use multiple stages or a different layout. The accumulator size is a logical quantity. The previous lesson's measured copy rate of 62.74 GB/s is rounded to 63. The initial peak of 20 TFLOP/s is an editable assumption." : "Una iteración K carga una tesela A y una B FP16 una vez, sin contar escritura C ni reutilización entre programas. La cantidad de A y B es el espacio de una etapa hipotética en memoria compartida; el compilador puede usar más etapas o una disposición distinta. El acumulador es una cantidad lógica, no un conteo de registros físicos. La tasa de copia observada en la lección anterior, 62.74 GB/s, se redondea a 63; el pico inicial de 20 TFLOP/s es una hipótesis editable."}</p>
  </Widget>;
}
