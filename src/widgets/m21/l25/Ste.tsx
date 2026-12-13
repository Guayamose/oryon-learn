import type { Locale } from '@/lib/i18n';
import { english } from './translations';
import {useState} from 'react';
import {Widget,Slider,Readout,Select,Toggle,num} from '@/widgets/kit';
export default function Ste({ locale = 'es' }: { locale?: Locale } = {}){
const en = locale === 'en'; const tr = (text: string) => en ? (english[text] ?? text) : text;

  const [step,setStep]=useState(0),[mode,setMode]=useState<'clip'|'identity'>('clip'),[learn,setLearn]=useState(false);
  const target=1.5, limit=3;let w=4.2,s=1;const history=[{w,s,q:3}];
  for(let i=0;i<40;i++){
    const u=w/s,q=Math.max(-limit,Math.min(limit,Math.round(u)))*s,grad=q-target;
    const gw=mode==='clip' && Math.abs(u)>limit ? 0 : grad;
    const gs=(u < -limit ? -limit : u > limit ? limit : Math.round(u)-u)*grad/Math.sqrt(limit);
    w-=0.12*gw;if(learn)s=Math.max(.05,s-.02*gs);
    history.push({w,s,q:Math.max(-limit,Math.min(limit,Math.round(w/s)))*s});
  }
  const current=history[step];
  return <Widget locale={locale} hint={tr("Compara el STE recortado y el de identidad en una pérdida cuadrática; opcionalmente aprende la escala.")} onReset={()=>{setStep(0);setMode('clip');setLearn(false);}}
    controls={<><Select label={tr("Gradiente del peso")} value={mode} onChange={setMode} options={[{value:'clip',label:tr("STE con recorte")},{value:'identity',label:tr("STE identidad")}]}/><Toggle label={tr("Aprender escala")} checked={learn} onChange={setLearn}/><Slider label={tr("Paso")} min={0} max={40} step={1} value={step} onChange={setStep}/></>}
    readouts={<><Readout label={tr("Peso latente")} value={num(current.w,3)}/><Readout label={tr("Peso cuantizado")} value={num(current.q,3)} emphasis/><Readout label={tr("Escala")} value={num(current.s,3)}/><Readout label={tr("Pérdida")} value={num((current.q-target)**2/2,4)}/></>}>
    <div style={{padding:'1rem'}}><p>{""}{tr("Objetivo 1.5, peso inicial 4.2, rejilla de −3 a 3 por la escala. Las líneas muestran el peso latente y su valor cuantizado a lo largo de 40 pasos.")}{""}</p>
      <svg viewBox="0 0 420 200" role="img" aria-label={tr("Trayectoria del peso latente y cuantizado")} style={{width:'100%',maxWidth:620}}>
        <line x1="25" y1="165" x2="405" y2="165" stroke="var(--ink-2)"/><line x1="25" x2="405" y1={165-target*30} y2={165-target*30} stroke="var(--ink-2)" strokeWidth="1.5" strokeDasharray="5 4"/>
        <polyline points={history.map((p,i)=>`${25+i*9.5},${165-p.w*30}`).join(' ')} fill="none" stroke="var(--viz-1)" strokeWidth="2"/><polyline points={history.map((p,i)=>`${25+i*9.5},${165-p.q*30}`).join(' ')} fill="none" stroke="var(--viz-2)" strokeWidth="2" strokeDasharray="2 3"/>
        <line x1={25+step*9.5} x2={25+step*9.5} y1="20" y2="165" stroke="var(--ink-2)"/><text x="25" y="185" fill="var(--ink)" fontSize="12">0</text><text x="385" y="185" fill="var(--ink)" fontSize="12">40</text>
      </svg><p style={{color:'var(--ink-2)'}}>{en ? "Solid line: latent weight. Short dashes: quantized weight. Long dashes: target. The scale surrogate follows LSQ with normalization for this single weight." : "Línea continua: peso latente. Trazos cortos: peso cuantizado. Trazos largos: objetivo. La derivada sustituta de la escala sigue LSQ con normalización para este único peso."}</p></div>
  </Widget>;
}
