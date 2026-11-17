import { useState } from 'react';
import { Widget, Segmented, Readout, Legend, num } from '@/widgets/kit';

/** La traspuesta de una selección suma gradientes; máximo reparte empates. */
export default function GatherAdjoint() {
  const [mode,setMode]=useState<'gather'|'max'>('gather'),[direction,setDirection]=useState<'forward'|'backward'>('forward');
  const S=[[1,0,0],[0,1,0],[1,0,0],[0,0,1]], x=[1,2,3], g=[1,-2,3,1];
  const gather=S.map(row=>row.reduce((sum,a,i)=>sum+a*x[i],0));
  const back=[0,1,2].map(i=>S.reduce((sum,row,j)=>sum+row[i]*g[j],0));
  return <Widget layout="bottom" hint="Cambia entre forward y backward. En el máximo, las dos aristas empatadas comparten el gradiente." onReset={()=>{setMode('gather');setDirection('forward');}}
    controls={<><Segmented label="Operación" value={mode} onChange={setMode} options={[{value:'gather',label:'Gather'},{value:'max',label:'Máximo'}]}/><Segmented label="Dirección" value={direction} onChange={setDirection} options={[{value:'forward',label:'Forward'},{value:'backward',label:'Backward'}]}/></>}
    readouts={<Readout label="Resultado" value={mode==='gather'?(direction==='forward'?`[${gather.join(', ')}]`:`[${back.map(v=>num(v,0)).join(', ')}]`):(direction==='forward'?'[2, 3]':'[2, 2, 0, 6]')}/> }>
    {mode==='gather'?<><svg viewBox="0 0 320 155" width="100%" height="155" role="img" aria-label="Correspondencia entre nodos y aristas">
      <defs><marker id="adj-arrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="5" markerHeight="5" orient="auto"><path d="M 0 0 L 10 5 L 0 10 z" fill="var(--viz-1)"/></marker></defs>
      {S.map((row,i)=>{const node=row.indexOf(1), a=[60,35+45*node], b=[260,20+35*i], start=direction==='forward'?a:b, end=direction==='forward'?b:a;return <line key={i} x1={start[0]} y1={start[1]} x2={end[0]} y2={end[1]} stroke="var(--viz-1)" markerEnd="url(#adj-arrow)"/>;})}
      {[0,1,2].map(i=><text key={`n${i}`} x="25" y={40+45*i} fill="var(--ink)" fontSize="12">{`n${i+1}`}</text>)}
      {[0,1,2,3].map(i=><text key={`e${i}`} x="270" y={25+35*i} fill="var(--ink)" fontSize="12">{`e${i+1}`}</text>)}
    </svg><div style={{display:'flex',gap:'1.5rem',flexWrap:'wrap',alignItems:'center',fontFamily:'var(--font-mono)',color:'var(--ink)'}}>
      <div><div>Matriz S (aristas × nodos)</div>{S.map((row,i)=><div key={i}>{row.map((a,j)=><span key={j} style={{display:'inline-block',minWidth:'2rem',textAlign:'center',background:a?'var(--accent-soft)':'transparent'}}>{a}</span>)}</div>)}</div>
      <div>{direction==='forward'?<><div>x = [1, 2, 3]</div><div>Sx = [{gather.join(', ')}]</div></>:<><div>gradiente por arista = [1, −2, 3, 1]</div><div>Sᵀg = [{back.map(v=>num(v,0)).join(', ')}]</div></>}</div>
    </div></>:<><svg viewBox="0 0 320 125" width="100%" height="125" role="img" aria-label="Mensajes agrupados por destino; ganadores resaltados"><line x1="25" x2="295" y1="90" y2="90" stroke="var(--ink-2)"/>{[2,2,1,3].map((v,i)=><g key={i}><rect x={48+i*65} y={90-20*v} width="24" height={20*v} fill={i===2?'var(--line-strong)':'var(--viz-5)'}/><text x={60+i*65} y="108" textAnchor="middle" fill="var(--ink)" fontSize="11">{`e${i+1}`}</text></g>)}</svg><Legend items={[{label:'Máximo',color:'var(--viz-5)',kind:'area'},{label:'No máximo',color:'var(--line-strong)',kind:'area'}]}/><div style={{color:'var(--ink)',fontFamily:'var(--font-mono)',lineHeight:1.8}}><div>destinos = [1, 1, 2, 2]</div><div>mensajes = [2, 2, 1, 3]</div><div>{direction==='forward'?'máximos = [2, 3]':'gradiente [4, 6] → [2, 2, 0, 6]'}</div><div style={{fontFamily:'var(--font-sans)',color:'var(--ink-2)'}}>Los mensajes iguales al máximo comparten el gradiente de su destino.</div></div></>}
  </Widget>;
}
