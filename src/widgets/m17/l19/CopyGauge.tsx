import {useRef,useState} from 'react';
import {Widget,Button,Slider,Readout,num} from '@/widgets/kit';
import {getSession} from '@/lib/runtime/sessions';
import recorded from './copy-recorded.json';

type Step={output:string;p_gen:number;vocab:Record<string,number>;attention:number[];distribution:Record<string,number>};
type Trace={source:string[];output:string[];steps:Step[]};
export default function CopyGauge(){
  const [name,setName]=useState('Alba_Paz'),[number,setNumber]=useState('337'),[trace,setTrace]=useState<Trace>(recorded),[step,setStep]=useState(1);
  const [busy,setBusy]=useState(false),[message,setMessage]=useState('Ejemplo grabado: modelo entrenado 1 000 pasos en la tarea sintética.');const version=useRef(0);
  const current=trace.steps[step-1];
  async function query(){
    if(!/^[\p{L}_]{1,40}$/u.test(name)||!/^\d{1,5}$/.test(number)){setMessage('Usa un nombre de letras o guion bajo y un número de hasta cinco cifras.');return;}
    const id=++version.current;setBusy(true);setMessage('Consultando el modelo local...');
    try{
      const toChars=(s:string)=>JSON.stringify(Array.from(s).map(c=>c.codePointAt(0)));
      const code=`import json as _cg\n_cg_name=''.join(map(chr,${toChars(name)}))\n_cg_num=''.join(map(chr,${toChars(number)}))\nprint('COPY_JSON:'+_cg.dumps(pointer.translate([_cg_name,'tiene',_cg_num]),allow_nan=False))`;
      let output='',error='';const r=await getSession('local').run({code,onEvent:e=>{if(e.type==='stream'&&e.name==='stdout')output+=e.text;if(e.type==='error')error=`${e.ename}: ${e.evalue}`;}});
      if(!r.ok)throw new Error(error||'No se pudo consultar');const line=output.split('\n').find(x=>x.startsWith('COPY_JSON:'));if(!line)throw new Error('No llegó la distribución');
      const next=JSON.parse(line.slice('COPY_JSON:'.length)) as Trace;if(!next.steps.length)throw new Error('La ejecución no produjo pasos');
      if(id===version.current){setTrace(next);setStep(1);setMessage('Resultado del modelo de la sesión local; su calidad depende de los pasos ejecutados.');}
    }catch(e){if(id===version.current)setMessage(`No se pudo consultar: ${e instanceof Error?e.message:String(e)}. Ejecuta la celda local.`);}
    finally{if(id===version.current)setBusy(false);}
  }
  return <Widget layout="bottom" hint="El indicador es la probabilidad de generar; la copia suma las posiciones con el mismo token."
    onReset={()=>{version.current++;setBusy(false);setName('Alba_Paz');setNumber('337');setTrace(recorded);setStep(1);setMessage('Ejemplo grabado: modelo entrenado 1 000 pasos en la tarea sintética.');}}
    controls={<><label>Nombre <input value={name} onChange={e=>{version.current++;setBusy(false);setName(e.target.value);setMessage('Se muestra la consulta anterior; consulta la nueva entrada en el laboratorio.');}} style={{width:'100%'}}/></label><label>Número <input value={number} onChange={e=>{version.current++;setBusy(false);setNumber(e.target.value);setMessage('Se muestra la consulta anterior; consulta la nueva entrada en el laboratorio.');}} style={{width:'100%'}}/></label><Button disabled={busy} onClick={query}>{busy?'Consultando...':'Consultar modelo local'}</Button><Slider label="Paso" min={1} max={trace.steps.length} step={1} value={step} onChange={setStep}/></>}
    readouts={<><Readout label="p_gen" value={num(current.p_gen,4)}/><Readout label="Peso de copia" value={num(1-current.p_gen,4)}/><Readout label="Token emitido" value={current.output}/></>}>
    <div style={{padding:'1rem',minWidth:0}}><p role="status">{message}</p><p><strong>Fuente:</strong> {trace.source.join(' ')}<br/><strong>Salida:</strong> {trace.output.join(' ') || '(vacía)'}</p><div style={{height:12,background:'var(--viz-2)',borderRadius:4,overflow:'hidden'}}><div style={{height:'100%',width:`${(100*current.p_gen).toFixed(3)}%`,background:'var(--viz-1)'}}/></div><p>Azul: generación; naranja: copia. Distribución de vocabulario antes de mezclar:</p><p>{Object.entries(current.vocab).map(([word,p])=>`${word} ${num(p,3)}`).join(' · ')}</p><p>Atención de copia por posición: {trace.source.map((word,i)=>`${word} ${num(current.attention[i],3)}`).join(' · ')}.</p><p>Probabilidad final del token emitido: {num(current.distribution[current.output],4)}.</p></div>
  </Widget>;
}
