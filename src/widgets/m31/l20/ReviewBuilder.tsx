import type { Locale } from '@/lib/i18n';
import { english } from './translations';
import { useState } from 'react';
import { Widget, Readout } from '@/widgets/kit';

/** Ayuda a formular una objeción verificable; no juzga su veracidad. */
export default function ReviewBuilder({ locale = 'es' }: { locale?: Locale } = {}) {
const en = locale === 'en'; const tr = (text: string) => en ? (english[text] ?? text) : text;

  const [evidence,setEvidence]=useState(''); const [reason,setReason]=useState(''); const [action,setAction]=useState('');
  const missing=[!evidence.trim()&&tr("referencia concreta"),!reason.trim()&&tr("por qué importa"),!action.trim()&&tr("acción o pregunta")].filter(Boolean);
  const vague=/^(falta novedad|no convence|mala novedad|es débil|no novelty|unconvincing|weak)[.!\s]*$/i.test(reason.trim());
  const field=(label:string,value:string,set:(s:string)=>void)=><label style={{display:'block',marginBottom:'0.7rem'}}>{label}<textarea value={value} onChange={e=>set(e.target.value)} rows={2} style={{display:'block',width:'100%',minWidth:0,background:'var(--surface)',color:'var(--ink)',border:'1px solid var(--line)',padding:'0.5rem'}} /></label>;
  return <Widget locale={locale} layout="bottom" hint={tr("Formula una debilidad concreta del paper enlazado en el texto. Comprueba la referencia antes de compararla con las revisiones públicas.")} onReset={()=>{setEvidence('');setReason('');setAction('');}} readouts={<Readout label={tr("Campos por completar")} value={String(missing.length)}/>}>
    {field(tr("Sección, tabla o figura"),evidence,setEvidence)}{field(tr("Por qué importa"),reason,setReason)}{field(tr("Pregunta o acción concreta"),action,setAction)}
    <p>{missing.length ? `${en ? "Missing: " : "Falta: "}${missing.join(', ')}.` : vague ? tr("La objeción parece vaga: explica qué afirmación afecta y por qué.") : tr("Hay texto en los tres campos. El programa no verifica si la evidencia es correcta ni si la petición es justa.")}</p>
  </Widget>;
}
