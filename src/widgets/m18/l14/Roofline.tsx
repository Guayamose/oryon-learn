import type { Locale } from '@/lib/i18n';
import { useState } from 'react';
import { Widget, Slider, Segmented, Readout, LineChart, num } from '@/widgets/kit';

/** Sitúa dos cuentas ideales de intensidad sobre un techo de cálculo y ancho de banda. */
export default function Roofline({ locale = 'es' }: { locale?: Locale } = {}) {
  const en = locale === 'en';
  const tr = (spanish: string, english: string) => en ? english : spanish;

  const [phase,setPhase] = useState('decode');
  const [rows,setRows] = useState(8);
  const [T,setT] = useState(2048);
  const d=4096, dk=64, peak=18000, bandwidth=205;
  const linear=(2*rows*d*d)/(2*(d*d+2*rows*d));
  const attention=phase==='decode' ? (4*T*dk)/(2*(2*T*dk+2*dk)) : (4*T*T*dk)/(2*(4*T*T+4*T*dk));
  const roof=(x:number)=>Math.min(peak,bandwidth*x);
  const curve=Array.from({length:101},(_,i)=>{const x=10**(-1+i*4/100);return [x,roof(x)] as [number,number];});
  return <Widget locale={locale} hint={tr("Mueve las filas y el contexto. Los puntos son cotas del modelo, no rendimientos medidos de esos kernels.", "Change rows and context. The points are model bounds, not measured kernel performance.")} onReset={() => {setPhase('decode');setRows(8);setT(2048);}}
    controls={<><Segmented label={tr("Fase", "Phase")} value={phase} onChange={setPhase} options={[{value:'decode',label:tr("Decodificar", "Decode")},{value:'prefill',label:'Prefill'}]} /><Slider label={tr("Filas de la matmul", "Matmul rows")} value={rows} min={1} max={512} step={1} onChange={setRows} /><Slider label={tr("Contexto T", "Context T")} value={T} min={128} max={8192} step={128} onChange={setT} /></>}
    readouts={<><Readout label={tr("Intensidad lineal, FLOP/byte", "Linear intensity, FLOP/byte")} value={num(linear,2)} /><Readout label={tr("Cota lineal, GFLOP/s", "Linear bound, GFLOP/s")} value={num(roof(linear),1)} /><Readout label={tr("Intensidad atención, FLOP/byte", "Attention intensity, FLOP/byte")} value={num(attention,2)} /><Readout label={tr("Cota atención, GFLOP/s", "Attention bound, GFLOP/s")} value={num(roof(attention),1)} /><Readout label={tr("Punto de cruce", "Crossover point")} value={`${num(peak/bandwidth,1)} FLOP/byte`} /></>}>
    <LineChart series={[{name:tr("Techo supuesto", "Assumed ceiling"),points:curve,color:'var(--ink-2)'},{name:tr("Lineal", "Linear"),points:[[linear,roof(linear)]],color:'var(--viz-1)'},{name:tr("Atención", "Attention"),points:[[attention,roof(attention)]],color:'var(--viz-2)'}]} x={{label:tr("FLOP por byte", "FLOPs per byte"),log:true,domain:[0.1,1000]}} y={{label:tr("GFLOP/s, cota", "GFLOP/s, bound"),log:true,domain:[10,20000]}} height={280} />
  </Widget>;
}
