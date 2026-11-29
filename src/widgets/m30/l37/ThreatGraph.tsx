import ThreatGraphEnglish from './ThreatGraph.english';
import { useWidgetLocale } from '@/widgets/kit/locale';
import type { Locale } from '@/lib/i18n';
import {useState} from 'react';
import {Widget,Readout} from '@/widgets/kit';

function ThreatGraphSpanish(){
  const [privateData,setPrivate]=useState(true),[untrusted,setUntrusted]=useState(true),[outbound,setOutbound]=useState(true),[code,setCode]=useState(false);
  const tri=privateData&&untrusted&&outbound;
  const items=[['Datos privados',privateData,setPrivate],['Contenido no confiable',untrusted,setUntrusted],['Comunicación externa',outbound,setOutbound],['Ejecución de código',code,setCode]] as const;
  return <Widget layout="bottom" hint="La coexistencia de capacidades señala una superficie de riesgo, no demuestra una explotación. También pueden existir otros canales no representados." onReset={()=>{setPrivate(true);setUntrusted(true);setOutbound(true);setCode(false);}}
    controls={<fieldset style={{border:0,margin:0,padding:0}}><legend>Capacidades</legend>{items.map(([label,value,set])=><label key={label} style={{display:'block',marginTop:6}}><input type="checkbox" checked={value} onChange={e=>set(e.target.checked)}/> {label}</label>)}</fieldset>}
    readouts={<><Readout label="Trifecta representada" value={tri?'Presente':'Incompleta'}/><Readout label="Permiso adicional" value={code?'Código habilitado':'Sin código'}/></>}>
    <div style={{display:'grid',gridTemplateColumns:'repeat(auto-fit,minmax(130px,1fr))',gap:8,padding:'1rem'}}>{items.map(([label,value])=><div key={label} style={{padding:'1rem',background:'var(--surface-2)',borderRadius:8,border:`1px solid ${value?'var(--viz-1)':'var(--axis)'}`,color:'var(--ink)'}}>{label}<br/><small>{value?'habilitado':'deshabilitado'}</small></div>)}</div>
    <p style={{padding:'0 1rem',color:'var(--ink-2)'}}>{tri?'Revisa si la salida y los destinatarios requieren esa combinación de permisos.':'Comprueba qué capacidad se ha restringido y qué tareas dejan de estar disponibles.'}</p>
  </Widget>;
}


export default function ThreatGraph({ locale }: { locale?: Locale } = {}) {
  const language = useWidgetLocale(locale);
  return language === 'en' ? <ThreatGraphEnglish /> : <ThreatGraphSpanish />;
}
