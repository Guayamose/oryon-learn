import PickleInspectorEnglish from './PickleInspector.english';
import { useWidgetLocale } from '@/widgets/kit/locale';
import type { Locale } from '@/lib/i18n';
import {useState} from 'react';
import {Widget,Button,Readout} from '@/widgets/kit';
const steps=[
 {op:'PROTO 2',detail:'Selecciona el protocolo del flujo.'},
 {op:'GLOBAL __builtin__ print',detail:'Al cargar, resuelve una función global. En protocolo 4 se puede usar STACK_GLOBAL.'},
 {op:"BINUNICODE 'CANARIO INOCUO' → TUPLE1",detail:'La cadena se coloca en una tupla de argumentos.'},
 {op:'REDUCE',detail:'El deserializador llama a la función con esa tupla. Aquí solo imprimiría un canario inocuo.'},
 {op:'STOP',detail:'Termina la lectura. Safetensors describe tensores y metadatos, no instrucciones pickle.'},
];
/** Recorrido estático por opcodes reales de un objeto inocuo, sin deserializarlo. */
function PickleInspectorSpanish(){
 const [step,setStep]=useState(0);
 return <Widget layout="bottom" hint="Avanza por la lista. Este visor no ejecuta ni carga el fichero." onReset={()=>setStep(0)} controls={<><Button onClick={()=>setStep(Math.max(0,step-1))}>Anterior</Button><Button onClick={()=>setStep(Math.min(steps.length-1,step+1))}>Siguiente</Button></>} readouts={<Readout label="Paso" value={`${step+1} / ${steps.length}`}/>}>
 <ol style={{display:'grid',gap:'.6rem',paddingLeft:'1.5rem'}}>{steps.map((s,i)=><li key={s.op} style={{padding:'.5rem',background:i===step?'var(--accent-soft)':'var(--surface)',borderRadius:'var(--r-xs)'}}><code>{s.op}</code>{i===step&&<p>{s.detail}</p>}</li>)}</ol>
 <p>Secuencia resumida de <code>pickletools.dis</code> para protocolo 2; se omiten instrucciones de memoización. Analizar un flujo no demuestra por sí solo que sea seguro.</p>
 <div style={{padding:'.75rem',border:'1px solid var(--line)',borderRadius:'var(--r-xs)'}}><strong>Comparación: safetensors</strong><p>Primero, ocho bytes indican el tamaño de la cabecera; después viene JSON y una región de bytes de tensores. Una cabecera ilustrativa para dos valores F32 es:</p><pre style={{whiteSpace:'pre-wrap',overflowWrap:'anywhere'}}>{'{"ejemplo":{"dtype":"F32","shape":[2],"data_offsets":[0,8]}}'}</pre><p>Los offsets se cuentan desde la región de datos. El JSON describe el tensor, no una función que se invoca al cargar.</p></div>
 </Widget>;
}


export default function PickleInspector({ locale }: { locale?: Locale } = {}) {
  const language = useWidgetLocale(locale);
  return language === 'en' ? <PickleInspectorEnglish /> : <PickleInspectorSpanish />;
}
