import type { Locale } from '@/lib/i18n';
import { useWidgetLocale } from '@/widgets/kit/locale';
import { useState } from 'react';
import { Widget, Slider, Readout, LineChart, num } from '@/widgets/kit';
function nreq(k:number,eps:number,delta:number){return Math.ceil(Math.log(2*k/delta)/(2*eps*eps));}
export default function UnionCost({ locale }: { locale?: Locale } = {}){
  const en = useWidgetLocale(locale) === 'en';
  const tr = (spanish: string, english: string) => en ? english : spanish;
  const [eps,setEps]=useState(.05),[power,setPower]=useState(2),[delta,setDelta]=useState(.05), k=10**power;
  const points=Array.from({length:41},(_,i)=>[i/10,nreq(10**(i/10),eps,delta)] as [number,number]);
  const ymax=Math.ceil(points[40][1]/100)*100;
  return <Widget locale={locale} onReset={()=>{setEps(.05);setPower(2);setDelta(.05);}} hint={tr("La familia de candidatos se fija antes de mirar el test. La cota dibujada es bilateral y válida simultáneamente.", "The candidate family is fixed before inspecting the test set. The displayed bound is two-sided and holds simultaneously.")}
    controls={<><Slider label={tr("Precisión ε", "Accuracy ε")} min={.02} max={.2} step={.01} value={eps} onChange={setEps} format={v=>num(v,2)}/><Slider label={tr("Número de candidatos", "Number of candidates")} min={0} max={4} step={1} value={power} onChange={setPower} format={v=>String(10**v)}/><Slider label={tr("Probabilidad de fallo δ", "Failure probability δ")} min={.01} max={.2} step={.01} value={delta} onChange={setDelta} format={v=>num(v,2)}/></>}
    readouts={<><Readout label={tr("Candidatos", "Candidates")} value={String(k)}/><Readout label={tr("n suficiente", "sufficient n")} value={String(nreq(k,eps,delta))} emphasis/><Readout label={tr("n con un candidato", "n with one candidate")} value={String(nreq(1,eps,delta))}/></>}>
    <LineChart height={250} marker={power} series={[{name:tr("muestra suficiente", "sufficient sample"),points,color:'var(--viz-1)'}]} x={{label:tr("log₁₀ número de candidatos", "log₁₀ number of candidates"),domain:[0,4]}} y={{label:tr("n suficiente", "sufficient n"),domain:[0,ymax]}}/>
  </Widget>;
}
