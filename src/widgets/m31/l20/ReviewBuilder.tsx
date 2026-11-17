import { useState } from 'react';
import { Widget, Readout } from '@/widgets/kit';

/** Ayuda a formular una objeción verificable; no juzga su veracidad. */
export default function ReviewBuilder() {
  const [evidence,setEvidence]=useState(''); const [reason,setReason]=useState(''); const [action,setAction]=useState('');
  const missing=[!evidence.trim()&&'referencia concreta',!reason.trim()&&'por qué importa',!action.trim()&&'acción o pregunta'].filter(Boolean);
  const vague=/^(falta novedad|no convence|mala novedad|es débil)[.!\s]*$/i.test(reason.trim());
  const field=(label:string,value:string,set:(s:string)=>void)=><label style={{display:'block',marginBottom:'0.7rem'}}>{label}<textarea value={value} onChange={e=>set(e.target.value)} rows={2} style={{display:'block',width:'100%',minWidth:0,background:'var(--surface)',color:'var(--ink)',border:'1px solid var(--line)',padding:'0.5rem'}} /></label>;
  return <Widget layout="bottom" hint="Formula una debilidad concreta del paper enlazado en el texto. Comprueba la referencia antes de compararla con las revisiones públicas." onReset={()=>{setEvidence('');setReason('');setAction('');}} readouts={<Readout label="Campos por completar" value={String(missing.length)}/>}>
    {field('Sección, tabla o figura',evidence,setEvidence)}{field('Por qué importa',reason,setReason)}{field('Pregunta o acción concreta',action,setAction)}
    <p>{missing.length ? `Falta: ${missing.join(', ')}.` : vague ? 'La objeción parece vaga: explica qué afirmación afecta y por qué.' : 'Hay texto en los tres campos. El programa no verifica si la evidencia es correcta ni si la petición es justa.'}</p>
  </Widget>;
}
