import type { Locale } from '@/lib/i18n';
import { useWidgetLocale } from '@/widgets/kit/locale';
import {useState} from 'react';
import {Widget, Slider, Readout, LineChart, num} from '@/widgets/kit';
import {inverseKl} from './math';
const loss=(x:number)=>.35-.25*Math.exp(-((x-1)**2)/.08)-.20*Math.exp(-((x+1)**2)/.6);
function avg(mu:number,s:number){let a=0,z=0;for(let i=-40;i<=40;i++){const t=i/10,w=Math.exp(-t*t/2);a+=w*loss(mu+s*t);z+=w;}return a/z;}
export default function FlatPosterior({ locale }: { locale?: Locale } = {}){
  const en = useWidgetLocale(locale) === 'en';
  const tr = (spanish: string, english: string) => en ? english : spanish;
  const [mu,setMu]=useState(-1),[sigma,setSigma]=useState(.3),pstd=1.5,kl=Math.log(pstd/sigma)+(sigma*sigma+mu*mu)/(2*pstd*pstd)-.5,q=avg(mu,sigma),n=1000,c=(kl+Math.log(2*Math.sqrt(n)/.05))/n,bound=inverseKl(q,c);
 return <Widget locale={locale} onReset={()=>{setMu(-1);setSigma(.3);}} hint={tr("Paisaje sintético acotado, prior N(0,1.5²), posterior N(μ,σ²). La esperanza se aproxima por cuadratura truncada: la cifra es ilustrativa y no una certificación.", "Bounded synthetic landscape, prior N(0,1.5²), posterior N(μ,σ²). The expectation is approximated by truncated quadrature: the value is illustrative and not a certificate.")}
 controls={<><Slider label={tr("Media μ", "Mean μ")} min={-2} max={2} step={.1} value={mu} onChange={setMu} format={x=>num(x,1)}/><Slider label={tr("Desviación σ", "Standard deviation σ")} min={.05} max={1} step={.05} value={sigma} onChange={setSigma} format={x=>num(x,2)}/></>}
 readouts={<><Readout label={tr("KL gaussiana", "Gaussian KL")} value={num(kl,3)}/><Readout label={tr("Pérdida esperada aproximada", "Approximate expected loss")} value={num(q,3)}/><Readout label={tr("Cota ilustrativa", "Illustrative bound")} value={num(bound,3)} emphasis/></>}>
 <LineChart height={220} series={[{name:tr("paisaje de pérdida", "loss landscape"),color:'var(--viz-1)',points:Array.from({length:101},(_,i)=>{const x=-3+6*i/100;return [x,loss(x)] as [number,number];})},{name:tr("media posterior", "posterior mean"),color:'var(--viz-2)',dashed:true,points:[[mu,0],[mu,.5]]}]} x={{label:tr("parámetro", "parameter"),domain:[-3,3]}} y={{label:tr("pérdida", "loss"),domain:[0,.5]}}/><LineChart height={200} series={[{name:'prior',color:'var(--viz-3)',dashed:true,points:Array.from({length:121},(_,i)=>{const x=-3+6*i/120;return [x,Math.exp(-x*x/(2*pstd*pstd))/(pstd*Math.sqrt(2*Math.PI))] as [number,number];})},{name:'posterior',color:'var(--viz-2)',points:Array.from({length:121},(_,i)=>{const x=-3+6*i/120;return [x,Math.exp(-((x-mu)**2)/(2*sigma*sigma))/(sigma*Math.sqrt(2*Math.PI))] as [number,number];})}]} x={{label:tr("parámetro", "parameter"),domain:[-3,3]}} y={{label:tr("densidad", "density"),domain:[0,Math.max(1,1.1/(sigma*Math.sqrt(2*Math.PI)))]}}/>
 </Widget>;
}
