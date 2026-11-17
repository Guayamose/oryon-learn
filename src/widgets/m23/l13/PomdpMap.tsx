import {useState} from 'react';
import {Widget,Segmented,Readout} from '@/widgets/kit';

const descriptions:Record<string,string>={
  estado:'Los hechos y el estado de las herramientas existen fuera de la ventana del modelo; el agente no los observa íntegramente.',
  observacion:'Una herramienta devuelve un fragmento de texto; puede estar vacío, ser erróneo o reflejar solo parte del estado.',
  historial:'El historial reúne instrucciones, acciones y observaciones. Un contexto truncado conserva solo una parte.',
  politica:'El modelo elige una distribución sobre la siguiente acción o respuesta a partir del contexto que recibe.',
  accion:'El ejecutor valida y despacha la acción solicitada; una respuesta final termina el episodio.'
};
export default function PomdpMap(){
  const [component,setComponent]=useState('historial'),[truncate,setTruncate]=useState(false);
  return <Widget layout="bottom" hint="Ejemplo ficticio: la ventana es una representación parcial del historial, no una creencia bayesiana exacta sobre el estado oculto." onReset={()=>{setComponent('historial');setTruncate(false);}}
    controls={<><Segmented label="Componente" value={component} onChange={setComponent} options={[{value:'estado',label:'Estado'},{value:'observacion',label:'Observación'},{value:'historial',label:'Historial'},{value:'politica',label:'Política'},{value:'accion',label:'Acción'}]}/><label><input type="checkbox" checked={truncate} onChange={e=>setTruncate(e.target.checked)}/> Truncar observación antigua</label></>}
    readouts={<Readout label="¿Se conserva la ciudad de Mira?" value={truncate?'No':'Sí'}/> }>
    <div style={{padding:'1rem',color:'var(--ink)'}}><p><strong>{descriptions[component]}</strong></p><p>Pregunta: ¿en qué país trabaja Mira?</p><div style={{padding:'.75rem',borderRadius:6,background:'var(--surface-2)'}}><p style={{textDecoration:truncate?'line-through':'none',opacity:truncate?.5:1}}>Observación 1: Mira trabaja en Helsinki.</p><p>Observación 2: Helsinki está en Finlandia.</p></div><p>{truncate?'Si se pierde la primera observación, la segunda por sí sola no vincula a Mira con Helsinki.':'Las dos observaciones permiten combinar los hechos en este ejemplo.'}</p></div>
  </Widget>;
}
