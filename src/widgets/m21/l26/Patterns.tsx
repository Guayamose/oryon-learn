import type { Locale } from '@/lib/i18n';
import { english } from './translations';
import {useState} from 'react';
import {Widget,Slider,Readout,Select,num,r2} from '@/widgets/kit';
import data from './speed.json';
export default function Patterns({ locale = 'es' }: { locale?: Locale } = {}){
const en = locale === 'en'; const tr = (text: string) => en ? (english[text] ?? text) : text;

  const [i,setI]=useState(1),[pattern,setPattern]=useState<'random'|'nm'|'blocks'|'channels'>('random'),point=data.results[i],density=point.actual_density;
  const kept=(j:number)=>{const row=Math.floor(j/20),col=j%20;if(pattern==='nm')return ((col+row)%4)<2;if(pattern==='blocks')return (((Math.floor(row/4)*23+Math.floor(col/4)*71+31)%101)/101)<density;if(pattern==='channels')return ((col*71+31)%101)/101<density;return ((j*131+31)%401)/401<density;};
  const ymax=Math.max(1.1,...data.results.map(p=>p.ratio))*1.1, sx=(d:number)=>r2(35+d*300),sy=(r:number)=>r2(145-r/ymax*115);
  return <Widget locale={locale} hint={tr("El patrón es ilustrativo. Los tiempos medidos corresponden a CSR no estructurado y matriz densa equivalente.")} onReset={()=>{setI(1);setPattern('random');}} controls={<><Select label={tr("Patrón ilustrativo")} value={pattern} onChange={setPattern} options={[{value:'random',label:tr("No estructurado")},{value:'nm',label:'2:4'},{value:'blocks',label:tr("Por bloques")},{value:'channels',label:tr("Por canales")}]}/><Slider label={tr("Punto de densidad medido")} min={0} max={data.results.length-1} step={1} value={i} onChange={setI}/></>}
    readouts={<><Readout label={tr("Densidad observada")} value={num(density,3)}/><Readout label={tr("Denso / CSR")} value={`${num(point.ratio,2)} ×`} emphasis/><Readout label={tr("Memoria CSR / denso")} value={`${num(point.csr_bytes/point.dense_bytes,2)} ×`}/></>}>
    <div style={{padding:'1rem'}}><p>{""}{tr("RTX 3060, FP32, matriz 2048 × 2048, lote 16; tiempos de una ejecución.")}{""}</p><div style={{display:'grid',gridTemplateColumns:'repeat(20,1fr)',gap:1,maxWidth:400}}>{Array.from({length:400},(_,j)=><span key={j} style={{height:9,background:kept(j)?'var(--viz-1)':'var(--surface-3)'}}/>)}</div>
      <svg viewBox="0 0 370 175" role="img" aria-label={tr("Razón de tiempo denso sobre CSR frente a densidad")} style={{width:'100%',maxWidth:500,marginTop:'1rem'}}><line x1="35" y1="145" x2="335" y2="145" stroke="var(--ink-2)"/><line x1="35" y1={sy(1)} x2="335" y2={sy(1)} stroke="var(--line-strong)" strokeDasharray="4 3"/><polyline points={data.results.map(p=>`${sx(p.actual_density)},${sy(p.ratio)}`).join(' ')} fill="none" stroke="var(--viz-1)" strokeWidth="2"/>{data.results.map((p,j)=><circle key={j} cx={sx(p.actual_density)} cy={sy(p.ratio)} r={i===j?5:3} fill="var(--viz-1)"/>)}<text x="35" y="162" fill="var(--ink)" fontSize="12">0</text><text x="325" y="162" fill="var(--ink)" fontSize="12">1</text><text x="39" y={sy(1)-4} fill="var(--ink-2)" fontSize="11">1×</text></svg>
      <p>{""}{tr("Patrón ilustrativo: 2:4 conserva siempre dos de cuatro. Curva: tiempo denso / CSR según densidad, con línea discontinua en 1×. Denso:")}{" "}{num(point.dense_ms,3)} {" "}{tr("ms; CSR:")}{" "}{num(point.csr_ms,3)} ms.</p><p style={{color:'var(--ink-2)'}}>{""}{tr("Se cuentan valores e índices CSR. La prueba 2:4 de esta instalación indicó que cuSPARSELt no estaba disponible; aquí no se atribuye una velocidad a ese formato.")}{""}</p></div>
  </Widget>;
}
