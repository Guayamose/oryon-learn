import type { Locale } from '@/lib/i18n';
import { english } from './translations';
import {useEffect,useState} from 'react';
import {Widget,num,useNarrow} from '@/widgets/kit';

type Metric={bits_per_byte:number;documents:number;bytes:number;tokens:number};
type Point={step:number;old:Metric;new:Metric;training_tokens:number};
type Run={seed:number;peak_lr:number;replay_fraction:number;history:Point[]};
type Report={quick:boolean;runs:Run[]};
const reports=import.meta.glob<Report>('./continual-report.json',{eager:true,import:'default'});

function Ready({data,locale='es'}:{data:Report;locale?:Locale}){
const en = locale === 'en'; const tr = (text: string) => en ? (english[text] ?? text) : text;

 const runs=data.runs.filter(r=>r.history.length>0);
 const peaks=Array.from(new Set(runs.map(r=>r.peak_lr))).sort((a,b)=>a-b);
 const replays=Array.from(new Set(runs.map(r=>r.replay_fraction))).sort((a,b)=>a-b);
 const [peak,setPeak]=useState(peaks[0]);const [replay,setReplay]=useState(replays[0]);
 const narrow=useNarrow();const selected=runs.filter(r=>r.peak_lr===peak&&r.replay_fraction===replay);
 const values=selected.flatMap(r=>r.history.flatMap(p=>[p.old.bits_per_byte,p.new.bits_per_byte])).filter(Number.isFinite);
 const lo=values.length?Math.min(...values):0;const hi=values.length?Math.max(...values):1;
 const pad=Math.max((hi-lo)*.12,.02);const ymin=lo-pad,ymax=hi+pad;
 const maxStep=Math.max(1,...selected.flatMap(r=>r.history.map(p=>p.step)));
 const x=(step:number)=>70+460*step/maxStep;const y=(v:number)=>245-190*(v-ymin)/(ymax-ymin);
 return <Widget locale={locale} layout="bottom" hint={tr("Elige una combinación medida y compara ambos dominios.")} onReset={()=>{setPeak(peaks[0]);setReplay(replays[0])}} controls={<>
  <label>{""}{tr("Pico de aprendizaje")}{" "}<select value={peak} onChange={e=>setPeak(Number(e.target.value))}>{peaks.map(p=><option key={p} value={p}>{p.toExponential(1)}</option>)}</select></label>
  <label>{""}{tr("Probabilidad de replay")}{" "}<select value={replay} onChange={e=>setReplay(Number(e.target.value))}>{replays.map(r=><option key={r} value={r}>{num(r*100,0)} %</option>)}</select></label>
 </>}>
  {selected.length===0?<p>{""}{tr("Esta combinación no se ha medido.")}{""}</p>:<>
   <svg viewBox="0 0 560 290" role="img" aria-label={tr("Bits por byte de validación por etapa de entrenamiento en dos dominios")} style={{display:'block',width:'100%',height:'auto'}}>
    {[0,.25,.5,.75,1].map(t=>{const v=ymin+(ymax-ymin)*t;return <g key={t}><line x1="70" x2="530" y1={y(v)} y2={y(v)} stroke="var(--line)"/><text x="62" y={y(v)+4} textAnchor="end" fill="var(--ink-2)" fontSize={narrow?22:12}>{num(v,2)}</text></g>})}
    {selected.flatMap(run=>(['old','new'] as const).map(domain=><g key={`${run.seed}-${domain}`}><polyline points={run.history.map(p=>`${x(p.step)},${y(p[domain].bits_per_byte)}`).join(' ')} fill="none" stroke={domain==='old'?'var(--viz-1)':'var(--viz-2)'} strokeWidth="3" strokeDasharray={domain==='old'?undefined:'7 4'}/>{run.history.map(p=><circle key={p.step} cx={x(p.step)} cy={y(p[domain].bits_per_byte)} r="4" fill={domain==='old'?'var(--viz-1)':'var(--viz-2)'}><title>{`${en ? "Seed " : "Semilla "}${run.seed}${en ? ", step " : ", paso "}${p.step}, ${num(p[domain].bits_per_byte,4)} bits/byte`}</title></circle>)}</g>))}
    <text x="70" y="270" textAnchor="middle" fill="var(--ink-2)" fontSize={narrow?22:12}>0</text><text x="530" y="270" textAnchor="middle" fill="var(--ink-2)" fontSize={narrow?22:12}>{maxStep}</text><text x="300" y="287" textAnchor="middle" fill="var(--ink-2)" fontSize={narrow?20:12}>{""}{tr("Actualizaciones · bits por byte de validación")}{""}</text>
   </svg>
   {selected.map(run=>{const first=run.history[0],last=run.history[run.history.length-1];return <p key={run.seed} style={{fontSize:'var(--text-sm)',color:'var(--ink)'}}>{""}{tr("Semilla")}{" "}{run.seed}{""}{tr(", bits/byte inicial → final: general")}{" "}{num(first.old.bits_per_byte,5)} → {num(last.old.bits_per_byte,5)}{""}{tr("; noticias")}{" "}{num(first.new.bits_per_byte,5)} → {num(last.new.bits_per_byte,5)}.</p>})}
   <p style={{fontSize:'var(--text-sm)',color:'var(--ink-2)'}}>{""}{tr("Línea continua: WikiText general. Línea discontinua: noticias de ciencia y tecnología. Cada línea es una semilla; los puntos son evaluaciones reales y se unen solo para facilitar la lectura.")}{""}</p>
   <p style={{fontSize:'var(--text-xs)',color:'var(--ink-2)'}}>{data.quick?tr("Prueba corta. "):tr("Ejecución completa. ")}{""}{tr("El replay se elige por documento: el porcentaje observado puede diferir. No se infiere una tendencia general a partir de estos puntos. Ambas métricas usan los bytes UTF-8 originales, sin padding ni truncar.")}{""}</p>
  </>}
 </Widget>;
}
export default function LrRewarmingSim({ locale = 'es' }: { locale?: Locale } = {}){
const en = locale === 'en'; const tr = (text: string) => en ? (english[text] ?? text) : text;
const [mounted,setMounted]=useState(false);useEffect(()=>setMounted(true),[]);const report=Object.values(reports)[0];if(!mounted)return <p>{""}{tr("Preparando las mediciones del entrenamiento continuo.")}{""}</p>;return report?.runs?.length?<Ready locale={locale} data={report}/>:<p>{""}{tr("La comparación de recalentamiento espera una ejecución real del laboratorio.")}{""}</p>}
