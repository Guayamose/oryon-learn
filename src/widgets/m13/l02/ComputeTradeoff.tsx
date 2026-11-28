import type { Locale } from '@/lib/i18n';
import { useWidgetLocale } from '@/widgets/kit/locale';
import { useState } from 'react';
import { Widget, Slider, Readout, LineChart, num } from '@/widgets/kit';
import data from './data.json';
export default function ComputeTradeoff({ locale }: { locale?: Locale } = {}){
  const en = useWidgetLocale(locale) === 'en';
  const tr = (spanish: string, english: string) => en ? english : spanish;
  const [i,setI]=useState(4), row=data.logistic[i];
  const points=(key:'estimation'|'optimization')=>data.logistic.map(r=>[Math.log2(r.n),r[key]] as [number,number]);
  const total=data.logistic.map(r=>[Math.log2(r.n),r.estimation+r.optimization] as [number,number]);
  return <Widget locale={locale} onReset={()=>setI(4)} hint={tr("El presupuesto es 8192 gradientes individuales. La diferencia poblacional debida a optimizar menos puede ser negativa.", "The budget is 8192 individual gradients. The population difference caused by less optimization can be negative.")}
    controls={<Slider label={tr("Número de ejemplos", "Number of examples")} min={0} max={8} step={1} value={i} onChange={setI} format={v=>String(data.logistic[v].n)}/>}
    readouts={<><Readout label={tr("Pasadas de SGD", "SGD passes")} value={String(row.passes)}/><Readout label={tr("Aproximación (modelo correcto)", "Approximation (correct model)")} value="0"/><Readout label={tr("Estimación media", "Mean estimation")} value={num(row.estimation,5)}/><Readout label={tr("Diferencia por optimización", "Optimization difference")} value={num(row.optimization,5)}/><Readout label={tr("Exceso total medio", "Mean total excess")} value={num(row.estimation+row.optimization,5)} emphasis/></>}>
    <LineChart height={260} series={[{name:tr("estimación", "estimation"),points:points('estimation'),color:'var(--viz-1)'},{name:tr("optimización", "optimization"),points:points('optimization'),color:'var(--viz-2)'},{name:tr("exceso total", "total excess"),points:total,color:'var(--viz-3)'}]} x={{label:'log₂ n',domain:[5,13]}} y={{label:tr("riesgo logístico en exceso", "excess logistic risk"),domain:[-.002,.025]}}/>
  </Widget>;
}
