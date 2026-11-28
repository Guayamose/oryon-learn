import {useState} from 'react';
import {Widget,Segmented,Readout} from '@/widgets/kit';

const descriptions:Record<string,string>={
  estado:'Los hechos y el estado de las herramientas existen fuera de la ventana del modelo; el agente no los observa íntegramente.',
  observacion:'Una herramienta devuelve un fragmento de texto; puede estar vacío, ser erróneo o reflejar solo parte del estado.',
  historial:'El historial reúne instrucciones, acciones y observaciones. Un contexto truncado conserva solo una parte.',
  politica:'El modelo elige una distribución sobre la siguiente acción o respuesta a partir del contexto que recibe.',
  accion:'El ejecutor valida y despacha la acción solicitada; una respuesta final termina el episodio.'
};
export default function PomdpMap({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const englishDescriptions: Record<string,string> = { estado: 'Facts and tool state exist outside the model window; the agent cannot observe them fully.', observacion: 'A tool returns a fragment of text; it may be empty, incorrect, or reflect only part of the state.', historial: 'The history collects instructions, actions, and observations. A truncated context keeps only part of it.', politica: 'The model chooses a distribution over the next action or answer from its received context.', accion: 'The executor validates and dispatches the requested action; a final answer ends the episode.' };
  const [component,setComponent]=useState('historial'),[truncate,setTruncate]=useState(false);
  return <Widget locale={locale} layout="bottom" hint={en ? "Fictional example: the window is a partial history representation, not an exact Bayesian belief about hidden state." : "Ejemplo ficticio: la ventana es una representación parcial del historial, no una creencia bayesiana exacta sobre el estado oculto."} onReset={()=>{setComponent('historial');setTruncate(false);}}
    controls={<><Segmented label={en ? "Component" : "Componente"} value={component} onChange={setComponent} options={[{value:'estado',label:(en ? 'State' : 'Estado')},{value:'observacion',label:(en ? 'Observation' : 'Observación')},{value:'historial',label:(en ? 'History' : 'Historial')},{value:'politica',label:(en ? 'Policy' : 'Política')},{value:'accion',label:(en ? 'Action' : 'Acción')}]}/><label><input type="checkbox" checked={truncate} onChange={e=>setTruncate(e.target.checked)}/> {en ? "Truncate old observation" : "Truncar observación antigua"}</label></>}
    readouts={<Readout label={en ? "Is Mira’s city retained?" : "¿Se conserva la ciudad de Mira?"} value={truncate?'No':(en ? 'Yes' : 'Sí')}/> }>
    <div style={{padding:'1rem',color:'var(--ink)'}}><p><strong>{en ? englishDescriptions[component] : descriptions[component]}</strong></p><p>{en ? "Question: In which country does Mira work?" : "Pregunta: ¿en qué país trabaja Mira?"}</p><div style={{padding:'.75rem',borderRadius:6,background:'var(--surface-2)'}}><p style={{textDecoration:truncate?'line-through':'none',opacity:truncate?.5:1}}>{en ? "Observation 1: Mira works in Helsinki." : "Observación 1: Mira trabaja en Helsinki."}</p><p>{en ? "Observation 2: Helsinki is in Finland." : "Observación 2: Helsinki está en Finlandia."}</p></div><p>{truncate?(en ? 'If the first observation is lost, the second alone does not link Mira to Helsinki.' : 'Si se pierde la primera observación, la segunda por sí sola no vincula a Mira con Helsinki.'):(en ? 'Both observations allow the facts to be combined in this example.' : 'Las dos observaciones permiten combinar los hechos en este ejemplo.')}</p></div>
  </Widget>;
}
