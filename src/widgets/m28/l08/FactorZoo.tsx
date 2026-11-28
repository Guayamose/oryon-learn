import type { Locale } from '@/lib/i18n';
import { useMemo, useState } from 'react';
import { Widget, Histogram, Select, Button, Readout } from '@/widgets/kit';
import { sampleZoo } from './zoo';
type Rule='t2'|'t3'|'bonf'|'bh';

/** Treinta decenas de contrastes con 20 alternativas conocidas en el generador. */
export default function FactorZoo({ locale = 'es' }: { locale?: Locale }) {
  const en = locale === 'en';
  const [seed,setSeed]=useState(28082),[rule,setRule]=useState<Rule>('t2');
  const samples=useMemo(()=>sampleZoo(seed),[seed]);
  const ps=samples.map(v=>v.p).sort((a,b)=>a-b);
  let bh=0; ps.forEach((p,i)=>{if(p<=.05*(i+1)/ps.length)bh=p;});
  const selected=samples.filter(v=>rule==='t2'?Math.abs(v.t)>2:rule==='t3'?Math.abs(v.t)>3:rule==='bonf'?v.p<=.05/300:bh>0&&v.p<=bh);
  const real=selected.filter(v=>v.truth).length, falseCount=selected.length-real;
  const lo=Math.min(-5,...samples.map(v=>v.t))-.1, hi=Math.max(7,...samples.map(v=>v.t))+.1;
  return <Widget locale={locale} layout="bottom" hint={en ? "The simulation gives us ground truth. Bonferroni controls the family-wise error rate. BH controls the false discovery rate under its assumptions." : "La verdad es conocida solo porque hemos simulado el experimento. Bonferroni controla errores familiares; BH controla FDR bajo sus hipótesis."} onReset={()=>{setSeed(28082);setRule('t2');}}
    controls={<><Select label={en ? "Selection rule" : "Regla de selección"} value={rule} onChange={setRule} options={[{value:'t2',label:'|t| > 2'},{value:'t3',label:'|t| > 3'},{value:'bonf',label:(en ? "Bonferroni 5%" : "Bonferroni 5 %")},{value:'bh',label:(en ? "Benjamini–Hochberg 5%" : "Benjamini-Hochberg 5 %")}]}/><Button onClick={()=>setSeed(seed+1)}>{en ? 'New simulation' : 'Nueva simulación'}</Button></>}
    readouts={<><Readout label={en ? "Selected" : "Seleccionados"} value={String(selected.length)}/><Readout label={en ? "True alternatives recovered" : "Alternativas recuperadas"} value={`${real} / 20`}/><Readout label={en ? "False discoveries" : "Falsos descubrimientos"} value={String(falseCount)}/></>}>
    <Histogram values={samples.map(v=>v.t)} bins={30} domain={[lo,hi]} height={250} x={{label:(en ? "t-statistic for each factor" : "Estadístico t de cada factor")}}/>
  </Widget>;
}
