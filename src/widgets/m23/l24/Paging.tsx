import {useState} from 'react';
import {Widget,Slider,Readout} from '@/widgets/kit';
import {pagingData} from './pagingData';

/** Estados producidos por funciones deterministas del laboratorio. */
export default function Paging({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
 const actions: Record<string,string> = { 'Inicio':'Start', 'Escribir preferencia':'Write preference', 'Escribir reunión':'Write meeting', 'Escribir ruta y desalojar la más antigua':'Write path and evict oldest', 'Buscar té en el archivo':'Search archive for tea', 'Cargar la preferencia':'Load preference', 'Actualizar la preferencia':'Update preference' };
  const [step,setStep]=useState(3),state=pagingData[step];
  return <Widget locale={locale} layout="bottom" hint={en ? "Move backward or forward through the trace; the synthetic example does not represent real model calls." : "Mueve la traza hacia atrás o adelante; el ejemplo sintético no representa llamadas reales de un modelo."} onReset={()=>setStep(3)}
    controls={<Slider label={en ? "Trace step" : "Paso de la traza"} value={step} min={0} max={pagingData.length-1} step={1} onChange={setStep}/>}
    readouts={<><Readout label={en ? "Core" : "Núcleo"} value={`${state.core.length}/2`}/><Readout label={en ? "Archive" : "Archivo"} value={String(state.archive.length)}/><Readout label={en ? "Pressure" : "Presión"} value={state.pressure?(en ? 'yes' : 'sí'):'no'}/></>}>
    <div style={{padding:'1rem',color:'var(--ink)'}}><p><strong>{en ? "Action:" : "Acción:"}</strong> {en ? (actions[state.action] ?? state.action) : state.action}</p>
      <div style={{display:'grid',gridTemplateColumns:'repeat(auto-fit,minmax(min(100%, 250px),1fr))',gap:'1rem'}}>
        <section><h4>{en ? "Main context" : "Contexto principal"}</h4>{state.core.length?<ul>{state.core.map(x=><li key={x.key} lang="es">{x.text}</li>)}</ul>:<p>{en ? "Empty" : "Vacío"}</p>}</section>
        <section><h4>{en ? "External archive" : "Archivo externo"}</h4>{state.archive.length?<ul>{state.archive.map(x=><li key={x.key} lang="es">{x.text}</li>)}</ul>:<p>{en ? "Empty" : "Vacío"}</p>}</section>
      </div>
      {state.found&&<p>{en ? "Search found" : "Búsqueda encontró"}: <span lang={state.found.length ? "es" : locale}>{state.found.join(", ")||(en ? "no memory" : "ningún recuerdo")}</span>.</p>}
      <p>{en ? "Loading an entry into a full core evicts the oldest. Updating changes the existing preference; it does not by itself erase other contradictory records. Memory texts and identifiers remain in their original Spanish." : "Al cargar una entrada con el núcleo lleno se desplaza la más antigua. La actualización cambia la preferencia existente; no borra por sí sola otros registros contradictorios."}</p>
    </div>
  </Widget>;
}
