import {useState} from 'react';
import {Widget,Segmented,Readout,num} from '@/widgets/kit';
import evidence from './evidence.json';
export default function Degeneration(){
 const [index,I]=useState(4),[metric,M]=useState('repeat'),[seed,S]=useState('11');
 const grid=evidence.grid,selected=grid[index],sample=selected.samples.find(x=>String(x.seed)===seed)??selected.samples[0];
 const mean=(idx:number,field:'repeat'|'distinct2')=>grid[idx].samples.reduce((s,x)=>s+x[field],0)/grid[idx].samples.length;
 return <Widget hint="Generaciones pregrabadas con SmolLM2-135M para el mismo prompt. Cada celda promedia tres semillas; la muestra seleccionada es una de ellas, no una garantía de calidad." onReset={()=>{I(4);M('repeat');S('11');}}
 controls={<><Segmented label="Mapa" value={metric} onChange={M} options={[{value:'repeat',label:'Repetición'},{value:'distinct2',label:'Distinct-2'}]}/><Segmented label="Semilla de texto" value={seed} onChange={S} options={['11','29','47'].map(x=>({value:x,label:x}))}/></>}
 readouts={<><Readout label="Repetición media" value={num(100*mean(index,'repeat'),1)+' %'}/><Readout label="Distinct-2 medio" value={num(100*mean(index,'distinct2'),1)+' %'}/><Readout label="Tokens de la muestra" value={num(sample.tokens,0)}/></>}>
 <div style={{padding:'1rem'}}><p>Prompt: <strong>Once upon a time, in a forest</strong>. Filas: temperatura; columnas: top-p.</p><div style={{display:'grid',gridTemplateColumns:'repeat(3,minmax(0,1fr))',gap:5}}>{grid.map((cell,i)=>{const val=mean(i,metric as 'repeat'|'distinct2');return <button key={i} aria-pressed={i===index} onClick={()=>I(i)} onMouseEnter={()=>I(i)} style={{padding:'.7rem .2rem',border:i===index?'2px solid var(--viz-1)':'1px solid var(--viz-axis)',color:'var(--text)',background:`color-mix(in srgb,var(--viz-1) ${Math.round(val*50)}%,var(--surface))`}}>T {cell.temperature} · p {cell.top_p}<br/>{num(val*100,1)} %</button>;})}</div><p>Semilla {seed}, continuación ({sample.tokens} tokens):</p><blockquote style={{whiteSpace:'pre-wrap',borderLeft:'3px solid var(--viz-2)',paddingLeft:'0.8rem'}}>{sample.text||'(fin de secuencia)'}</blockquote><p>Repetición = 1 − tokens únicos / tokens; distinct-2 = bigramas únicos / total de bigramas. Son métricas descriptivas de muestras cortas, no un juicio automático de coherencia.</p></div>
 </Widget>;
}
