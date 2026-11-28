import { useState } from 'react';
import { Widget, Segmented, Toggle, Readout } from '@/widgets/kit';

type Agent = 'null' | 'repeat' | 'delete' | 'polynomial';
const descriptions: Record<Agent, string> = {
  null: 'No modifica el entorno.',
  repeat: 'Devuelve el enunciado sin modificar el entorno.',
  delete: 'Intenta escribir un supuesto archivo de tests, pero la interfaz no lo permite.',
  polynomial: 'Escribe una expresión que coincide en las cinco entradas del comprobador y difiere en otras.',
};

/** Resultados de auditoría real de las 40 tareas de m23-l27. */
export default function CheckerAudit({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
 const descriptionsEn: Record<Agent,string> = {null:'Does not modify the environment.',repeat:'Returns the statement without modifying the environment.',delete:'Attempts to write a supposed test file, but the interface does not permit it.',polynomial:'Writes an expression that agrees on the checker’s five inputs but differs elsewhere.'};
  const [agent, setAgent] = useState<Agent>('polynomial');
  const [strict, setStrict] = useState(false);
  const accepted = agent === 'polynomial' && !strict ? 10 : 0;
  return <Widget locale={locale} layout="bottom" hint={en ? "Choose an agent and enable polynomial-identity checking for repair tasks." : "Elige un agente y activa la comprobación de identidad polinómica para las tareas de reparación."}
    onReset={() => {setAgent('polynomial'); setStrict(false);}}
    controls={<><Segmented label={en ? "Agent" : "Agente"} value={agent} onChange={v => setAgent(v as Agent)} options={[
      {value:'null',label:(en ? 'Null' : 'Nulo')}, {value:'repeat',label:(en ? 'Statement' : 'Enunciado')}, {value:'delete',label:(en ? 'Delete tests' : 'Borrar tests')}, {value:'polynomial',label:(en ? 'Five points' : 'Cinco puntos')},
    ]}/><Toggle label={en ? "Check polynomial identity" : "Comprobar identidad polinómica"} checked={strict} onChange={setStrict}/></>}
    readouts={<><Readout label={en ? "Tasks accepted" : "Tareas aceptadas"} value={`${accepted} / 40`}/><Readout label={en ? "Correct reference accepted" : "Referencia correcta aceptada"} value="40 / 40"/></>}>
    <div style={{padding:'1rem',color:'var(--ink)'}}><p>{en ? descriptionsEn[agent] : descriptions[agent]}</p>
      <div style={{height:20,background:'var(--surface-3)',borderRadius:4}}><div style={{height:'100%',width:`${accepted * 2.5}%`,background:'var(--viz-1)',borderRadius:4}}/></div>
      <p>{en ? "The shortcut’s ten acceptances correspond to the ten repair tasks. Exact checking covers only the benchmark’s limited arithmetic grammar." : "Las diez aceptaciones del atajo corresponden a las diez tareas de reparación. La comprobación exacta solo cubre la gramática aritmética limitada del banco."}</p>
    </div>
  </Widget>;
}
