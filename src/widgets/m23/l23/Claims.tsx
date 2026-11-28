import {useState} from 'react';
import {Widget,Readout,num} from '@/widgets/kit';
import {claimData} from './claimData';

const initial=claimData.cases[0].claim;
// Verificador simbólico limitado al hecho y al marcador expresados en el pasaje.
// Todo lo que no encaja en la gramática se deja sin verificar.
function verify(text:string): 'entailment'|'contradiction'|'unknown' {
  const exact=claimData.cases.find(c=>c.claim===text);
  if(exact) return exact.label as 'entailment'|'contradiction';
  const team=text.trim().match(/^(Denver Broncos|Carolina Panthers) represented the (AFC|NFC) at Super Bowl 50\.?$/i);
  if(team){
    const actual=team[1].toLowerCase()==='denver broncos'?'afc':'nfc';
    return team[2].toLowerCase()===actual?'entailment':'contradiction';
  }
  const score=text.trim().match(/^Denver Broncos defeated Carolina Panthers (\d+)\s*[-\u2013]\s*(\d+)\.?$/i);
  if(score) return Number(score[1])===24&&Number(score[2])===10?'entailment':'contradiction';
  return 'unknown';
}
/** Compara dos veredictos NLI medidos y un verificador simbólico de gramática acotada. */
export default function Claims({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const [answer,setAnswer]=useState(initial);
  const lines=answer.split('\n').map(x=>x.trim()).filter(Boolean);
  const verdicts=lines.map(verify);
  const checked=verdicts.filter(v=>v!=='unknown').length;
  const supported=verdicts.filter(v=>v==='entailment').length;
  return <Widget locale={locale} layout="bottom" hint={en ? "Change the team, conference, or score in the examples. The rule recognizes only these forms; everything else remains unverified." : "Cambia el equipo, la conferencia o el marcador de los ejemplos. La regla solo reconoce estas formas; todo lo demás queda sin verificar."} onReset={()=>setAnswer(initial)}
    controls={<label style={{display:'grid',gap:8,width:'100%'}}>{en ? "Claims, one per line" : "Afirmaciones, una por línea"}<textarea value={answer} onChange={e=>setAnswer(e.target.value)} rows={4} style={{width:'100%',resize:'vertical',color:'var(--ink)',background:'var(--surface)',border:'1px solid var(--border)',borderRadius:6,padding:8,font:'inherit'}}/></label>}
    readouts={<><Readout label={en ? "Checked" : "Verificadas"} value={`${checked}/${lines.length}`}/><Readout label={en ? "Supported among checked" : "Sostenidas entre verificadas"} value={checked?num(supported/checked,3):(en ? 'no verdicts' : 'sin veredictos')}/></>}>
    <div style={{padding:'1rem',color:'var(--ink)'}}><p><strong>{en ? "Cited passage:" : "Pasaje citado:"}</strong> {claimData.passage}</p>
      <p>{en ? "Try" : "Prueba"} <code>Carolina Panthers represented the NFC at Super Bowl 50.</code> {en ? "or" : "o"} <code>Denver Broncos defeated Carolina Panthers 24-10.</code> {en ? "and change their values." : "y cambia sus valores."}</p>
      <ol>{lines.map((line,i)=>{const v=verdicts[i];const measured=claimData.cases.find(c=>c.claim===line);return <li key={i}><span aria-hidden="true" style={{display:'inline-block',width:9,height:9,borderRadius:'50%',marginRight:6,background:v==='entailment'?'var(--viz-3)':v==='contradiction'?'var(--viz-8)':'var(--ink-3)'}}/>{line} <strong>{v==='unknown'?(en ? 'Unverified' : 'Sin verificar'):v==='entailment'?(en ? 'Supported' : 'Sostenida'):(en ? 'Contradicted' : 'Contradicha')}</strong>{measured?` (${en ? "measured NLI" : "NLI medido"}: ${num(Math.max(...Object.values(measured.probabilities)),3)})`:(en ? ' (symbolic rule)' : ' (regla simbólica)')}</li>})}</ol>
      <p>{en ? "Both NLI examples were run on the passage. For edits, a deterministic rule compares only team, conference, and score with that passage; it is not general textual inference. A sentence outside the grammar receives no verdict." : "Los dos ejemplos NLI fueron ejecutados sobre el pasaje. Para las ediciones, una regla determinista compara solo equipo, conferencia y marcador con ese pasaje; no es inferencia textual general. Una frase fuera de la gramática no recibe veredicto."}</p>
    </div>
  </Widget>;
}
