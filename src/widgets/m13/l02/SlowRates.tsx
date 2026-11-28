import type { Locale } from '@/lib/i18n';
import { useWidgetLocale } from '@/widgets/kit/locale';
import { useState } from 'react';
import { Widget, Slider, Readout, LineChart, num } from '@/widgets/kit';
import data from './data.json';
export default function SlowRates({ locale }: { locale?: Locale } = {}){
  const en = useWidgetLocale(locale) === 'en';
  const tr = (spanish: string, english: string) => en ? english : spanish;
  const [i,setI]=useState(0), freq=[1,3,7][i];
  const rows=data.knn.filter(r=>r.freq===freq);
  const points=rows.map(r=>[Math.log2(r.n),r.risk] as [number,number]);
  return <Widget locale={locale} onReset={()=>setI(0)} hint={tr("Cada curva promedia 50 muestras independientes; la rejilla de test integra la pérdida condicional conocida.", "Each curve averages 50 independent samples; the test grid integrates the known conditional loss.")}
    controls={<Slider label={tr("Frecuencia de las regiones", "Region frequency")} min={0} max={2} step={1} value={i} onChange={setI} format={v=>String([1,3,7][v])}/>}
    readouts={<><Readout label={tr("Riesgo de Bayes", "Bayes risk")} value="0.100"/><Readout label={tr("Riesgo medio con n = 1024", "Mean risk with n = 1024")} value={num(rows[rows.length-1].risk,3)} emphasis/></>}>
    <LineChart height={260} series={[{name:'k-NN, k = ⌊√n⌋',points,color:'var(--viz-1)'},{name:'Bayes',points:[[5,.1],[10,.1]],color:'var(--viz-2)'}]} x={{label:'log₂ n',domain:[5,10]}} y={{label:tr("riesgo 0-1 medio", "mean 0-1 risk"),domain:[.08,.55]}}/>
  </Widget>;
}
