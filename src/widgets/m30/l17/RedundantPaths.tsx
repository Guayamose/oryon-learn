import type { Locale } from '@/lib/i18n';
import { useState } from 'react';
import { Widget, Segmented, Readout } from '@/widgets/kit';

type Gate='or'|'and';
type Direction='restore'|'corrupt';
/** Compara restauración y corrupción en dos vías booleanas AND/OR. */
export default function RedundantPaths({ locale = 'es' }: { locale?: Locale }) {
 const en = locale === 'en';
  const [gate,setGate]=useState<Gate>('or');
  const [direction,setDirection]=useState<Direction>('restore');
  const [path,setPath]=useState('0');
  const clean=[1,1], corrupt=[0,0];
  const x=direction==='restore'?[...corrupt]:[...clean];
  x[Number(path)] = direction==='restore'?1:0;
  const output=gate==='or'?Math.max(...x):Math.min(...x);
  return <Widget locale={locale} layout="bottom" hint={en ? "Change the gate, patch direction and intervened path." : "Cambia la puerta, la dirección del parche y la vía intervenida."} onReset={()=>{setGate('or');setDirection('restore');setPath('0');}}
    controls={<><Segmented label={en ? "Gate" : "Puerta"} value={gate} onChange={setGate} options={[{value:'or',label:'OR'},{value:'and',label:'AND'}]}/><Segmented label={en ? "Intervention" : "Intervención"} value={direction} onChange={setDirection} options={[{value:'restore',label:(en ? "Restore" : 'Restaurar')},{value:'corrupt',label:(en ? "Corrupt" : 'Corromper')}]}/><Segmented label={en ? "Intervened path" : "Vía intervenida"} value={path} onChange={setPath} options={[{value:'0',label:'A'},{value:'1',label:'B'}]}/></>}
    readouts={<Readout label={en ? "Output after intervention" : "Salida tras intervención"} value={String(output)} emphasis/>}>
    <div style={{display:'grid',gridTemplateColumns:'minmax(0,1fr) minmax(0,1fr)',gap:'0.6rem',padding:'1rem'}}>
      {x.map((v,i)=><div key={i} style={{border:'1px solid var(--line)',borderRadius:'var(--r-xs)',padding:'0.75rem',minWidth:0}}><div>{en?'Path':'Vía'} {i===0?'A':'B'}</div><strong>{v}</strong><div style={{color:'var(--ink-2)',fontSize:'0.85rem'}}>{Number(path)===i?(en ? "intervened" : 'intervenida'):(en ? "unchanged" : 'sin intervenir')}</div></div>)}
      <div style={{gridColumn:'1 / -1',textAlign:'center',padding:'0.6rem',background:'var(--surface-2)',borderRadius:'var(--r-xs)'}}>{en?'Gate':'Puerta'} {gate.toUpperCase()} → {output}</div>
    </div>
  </Widget>;
}
