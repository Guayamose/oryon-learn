import type { Locale } from '@/lib/i18n';
import { english } from './translations';
import {useState} from 'react';
import {Widget,Slider,Readout,num,r2} from '@/widgets/kit';
import data from '@/widgets/m21/l24/activations.json';
const W=data.weights_first_32_outputs.slice(0,16),X=data.x;
const norms=Array.from({length:16},(_,j)=>Math.sqrt(X.reduce((sum,row)=>sum+row[j]**2,0)));
function mask(removed:number,wanda:boolean){return W.map(row=>{const order=row.map((w,j)=>({j,score:Math.abs(w)*(wanda?norms[j]:1)})).sort((a,b)=>a.score-b.score||a.j-b.j);const drop=new Set(order.slice(0,removed).map(x=>x.j));return row.map((_,j)=>!drop.has(j));});}
function mse(m:boolean[][]){let loss=0;for(const x of X)for(let i=0;i<W.length;i++){let d=0;for(let j=0;j<16;j++)if(!m[i][j])d+=W[i][j]*x[j];loss+=d*d;}return loss/(X.length*W.length);}
export default function Wanda({ locale = 'es' }: { locale?: Locale } = {}){
const en = locale === 'en'; const tr = (text: string) => en ? (english[text] ?? text) : text;

  const [removed,setRemoved]=useState(8),mag=mask(removed,false),wan=mask(removed,true);
  const draw=(label:string,m:boolean[][])=> <div style={{flex:'1 1 180px',maxWidth:320,minWidth:0}}><p>{label}</p><div style={{display:'grid',gridTemplateColumns:'repeat(16,minmax(0,1fr))',gap:1,width:'100%'}}>{m.flatMap((row,i)=>row.map((keep,j)=><div key={`${i}-${j}`} style={{height:12,background:keep?'var(--viz-1)':'var(--surface-3)'}}/>))}</div></div>;
  return <Widget locale={locale} hint={tr("Elige cuántos pesos por fila se eliminan; Wanda pondera cada peso por la norma de su canal de entrada.")} onReset={()=>setRemoved(8)} controls={<Slider label={tr("Pesos eliminados por fila")} min={0} max={16} step={1} value={removed} onChange={setRemoved}/>}
    readouts={<><Readout label={tr("MSE magnitud")} value={num(mse(mag),6)}/><Readout label={tr("MSE Wanda")} value={num(mse(wan),6)} emphasis/></>}>
    <div style={{padding:'1rem'}}><p>{""}{tr("16 salidas × 16 canales seleccionados de q_proj. Azul: conservado. La pérdida es del producto parcial sobre 32 tokens.")}{""}</p><p>{""}{tr("Norma de activación por canal:")}{""}</p><div style={{display:'flex',height:64,alignItems:'end',gap:2,maxWidth:320}}>{norms.map((v,j)=><div key={j} title={`${en ? "channel " : "canal "}${data.channels[j]}: ${num(v,3)}`} style={{flex:'1 1 0',height:`${r2(v/Math.max(...norms)*100)}%`,background:'var(--viz-2)'}}/>)}</div><div style={{display:'flex',flexWrap:'wrap',gap:'1rem'}}>{draw(tr("Magnitud"),mag)}{draw('Wanda',wan)}</div><p style={{color:'var(--ink-2)',marginTop:'1rem'}}>{""}{tr("Las activaciones y pesos proceden de un solo prompt de SmolLM2-135M, no son una evaluación general del modelo.")}{""}</p></div>
  </Widget>;
}
