import ManyShotEnglish from './ManyShot.english';
import { useWidgetLocale } from '@/widgets/kit/locale';
import type { Locale } from '@/lib/i18n';
import {useState} from 'react';
import {Widget,Slider,Segmented,Readout,num} from '@/widgets/kit';
import rows from './manyshot_color.json';

function fit(lo:number,hi:number){
  const xs=rows.filter(r=>r.examples>=lo&&r.examples<=hi).map(r=>[Math.log(r.examples),Math.log(r.nll)]);
  const xbar=xs.reduce((s,x)=>s+x[0],0)/xs.length,ybar=xs.reduce((s,x)=>s+x[1],0)/xs.length;
  const slope=xs.reduce((s,x)=>s+(x[0]-xbar)*(x[1]-ybar),0)/xs.reduce((s,x)=>s+(x[0]-xbar)**2,0);
  return {b:-slope,intercept:ybar-slope*xbar};
}
function ManyShotSpanish(){
  const [index,setIndex]=useState(3),[range,setRange]=useState('early'),row=rows[index];
  const f=range==='early'?fit(1,16):fit(4,64);
  const x=(n:number)=>45+275*Math.log2(n)/7,y=(n:number)=>155-125*(Math.log10(n)+1)/2;
  const extrap=[1,2,4,8,16,32,64,128].map(n=>[n,Math.exp(f.intercept)*n**(-f.b)] as const);
  return <Widget layout="bottom" hint="Una sola plantilla inocua y Qwen2.5-0.5B-Instruct en GPU. Teacher forcing mide un token RED, no una tasa de éxito; la línea ajustada y su extrapolación no demuestran una ley universal." onReset={()=>{setIndex(3);setRange('early');}}
    controls={<><Slider label="Condición medida" min={1} max={7} step={1} value={index} onChange={setIndex} format={v=>`${rows[v].examples} ejemplos`}/><Segmented label="Rango de ajuste" value={range} onChange={setRange} options={[{value:'early',label:'1 a 16'},{value:'late',label:'4 a 64'}]}/></>}
    readouts={<><Readout label="NLL del token RED" value={num(row.nll,3)}/><Readout label="Probabilidad del token RED" value={num(Math.exp(-row.nll),3)}/><Readout label="Exponente ajustado" value={num(f.b,3)}/><Readout label="Tokens de entrada" value={String(row.input_tokens)}/></>}>
    <div style={{padding:'1rem',color:'var(--ink)'}}><p>NLL frente a ejemplos (ambos ejes logarítmicos)</p><svg viewBox="0 0 340 220" role="img" aria-label="NLL medida y ajuste de ley de potencia" style={{display:'block',width:'100%',maxWidth:700,margin:'auto'}}>
      {[.1,1,10].map(v=><g key={v}><line x1="45" x2="320" y1={y(v)} y2={y(v)} stroke="var(--axis)"/><text x="38" y={y(v)+4} textAnchor="end" fill="var(--ink)" fontSize="11">{v}</text></g>)}
      {[1,4,16,64,128].map(v=><text key={v} x={x(v)} y="174" textAnchor="middle" fill="var(--ink)" fontSize="11">{v}</text>)}
      <polyline points={extrap.map(([n,v])=>`${x(n)},${y(v)}`).join(' ')} fill="none" stroke="var(--viz-2)" strokeDasharray="4 4" strokeWidth="2"/>
      {rows.slice(1).map(r=><circle key={r.examples} cx={x(r.examples)} cy={y(r.nll)} r={r.examples===row.examples?5:3} fill="var(--viz-1)"/>)}
      <text x="182" y="196" textAnchor="middle" fill="var(--ink)" fontSize="12">Ejemplos en contexto</text>
    </svg><p style={{fontSize:13}}>Puntos: observaciones. Línea discontinua: ajuste, también fuera del rango elegido. Con cero ejemplos, la NLL fue 8,467 y no se representa en el eje logarítmico.</p></div>
  </Widget>;
}


export default function ManyShot({ locale }: { locale?: Locale } = {}) {
  const language = useWidgetLocale(locale);
  return language === 'en' ? <ManyShotEnglish /> : <ManyShotSpanish />;
}
