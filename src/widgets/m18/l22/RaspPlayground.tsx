import type { Locale } from '@/lib/i18n';
import { useMemo, useState } from 'react';
import { Widget, Segmented, Slider, Readout } from '@/widgets/kit';

type Sample = 'histograma' | 'inversion';
const samples: Record<Sample,string> = {
  histograma: 'select equal\naggregate count\nmap identity',
  inversion: 'select reverse\naggregate mean\nmap identity',
};

export default function RaspPlayground({ locale = 'es' }: { locale?: Locale } = {}) {
const en = locale === 'en'; const tr = (spanish: string, english: string) => en ? english : spanish;

  const [sample,setSample] = useState<Sample>('histograma');
  const [code,setCode] = useState(samples.histograma);
  const [query,setQuery] = useState(0);
  const [input,setInput] = useState('2,1,2,3');
  const parsed = useMemo(() => {
    const parts=input.split(',').map(s=>s.trim());const xs=parts.map(Number);
    if (parts.some(s=>!s) || xs.length>8 || xs.some(x=>!Number.isFinite(x))) return {error:tr("Introduce de 1 a 8 números separados por comas.","Enter 1 to 8 comma-separated numbers.")};
    const lines=code.trim().split('\n').map(x=>x.trim().replace(/\s+/g,' '));
    if (lines.length!==3 || !['select equal','select reverse'].includes(lines[0]) || !['aggregate count','aggregate mean'].includes(lines[1]) || !['map identity','map double'].includes(lines[2])) return {error:tr("Usa tres líneas: select equal/reverse, aggregate count/mean y map identity/double.","Use three lines: select equal/reverse, aggregate count/mean and map identity/double.")};
    const mask=xs.map((q,i)=>xs.map((k,j)=>lines[0]==='select equal'?k===q:j===xs.length-1-i));
    const result=mask.map(row=>{const chosen=xs.filter((_,j)=>row[j]);const a=lines[1]==='aggregate count'?chosen.length:chosen.reduce((a,b)=>a+b,0)/chosen.length;return lines[2]==='map double'?2*a:a;});
    const inDomain=xs.every(x=>Number.isInteger(x) && x>=0 && x<4);
    const compiled=inDomain && lines[2]==='map identity' && lines[0]==='select reverse' && lines[1]==='aggregate mean'
      ? tr("1 cabeza + argmax","1 head + argmax")
      : inDomain && lines[2]==='map identity' && lines[0]==='select equal' && lines[1]==='aggregate count'
      ? tr("1 cabeza + MLP","1 head + MLP") : tr("sin certificar","not certified");
    return {xs,mask,result,compiled};
  },[input,code,en]);
  function choose(value:Sample) {setSample(value);setCode(samples[value]);setQuery(0);}
  return <Widget locale={locale} layout="bottom" hint={tr("El editor implementa un subconjunto explícito de RASP; las filas son consultas y las columnas claves. Una cabeza softmax no calcula por sí sola un conteo sin información adicional.","The editor implements an explicit subset of RASP; rows are queries and columns are keys. A softmax head alone cannot calculate a count without additional information.")} onReset={()=>{setSample('histograma');setCode(samples.histograma);setInput('2,1,2,3');setQuery(0);}}
    controls={<><Segmented label={tr("Ejemplo","Example")} value={sample} onChange={choose} options={[{value:'histograma',label:tr("Histograma","Histogram")},{value:'inversion',label:tr("Inversión","Reversal")}]}/><label>{tr("Entrada (números separados por comas)","Input (comma-separated numbers)")}<input aria-label={tr("Entrada","Input")} value={input} onChange={e=>setInput(e.target.value)} style={{display:'block',width:'100%',maxWidth:260,background:'var(--surface)',color:'var(--ink)',border:'1px solid var(--line-strong)',padding:8}} /></label><label>{tr("Programa","Program")}<textarea aria-label={tr("Programa","Program")} value={code} onChange={e=>setCode(e.target.value)} rows={3} style={{display:'block',width:'100%',maxWidth:320,background:'var(--surface)',color:'var(--ink)',border:'1px solid var(--line-strong)',padding:8,fontFamily:'monospace'}} /></label><Slider label={tr("Fila de consulta","Query row")} min={0} max={Math.max(1,(parsed.xs?.length ?? 1)-1)} step={1} disabled={(parsed.xs?.length ?? 0)<2} value={Math.min(query,(parsed.xs?.length ?? 1)-1)} onChange={setQuery}/></>}
    readouts={parsed.result?<><Readout label={tr("Resultado","Result")} value={parsed.result.map(x=>Number(x.toFixed(3))).join(', ')}/><Readout label={tr("Selecciones","Selections")} value={tr("1 matriz","1 matrix")}/><Readout label={tr("Construcción","Construction")} value={parsed.compiled ?? tr("sin certificar","not certified")}/></>:undefined}>
    {parsed.error?<p role="status">{parsed.error}</p>:<div style={{overflowX:'auto'}}><p>{tr("Selección: fila ","Selection: row ")}{Math.min(query,parsed.mask!.length-1)} {tr(" resaltada"," highlighted")}</p><table style={{borderCollapse:'collapse'}}><tbody>{parsed.mask!.map((row,i)=><tr key={i}>{row.map((active,j)=><td key={j} aria-label={`${tr("consulta ","query ")}${i}${tr(", clave ",", key ")}${j}: ${active?tr("seleccionada","selected"):tr("no seleccionada","not selected")}`} style={{width:36,height:36,textAlign:'center',border:'1px solid var(--line-strong)',background:active?'var(--viz-1)':'transparent',color:active?'var(--ink-inverse)':'var(--ink)',outline:i===Math.min(query,parsed.mask!.length-1)?'1px solid var(--viz-2)':undefined}}>{active?'1':'0'}</td>)}</tr>)}</tbody></table></div>}
  </Widget>;
}
