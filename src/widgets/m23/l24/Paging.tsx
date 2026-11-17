import {useState} from 'react';
import {Widget,Slider,Readout} from '@/widgets/kit';
import {pagingData} from './pagingData';

/** Estados producidos por funciones deterministas del laboratorio. */
export default function Paging(){
  const [step,setStep]=useState(3),state=pagingData[step];
  return <Widget layout="bottom" hint="Mueve la traza hacia atrás o adelante; el ejemplo sintético no representa llamadas reales de un modelo." onReset={()=>setStep(3)}
    controls={<Slider label="Paso de la traza" value={step} min={0} max={pagingData.length-1} step={1} onChange={setStep}/>}
    readouts={<><Readout label="Núcleo" value={`${state.core.length}/2`}/><Readout label="Archivo" value={String(state.archive.length)}/><Readout label="Presión" value={state.pressure?'sí':'no'}/></>}>
    <div style={{padding:'1rem',color:'var(--ink)'}}><p><strong>Acción:</strong> {state.action}</p>
      <div style={{display:'grid',gridTemplateColumns:'repeat(auto-fit,minmax(min(100%, 250px),1fr))',gap:'1rem'}}>
        <section><h4>Contexto principal</h4>{state.core.length?<ul>{state.core.map(x=><li key={x.key}>{x.text}</li>)}</ul>:<p>Vacío</p>}</section>
        <section><h4>Archivo externo</h4>{state.archive.length?<ul>{state.archive.map(x=><li key={x.key}>{x.text}</li>)}</ul>:<p>Vacío</p>}</section>
      </div>
      {state.found&&<p>Búsqueda encontró: {state.found.join(', ')||'ningún recuerdo'}.</p>}
      <p>Al cargar una entrada con el núcleo lleno se desplaza la más antigua. La actualización cambia la preferencia existente; no borra por sí sola otros registros contradictorios.</p>
    </div>
  </Widget>;
}
