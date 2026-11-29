import ChainExplorationEnglish from './ChainExploration.english';
import { useWidgetLocale } from '@/widgets/kit/locale';
import type { Locale } from '@/lib/i18n';
import { useMemo, useState } from 'react';
import { Widget, Select, Segmented, Readout, Legend, num } from '@/widgets/kit';
import raw from './chain-data.json';

type Method = 'q'|'count'|'rmax'|'psrl'|'bootstrap';
type Depth = '4'|'6'|'8';
type Row = {steps:number;success:boolean};
const data=raw as Record<Method,Record<Depth,Row[]>>;
const names:Record<Method,string>={q:'Q-learning ε-greedy',count:'Bonus por conteos',rmax:'R-max simplificado',psrl:'PSRL',bootstrap:'Bootstrapped DQN'};
const allRows=Object.values(data).flatMap(depths=>Object.values(depths).flat());
const maximum=Math.max(...allRows.map(row=>row.steps));

/** Compara ejecuciones reales y hace visibles las observaciones censuradas. */
function ChainExplorationSpanish(){
  const [depth,setDepth]=useState<Depth>('6');
  const [method,setMethod]=useState<Method>('q');
  const [seed,setSeed]=useState(0);
  const rows=data[method][depth];
  const completed=useMemo(()=>rows.filter(x=>x.success).map(x=>x.steps).sort((a,b)=>a-b),[rows]);
  const median=completed.length ? (completed[Math.floor((completed.length-1)/2)]+completed[Math.floor(completed.length/2)])/2 : null;
  return <Widget hint="Selecciona una profundidad, un método y una barra. Los cortes no son tiempos de éxito." onReset={()=>{setDepth('6');setMethod('q');setSeed(0);}}
    controls={<><Segmented label="Número de decisiones" value={depth} onChange={setDepth} options={[{value:'4',label:'4'},{value:'6',label:'6'},{value:'8',label:'8'}]} /><Select label="Método" value={method} onChange={setMethod} options={(Object.keys(names) as Method[]).map(value=>({value,label:names[value]}))} /><Select label="Semilla" value={String(seed)} onChange={v=>setSeed(Number(v))} options={rows.map((_,i)=>({value:String(i),label:`Semilla ${i}`}))} /></>}
    readouts={<><Readout label="Éxitos en 20 semillas" value={`${completed.length} / 20`} /><Readout label="Mediana solo de éxitos" value={median===null?'sin éxitos':num(median,1)} /><Readout label={`Semilla ${seed}`} value={`${rows[seed].success?'llegó':'censura'}: ${rows[seed].steps} pasos`} /><Readout label="Corte" value="500 episodios" /></>}>
    <Legend items={[{label:'Primera llegada',color:'var(--viz-1)',kind:'area'},{label:'Sin llegada al corte',color:'var(--viz-8)',kind:'area'}]} />
    <div style={{padding:'.5rem .5rem 0',color:'var(--ink-2)',fontSize:'var(--text-xs)'}}>Pasos hasta llegada o corte. Altura logarítmica común; máximo de la escala: {maximum} pasos.</div>
    <div style={{display:'grid',gridTemplateColumns:'repeat(20,minmax(0,1fr))',gap:2,alignItems:'end',height:150,padding:'.7rem .5rem .1rem'}}>
      {rows.map((row,i)=><button key={i} type="button" onClick={()=>setSeed(i)} aria-label={`Semilla ${i}: ${row.success?'llegó':'censurada'}, ${row.steps} pasos`} aria-pressed={seed===i} style={{height:'100%',minWidth:0,padding:0,display:'flex',alignItems:'end',border:seed===i?'1px solid var(--ink-2)':'1px solid transparent',background:'transparent',cursor:'pointer'}}>
        <span style={{display:'block',width:'100%',height:`${Number(Math.max(2,100*Math.log1p(row.steps)/Math.log1p(maximum)).toFixed(3))}%`,background:row.success?'var(--viz-1)':'var(--viz-8)',borderRadius:'3px 3px 0 0'}} />
      </button>)}
    </div>
    <div style={{display:'flex',justifyContent:'space-between',padding:'0 .5rem .4rem',color:'var(--ink-2)',fontSize:'var(--text-xs)'}}><span>Semilla 0</span><span>Semilla 19</span></div>
  </Widget>;
}


export default function ChainExploration({ locale }: { locale?: Locale } = {}) {
  const language = useWidgetLocale(locale);
  return language === 'en' ? <ChainExplorationEnglish /> : <ChainExplorationSpanish />;
}
