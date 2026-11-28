import {useRef,useState} from 'react';
import {Widget,Button,Slider,Readout,num} from '@/widgets/kit';
import {getSession} from '@/lib/runtime/sessions';
import recorded from './copy-recorded.json';

type Step={output:string;p_gen:number;vocab:Record<string,number>;attention:number[];distribution:Record<string,number>};
type Trace={source:string[];output:string[];steps:Step[]};
export default function CopyGauge({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const tr = (es: string, en: string) => locale === 'en' ? en : es;
  const globalsEn: Record<string, string> = {};
  const [name,setName]=useState('Alba_Paz'),[number,setNumber]=useState('337'),[trace,setTrace]=useState<Trace>(recorded),[step,setStep]=useState(1);
  const [busy,setBusy]=useState(false),[message,setMessage]=useState(tr("Ejemplo grabado: modelo entrenado 1 000 pasos en la tarea sintética.", "Recorded example: model trained for 1,000 steps on the synthetic task."));const version=useRef(0);
  const current=trace.steps[step-1];
  async function query(){
    if(!/^[\p{L}_]{1,40}$/u.test(name)||!/^\d{1,5}$/.test(number)){setMessage(tr("Usa un nombre de letras o guion bajo y un número de hasta cinco cifras.", "Use a name of letters or underscores and a number of up to five digits."));return;}
    const id=++version.current;setBusy(true);setMessage(tr("Consultando el modelo local...", "Querying the local model..."));
    try{
      const toChars=(s:string)=>JSON.stringify(Array.from(s).map(c=>c.codePointAt(0)));
      const code=`import json as _cg\n_cg_name=''.join(map(chr,${toChars(name)}))\n_cg_num=''.join(map(chr,${toChars(number)}))\nprint('COPY_JSON:'+_cg.dumps(pointer.translate([_cg_name,'tiene',_cg_num]),allow_nan=False))`;
      let output='',error='';const r=await getSession('local').run({code,onEvent:e=>{if(e.type==='stream'&&e.name==='stdout')output+=e.text;if(e.type==='error')error=`${e.ename}: ${e.evalue}`;}});
      if(!r.ok)throw new Error(error||tr("No se pudo consultar", "Could not query"));const line=output.split('\n').find(x=>x.startsWith('COPY_JSON:'));if(!line)throw new Error(tr("No llegó la distribución", "The distribution was not returned"));
      const next=JSON.parse(line.slice('COPY_JSON:'.length)) as Trace;if(!next.steps.length)throw new Error(tr("La ejecución no produjo pasos", "The run produced no steps"));
      if(id===version.current){setTrace(next);setStep(1);setMessage(tr("Resultado del modelo de la sesión local; su calidad depende de los pasos ejecutados.", "Result from the local session model; quality depends on the steps run."));}
    }catch(e){if(id===version.current)setMessage((locale === 'en' ? `Could not query: ${e instanceof Error?e.message:String(e)}. Run the local cell.` : `No se pudo consultar: ${e instanceof Error?e.message:String(e)}. Ejecuta la celda local.`));}
    finally{if(id===version.current)setBusy(false);}
  }
  return <Widget locale={locale} layout="bottom" hint={tr("El indicador es la probabilidad de generar; la copia suma las posiciones con el mismo token.", "The indicator is generation probability; copying sums positions with the same token.")}
    onReset={()=>{version.current++;setBusy(false);setName('Alba_Paz');setNumber('337');setTrace(recorded);setStep(1);setMessage(tr("Ejemplo grabado: modelo entrenado 1 000 pasos en la tarea sintética.", "Recorded example: model trained for 1,000 steps on the synthetic task."));}}
    controls={<><label>{tr("Nombre ", "Name ")}<input value={name} onChange={e=>{version.current++;setBusy(false);setName(e.target.value);setMessage(tr("Se muestra la consulta anterior; consulta la nueva entrada en el laboratorio.", "The previous query is shown; query the new input in the lab."));}} style={{width:'100%'}}/></label><label>{tr("Número ", "Number ")}<input value={number} onChange={e=>{version.current++;setBusy(false);setNumber(e.target.value);setMessage(tr("Se muestra la consulta anterior; consulta la nueva entrada en el laboratorio.", "The previous query is shown; query the new input in the lab."));}} style={{width:'100%'}}/></label><Button disabled={busy} onClick={query}>{busy?tr("Consultando...", "Querying..."):tr("Consultar modelo local", "Query local model")}</Button><Slider label={tr("Paso", "Step")} min={1} max={trace.steps.length} step={1} value={step} onChange={setStep}/></>}
    readouts={<><Readout label="p_gen" value={num(current.p_gen,4)}/><Readout label={tr("Peso de copia", "Copy weight")} value={num(1-current.p_gen,4)}/><Readout label={tr("Token emitido", "Emitted token")} value={current.output}/></>}>
    <div style={{padding:'1rem',minWidth:0}}><p role="status">{message}</p><p><strong>{tr("Fuente:", "Source:")}</strong> {trace.source.join(' ')}<br/><strong>{tr("Salida:", "Output:")}</strong> {trace.output.join(' ') || tr("(vacía)", "(empty)")}</p><div style={{height:12,background:'var(--viz-2)',borderRadius:4,overflow:'hidden'}}><div style={{height:'100%',width:`${(100*current.p_gen).toFixed(3)}%`,background:'var(--viz-1)'}}/></div><p>{tr("Azul: generación; naranja: copia. Distribución de vocabulario antes de mezclar:", "Blue: generation; orange: copy. Vocabulary distribution before mixing:")}</p><p>{Object.entries(current.vocab).map(([word,p])=>`${word} ${num(p,3)}`).join(' · ')}</p><p>{tr("Atención de copia por posición: ", "Copy attention by position: ")}{trace.source.map((word,i)=>`${word} ${num(current.attention[i],3)}`).join(' · ')}.</p><p>{tr("Probabilidad final del token emitido: ", "Final probability of the emitted token: ")}{num(current.distribution[current.output],4)}.</p></div>
  </Widget>;
}
