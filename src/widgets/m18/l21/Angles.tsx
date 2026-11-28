import type { Locale } from '@/lib/i18n';
import { useMemo,useState } from 'react';
import { Widget, Slider, Segmented, LineChart, Readout, num } from '@/widgets/kit';

/** Compara el extremo angular entrenado y extendido en cada par de RoPE. */
export default function Angles({ locale = 'es' }: { locale?: Locale } = {}){
const en = locale === 'en'; const tr = (spanish: string, english: string) => en ? english : spanish;

 const [mode,setMode]=useState<'base'|'pi'|'ntk'|'yarn'>('pi');const [scale,setScale]=useState(4);const [d,setD]=useState(32);const L=256,theta=10000;
 const data=useMemo(()=>{
  const f=Array.from({length:d/2},(_,j)=>theta**(-2*j/d));
  const ff=f.map((v,j)=>{if(mode==='pi')return v/scale;if(mode==='ntk')return (theta*scale**(d/(d-2)))**(-2*j/d);if(mode==='yarn'){const r=L*v/(2*Math.PI),g=Math.max(0,Math.min(1,(r-1)/31));return (1-g)*v/scale+g*v;}return v;});
  const train=f.map((v,j):[number,number]=>[j,(L-1)*v]), extended=ff.map((v,j):[number,number]=>[j,(scale*L-1)*v]);
  return {train,extended,inside:extended.filter((p,i)=>p[1]<=train[i][1]+1e-12).length,fast:ff[0]/f[0]};
 },[mode,scale,d]);
 return <Widget locale={locale} layout="bottom" hint={tr("Compara el último ángulo discreto; PI con m/s queda en el intervalo continuo [0,L), pero rebasa ligeramente L−1.","Compares the last discrete angle; PI with m/s lies in the continuous interval [0,L), but slightly exceeds L−1.")} onReset={()=>{setMode('pi');setScale(4);setD(32);}}
 controls={<><Segmented label={tr("Escalado","Scaling")} value={mode} onChange={setMode} options={[{value:'base',label:tr("Sin escalar","Unscaled")},{value:'pi',label:'PI'},{value:'ntk',label:'NTK'},{value:'yarn',label:'YaRN'}]}/><Slider label={tr("Factor de extensión","Extension factor")} min={2} max={4} step={1} value={scale} onChange={setScale}/><Slider label={tr("Dimensión por cabeza","Dimension per head")} min={8} max={128} step={8} value={d} onChange={setD}/></>}
 readouts={<><Readout label={tr("Pares dentro del máximo discreto original","Pairs within the original discrete maximum")} value={`${data.inside} / ${d/2}`}/><Readout label={tr("Frecuencia rápida modificada / original","Modified / original fast frequency")} value={num(data.fast,3)}/></>}>
 <LineChart series={[{name:tr("Último ángulo entrenado","Last trained angle"),points:data.train,color:'var(--viz-1)'},{name:tr("Último ángulo extendido","Last extended angle"),points:data.extended,color:'var(--viz-2)',dashed:true}]} x={{label:tr("Índice de par","Pair index")}} y={{label:tr("Ángulo (radianes)","Angle (radians)"),log:true}} height={260}/>
 </Widget>;
}
