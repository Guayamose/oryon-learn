import { useMemo, useState } from 'react';
import { Widget, Segmented, Slider, Readout } from '@/widgets/kit';

type Sample = 'histograma' | 'inversion';
const samples: Record<Sample,string> = {
  histograma: 'select equal\naggregate count\nmap identity',
  inversion: 'select reverse\naggregate mean\nmap identity',
};

export default function RaspPlayground() {
  const [sample,setSample] = useState<Sample>('histograma');
  const [code,setCode] = useState(samples.histograma);
  const [query,setQuery] = useState(0);
  const [input,setInput] = useState('2,1,2,3');
  const parsed = useMemo(() => {
    const parts=input.split(',').map(s=>s.trim());const xs=parts.map(Number);
    if (parts.some(s=>!s) || xs.length>8 || xs.some(x=>!Number.isFinite(x))) return {error:'Introduce de 1 a 8 números separados por comas.'};
    const lines=code.trim().split('\n').map(x=>x.trim().replace(/\s+/g,' '));
    if (lines.length!==3 || !['select equal','select reverse'].includes(lines[0]) || !['aggregate count','aggregate mean'].includes(lines[1]) || !['map identity','map double'].includes(lines[2])) return {error:'Usa tres líneas: select equal/reverse, aggregate count/mean y map identity/double.'};
    const mask=xs.map((q,i)=>xs.map((k,j)=>lines[0]==='select equal'?k===q:j===xs.length-1-i));
    const result=mask.map(row=>{const chosen=xs.filter((_,j)=>row[j]);const a=lines[1]==='aggregate count'?chosen.length:chosen.reduce((a,b)=>a+b,0)/chosen.length;return lines[2]==='map double'?2*a:a;});
    const inDomain=xs.every(x=>Number.isInteger(x) && x>=0 && x<4);
    const compiled=inDomain && lines[2]==='map identity' && lines[0]==='select reverse' && lines[1]==='aggregate mean'
      ? '1 cabeza + argmax'
      : inDomain && lines[2]==='map identity' && lines[0]==='select equal' && lines[1]==='aggregate count'
      ? '1 cabeza + MLP' : 'sin certificar';
    return {xs,mask,result,compiled};
  },[input,code]);
  function choose(value:Sample) {setSample(value);setCode(samples[value]);setQuery(0);}
  return <Widget layout="bottom" hint="El editor implementa un subconjunto explícito de RASP; las filas son consultas y las columnas claves. Una cabeza softmax no calcula por sí sola un conteo sin información adicional." onReset={()=>{setSample('histograma');setCode(samples.histograma);setInput('2,1,2,3');setQuery(0);}}
    controls={<><Segmented label="Ejemplo" value={sample} onChange={choose} options={[{value:'histograma',label:'Histograma'},{value:'inversion',label:'Inversión'}]}/><label>Entrada (números separados por comas)<input aria-label="Entrada" value={input} onChange={e=>setInput(e.target.value)} style={{display:'block',width:'100%',maxWidth:260,background:'var(--surface)',color:'var(--ink)',border:'1px solid var(--line-strong)',padding:8}} /></label><label>Programa<textarea aria-label="Programa" value={code} onChange={e=>setCode(e.target.value)} rows={3} style={{display:'block',width:'100%',maxWidth:320,background:'var(--surface)',color:'var(--ink)',border:'1px solid var(--line-strong)',padding:8,fontFamily:'monospace'}} /></label><Slider label="Fila de consulta" min={0} max={Math.max(1,(parsed.xs?.length ?? 1)-1)} step={1} disabled={(parsed.xs?.length ?? 0)<2} value={Math.min(query,(parsed.xs?.length ?? 1)-1)} onChange={setQuery}/></>}
    readouts={parsed.result?<><Readout label="Resultado" value={parsed.result.map(x=>Number(x.toFixed(3))).join(', ')}/><Readout label="Selecciones" value="1 matriz"/><Readout label="Construcción" value={parsed.compiled ?? 'sin certificar'}/></>:undefined}>
    {parsed.error?<p role="status">{parsed.error}</p>:<div style={{overflowX:'auto'}}><p>Selección: fila {Math.min(query,parsed.mask!.length-1)} resaltada</p><table style={{borderCollapse:'collapse'}}><tbody>{parsed.mask!.map((row,i)=><tr key={i}>{row.map((active,j)=><td key={j} aria-label={`consulta ${i}, clave ${j}: ${active?'seleccionada':'no seleccionada'}`} style={{width:36,height:36,textAlign:'center',border:'1px solid var(--line-strong)',background:active?'var(--viz-1)':'transparent',color:active?'var(--ink-inverse)':'var(--ink)',outline:i===Math.min(query,parsed.mask!.length-1)?'1px solid var(--viz-2)':undefined}}>{active?'1':'0'}</td>)}</tr>)}</tbody></table></div>}
  </Widget>;
}
