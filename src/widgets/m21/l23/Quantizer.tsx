import type { Locale } from '@/lib/i18n';
import { english } from './translations';
import { useState } from 'react';
import { Widget, Slider, Segmented, Readout, num } from '@/widgets/kit';
import weights from './weights.json';

/** Cuantiza una muestra real de pesos con recorte simétrico y muestra error. */
export default function Quantizer({ locale = 'es' }: { locale?: Locale } = {}){
const en = locale === 'en'; const tr = (text: string) => en ? (english[text] ?? text) : text;

  const [bits,setBits]=useState(4),[limit,setLimit]=useState(1),[mode,setMode]=useState<'simetrico'|'afin'>('simetrico');
  const values=weights.flat(), qmax=mode==='simetrico'?2**(bits-1)-1:2**bits-1;
  const scale=mode==='simetrico'?limit/qmax:1.5*limit/qmax;
  const zero=mode==='simetrico'?0:Math.round(limit/scale);
  const qmin=mode==='simetrico'?-qmax:0;
  const lo=scale*(qmin-zero), hi=scale*(qmax-zero);
  const reconstructed=values.map(x=>(Math.max(qmin,Math.min(qmax,Math.round(x/scale)+zero))-zero)*scale);
  const mse=values.reduce((s,x,i)=>s+(x-reconstructed[i])**2,0)/values.length;
  const clipped=values.reduce((s,x)=>s+(x-Math.max(lo,Math.min(hi,x)))**2,0)/values.length;
  const rounding=values.reduce((s,x,i)=>s+(Math.max(lo,Math.min(hi,x))-reconstructed[i])**2,0)/values.length;
  const power=values.reduce((s,x)=>s+x*x,0)/values.length;
  const bins=16, histogram=(v:number[])=>Array.from({length:bins},(_,i)=>v.filter(x=>Math.max(0,Math.min(bins-1,Math.floor((x+2)/4*bins)))===i).length);
  const a=histogram(values),b=histogram(reconstructed), peak=Math.max(...a,...b);
  return <Widget locale={locale} hint={tr("Cambia bits, esquema y rango. Compara el error de recorte con el de redondeo.")} onReset={()=>{setBits(4);setLimit(1);setMode('simetrico');}}
    controls={<><Segmented label={tr("Cuantizador")} value={mode} onChange={setMode} options={[{value:'simetrico',label:tr("Simétrico")},{value:'afin',label:tr("Afín")}]}/><Slider label="Bits" min={2} max={8} step={1} value={bits} onChange={setBits}/><Slider label={tr("Amplitud de rango")} min={0.1} max={2} step={0.1} value={limit} onChange={setLimit}/></>}
    readouts={<><Readout label={tr("Paso y punto cero")} value={`${num(scale,4)}, ${zero}`}/><Readout label={tr("Error cuadrático medio")} value={num(mse,5)}/><Readout label={tr("Recorte / redondeo")} value={`${num(clipped,5)} / ${num(rounding,5)}`}/><Readout label="SQNR dB" value={num(10*Math.log10(power/mse),2)} emphasis/></>}>
    <div style={{padding:'1rem'}}><div>{""}{tr("Pesos originales (azul) y reconstruidos (naranja); 16 intervalos de -2 a 2, extremos agrupados. Rango representable [")}{""}{num(lo,3)}, {num(hi,3)}{""}{tr("]. El afín usa como rango solicitado [-L, L/2].")}{""}</div><div style={{display:'flex',alignItems:'end',height:180,gap:2,marginTop:'1rem'}}>{a.map((v,i)=><div key={i} style={{display:'flex',alignItems:'end',flex:'1 1 0',height:'100%'}}><div style={{width:'50%',height:`${v/peak*100}%`,background:'var(--viz-1)'}}/><div style={{width:'50%',height:`${b[i]/peak*100}%`,background:'var(--viz-2)'}}/></div>)}</div><div style={{display:'flex',justifyContent:'space-between',color:'var(--ink-2)',fontSize:'var(--text-xs)'}}><span>−2</span><span>0</span><span>2</span></div></div>
  </Widget>;
}
