import { useState } from 'react';
import { Widget, Segmented, Slider, Readout, num, r2 } from '@/widgets/kit';
import data from './circuit-data.json';

const char = (v: number) => v === 32 ? '␠' : String.fromCharCode(v);

/** Descompone un logit por posición fuente para una cabeza de una capa entrenada. */
export default function SkipTrigrams({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const [prompt, setPrompt] = useState('keep in mind');
  const [head, setHead] = useState('0');
  const [target, setTarget] = useState(32);
  const h = data.heads[Number(head)];
  const codes = [...prompt].map(c => c.charCodeAt(0));
  const dest = codes[codes.length - 1];
  const scores = codes.map(c => h.qk[dest - 32][c - 32]);
  const max = Math.max(...scores);
  const exp = scores.map(s => Math.exp(s - max));
  const sum = exp.reduce((a, b) => a + b, 0);
  const rows = codes.map((code, i) => ({ code, weight: exp[i] / sum, contribution: exp[i] / sum * h.ov[target - 32][code - 32] }));
  return <Widget layout="bottom" hint={en ? "Enter printable ASCII and change the head or output byte. The bar is attention; the number is its logit contribution." : "Escribe ASCII imprimible y cambia cabeza o byte de salida. La barra es atención; el número es su contribución al logit."} onReset={() => {setPrompt('keep in mind'); setHead('0'); setTarget(32);}}
    controls={<><label style={{display:'grid',gap:'0.3rem'}}>{en ? 'ASCII text (maximum 24 bytes)' : 'Texto ASCII (máximo 24 bytes)'}<input value={prompt} onChange={e => {const next = [...e.target.value].filter(c => c.charCodeAt(0) >= 32 && c.charCodeAt(0) <= 126).join('').slice(0,24); setPrompt(next || ' ');}} maxLength={24} /></label><Segmented label={en ? "Head" : "Cabeza"} options={data.heads.map((_,i) => ({value:String(i),label:String(i+1)}))} value={head} onChange={setHead}/><Slider label={en ? "Output byte" : "Byte de salida"} value={target} min={32} max={126} step={1} onChange={setTarget} format={v => `${v} (${char(v)})`}/></>}
    readouts={<Readout label={en ? "Sum of this head's contributions" : "Suma de contribuciones de esta cabeza"} value={num(rows.reduce((a,r) => a+r.contribution,0),3)} />}>
    <div style={{display:'grid',gap:'0.3rem',padding:'1rem',maxHeight:'22rem',overflowY:'auto'}}>
      <div style={{color:'var(--ink-2)'}}>{en ? 'Position and source · attention · contribution to' : 'Posición y origen · atención · contribución a'} {char(target)}</div>
      {rows.map((r,i) => <div key={i} style={{display:'grid',gridTemplateColumns:'5rem minmax(0,1fr) 5rem',gap:'0.5rem',alignItems:'center'}}><span>{i+1}: {char(r.code)}</span><div style={{height:'0.7rem',background:'var(--surface-2)'}}><div style={{height:'100%',width:`${r2(r.weight*100)}%`,background:'var(--viz-1)'}} /></div><span>{num(r.contribution,3)}</span></div>)}
    </div>
  </Widget>;
}
