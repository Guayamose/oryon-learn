import { useState } from 'react';
import { Widget, Slider, Toggle, Readout, num } from '@/widgets/kit';

/** InfoNCE y derivadas respecto a las similitudes, con un falso negativo explícito. */
export default function InBatch({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const [temperature, setTemperature] = useState(0.3);
  const [angle, setAngle] = useState(30);
  const [falseNegative, setFalseNegative] = useState(false);
  const [includeHard, setIncludeHard] = useState(true);
  const q = [0, 120, 240].map(a => [Math.cos(a*Math.PI/180), Math.sin(a*Math.PI/180)]);
  const docs = [10, 130, 250, ...(includeHard ? [angle] : [])].map(a => [Math.cos(a*Math.PI/180), Math.sin(a*Math.PI/180)]);
  const sims = q.map(row => docs.map(d => row[0]*d[0]+row[1]*d[1]));
  const soft = sims.map(row => { const z = row.map(x => x/temperature); const m = Math.max(...z); const ex = z.map(x => Math.exp(x-m)); const s = ex.reduce((a,b) => a+b, 0); return ex.map(x => x/s); });
  const loss = soft.reduce((s, row, i) => s-Math.log(row[i]), 0)/3;
  const grad = soft.map((row, i) => row.map((p,j) => (p-(i===j ? 1 : 0))/(3*temperature)));
  return <Widget locale={locale} layout="bottom" hint={en ? "Add the fourth passage, move it closer to the first query, and change temperature. The positive gradient reduces similarity of that negative." : "Añade el cuarto pasaje, acércalo a la primera consulta y cambia la temperatura. El gradiente positivo reduce la similitud de ese negativo."} onReset={() => { setTemperature(0.3); setAngle(30); setFalseNegative(false); setIncludeHard(true); }} controls={<><Slider label={en ? "Temperature" : "Temperatura"} value={temperature} min={0.1} max={1} step={0.05} onChange={setTemperature}/><Toggle label={en ? "Add hard candidate" : "Añadir candidato difícil"} checked={includeHard} onChange={setIncludeHard}/><Slider label={en ? "Hard candidate angle" : "Ángulo del candidato difícil"} value={angle} min={0} max={180} step={5} onChange={setAngle}/><Toggle label={en ? "Hard candidate is also relevant" : "El candidato difícil también es relevante"} checked={falseNegative} onChange={setFalseNegative} disabled={!includeHard}/></>} readouts={<><Readout label={en ? "Mean loss" : "Pérdida media"} value={num(loss,3)}/><Readout label={en ? "Gradient for query 1, hard candidate" : "Gradiente consulta 1, candidato difícil"} value={includeHard ? num(grad[0][3],3) : (en ? 'absent' : 'ausente')}/></>}>
    <div style={{padding:'1rem'}}><table style={{borderCollapse:'collapse', width:'100%', tableLayout:'fixed', textAlign:'center', color:'var(--ink)', fontSize:'0.75rem'}}><thead><tr><th>Q</th>{['P1','P2','P3',...(includeHard ? [(en ? 'Hard' : 'Dif.')] : [])].map(x=><th key={x} style={{padding:'0.25rem'}}>{x}</th>)}</tr></thead><tbody>{sims.map((row,i)=><tr key={i}><th>{i+1}</th>{row.map((v,j)=><td key={j} style={{padding:'0.25rem',border:'1px solid var(--line)',background:i===j?'var(--accent-soft)':'transparent'}}><div>{num(v,2)}</div><div>grad {num(grad[i][j],2)}</div></td>)}</tr>)}</tbody></table><p>{en ? "Q are queries; P1 to P3 are designated positives." : "Q son consultas; P1 a P3 son los positivos designados."} {!includeHard ? (en ? 'No hard negative is added.' : 'No se añade un negativo difícil.') : falseNegative ? (en ? 'The fourth passage is relevant to query 1, but the loss still treats it as negative: the positive gradient reduces its similarity.' : 'El cuarto pasaje es relevante para la consulta 1, pero la pérdida lo sigue tratando como negativo: el gradiente positivo reduce su similitud.') : (en ? 'The fourth passage is treated as negative. The diagonal entries are the only positive labels.' : 'El cuarto pasaje se trata como negativo. Las diagonales son las únicas etiquetas positivas.')}</p></div>
  </Widget>;
}
