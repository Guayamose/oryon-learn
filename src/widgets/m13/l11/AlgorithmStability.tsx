import type { Locale } from '@/lib/i18n';
import { useWidgetLocale } from '@/widgets/kit/locale';
import {useState} from 'react';
import {Widget, Segmented, Readout, num} from '@/widgets/kit';
import data from './stability.json';
type Kind='all'|'knn'|'tree'|'linear';
export default function AlgorithmStability({ locale }: { locale?: Locale } = {}){
  const en = useWidgetLocale(locale) === 'en';
  const tr = (spanish: string, english: string) => en ? english : spanish;
  const displayName = (name: string) => en ? name.replace('árbol', 'tree').replace('libre', 'unrestricted').replace('logística', 'logistic') : name;
  const [kind,setKind]=useState<Kind>('all'),rows=data.filter(r=>kind==='all'||kind==='knn'&&r.name.includes('NN')||kind==='tree'&&r.name.includes('árbol')||kind==='linear'&&(r.name.includes('ridge')||r.name.includes('logística')));
 const scale=(v:number)=>70+v*600,vert=(v:number)=>260-v*600;
 return <Widget locale={locale} onReset={()=>setKind('all')} hint={tr("Cada punto promedia 100 muestras sintéticas independientes, con test separado de 1000. La estabilidad firmada y la brecha se evalúan con pérdida 0-1; una réplica finita no tiene por qué caer en la diagonal.", "Each point averages 100 independent synthetic samples with a separate 1000-point test set. Signed stability and the gap use 0-1 loss; a finite replica need not lie on the diagonal.")}
 controls={<Segmented label={tr("Algoritmo", "Algorithm")} value={kind} onChange={setKind} options={[{value:'all',label:tr("Todos", "All")},{value:'knn',label:'k-NN'},{value:'tree',label:tr("Árboles", "Trees")},{value:'linear',label:tr("Lineales", "Linear")}]}/>}
 readouts={<><Readout label={tr("Réplicas por algoritmo", "Replicates per algorithm")} value="100"/><Readout label={tr("Puntos visibles", "Visible points")} value={String(rows.length)} emphasis/></>}>
 <svg viewBox="0 0 420 330" style={{width:'100%'}} role="img" aria-label={tr("Brecha de generalización frente a estabilidad estimada", "Generalization gap versus estimated stability")}><line x1={scale(-.05)} y1={vert(-.05)} x2={scale(.4)} y2={vert(.4)} stroke="var(--viz-axis)" strokeDasharray="6 5"/>{[0,.2,.4].map(t=><g key={t}><text x={scale(t)} y="280" textAnchor="middle" fill="var(--ink-2)" fontSize="13">{num(t,1)}</text><text x="60" y={vert(t)+4} textAnchor="end" fill="var(--ink-2)" fontSize="13">{num(t,1)}</text></g>)}{rows.map(r=><circle key={r.name} cx={scale(r.replace)} cy={vert(r.gap)} r="6" fill="var(--viz-1)"><title>{`${displayName(r.name)}: ${tr("reemplazo", "replacement")} ${num(r.replace,3)}, ${tr("brecha", "gap")} ${num(r.gap,3)}`}</title></circle>)}<line x1="30" y1="260" x2="350" y2="260" stroke="var(--viz-axis)"/><line x1="70" y1="20" x2="70" y2="300" stroke="var(--viz-axis)"/><text x="100" y="320" fill="var(--ink-2)" fontSize="13">{tr("reemplazo firmado medio", "mean signed replacement")}</text><text x="75" y="16" fill="var(--ink-2)" fontSize="13">{tr("brecha media", "mean gap")}</text></svg><div style={{display:'grid',gap:3,fontSize:13,color:'var(--ink-2)'}}>{rows.map(r=><div key={r.name}>{displayName(r.name)}{tr(": reemplazo ", ": replacement ")}{num(r.replace,3)}{tr("; brecha ", "; gap ")}{num(r.gap,3)}</div>)}</div><p style={{color:'var(--ink-2)',fontSize:13}}>{tr("Las incertidumbres Monte Carlo se conservan en stability.json; algunos puntos pueden solaparse o caer fuera de la diagonal por ruido de estimación.", "Monte Carlo uncertainties are retained in stability.json; some points may overlap or fall off the diagonal due to estimation noise.")}</p>
 </Widget>;
}
