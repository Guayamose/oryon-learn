import type { Locale } from '@/lib/i18n';
import { english } from './translations';
import { useState } from 'react';
import { Widget, Toggle } from '@/widgets/kit';

/** Compara rejilla completa y presentación tabular con alineación decimal. */
export default function Booktabs({ locale = 'es' }: { locale?: Locale } = {}) {
const en = locale === 'en'; const tr = (text: string) => en ? (english[text] ?? text) : text;

  const [vertical,setVertical]=useState(true); const [rules,setRules]=useState(false); const [aligned,setAligned]=useState(false);
  const rows=[['A','8.2'],['B','12.35'],['C','9.04']];
  return <Widget locale={locale} layout="bottom" hint={tr("Retira líneas verticales, conserva reglas esenciales y alinea decimales. Son valores ficticios.")} onReset={()=>{setVertical(true);setRules(false);setAligned(false);}} controls={<><Toggle label={tr("Líneas verticales")} checked={vertical} onChange={setVertical}/><Toggle label={tr("Solo reglas esenciales")} checked={rules} onChange={setRules}/><Toggle label={tr("Alinear decimales")} checked={aligned} onChange={setAligned}/></>}>
    <table style={{borderCollapse:'collapse',width:'100%',fontVariantNumeric:'tabular-nums'}}><thead><tr>{[tr("Método"),tr("Puntuación")].map(x=><th key={x} style={{borderLeft:vertical?'1px solid var(--line)':'none',borderRight:vertical?'1px solid var(--line)':'none',borderTop:'1px solid var(--line-strong)',borderBottom:'2px solid var(--line-strong)',padding:'0.4rem'}}>{x}</th>)}</tr></thead><tbody>{rows.map(([m,v],i)=><tr key={m}><td style={{borderLeft:vertical?'1px solid var(--line)':'none',borderRight:vertical?'1px solid var(--line)':'none',borderBottom:!rules||i===rows.length-1?'1px solid var(--line)':'none',padding:'0.4rem'}}>{m}</td><td style={{borderLeft:vertical?'1px solid var(--line)':'none',borderRight:vertical?'1px solid var(--line)':'none',borderBottom:!rules||i===rows.length-1?'1px solid var(--line)':'none',padding:'0.4rem',textAlign:aligned?'right':'left'}}>{aligned ? <span style={{display:'inline-grid',gridTemplateColumns:'3ch 3ch'}}><span style={{textAlign:'right'}}>{v.split('.')[0]}</span><span style={{textAlign:'left'}}>.{v.split('.')[1]}</span></span> : v}</td></tr>)}</tbody></table>
    <p>{""}{tr("La alineación decimal real se implementa con")}{" "}<code>siunitx</code>{""}{tr("; esta tabla muestra la dirección visual sin compilar LaTeX.")}{""}</p>
  </Widget>;
}
