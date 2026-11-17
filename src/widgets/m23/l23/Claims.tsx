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
export default function Claims(){
  const [answer,setAnswer]=useState(initial);
  const lines=answer.split('\n').map(x=>x.trim()).filter(Boolean);
  const verdicts=lines.map(verify);
  const checked=verdicts.filter(v=>v!=='unknown').length;
  const supported=verdicts.filter(v=>v==='entailment').length;
  return <Widget layout="bottom" hint="Cambia el equipo, la conferencia o el marcador de los ejemplos. La regla solo reconoce estas formas; todo lo demás queda sin verificar." onReset={()=>setAnswer(initial)}
    controls={<label style={{display:'grid',gap:8,width:'100%'}}>Afirmaciones, una por línea<textarea value={answer} onChange={e=>setAnswer(e.target.value)} rows={4} style={{width:'100%',resize:'vertical',color:'var(--ink)',background:'var(--surface)',border:'1px solid var(--border)',borderRadius:6,padding:8,font:'inherit'}}/></label>}
    readouts={<><Readout label="Verificadas" value={`${checked}/${lines.length}`}/><Readout label="Sostenidas entre verificadas" value={checked?num(supported/checked,3):'sin veredictos'}/></>}>
    <div style={{padding:'1rem',color:'var(--ink)'}}><p><strong>Pasaje citado:</strong> {claimData.passage}</p>
      <p>Prueba <code>Carolina Panthers represented the NFC at Super Bowl 50.</code> o <code>Denver Broncos defeated Carolina Panthers 24-10.</code> y cambia sus valores.</p>
      <ol>{lines.map((line,i)=>{const v=verdicts[i];const measured=claimData.cases.find(c=>c.claim===line);return <li key={i}><span aria-hidden="true" style={{display:'inline-block',width:9,height:9,borderRadius:'50%',marginRight:6,background:v==='entailment'?'var(--viz-3)':v==='contradiction'?'var(--viz-8)':'var(--ink-3)'}}/>{line} <strong>{v==='unknown'?'Sin verificar':v==='entailment'?'Sostenida':'Contradicha'}</strong>{measured?` (NLI medido: ${num(Math.max(...Object.values(measured.probabilities)),3)})`:' (regla simbólica)'}</li>})}</ol>
      <p>Los dos ejemplos NLI fueron ejecutados sobre el pasaje. Para las ediciones, una regla determinista compara solo equipo, conferencia y marcador con ese pasaje; no es inferencia textual general. Una frase fuera de la gramática no recibe veredicto.</p>
    </div>
  </Widget>;
}
