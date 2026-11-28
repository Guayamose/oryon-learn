import {useState} from 'react';
import {Widget, Slider, Toggle, Readout} from '@/widgets/kit';

/** Secuencia hipotética de localización y filtros; no representa una campaña empírica. */
export default function PatchPipeline({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
 const [step,setStep]=useState(0),[localization,setLocalization]=useState(true);
 // Cinco candidatos: verdad y resultados de dos tests en un modelo explícito.
 const candidates=localization?[
  {correct:true,regression:true,reproduction:true},{correct:true,regression:true,reproduction:true},
  {correct:false,regression:true,reproduction:false},{correct:false,regression:false,reproduction:false},
  {correct:false,regression:true,reproduction:true},
 ]:[{correct:false,regression:true,reproduction:false},{correct:false,regression:false,reproduction:false},
    {correct:false,regression:true,reproduction:false},{correct:false,regression:true,reproduction:false},
    {correct:false,regression:false,reproduction:false}];
 const survivors=candidates.filter(c=>step<2||c.regression).filter(c=>step<3||c.reproduction);
 const names=[(en ? 'Localization' : 'Localización'),(en ? 'Proposals' : 'Propuestas'),(en ? 'Regression tests' : 'Tests de regresión'),(en ? 'Reproduction test' : 'Test de reproducción')];
 return <Widget locale={locale} layout="bottom" hint={en ? "Advance through stages and change localization. Candidates and results belong to an explicit hypothetical model." : "Avanza por las etapas y cambia la localización. Los candidatos y resultados pertenecen a un modelo hipotético explícito."}
  onReset={()=>{setStep(0);setLocalization(true);}}
  controls={<><Slider label={en ? "Stage" : "Etapa"} min={0} max={3} step={1} value={step} onChange={setStep} format={v=>`${v+1} / 4`}/><Toggle label={en ? "Correct localization" : "Localización acertada"} checked={localization} onChange={setLocalization}/></>}
  readouts={<><Readout label={en ? "Stage" : "Etapa"} value={names[step]}/><Readout label={en ? "Candidates passing" : "Candidatos que pasan"} value={`${survivors.length} / 5`}/><Readout label={en ? "Correct among them" : "Correctos entre ellos"} value={String(survivors.filter(c=>c.correct).length)}/></>}>
  <div style={{padding:'1rem',color:'var(--ink)'}}><p>{en ? "This simulation fixes five candidates. Correct localization yields two correct candidates; an incorrect one also passes both filters. With incorrect localization none is correct." : "Esta simulación fija cinco candidatos. Con localización acertada hay dos correctos; un incorrecto también supera ambos filtros. Con localización equivocada ninguno es correcto."}</p>
   <div style={{display:'flex',gap:'.5rem',flexWrap:'wrap'}}>{candidates.map((c,i)=>{const passes=survivors.includes(c);return <span key={i} style={{padding:'.4rem .6rem',border:'1px solid var(--line)',borderRadius:4,background:passes?'var(--surface-2)':'var(--surface-sunken)'}}>#{i+1}: {passes?(en ? 'continues' : 'continúa'):(en ? 'discarded' : 'descartado')}</span>;})}</div>
   <p>{en ? "In a real evaluation each candidate’s correctness is unknown without an independent oracle; reproduction tests may have false positives or negatives." : "En una evaluación real no se conoce la corrección de cada candidato sin un oráculo independiente; el test de reproducción puede tener falsos positivos o negativos."}</p></div>
 </Widget>;
}
