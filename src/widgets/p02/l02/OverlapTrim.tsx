import { useState } from 'react';
import { Widget, Slider, Readout, Histogram, BarChart } from '@/widgets/kit';
import result from './nsw_results.json';
import type { Locale } from '@/lib/i18n';

export default function OverlapTrim({ locale = 'es' }: { locale?: Locale }){const english=locale==='en';const [threshold,setThreshold]=useState(0);const row=result.trim_curve.find(x=>Math.abs(x.threshold-threshold)<1e-9)!;
 const treated=result.psid_propensity.treated.filter(e=>e>=threshold&&e<=1-threshold);const controls=result.psid_propensity.controls.filter(e=>e>=threshold&&e<=1-threshold);
 return <Widget layout="bottom" hint={english?'NSW treated sample and PSID; selection uses estimated propensity and changes the population. AIPW is recalculated for each threshold, without bands for the curve.':'Muestra NSW tratado y PSID; la selección usa propensity estimado y modifica la población. AIPW se vuelve a calcular para cada umbral, sin bandas para la curva.'} onReset={()=>setThreshold(0)} controls={<Slider label={english?'Symmetric threshold':'Umbral simétrico'} value={threshold} min={0} max={.2} step={.05} onChange={setThreshold}/>} readouts={<><Readout label={english?'Treated retained':'Tratados retenidos'} value={String(row.treated)}/><Readout label={english?'Controls retained':'Controles retenidos'} value={String(row.controls)}/><Readout label={english?'Control ESS':'ESS de controles'} value={row.ess.toFixed(1)}/><Readout label={english?'Weighted mean |SMD|':'Media |SMD| ponderada'} value={row.mean_abs_smd.toFixed(3)}/></>}>
 <p>{english?'Estimated propensity: retained treated units':'Propensity estimado: tratados retenidos'}</p><Histogram values={treated} bins={20} domain={[0,1]} density x={{label:'Propensity'}} height={150} color="var(--viz-1)"/>
 <p>{english?'Estimated propensity: retained controls':'Propensity estimado: controles retenidos'}</p><Histogram values={controls} bins={20} domain={[0,1]} density x={{label:'Propensity'}} height={150} color="var(--viz-2)"/>
 <BarChart data={[{label:'ATT AIPW',value:row.aipw},{label:english?'Experimental benchmark':'Benchmark experimental',value:result.benchmark.estimate}]} y={{label:english?'1978 dollars':'Dólares de 1978'}} height={190}/>
 <p>{english?'Experimental benchmark: ':'Referencia experimental: '}{result.benchmark.estimate.toFixed(0)} {english?'dollars; percentile bootstrap interval ':'dólares; intervalo bootstrap percentil '}{result.benchmark.interval.map(x=>x.toFixed(0)).join(english?' to ':' a ')}. {english?'Comparison after trimming is descriptive: the retained ATT may concern a different population. Densities are normalized by group.':'Comparar tras recorte es descriptivo: el ATT retenido puede ser otra población. Las densidades se normalizan por grupo.'}</p>
 </Widget>;
}
