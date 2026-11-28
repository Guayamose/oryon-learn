import type { Locale } from '@/lib/i18n';
import { english } from './translations';
import {useEffect,useState} from 'react';
import {Select,Widget,num,pct} from '@/widgets/kit';

type Measure={domain:{nats_per_token:number;assistant_tokens:number;examples:number};
 wiki:{bits_per_byte:number;utf8_bytes:number};arc:{accuracy:number;correct:number;total:number};gsm_accuracy?:{correct:number;total:number}};
type Config={mode:'lora'|'rslora'|'full';rank:number|null;lr:number};
type Run={config:Config;validation:Measure;training:{updates:number;processed_tokens:number;supervised_tokens:number;trainable_parameters:number;unique_examples_used:number;available_examples:number}};
type Data={identity:string;settings:{model:string;revision:string;quick:boolean;seed:number;ranks:number[];lrs:number[];alpha:number;updates:number;dtype:string};
 baseline:{val:Measure;test:Measure};runs:Run[];selected_test:Record<string,{config:Config;test:Measure}>;source_sha256:string};
const files=import.meta.glob<Data>('./hparam-data.json',{eager:true,import:'default'});
const data=Object.values(files)[0];
const lrLabel=(lr:number)=>lr.toExponential(0).replace('e-','×10⁻');
function Ready({report,locale='es'}:{report:Data;locale?:Locale}){
const en = locale === 'en'; const tr = (text: string) => en ? (english[text] ?? text) : text;

 const [mode,setMode]=useState<'lora'|'rslora'>('lora'),[metric,setMetric]=useState<'domain'|'wiki'>('domain');
 const [rank,setRank]=useState(String(report.settings.ranks[0])),[lr,setLr]=useState(String(report.settings.lrs[0]));
 const candidate=report.runs.find(x=>x.config.mode===mode&&x.config.rank===Number(rank)&&x.config.lr===Number(lr));
 const runs=report.runs.filter(x=>x.config.mode===mode),value=(run:Run)=>metric==='domain'?run.validation.domain.nats_per_token:run.validation.wiki.bits_per_byte;
 const values=runs.map(value),lo=Math.min(...values),hi=Math.max(...values),baseline=metric==='domain'?report.baseline.val.domain.nats_per_token:report.baseline.val.wiki.bits_per_byte;
 const chosen=report.selected_test[mode],full=report.selected_test.full;
 const reset=()=>{setMode('lora');setMetric('domain');setRank(String(report.settings.ranks[0]));setLr(String(report.settings.lrs[0]))};
 return <Widget locale={locale} layout="bottom" onReset={reset} hint={tr("Pulsa una casilla medida para ver sus métricas y presupuesto.")} controls={<>
  <Select label={tr("Escala")} value={mode} onChange={x=>setMode(x as 'lora'|'rslora')} options={[{value:'lora',label:'LoRA · α/r'},{value:'rslora',label:'rsLoRA · α/√r'}]}/>
  <Select label={tr("Métrica en validación")} value={metric} onChange={x=>setMetric(x as 'domain'|'wiki')} options={[{value:'domain',label:'GSM8K · NLL/token'},{value:'wiki',label:'WikiText · bits/byte'}]}/>
 </>} readouts={candidate?<><div><span>{""}{tr("Seleccionado")}{""}</span><br/><strong>r={rank} · η={lrLabel(Number(lr))}</strong></div><div><span>{""}{tr("Métrica en validación")}{""}</span><br/><strong>{num(value(candidate),4)}</strong></div><div><span>{""}{tr("Referencia base")}{""}</span><br/><strong>{num(baseline,4)}</strong></div></>:undefined}>
  <p style={{fontSize:'var(--text-sm)',color:'var(--ink-2)'}}>{""}{tr("Cada casilla procede de un ajuste distinto de")}{" "}{report.settings.model}{""}{tr(", revisión")}{" "}{report.settings.revision}; α={report.settings.alpha} {" "}{tr("permanece fijo. El color se recalcula dentro del panel mostrado: menor pérdida es más intensa. Compara los valores numéricos, no los tonos de dos paneles diferentes.")}{""}</p>
  <div style={{overflowX:'auto'}}><table style={{borderCollapse:'separate',borderSpacing:'.35rem',width:'100%',textAlign:'center'}}><thead><tr><th scope="col">{""}{tr("r / tasa")}{""}</th>{report.settings.lrs.map(x=><th scope="col" key={x}>{lrLabel(x)}</th>)}</tr></thead><tbody>{report.settings.ranks.map(r=><tr key={r}><th scope="row">{r}</th>{report.settings.lrs.map(eta=>{
   const run=runs.find(x=>x.config.rank===r&&x.config.lr===eta);if(!run)return <td key={eta}>{""}{tr("Sin medida")}{""}</td>;
   const v=value(run),intensity=hi===lo?20:5+35*(hi-v)/(hi-lo),selected=Number(rank)===r&&Number(lr)===eta;
   return <td key={eta}><button type="button" aria-pressed={selected} aria-label={`${en ? "rank " : "rango "}${r}${en ? ", rate " : ", tasa "}${lrLabel(eta)}${en ? ", value " : ", valor "}${num(v,4)}`} onClick={()=>{setRank(String(r));setLr(String(eta))}} style={{width:'100%',padding:'.65rem .35rem',cursor:'pointer',color:'var(--ink)',border:selected?'2px solid var(--ink)':'1px solid var(--line)',borderRadius:'.4rem',background:`color-mix(in srgb, var(--viz-1) ${intensity.toFixed(2)}%, var(--surface-2))`}}>{num(v,4)}</button></td>;
  })}</tr>)}</tbody></table></div>
  {candidate&&<p style={{fontSize:'var(--text-sm)',color:'var(--ink-2)'}}>{""}{tr("Selección:")}{" "}{candidate.training.updates} {" "}{tr("actualizaciones,")}{" "}{candidate.training.unique_examples_used} {en ? 'of' : 'de'} {candidate.training.available_examples} {" "}{tr("ejemplos disponibles,")}{" "}{candidate.training.processed_tokens} {" "}{tr("tokens procesados y")}{" "}{candidate.training.supervised_tokens} {" "}{tr("supervisados;")}{" "}{candidate.training.trainable_parameters} {" "}{tr("parámetros entrenables. Validación ARC-Easy:")}{" "}{candidate.validation.arc.correct}/{candidate.validation.arc.total} ({pct(candidate.validation.arc.accuracy,1)}{""}{tr("); resolución por cloze y suma de log-probabilidades.")}{""}</p>}
  {chosen&&full&&<p style={{fontSize:'var(--text-sm)',color:'var(--ink-2)'}}>{""}{tr("Test solo tras seleccionar por NLL en GSM8K de validación. Para")}{" "}{mode==='lora'?'LoRA':'rsLoRA'}, r={chosen.config.rank}, η={lrLabel(chosen.config.lr)}: NLL {num(chosen.test.domain.nats_per_token,4)} {" "}{tr("y WikiText")}{" "}{num(chosen.test.wiki.bits_per_byte,4)} {" "}{tr("bits/byte. Ajuste completo seleccionado: NLL")}{" "}{num(full.test.domain.nats_per_token,4)} {" "}{tr("y WikiText")}{" "}{num(full.test.wiki.bits_per_byte,4)} {" "}{tr("bits/byte. La base tiene")}{" "}{num(report.baseline.test.domain.nats_per_token,4)} {" "}{tr("y")}{" "}{num(report.baseline.test.wiki.bits_per_byte,4)}{""}{tr(", respectivamente. Aciertos GSM8K zero-shot:")}{" "}{chosen.test.gsm_accuracy?.correct}/{chosen.test.gsm_accuracy?.total} {" "}{tr("frente a")}{" "}{full.test.gsm_accuracy?.correct}/{full.test.gsm_accuracy?.total} {" "}{tr("del ajuste completo y")}{" "}{report.baseline.test.gsm_accuracy?.correct}/{report.baseline.test.gsm_accuracy?.total} {" "}{tr("de la base; ARC-Easy:")}{" "}{chosen.test.arc.correct}/{chosen.test.arc.total}, {full.test.arc.correct}/{full.test.arc.total} {" "}{tr("y")}{" "}{report.baseline.test.arc.correct}/{report.baseline.test.arc.total}.</p>}
  <p style={{fontSize:'var(--text-xs)',color:'var(--ink-2)',overflowWrap:'anywhere'}}>{""}{tr("Ejecución")}{" "}{report.settings.quick?tr("reducida"):tr("completa")}{""}{tr(", semilla")}{" "}{report.settings.seed}{""}{tr(", precisión")}{" "}{report.settings.dtype}{""}{tr(". GSM8K usa ejemplos distintos para entrenar, validar y probar; WikiText y ARC-Easy usan particiones separadas. Las primeras filas y una sola semilla no estiman la población del benchmark. Una pérdida menor en el dominio y un aumento de bits/byte general son indicadores parciales de aprendizaje y olvido, no una prueba causal ni una comparación completa de capacidades. El trabajo de")}{" "}<a href="https://arxiv.org/abs/2405.09673">{""}{tr("Biderman y colaboradores")}{""}</a> {" "}{tr("encuentra compromisos distintos según tarea y protocolo. SHA-256 del informe:")}{" "}<code>{report.source_sha256}</code>.</p>
 </Widget>;
}
export default function LoraHparamLandscape({ locale = 'es' }: { locale?: Locale } = {}){
const en = locale === 'en'; const tr = (text: string) => en ? (english[text] ?? text) : text;

 const [mounted,setMounted]=useState(false);useEffect(()=>setMounted(true),[]);
 if(!mounted)return <Widget locale={locale}><p>{""}{tr("Preparando el barrido medido.")}{""}</p></Widget>;
 return data?.runs?.length?<Ready locale={locale} report={data}/>:<Widget locale={locale}><p>{""}{tr("El barrido todavía no dispone de resultados medidos.")}{""}</p></Widget>;
}
