import type { Locale } from '@/lib/i18n';
import { useWidgetLocale } from '@/widgets/kit/locale';
import { useMemo, useState } from 'react';
import { Widget, Slider, Segmented, Readout, LineChart, rng, num } from '@/widgets/kit';
export default function ClassifierLottery({ locale }: { locale?: Locale } = {}){
  const en = useWidgetLocale(locale) === 'en';
  const tr = (spanish: string, english: string) => en ? english : spanish;
  const [n,setN]=useState(100),[logk,setLogk]=useState(2),k=10**logk,delta=.05;
  const [shown,setShown]=useState('both');
  const result=useMemo(()=>{
    const cdf=[2**(-n)];let p=cdf[0];
    for(let j=1;j<=n;j++){p*=((n-j+1)/j);cdf.push(Math.min(1,cdf[j-1]+p));}
    const g=rng(1304), samples:number[]=[];
    for(let r=0;r<600;r++){
      const u=-Math.expm1(Math.log1p(-g.uniform())/k);let lo=0,hi=n;
      while(lo<hi){const m=(lo+hi)>>1;if(cdf[m]>=u)hi=m;else lo=m+1;}samples.push(lo/n);
    }
    const bins=Array.from({length:21},(_,i)=>{const a=i/21,b=(i+1)/21;const v=samples.filter(x=>x>=a&&(x<b||i===20)).length/samples.length;return [[a,v],[b,v]] as [number,number][];}).flat();
    return {bins,mean:samples.reduce((a,b)=>a+b,0)/samples.length};
  },[n,k]);
  const single=Math.sqrt(Math.log(1/delta)/(2*n)),union=Math.sqrt(Math.log(k/delta)/(2*n));
  return <Widget locale={locale} onReset={()=>{setN(100);setLogk(2);setShown('both');}} hint={tr("600 repeticiones con semilla fija. Cada clasificador tiene pérdidas Bernoulli independientes de probabilidad 1/2; el mínimo se muestrea por su distribución exacta.", "600 repetitions with a fixed seed. Each classifier has independent Bernoulli losses with probability 1/2; the minimum is sampled from its exact distribution.")}
    controls={<><Slider label={tr("Tamaño n", "Sample size n")} min={20} max={500} step={20} value={n} onChange={setN}/><Slider label={tr("Número de clasificadores", "Number of classifiers")} min={0} max={4} step={1} value={logk} onChange={setLogk} format={v=>String(10**v)}/><Segmented label={tr("Umbrales mostrados", "Displayed thresholds")} value={shown} onChange={setShown} options={[{value:'both',label:tr('Ambos','Both')},{value:'single',label:tr('Una regla','One rule')},{value:'union',label:tr('Unión','Union')}]}/></>}
    readouts={<><Readout label={tr("Riesgo real", "True risk")} value="0.500"/><Readout label={tr("Mejor error medio observado", "Mean best observed error")} value={num(result.mean,3)}/><Readout label={tr("Margen unilateral de uno", "One-sided margin for one")} value={num(single,3)}/><Readout label={tr("Margen unilateral de la unión", "One-sided union margin")} value={num(union,3)} emphasis/></>}>
    <LineChart height={250} endDots={false} series={[{name:tr("frecuencia del mejor", "frequency of the best"),points:result.bins,color:'var(--viz-1)'},...(shown!=='union'?[{name:tr("umbral para uno", "threshold for one"),points:[[Math.max(0,.5-single),0],[Math.max(0,.5-single),1]] as [number,number][],color:'var(--viz-2)',dashed:true}]:[]),...(shown!=='single'?[{name:tr("umbral de unión", "union threshold"),points:[[Math.max(0,.5-union),0],[Math.max(0,.5-union),1]] as [number,number][],color:'var(--viz-3)',dashed:true}]:[])]} x={{label:tr("mínimo del error observado", "minimum observed error"),domain:[0,1]}} y={{label:tr("frecuencia por intervalo", "frequency per bin"),domain:[0,1]}}/>
  </Widget>;
}
