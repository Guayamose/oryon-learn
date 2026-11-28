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
export default function BlindDiagnosis({ locale = 'es' }: { locale?: 'es' | 'en' }){
  const en = locale === 'en';
  const englishOptions:Record<string,string>={'':'Choose an intervention',init:'Fix initialization',rate:'Reduce rate',freeze:'Unfreeze layer',dead:'Restore inactive layer',activation:'Use ReLU',norm:'Add BatchNorm'};
  const englishExplanation:Record<string,string>={he_x3:'Scaled initialization produced large activations and the run had non-finite values.',lr_x10:'With tenfold η, the run had non-finite values; the original-rate condition uses the same initialization and batches.',congelada:'The third-layer matrix has no weight gradient and zero change: it is frozen.',muerta:'The third layer has zero activations in the batch and a zero-norm matrix; the update ratio is undefined.',sigmoide:'The deep network uses sigmoids and gradients vary greatly across layers; this is a clue, not a unique identification.'};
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
  return <Widget layout="bottom" hint={en ? 'Inspect the panel, try available interventions, and choose a hypothesis before revealing the condition.' : 'Observa el panel, ensaya intervenciones disponibles y elige una hipótesis antes de revelar la condición.'} onReset={()=>changeCase('0')}
    controls={<><Select label={en ? 'Hidden case' : 'Caso oculto'} value={String(caseIndex)} onChange={changeCase} options={cases.map((_,i)=>({value:String(i),label:`${en ? 'Case' : 'Caso'} ${i+1}`}))}/><Select label={en ? 'Intervention' : 'Intervención'} value={intervention} onChange={setIntervention} options={options.map(o=>({...o,label:en ? englishOptions[o.value] : o.label}))}/><Button onClick={tryIntervention} disabled={!intervention}>{en ? 'Try intervention' : 'Probar intervención'}</Button><Select label={en ? 'Hypothesis' : 'Hipótesis'} value={diagnosis} onChange={v=>{setDiagnosis(v);setRevealed(false);}} options={[{value:'',label:en ? 'Choose a hypothesis' : 'Elige una hipótesis'},...diagnoses.map(o=>({...o,label:en ? englishOptions[o.value] : o.label}))]}/><Button onClick={()=>setRevealed(true)} disabled={!diagnosis}>{en ? 'Reveal case' : 'Revelar caso'}</Button></>}
    readouts={<><Readout label={en ? 'Distinct interventions tried' : 'Intervenciones distintas intentadas'} value={String(chosen.length)}/><Readout label={en ? 'Observed initial loss' : 'Pérdida inicial observada'} value={baseline.training_loss===null?(en ? 'Non-finite' : 'No finita'):num(baseline.training_loss,4)}/>{comparison&&<Readout label={en ? 'Initial loss after intervention' : 'Pérdida inicial tras intervención'} value={comparison.training_loss===null?(en ? 'Non-finite' : 'No finita'):num(comparison.training_loss,4)}/>}</>}>
    <p style={{color:'var(--ink-2)',fontSize:'var(--text-sm)'}}>{en ? 'Hidden panel from a real test. Step 1 and five hidden matrices are shown. Some interventions lack paired runs and cannot be tested; panel shape alone does not prove a unique cause.' : 'Panel oculto de un ensayo real. Se muestran el paso 1 y las cinco matrices ocultas. Algunas intervenciones no tienen corrida emparejada y por eso no se pueden probar; una forma de panel no demuestra por sí sola una causa única.'}</p>
    {unavailable&&<p style={{color:'var(--ink-2)',fontSize:'var(--text-xs)'}}>{en ? 'No paired run exists for this intervention in the current case.' : 'No hay una corrida emparejada para esta intervención en el caso actual.'}</p>}
    <p style={{color:'var(--ink)',fontWeight:600,fontSize:'var(--text-sm)'}}>{en ? 'Before' : 'Antes'}</p><LayerPanel en={en} snapshot={baseline}/>
    {comparison&&<><p style={{color:'var(--ink)',fontWeight:600,fontSize:'var(--text-sm)'}}>{en ? 'After' : 'Después'}: {en ? englishOptions[active] : options.find(o=>o.value===active)?.label}</p><LayerPanel en={en} snapshot={comparison}/></>}
    {revealed&&<p style={{color:'var(--ink)',fontSize:'var(--text-sm)'}}><strong>{diagnosis===current.answer?(en ? 'Matches the recorded condition.' : 'Coincide con la condición registrada.'):(en ? 'The recorded condition was different.' : 'La condición registrada era otra.')}</strong> {en ? englishExplanation[current.id] : current.explanation}</p>}
    <p style={{color:'var(--ink-2)',fontSize:'var(--text-xs)'}}>{en ? 'Short Fashion-MNIST runs: same seed and batch indices; the panel compares step 1 with step 1. The control changes only the condition named in each case; BatchNorm is an additional intervention where measured. Bars are rescaled per histogram; the ratio is measured on weights and the gradient can be absent when a layer is frozen.' : 'Corridas cortas Fashion-MNIST: misma semilla e índices de lote; el panel compara pasos 1 con 1. El control cambia solo la condición mencionada en cada caso; BatchNorm es una intervención adicional en las corridas donde se midió. Las barras se reescalan por histograma; el cociente se mide sobre pesos y el gradiente puede faltar cuando la capa está congelada.'}</p>
  </Widget>;
}
