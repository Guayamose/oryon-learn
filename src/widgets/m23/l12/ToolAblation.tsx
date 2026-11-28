import {useEffect, useState} from 'react';
import {Widget, Select, Toggle, Readout, pct} from '@/widgets/kit';

type Row={size:number;opaque:boolean;ambiguous:boolean;similar:boolean;n:number;
 valid:number;correct_name:number;exact:number};
function valid(value:unknown):value is {conditions:Row[]}{
 if(!value || typeof value!=='object')return false;
 const data=value as {conditions?:unknown;metadata?:{model?:string;revision?:string;expected_sha256?:string[]}};
 if(data.metadata?.model!=='qwen2.5-7b-instruct-q4_k_m-00001-of-00002.gguf' ||
  data.metadata.revision!=='bb5d59e06d9551d752d08b292a50eb208b07ab1f' ||
  data.metadata.expected_sha256?.[0]!=='dfce12e3862a5283ccfb88221b48480e58745165de856439950d0f22590580db' ||
  data.metadata.expected_sha256?.[1]!=='539cf93f78e887edea1c04e2d7d8cdaca9d01dae9c9025bcb8accbe29df3d72a')return false;
 const rows=data.conditions;
 if(!Array.isArray(rows) || rows.length!==12)return false;
 const keys=new Set<string>();
 for(const x of rows){
  if(!x || ![8,60].includes(x.size) || x.n!==32 ||
   ['opaque','ambiguous','similar'].some(k=>typeof x[k]!=='boolean') || (x.size===8 && x.similar) ||
   ['valid','correct_name','exact'].some(k=>!Number.isFinite(x[k]) || x[k]<0 || x[k]>1))return false;
  keys.add(`${x.size}-${x.opaque}-${x.ambiguous}-${x.similar}`);
 }
 return keys.size===12;
}

/** Solo muestra el análisis completo de la ablación real; sin datos de ejemplo. */
export default function ToolAblation({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
 const [rows,setRows]=useState<Row[]|null>(null),[error,setError]=useState(false);
 const [size,setSize]=useState('8'),[opaque,setOpaque]=useState(false),[ambiguous,setAmbiguous]=useState(false),[similar,setSimilar]=useState(false);
 useEffect(()=>{
  let active=true;
  fetch('/data/m23/l12/ablation-analysis.json').then(r=>{if(!r.ok)throw new Error('missing');return r.json();})
   .then(data=>{if(!valid(data))throw new Error('invalid');if(active)setRows(data.conditions);})
   .catch(()=>{if(active)setError(true);});
  return ()=>{active=false};
 },[]);
 const row=rows?.find(r=>r.size===Number(size) && r.opaque===opaque && r.ambiguous===ambiguous && r.similar===(size==='60' && similar));
 const values=row?[[(en ? 'Valid' : 'Válida'),row.valid,'var(--viz-1)'],[(en ? 'Correct tool' : 'Herramienta correcta'),row.correct_name,'var(--viz-2)'],[(en ? 'Exact call' : 'Llamada exacta'),row.exact,'var(--viz-3)']] as const:[];
 return <Widget locale={locale} layout="bottom" hint={en ? "Compare names and descriptions in the same synthetic battery. Each bar includes parsing failures in its denominator." : "Compara nombres y descripciones en la misma batería sintética. Cada barra incluye los fallos de análisis en su denominador."}
  onReset={()=>{setSize('8');setOpaque(false);setAmbiguous(false);setSimilar(false);}}
  controls={<><Select label={en ? "Tools" : "Herramientas"} value={size} onChange={v=>{setSize(v);if(v==='8')setSimilar(false);}} options={[{value:'8',label:(en ? '8 tools' : '8 herramientas')},{value:'60',label:(en ? '60 tools' : '60 herramientas')}]}/>
   <Toggle label={en ? "Opaque names" : "Nombres opacos"} checked={opaque} onChange={setOpaque}/><Toggle label={en ? "Ambiguous descriptions" : "Descripciones ambiguas"} checked={ambiguous} onChange={setAmbiguous}/>
   {size==='60' && <Toggle label={en ? "Similar distractors" : "Distractores similares"} checked={similar} onChange={setSimilar}/>}</>}
  readouts={row?<Readout label={en ? "Requests" : "Peticiones"} value={String(row.n)}/>:undefined}>
  <div style={{padding:'1rem',color:'var(--ink)'}}>
   {!row?<p>{error?(en ? 'The full ablation is not yet available.' : 'La ablación completa todavía no está disponible.'):(en ? 'Loading analysis…' : 'Cargando análisis…')}</p>:
    <><p>{en ? "Qwen2.5-7B-Instruct Q4_K_M; one generation per request and condition, without repair." : "Qwen2.5-7B-Instruct Q4_K_M; una generación por petición y condición, sin reparación."}</p>
     {values.map(([label,value,color])=><div key={label} style={{marginBottom:'.8rem'}}>
      <div style={{display:'flex',justifyContent:'space-between',gap:'.5rem'}}><span>{label}</span><span>{pct(value)}</span></div>
      <div style={{height:16,background:'var(--surface-3)',borderRadius:4}}><div style={{width:`${100*value}%`,height:'100%',background:color,borderRadius:4}}/></div>
     </div>)}
     <p>{en ? "Requests share synthetic templates; generic descriptions may make some tools indistinguishable. This is not a measurement of real-world usage." : "Las peticiones comparten plantillas sintéticas; las descripciones genéricas pueden hacer indistinguibles algunas herramientas. No se trata de una medición de uso real."}</p></>}
  </div>
 </Widget>;
}
