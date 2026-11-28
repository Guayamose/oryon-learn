import type { Locale } from '@/lib/i18n';
import { english } from './translations';
import {useState} from 'react';
import {Widget,Slider,Readout,num} from '@/widgets/kit';
import weights from '@/widgets/m21/l23/weights.json';
import {nf4,int4,fp4,nearest} from './formats';

/** Una muestra real pequeña, cuantizada con las mismas escalas en tres rejillas. */
export default function Formats({ locale = 'es' }: { locale?: Locale } = {}){
const en = locale === 'en'; const tr = (text: string) => en ? (english[text] ?? text) : text;

  const [factor,setFactor]=useState(1), block=weights[0].slice(0,64);
  const max=Math.max(...block.map(Math.abs)),scale=max*factor;
  const formats=[{name:tr("INT4 simétrico"),levels:int4,color:'var(--viz-1)'},{name:'NF4',levels:nf4,color:'var(--viz-2)'},{name:'FP4 E2M1',levels:fp4,color:'var(--viz-3)'}];
  const error=(levels:number[])=>block.reduce((sum,v)=>sum+(v-nearest(v/scale,levels)*scale)**2,0)/block.length;
  const domain=max*1.5;const xpos=(v:number)=>50+(v/domain+1)*175;
  const counts=Array(24).fill(0);for(const v of block)counts[Math.min(23,Math.max(0,Math.floor((v/domain+1)*12)))]++;
  return <Widget locale={locale} hint={tr("Mueve la escala común; una escala pequeña recorta valores y una grande separa los niveles.")} onReset={()=>setFactor(1)}
    controls={<Slider label={tr("Escala / máximo del bloque")} min={0.5} max={1.5} step={0.05} value={factor} onChange={setFactor}/>}
    readouts={formats.map(f=><Readout key={f.name} label={`MSE ${f.name}`} value={num(error(f.levels),6)}/>)}>
    <div style={{padding:'1rem'}}><p>{""}{tr("Histograma y niveles de 64 pesos reales de una fila, con una escala común.")}{""}</p><svg viewBox="0 0 400 225" role="img" aria-label={tr("Histograma de pesos y niveles de tres formatos de cuatro bits")} style={{width:'100%',maxWidth:600}}>
      {counts.map((v,i)=><rect key={i} x={50+i*350/24} y={80-v*60/Math.max(...counts)} width={350/24-1} height={v*60/Math.max(...counts)} fill="var(--line-strong)"/>)}
      {formats.map((f,i)=><g key={f.name}><text x="5" y={112+i*39} fill="var(--ink)" fontSize="14">{f.name.split(' ')[0]}</text><line x1="50" y1={108+i*39} x2="400" y2={108+i*39} stroke="var(--line-strong)"/>{f.levels.map((v,j)=><line key={j} x1={xpos(v*scale)} x2={xpos(v*scale)} y1={99+i*39} y2={117+i*39} stroke={f.color} strokeWidth="2"/>)}</g>)}
      <text x="50" y="221" fill="var(--ink-2)" fontSize="14">{""}{tr("−1.5 × máximo")}{""}</text><text x="400" y="221" textAnchor="end" fill="var(--ink-2)" fontSize="14">{""}{tr("+1.5 × máximo")}{""}</text>
    </svg><p style={{color:'var(--ink-2)'}}>{""}{tr("INT4 simétrico y E2M1 tienen dos códigos de cero o un código sin usar; se dibujan sus 15 valores distintos. NF4 tiene 16 valores.")}{""}</p></div>
  </Widget>;
}
