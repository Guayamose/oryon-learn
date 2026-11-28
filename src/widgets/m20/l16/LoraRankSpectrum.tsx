import type { Locale } from '@/lib/i18n';
import { english } from './translations';
import {useEffect,useState} from 'react';
import {LineChart,Select,Slider,Widget,num,pct} from '@/widgets/kit';
import type {Series} from '@/widgets/kit';

type Run={rank:number;alpha:number;scale:number;updates:number;supervised_tokens:number;trainable_parameters:number;
 validation:{nats_per_token:number;assistant_tokens:number};singular_values:Record<string,Record<string,number[]>>};
type Report={model:string;revision:string;quick:boolean;seed:number;layers:number[];full_sft_updates:number;lora_updates:number;
 baseline:{nats_per_token:number};full_validation:{nats_per_token:number};full_singular_values:Record<string,Record<string,number[]>>;
 checkpoint_sha256:string;source_report_sha256:string;training_packs_sha256:string;lora_runs:Run[]};
const files=import.meta.glob<Report>('./spectrum-data.json',{eager:true,import:'default'});
const data=Object.values(files)[0];
const names:Record<string,string>={q:'Atención · q',k:'Atención · k',v:'Atención · v',o:'Atención · salida',up:'MLP · up',down:'MLP · down'};
const energy=(values:number[],r:number)=>{
 const total=values.reduce((s,v)=>s+v*v,0);
 return total===0?null:values.slice(0,r).reduce((s,v)=>s+v*v,0)/total;
};
const norm=(values:number[])=>Math.sqrt(values.reduce((s,v)=>s+v*v,0));

function Ready({report,locale='es'}:{report:Report;locale?:Locale}){
const en = locale === 'en'; const tr = (text: string) => en ? (english[text] ?? text) : text;

 const firstLayer=String(report.layers[0]),firstRank=String(report.lora_runs[0].rank);
 const [layer,setLayer]=useState(firstLayer),[matrix,setMatrix]=useState('q'),[rank,setRank]=useState(firstRank),[keep,setKeep]=useState(8);
 const full=report.full_singular_values[layer]?.[matrix]??[],run=report.lora_runs.find(x=>String(x.rank)===rank)??report.lora_runs[0];
 const lora=run.singular_values[layer]?.[matrix]??[],captured=energy(full,keep),fullNorm=norm(full),loraNorm=norm(lora);
 const maxPoints=Math.min(64,full.length);
 const normalized=(values:number[])=>values.slice(0,maxPoints).map((v,i)=>[i+1,values[0]>0?v/values[0]:0] as [number,number]);
 const series:Series[]=[{name:tr("Ajuste completo · σᵢ/σ₁"),points:normalized(full),color:'var(--viz-1)'},
  {name:`LoRA r=${run.rank} · σᵢ/σ₁`,points:normalized(lora),color:'var(--viz-2)'}];
 const reset=()=>{setLayer(firstLayer);setMatrix('q');setRank(firstRank);setKeep(8)};
 return <Widget locale={locale} layout="bottom" onReset={reset} hint={tr("Elige capa, matriz y rango entrenado; contrasta energía y pérdida reservada.")} controls={<>
  <Select label={tr("Capa medida")} value={layer} onChange={setLayer} options={report.layers.map(x=>({value:String(x),label:String(x)}))}/>
  <Select label={tr("Matriz")} value={matrix} onChange={setMatrix} options={Object.entries(names).map(([value,label])=>({value,label:tr(label)}))}/>
  <Select label={tr("Rango LoRA entrenado")} value={rank} onChange={setRank} options={report.lora_runs.map(x=>({value:String(x.rank),label:`r = ${x.rank}`}))}/>
  <Slider label={tr("Componentes del ajuste completo")} value={keep} min={1} max={64} step={1} onChange={setKeep}/>
 </>} readouts={<>
  <div><span>{""}{tr("Energía completa en")}{" "}{keep} {" "}{tr("componentes")}{""}</span><br/><strong>{captured===null?tr("no definida"):pct(captured,1)}</strong></div>
  <div><span>{""}{tr("Norma completa / LoRA")}{""}</span><br/><strong>{num(fullNorm,5)} / {num(loraNorm,5)}</strong></div>
  <div><span>{""}{tr("NLL LoRA en validación")}{""}</span><br/><strong>{num(run.validation.nats_per_token,4)} nats/token</strong></div>
 </>}>
  <p style={{fontSize:'var(--text-sm)',color:'var(--ink-2)'}}>{""}{tr("SVD de ΔW = W ajustada − W base y del producto BA de LoRA entrenado por separado, en")}{" "}{report.model}{""}{tr(", revisión")}{" "}{report.revision}{""}{tr(". Se muestran los primeros")}{" "}{maxPoints} {" "}{tr("valores de cada espectro, divididos por su propio máximo; las normas absolutas aparecen abajo. El recorte de SVD del ajuste completo es la mejor aproximación en norma de Frobenius para esa matriz, no una predicción automática del rendimiento.")}{""}</p>
  {full.length&&lora.length?<LineChart series={series} x={{label:tr("índice singular"),domain:[1,Math.max(2,maxPoints)]}} y={{label:'σᵢ / σ₁',domain:[0,1]}} height={260} hover/>:<p>{""}{tr("No hay valores singulares para esta selección.")}{""}</p>}
  <p style={{fontSize:'var(--text-sm)',color:'var(--ink-2)'}}>{""}{tr("La energía acumulada divide la suma de los cuadrados de los primeros")}{" "}{keep} {" "}{tr("valores singulares del ajuste completo por la suma de todos sus cuadrados. Si ΔW es cero, la proporción no está definida. La curva LoRA muestra sus")}{" "}{run.rank} {" "}{tr("valores obtenidos de BA, no una truncación de la matriz del ajuste completo; su rango máximo es")}{" "}{run.rank}.</p>
  <p style={{fontSize:'var(--text-sm)',color:'var(--ink-2)'}}>{""}{tr("NLL de la misma reserva: base")}{" "}{num(report.baseline.nats_per_token,4)}{""}{tr(", ajuste completo")}{" "}{num(report.full_validation.nats_per_token,4)} {" "}{tr("y LoRA")}{" "}{num(run.validation.nats_per_token,4)} {" "}{tr("nats por token supervisado. LoRA:")}{" "}{run.updates} {" "}{tr("actualizaciones,")}{" "}{run.supervised_tokens} {" "}{tr("tokens supervisados, α=")}{""}{run.alpha}, α/r={num(run.scale,1)}, {run.trainable_parameters} {" "}{tr("parámetros entrenables. Ajuste completo:")}{" "}{report.full_sft_updates} {" "}{tr("actualizaciones.")}{""}</p>
  <p style={{fontSize:'var(--text-xs)',color:'var(--ink-2)',overflowWrap:'anywhere'}}>{""}{tr("Ejecución")}{" "}{report.quick?tr("reducida"):tr("completa")}{""}{tr(", semilla")}{" "}{report.seed}{""}{tr("; se comparan los paquetes registrados en l15 y la misma reserva.")}{" "}{report.quick?tr("Solo se midieron las capas indicadas y, si el checkpoint completo usó más pasos, los presupuestos difieren."):''} {" "}{tr("Una tarea, un ajuste y una semilla no justifican una regla universal sobre el rango. El trabajo")}{" "}<a href="https://arxiv.org/abs/2106.09685">{""}{tr("original de LoRA")}{""}</a> {" "}{tr("advierte que la utilidad de rangos pequeños depende de la tarea. SHA-256 del checkpoint:")}{" "}<code>{report.checkpoint_sha256}</code>.</p>
 </Widget>;
}
export default function LoraRankSpectrum({ locale = 'es' }: { locale?: Locale } = {}){
const en = locale === 'en'; const tr = (text: string) => en ? (english[text] ?? text) : text;

 const [mounted,setMounted]=useState(false);useEffect(()=>setMounted(true),[]);
 if(!mounted)return <Widget locale={locale}><p>{""}{tr("Preparando los espectros medidos.")}{""}</p></Widget>;
 return data?.layers?.length&&data.lora_runs?.length?<Ready locale={locale} report={data}/>:<Widget locale={locale}><p>{""}{tr("El laboratorio aún no ha exportado espectros medidos.")}{""}</p></Widget>;
}
