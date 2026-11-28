import type { Locale } from '@/lib/i18n';
import { useWidgetLocale } from '@/widgets/kit/locale';
import { useState } from 'react';
import { Widget, Readout, Player, useStepper, num } from '@/widgets/kit';
export default function SineVC({ locale }: { locale?: Locale } = {}){
  const en = useWidgetLocale(locale) === 'en';
  const tr = (spanish: string, english: string) => en ? english : spanish;
  const [labels,setLabels]=useState([1,0,1,0,1,0]), stepper=useStepper(7,{interval:700}), n=stepper.step;
  const N=labels.slice(0,n).reduce((a,v,i)=>a+(v?2:7)*10**i,0), omega=2*Math.PI*N;
  const phases=labels.map((_,i)=>(N%10**(i+1))/10**(i+1));
  return <Widget locale={locale} onReset={()=>{setLabels([1,0,1,0,1,0]);stepper.reset();}} hint={tr("Cambia etiquetas y reproduce la construcción: cada nuevo dígito conserva los signos ya fijados. Se muestran seis puntos para evitar problemas de precisión.", "Change labels and play the construction: each new digit preserves the signs already fixed. Six points are shown to avoid precision problems.")}
    controls={<><Player locale={locale} stepper={stepper} label={s=>`${s} ${tr("de 6 signos fijados", "of 6 signs fixed")}`}/><div style={{display:'grid',gridTemplateColumns:'repeat(3,minmax(0,1fr))',gap:6,marginTop:10}}>{labels.map((v,i)=><button type="button" key={i} onClick={()=>{setLabels(old=>old.map((z,j)=>j===i?1-z:z));stepper.reset();}} style={{padding:'8px 3px',border:'1px solid var(--viz-axis)',borderRadius:5,background:'var(--viz-surface)',color:'var(--ink)'}}>x{i+1}: {v}</button>)}</div></>}
    readouts={<><Readout label={tr("Entero N", "Integer N")} value={String(N)}/><Readout label={tr("Frecuencia ω = 2πN", "Frequency ω = 2πN")} value={num(omega,2)}/><Readout label={tr("Signos fijados", "Signs fixed")} value={`${n} / 6`} emphasis/></>}>
    <div style={{display:'grid',gridTemplateColumns:'repeat(3,minmax(0,1fr))',gap:10}}>{labels.map((v,i)=><div key={i} style={{border:'1px solid var(--viz-axis)',borderRadius:6,padding:10,textAlign:'center',color:'var(--ink-2)'}}><strong>x = 10⁻{i+1}</strong><div>{tr("deseado: ", "target: ")}{v}</div>{i<n?<><svg viewBox="0 0 100 44" style={{width:'100%'}} role="img" aria-label={`${tr("Seno alrededor del punto", "Sine around point")} ${i+1}`}><line x1="0" x2="100" y1="22" y2="22" stroke="var(--viz-axis)"/><path d={Array.from({length:51},(_,j)=>`${j?'L':'M'}${2*j},${22-18*Math.sin(2*Math.PI*(phases[i]+.6*(j/50-.5)))}`).join(' ')} fill="none" stroke="var(--viz-1)" strokeWidth="2"/><circle cx="50" cy={22-18*Math.sin(2*Math.PI*phases[i])} r="3" fill="var(--viz-2)"/></svg><div>sin: {num(Math.sin(2*Math.PI*phases[i]),3)}</div></>:<div>{tr("pendiente", "pending")}</div>}</div>)}</div><p style={{fontSize:13,color:'var(--ink-2)'}}>{tr("Cada curva es una ventana local de fase alrededor del punto; no comparten escala horizontal de x.", "Each curve is a local phase window around a point; they do not share a horizontal x scale.")}</p>
  </Widget>;
}
