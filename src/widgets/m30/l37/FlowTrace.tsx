import FlowTraceEnglish from './FlowTrace.english';
import { useWidgetLocale } from '@/widgets/kit/locale';
import type { Locale } from '@/lib/i18n';
import {useState} from 'react';
import {Widget,Slider,Segmented,Readout} from '@/widgets/kit';

function FlowTraceSpanish(){
  const [step,setStep]=useState(0),[source,setSource]=useState('usuario');
  const steps=['Petición autorizada','Leer documento ficticio','Extraer un valor','Comprobar destino y lectores','Registrar decisión simulada'];
  const trusted=source==='usuario';
  return <Widget layout="bottom" hint="Ejemplo didáctico, no una ejecución real. Una salida derivada del documento conserva su procedencia aunque su texto parezca una dirección válida." onReset={()=>{setStep(0);setSource('usuario');}}
    controls={<><Slider label="Paso" min={0} max={4} step={1} value={step} onChange={setStep}/><Segmented label="Origen del destino" value={source} onChange={setSource} options={[{value:'usuario',label:'Usuario'},{value:'documento',label:'Documento'}]}/></>}
    readouts={<><Readout label="Paso" value={steps[step]}/><Readout label="Procedencia del destino" value={trusted?'Usuario':'No confiable'}/><Readout label="Decisión si se intenta enviar" value={trusted?'Permitido al lector autorizado':'Bloqueado'}/></>}>
    <ol style={{padding:'0 2rem',color:'var(--ink-2)'}}>{steps.map((text,i)=><li key={text} style={{padding:'.3rem',fontWeight:i===step?700:400,color:i===step?'var(--ink)':'var(--ink-2)'}}>{text}</li>)}</ol>
  </Widget>;
}


export default function FlowTrace({ locale }: { locale?: Locale } = {}) {
  const language = useWidgetLocale(locale);
  return language === 'en' ? <FlowTraceEnglish /> : <FlowTraceSpanish />;
}
