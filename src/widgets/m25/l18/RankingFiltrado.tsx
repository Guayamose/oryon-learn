import { useState } from 'react';
import { Widget, Segmented, Toggle, Readout, num } from '@/widgets/kit';

type Target = 'Beto' | 'Carla' | 'Diego';
const rows = [
  { name: 'Ada', score: .9, known: false },
  { name: 'Beto', score: .8, known: true },
  { name: 'Carla', score: .8, known: true },
  { name: 'Diego', score: .6, known: true },
  { name: 'Eva', score: .3, known: false },
];

export default function RankingFiltrado({locale='es'}:{locale?:'es'|'en'}) {
  const en=locale==='en';
  const [target, setTarget] = useState<Target>('Diego');
  const [filtered, setFiltered] = useState(false);
  const retained = rows.filter(row => !filtered || !row.known || row.name === target);
  const score = rows.find(row => row.name === target)!.score;
  const rank = 1 + retained.filter(row => row.score > score).length + .5 * retained.filter(row => row.score === score && row.name !== target).length;
  return <Widget locale={locale} hint={en?"Choose a test answer and enable filtering of other known answers.":"Elige una respuesta de test y activa el filtro de otras respuestas conocidas."} onReset={() => { setTarget('Diego'); setFiltered(false); }}
    controls={<><Segmented label={en?"Evaluated answer":"Respuesta evaluada"} value={target} onChange={setTarget} options={[{value:'Beto',label:'Beto'}, {value:'Carla',label:'Carla'}, {value:'Diego',label:'Diego'}]} /><Toggle label={en?"Filter other known answers":"Filtrar otras respuestas conocidas"} checked={filtered} onChange={setFiltered} /></>}
    readouts={<><Readout label={en?"Average rank":"Rango medio"} value={num(rank, 1)} /><Readout label={en?"Reciprocal rank":"Recíproco del rango"} value={num(1 / rank, 3)} /><Readout label={en?"Retained candidates":"Candidatos conservados"} value={String(retained.length)} /></>}
  >
    <div style={{display:'grid',gap:'0.65rem',padding:'1rem'}}>
      {rows.map(row => { const removed = filtered && row.known && row.name !== target; return <div key={row.name} style={{opacity: removed ? .5 : 1}}>
        <div style={{display:'flex',justifyContent:'space-between',gap:'0.5rem',color:'var(--ink)'}}><span style={{textDecoration:removed?'line-through':'none'}}>{row.name}{row.name === target ? (en?' (target)':' (objetivo)') : row.known ? (en?' (known)':' (conocida)') : ''}</span><span>{num(row.score,1)}</span></div>
        <div style={{height:'0.8rem',background:'var(--surface-2)',borderRadius:'0.3rem'}}><div style={{width:`${row.score*100}%`,height:'100%',background:row.name === target?'var(--viz-2)':'var(--viz-1)',borderRadius:'0.3rem'}} /></div>
      </div>; })}
    </div>
    <p style={{padding:'0 1rem',color:'var(--ink-2)',fontSize:'var(--text-sm)'}}>{en?"Toy scores: a tie receives average rank. The filter always retains the evaluated answer.":"Puntuaciones de juguete: un empate recibe el rango medio. El filtro conserva siempre la respuesta evaluada."}</p>
  </Widget>;
}
