import type { Locale } from '@/lib/i18n';
import { english } from './translations';
import {useState} from 'react';
import {Widget,Slider,Readout,num,r2} from '@/widgets/kit';
import data from './layers.json';
export default function Layers({ locale = 'es' }: { locale?: Locale } = {}){
const en = locale === 'en'; const tr = (text: string) => en ? (english[text] ?? text) : text;

  const [layer,setLayer]=useState(12),p=data.removed_ppl[layer],c=data.cosine[layer];
  const low=Math.log10(data.baseline_ppl),high=Math.log10(Math.max(...data.removed_ppl));
  const x=(i:number)=>r2(30+i*340/(data.removed_ppl.length-1)),y=(value:number)=>r2(145-(Math.log10(value)-low)/(high-low)*115);
  return <Widget locale={locale} hint={tr("Selecciona una ablación individual; las demás capas permanecen. Son solo 254 tokens puntuados.")} onReset={()=>setLayer(12)} controls={<Slider label={tr("Capa eliminada (índice desde cero)")} min={0} max={data.cosine.length-1} step={1} value={layer} onChange={setLayer}/>}
    readouts={<><Readout label={tr("Coseno antes / después")} value={num(c,4)}/><Readout label={tr("PPL base")} value={num(data.baseline_ppl,2)}/><Readout label={tr("PPL sin esta capa")} value={num(p,2)} emphasis/></>}>
    <div style={{padding:'1rem'}}><p>{""}{tr("SmolLM2-135M: coseno por capa en calibración.")}{""}</p><div style={{display:'flex',height:140,alignItems:'end',gap:2}}>{data.cosine.map((value,i)=><div key={i} title={`${en ? "layer " : "capa "}${i}: ${num(value,3)}`} style={{height:`${r2(Math.max(0,value)*100)}%`,background:i===layer?'var(--viz-2)':'var(--viz-1)',flex:'1 1 0'}}/>)}</div><p style={{marginTop:'1rem'}}>{""}{tr("PPL de test al eliminar una sola capa; escala vertical logarítmica.")}{""}</p><svg viewBox="0 0 400 170" role="img" aria-label={tr("Perplejidad tras eliminar cada capa")} style={{width:'100%',maxWidth:560}}><line x1="30" y1="145" x2="370" y2="145" stroke="var(--line-strong)"/><polyline points={data.removed_ppl.map((value,i)=>`${x(i)},${y(value)}`).join(' ')} fill="none" stroke="var(--viz-1)" strokeWidth="2"/>{data.removed_ppl.map((value,i)=><circle key={i} cx={x(i)} cy={y(value)} r={i===layer?5:2} fill={i===layer?'var(--viz-2)':'var(--viz-1)'}/>)}<text x="30" y="163" fill="var(--ink)" fontSize="12">0</text><text x="355" y="163" fill="var(--ink)" fontSize="12">29</text><text x="40" y="28" fill="var(--ink-2)" fontSize="11">{""}{tr("máx.")}{" "}{num(Math.max(...data.removed_ppl),0)}</text><text x="40" y="139" fill="var(--ink-2)" fontSize="11">{""}{tr("base")}{" "}{num(data.baseline_ppl,1)}</text></svg><p style={{color:'var(--ink-2)'}}>{""}{tr("La prueba no elimina varias capas a la vez ni demuestra que una capa sea prescindible en otros datos o tareas.")}{""}</p></div>
  </Widget>;
}
