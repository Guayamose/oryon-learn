import { Fragment, useState } from 'react';
import { Widget, Segmented, pct } from '@/widgets/kit';
import data from './lens-data.json';

type Mode = 'logit' | 'tuned';
const show = (s: string) => s.replace(/ /g, '␠').replace(/\n/g, '↵');

/** Compara lecturas precalculadas de dos lentes para GPT-2 small. */
export default function LensLayers({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const [mode, setMode] = useState<Mode>('logit');
  const [layer, setLayer] = useState(0);
  const [pos, setPos] = useState(4);
  const current = data.rows[layer][mode][pos];
  return <Widget layout="bottom" hint={en ? "Choose a lens and select a cell to see its five predictions. On mobile, scroll the table horizontally." : "Elige una lente y pulsa una celda para ver sus cinco predicciones. En móvil desplaza la tabla horizontalmente."} onReset={() => {setMode('logit');setLayer(0);setPos(4);}}
    controls={<Segmented label={en ? "Lens" : "Lente"} value={mode} onChange={setMode} options={[{value:'logit',label:'Logit lens'},{value:'tuned',label:'Tuned lens'}]}/>}
    readouts={<div style={{display:'flex',flexWrap:'wrap',gap:'0.4rem 0.8rem'}}><span>{layer === 12 ? 'Final' : `${en ? 'Before' : 'Antes'} ${layer+1}`}, {en ? 'position' : 'posición'} {pos + 1}:</span>{current.map((x,i)=><span key={i}>{show(x.token)} {pct(x.prob)}</span>)}</div>}>
    <div style={{overflowX:'auto',padding:'0.75rem'}}>
      <div style={{minWidth:'34rem',display:'grid',gridTemplateColumns:'5rem repeat(5, minmax(0, 1fr))',gap:'0.2rem'}}>
        <span style={{color:'var(--ink-2)'}}>{en ? 'Readout' : 'Lectura'}</span>{data.tokens.map((t,i)=><span key={i} style={{color:'var(--ink-2)',overflow:'hidden',textOverflow:'ellipsis',whiteSpace:'nowrap'}} title={show(t)}>{show(t)}</span>)}
        {data.rows.map((row, l)=><Fragment key={l}><span style={{alignSelf:'center',color:'var(--ink-2)'}}>{l === 12 ? 'Final' : `${en ? 'Before' : 'Antes'} ${l+1}`}</span>{row[mode].map((pred,p)=><button type="button" key={`${l}-${p}`} onClick={()=>{setLayer(l);setPos(p);}} aria-label={en ? `Readout ${l}, position ${p+1}, prediction ${show(pred[0].token)}` : `Lectura ${l}, posición ${p+1}, predicción ${show(pred[0].token)}`} aria-pressed={layer===l&&pos===p} title={show(pred[0].token)} style={{minWidth:0,overflow:'hidden',textOverflow:'ellipsis',whiteSpace:'nowrap',padding:'0.35rem',border:'1px solid var(--line)',borderRadius:'var(--r-xs)',background:layer===l&&pos===p?'var(--accent-soft)':'var(--surface-2)',color:'var(--ink)',cursor:'pointer'}}>{show(pred[0].token)}</button>)}</Fragment>)}
      </div>
    </div>
  </Widget>;
}
