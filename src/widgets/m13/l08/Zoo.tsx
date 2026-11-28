import type { Locale } from '@/lib/i18n';
import { useWidgetLocale } from '@/widgets/kit/locale';
import {useState} from 'react';
import {Widget, Segmented, Readout, LineChart, num} from '@/widgets/kit';
import data from './zoo.json';
export default function Zoo({ locale }: { locale?: Locale } = {}){
  const en = useWidgetLocale(locale) === 'en';
  const tr = (spanish: string, english: string) => en ? english : spanish;
 const [dim,setDim]=useState('2'),[noise,setNoise]=useState('0.1'); const rows=data.filter(r=>r.p===Number(dim)&&r.noise===Number(noise));
 const series=[{name:tr("exceso test positivo", "positive test excess"),color:'var(--viz-1)',points:rows.filter(r=>r.excess>0).map(r=>[Math.log10(r.n),Math.log10(r.excess)] as [number,number])},{name:tr("cota VC sobre error", "VC bound on error"),color:'var(--viz-2)',points:rows.map(r=>[Math.log10(r.n),Math.log10(r.vcbound)] as [number,number])},{name:tr("cota Rademacher sobre error", "Rademacher bound on error"),color:'var(--viz-3)',points:rows.map(r=>[Math.log10(r.n),Math.log10(r.rbound)] as [number,number])},{name:tr("inferior minimax realizable", "realizable minimax lower bound"),color:'var(--viz-4)',dashed:true,points:rows.map(r=>[Math.log10(r.n),Math.log10(r.lower)] as [number,number])}];
 return <Widget locale={locale} onReset={()=>{setDim('2');setNoise('0.1');}} hint={tr("El error de test es medido en una distribución sintética; la cota inferior es de riesgo esperado para otra distribución adversaria realizable, no una predicción del experimento.", "Test error is measured on a synthetic distribution; the lower bound is expected risk for a different realizable adversarial distribution, not a prediction for the experiment.")}
 controls={<><Segmented label={tr("Dimensión p", "Dimension p")} value={dim} onChange={setDim} options={['2','5','10'].map(value=>({value,label:value}))}/><Segmented label={tr("Ruido", "Noise")} value={noise} onChange={setNoise} options={['0','0.1','0.3'].map(value=>({value,label:value}))}/></>}
 readouts={<><Readout label={tr("Test con n=1000", "Test at n=1000")} value={num(rows[4].test,3)}/><Readout label={tr("Cota Rademacher n=1000", "Rademacher bound n=1000")} value={num(rows[4].rbound,3)}/><Readout label={tr("Cota VC n=1000", "VC bound n=1000")} value={num(rows[4].vcbound,3)} emphasis/></>}>
 <LineChart height={260} series={series} x={{label:'log₁₀ n',domain:[Math.log10(50),3]}} y={{label:tr("log₁₀ riesgo o cota", "log₁₀ risk or bound"),domain:[-4,Math.log10(Math.max(1,...rows.map(r=>r.vcbound)))+.1]}}/><p style={{fontSize:13,color:'var(--ink-2)'}}>{tr("Las cotas superiores son para error total; el exceso de test resta el ruido conocido y se omite si es ≤ 0. La inferior corresponde a otro problema.", "Upper bounds are for total error; test excess subtracts known noise and is omitted when ≤ 0. The lower bound corresponds to a different problem.")}</p>
 </Widget>;
}
