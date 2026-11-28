import type { Locale } from '@/lib/i18n';
import { useWidgetLocale } from '@/widgets/kit/locale';
import {useState} from 'react';
import {Widget, Segmented, Slider, Readout, LineChart, num} from '@/widgets/kit';
import {klBern,inverseKl} from './math';
export default function KLInversion({ locale }: { locale?: Locale } = {}){
  const en = useWidgetLocale(locale) === 'en';
  const tr = (spanish: string, english: string) => en ? english : spanish;
  const [q,setQ]=useState(.02),[kl,setKL]=useState(100),[n,setN]=useState('10000'),N=Number(n),c=(kl+Math.log(2*Math.sqrt(N)/.05))/N,p=inverseKl(q,c),root=Math.min(1,q+Math.sqrt(c/2));
 return <Widget locale={locale} onReset={()=>{setQ(.02);setKL(100);setN('10000');}} hint={tr("La curva usa kl(q||p); la raíz se deriva por Pinsker de la misma desigualdad. δ=.05 y el error empírico es el del predictor aleatorizado.", "The curve uses kl(q||p); the square-root bound follows from the same inequality via Pinsker. δ=.05 and empirical error is that of the randomized predictor.")}
 controls={<><Slider label={tr("Error empírico q", "Empirical error q")} min={0} max={.5} step={.01} value={q} onChange={setQ} format={x=>num(x,2)}/><Slider label="KL(Q||P)" min={0} max={500} step={10} value={kl} onChange={setKL}/><Segmented label="n" value={n} onChange={setN} options={['1000','10000','60000'].map(value=>({value,label:value}))}/></>}
 readouts={<><Readout label={tr("Cota kl invertida", "Inverted kl bound")} value={num(p,4)} emphasis/><Readout label={tr("Cota raíz", "Square-root bound")} value={num(root,4)}/><Readout label={tr("Radio kl", "kl radius")} value={num(c,4)}/></>}>
 <LineChart height={250} series={[{name:'kl(q||p)',color:'var(--viz-1)',points:Array.from({length:101},(_,i)=>{const x=q+(1-q)*i/101;return [x,Math.min(.5,klBern(q,x))] as [number,number];})},{name:tr("radio", "radius"),color:'var(--viz-2)',dashed:true,points:[[q,Math.min(.5,c)],[1,Math.min(.5,c)]]}]} x={{label:'p',domain:[q,1]}} y={{label:tr("kl(q||p), recortada en .5", "kl(q||p), clipped at .5"),domain:[0,.5]}}/>
 </Widget>;
}
