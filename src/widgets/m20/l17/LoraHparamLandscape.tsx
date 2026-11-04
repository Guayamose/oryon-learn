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
function Ready({report}:{report:Data}){
 const [mode,setMode]=useState<'lora'|'rslora'>('lora'),[metric,setMetric]=useState<'domain'|'wiki'>('domain');
 const [rank,setRank]=useState(String(report.settings.ranks[0])),[lr,setLr]=useState(String(report.settings.lrs[0]));
 const candidate=report.runs.find(x=>x.config.mode===mode&&x.config.rank===Number(rank)&&x.config.lr===Number(lr));
 const runs=report.runs.filter(x=>x.config.mode===mode),value=(run:Run)=>metric==='domain'?run.validation.domain.nats_per_token:run.validation.wiki.bits_per_byte;
 const values=runs.map(value),lo=Math.min(...values),hi=Math.max(...values),baseline=metric==='domain'?report.baseline.val.domain.nats_per_token:report.baseline.val.wiki.bits_per_byte;
 const chosen=report.selected_test[mode],full=report.selected_test.full;
 const reset=()=>{setMode('lora');setMetric('domain');setRank(String(report.settings.ranks[0]));setLr(String(report.settings.lrs[0]))};
 return <Widget layout="bottom" onReset={reset} hint="Pulsa una casilla medida para ver sus métricas y presupuesto." controls={<>
  <Select label="Escala" value={mode} onChange={x=>setMode(x as 'lora'|'rslora')} options={[{value:'lora',label:'LoRA · α/r'},{value:'rslora',label:'rsLoRA · α/√r'}]}/>
  <Select label="Métrica en validación" value={metric} onChange={x=>setMetric(x as 'domain'|'wiki')} options={[{value:'domain',label:'GSM8K · NLL/token'},{value:'wiki',label:'WikiText · bits/byte'}]}/>
 </>} readouts={candidate?<><div><span>Seleccionado</span><br/><strong>r={rank} · η={lrLabel(Number(lr))}</strong></div><div><span>Métrica en validación</span><br/><strong>{num(value(candidate),4)}</strong></div><div><span>Referencia base</span><br/><strong>{num(baseline,4)}</strong></div></>:undefined}>
  <p style={{fontSize:'var(--text-sm)',color:'var(--ink-2)'}}>Cada casilla procede de un ajuste distinto de {report.settings.model}, revisión {report.settings.revision}; α={report.settings.alpha} permanece fijo. El color se recalcula dentro del panel mostrado: menor pérdida es más intensa. Compara los valores numéricos, no los tonos de dos paneles diferentes.</p>
  <div style={{overflowX:'auto'}}><table style={{borderCollapse:'separate',borderSpacing:'.35rem',width:'100%',textAlign:'center'}}><thead><tr><th scope="col">r / tasa</th>{report.settings.lrs.map(x=><th scope="col" key={x}>{lrLabel(x)}</th>)}</tr></thead><tbody>{report.settings.ranks.map(r=><tr key={r}><th scope="row">{r}</th>{report.settings.lrs.map(eta=>{
   const run=runs.find(x=>x.config.rank===r&&x.config.lr===eta);if(!run)return <td key={eta}>Sin medida</td>;
   const v=value(run),intensity=hi===lo?20:5+35*(hi-v)/(hi-lo),selected=Number(rank)===r&&Number(lr)===eta;
   return <td key={eta}><button type="button" aria-pressed={selected} aria-label={`rango ${r}, tasa ${lrLabel(eta)}, valor ${num(v,4)}`} onClick={()=>{setRank(String(r));setLr(String(eta))}} style={{width:'100%',padding:'.65rem .35rem',cursor:'pointer',color:'var(--ink)',border:selected?'2px solid var(--ink)':'1px solid var(--line)',borderRadius:'.4rem',background:`color-mix(in srgb, var(--viz-1) ${intensity.toFixed(2)}%, var(--surface-2))`}}>{num(v,4)}</button></td>;
  })}</tr>)}</tbody></table></div>
  {candidate&&<p style={{fontSize:'var(--text-sm)',color:'var(--ink-2)'}}>Selección: {candidate.training.updates} actualizaciones, {candidate.training.unique_examples_used} de {candidate.training.available_examples} ejemplos disponibles, {candidate.training.processed_tokens} tokens procesados y {candidate.training.supervised_tokens} supervisados; {candidate.training.trainable_parameters} parámetros entrenables. Validación ARC-Easy: {candidate.validation.arc.correct}/{candidate.validation.arc.total} ({pct(candidate.validation.arc.accuracy,1)}); resolución por cloze y suma de log-probabilidades.</p>}
  {chosen&&full&&<p style={{fontSize:'var(--text-sm)',color:'var(--ink-2)'}}>Test solo tras seleccionar por NLL en GSM8K de validación. Para {mode==='lora'?'LoRA':'rsLoRA'}, r={chosen.config.rank}, η={lrLabel(chosen.config.lr)}: NLL {num(chosen.test.domain.nats_per_token,4)} y WikiText {num(chosen.test.wiki.bits_per_byte,4)} bits/byte. Ajuste completo seleccionado: NLL {num(full.test.domain.nats_per_token,4)} y WikiText {num(full.test.wiki.bits_per_byte,4)} bits/byte. La base tiene {num(report.baseline.test.domain.nats_per_token,4)} y {num(report.baseline.test.wiki.bits_per_byte,4)}, respectivamente. Aciertos GSM8K zero-shot: {chosen.test.gsm_accuracy?.correct}/{chosen.test.gsm_accuracy?.total} frente a {full.test.gsm_accuracy?.correct}/{full.test.gsm_accuracy?.total} del ajuste completo y {report.baseline.test.gsm_accuracy?.correct}/{report.baseline.test.gsm_accuracy?.total} de la base; ARC-Easy: {chosen.test.arc.correct}/{chosen.test.arc.total}, {full.test.arc.correct}/{full.test.arc.total} y {report.baseline.test.arc.correct}/{report.baseline.test.arc.total}.</p>}
  <p style={{fontSize:'var(--text-xs)',color:'var(--ink-2)',overflowWrap:'anywhere'}}>Ejecución {report.settings.quick?'reducida':'completa'}, semilla {report.settings.seed}, precisión {report.settings.dtype}. GSM8K usa ejemplos distintos para entrenar, validar y probar; WikiText y ARC-Easy usan particiones separadas. Las primeras filas y una sola semilla no estiman la población del benchmark. Una pérdida menor en el dominio y un aumento de bits/byte general son indicadores parciales de aprendizaje y olvido, no una prueba causal ni una comparación completa de capacidades. El trabajo de <a href="https://arxiv.org/abs/2405.09673">Biderman y colaboradores</a> encuentra compromisos distintos según tarea y protocolo. SHA-256 del informe: <code>{report.source_sha256}</code>.</p>
 </Widget>;
}
export default function LoraHparamLandscape(){
 const [mounted,setMounted]=useState(false);useEffect(()=>setMounted(true),[]);
 if(!mounted)return <Widget><p>Preparando el barrido medido.</p></Widget>;
 return data?.runs?.length?<Ready report={data}/>:<Widget><p>El barrido todavía no dispone de resultados medidos.</p></Widget>;
}
