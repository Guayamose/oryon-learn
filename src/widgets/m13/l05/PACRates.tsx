import type { Locale } from '@/lib/i18n';
import { useWidgetLocale } from '@/widgets/kit/locale';
import { useState } from 'react';
import { Widget, Slider, Segmented, Readout, LineChart, num } from '@/widgets/kit';
import data from './curves.json';
export default function PACRates({ locale }: { locale?: Locale } = {}){
  const en = useWidgetLocale(locale) === 'en';
  const tr = (spanish: string, english: string) => en ? english : spanish;
  const [reference,setReference]=useState('linear');
  const [i,setI]=useState(0), noise=[0,.1,.3,.49][i], rows=data.rows.filter(r=>r.noise===noise);
  const points=rows.map(r=>[Math.log2(r.n),Math.log2(Math.max(r.excess,1e-5))] as [number,number]);
  const y0=points[0][1];
  return <Widget locale={locale} onReset={()=>{setI(0);setReference('linear')}} hint={tr("200 entrenamientos por tamaño. Los ceros observados se sitúan en el suelo 10⁻⁵ para poder dibujarlos; no prueban riesgo nulo.", "200 training runs per sample size. Observed zeros are placed at the 10⁻⁵ floor for plotting; they do not prove zero risk.")}
    controls={<><Slider label={tr("Probabilidad de invertir etiqueta", "Label-flip probability")} min={0} max={3} step={1} value={i} onChange={setI} format={v=>num([0,.1,.3,.49][v],2)}/><Segmented label={tr("Referencia", "Reference")} value={reference} onChange={setReference} options={[{value:'linear',label:'1/n'},{value:'sqrt',label:'1/√n'}]}/></>}
    readouts={<><Readout label={tr("Ruido", "Noise")} value={num(noise,2)}/><Readout label={tr("Exceso medio con n=2048", "Mean excess with n=2048")} value={num(rows[rows.length-1].excess,5)} emphasis/></>}>
    <LineChart height={260} series={[{name:tr("exceso medido", "measured excess"),points,color:'var(--viz-1)'},{name:reference==='linear'?tr("referencia 1/n", "1/n reference"):tr("referencia 1/√n", "1/√n reference"),points:[[5,y0],[11,y0-(reference==='linear'?6:3)]],color:'var(--viz-2)',dashed:true}]} x={{label:'log₂ n',domain:[5,11]}} y={{label:tr("log₂ exceso (suelo 10⁻⁵)", "log₂ excess (floor 10⁻⁵)"),domain:[-17,0]}}/>
  </Widget>;
}
