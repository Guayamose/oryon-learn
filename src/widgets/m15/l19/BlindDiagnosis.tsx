import { useState } from 'react';
import { Button, Readout, Select, Widget, num } from '@/widgets/kit';
import { LayerPanel, records } from './LayerPanel';

type Case={id:string;answer:string;explanation:string;interventions:Record<string,string>};
const cases:Case[]=[
  {id:'he_x3',answer:'init',explanation:'La inicialización escalada produjo activaciones grandes y la ejecución presentó valores no finitos.',interventions:{init:'control',norm:'he_x3_bn'}},
  {id:'lr_x10',answer:'rate',explanation:'Con η diez veces mayor, la ejecución presentó valores no finitos; la condición con η original usa la misma inicialización y lotes.',interventions:{rate:'control'}},
  {id:'congelada',answer:'freeze',explanation:'La matriz de la tercera capa no tiene gradiente de peso y su cambio es cero: está congelada.',interventions:{freeze:'control'}},
  {id:'muerta',answer:'dead',explanation:'La tercera capa tiene activaciones nulas en el lote y una matriz con norma cero; la razón de actualización queda indefinida.',interventions:{dead:'control'}},
  {id:'sigmoide',answer:'activation',explanation:'La red profunda usa sigmoides y sus gradientes varían mucho entre capas; esto es una pista, no una identificación única.',interventions:{activation:'control',norm:'sigmoide_bn'}},
];
const options=[{value:'',label:'Elige una intervención'}, {value:'init',label:'Corregir inicialización'},{value:'rate',label:'Reducir la tasa'},{value:'freeze',label:'Descongelar capa'},{value:'dead',label:'Restaurar capa inactiva'},{value:'activation',label:'Usar ReLU'},{value:'norm',label:'Añadir BatchNorm'}];
const diagnoses=options.filter(o=>o.value!==''&&o.value!=='norm');

/** Las intervenciones solo aparecen como resultados si existe una corrida emparejada. */
export default function BlindDiagnosis(){
  const [caseIndex,setCaseIndex]=useState(0);
  const [intervention,setIntervention]=useState('');
  const [chosen,setChosen]=useState<string[]>([]);
  const [active,setActive]=useState('');
  const [unavailable,setUnavailable]=useState(false);
  const [diagnosis,setDiagnosis]=useState('');
  const [revealed,setRevealed]=useState(false);
  const current=cases[caseIndex];
  const original=records.find(r=>r.id===current.id)!;
  const compared=active?records.find(r=>r.id===current.interventions[active]):undefined;
  const baseline=original.history[0], comparison=compared?.history[0];
  const available=intervention!==''&&Boolean(current.interventions[intervention]);
  function changeCase(value:string){setCaseIndex(Number(value));setIntervention('');setChosen([]);setActive('');setUnavailable(false);setDiagnosis('');setRevealed(false);}
  function tryIntervention(){if(intervention){setActive(available?intervention:'');setUnavailable(!available);if(!chosen.includes(intervention))setChosen([...chosen,intervention]);}}
  return <Widget layout="bottom" hint="Observa el panel, ensaya intervenciones disponibles y elige una hipótesis antes de revelar la condición." onReset={()=>changeCase('0')}
    controls={<><Select label="Caso oculto" value={String(caseIndex)} onChange={changeCase} options={cases.map((_,i)=>({value:String(i),label:`Caso ${i+1}`}))}/><Select label="Intervención" value={intervention} onChange={setIntervention} options={options}/><Button onClick={tryIntervention} disabled={!intervention}>Probar intervención</Button><Select label="Hipótesis" value={diagnosis} onChange={v=>{setDiagnosis(v);setRevealed(false);}} options={[{value:'',label:'Elige una hipótesis'},...diagnoses]}/><Button onClick={()=>setRevealed(true)} disabled={!diagnosis}>Revelar caso</Button></>}
    readouts={<><Readout label="Intervenciones distintas intentadas" value={String(chosen.length)}/><Readout label="Pérdida inicial observada" value={baseline.training_loss===null?'No finita':num(baseline.training_loss,4)}/>{comparison&&<Readout label="Pérdida inicial tras intervención" value={comparison.training_loss===null?'No finita':num(comparison.training_loss,4)}/>}</>}>
    <p style={{color:'var(--ink-2)',fontSize:'var(--text-sm)'}}>Panel oculto de un ensayo real. Se muestran el paso 1 y las cinco matrices ocultas. Algunas intervenciones no tienen corrida emparejada y por eso no se pueden probar; una forma de panel no demuestra por sí sola una causa única.</p>
    {unavailable&&<p style={{color:'var(--ink-2)',fontSize:'var(--text-xs)'}}>No hay una corrida emparejada para esta intervención en el caso actual.</p>}
    <p style={{color:'var(--ink)',fontWeight:600,fontSize:'var(--text-sm)'}}>Antes</p><LayerPanel snapshot={baseline}/>
    {comparison&&<><p style={{color:'var(--ink)',fontWeight:600,fontSize:'var(--text-sm)'}}>Después: {options.find(o=>o.value===active)?.label}</p><LayerPanel snapshot={comparison}/></>}
    {revealed&&<p style={{color:'var(--ink)',fontSize:'var(--text-sm)'}}><strong>{diagnosis===current.answer?'Coincide con la condición registrada.':'La condición registrada era otra.'}</strong> {current.explanation}</p>}
    <p style={{color:'var(--ink-2)',fontSize:'var(--text-xs)'}}>Corridas cortas Fashion-MNIST: misma semilla e índices de lote; el panel compara pasos 1 con 1. El control cambia solo la condición mencionada en cada caso; BatchNorm es una intervención adicional en las corridas donde se midió. Las barras se reescalan por histograma; el cociente se mide sobre pesos y el gradiente puede faltar cuando la capa está congelada.</p>
  </Widget>;
}
