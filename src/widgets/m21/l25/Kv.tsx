import type { Locale } from '@/lib/i18n';
import { english } from './translations';
import {useState} from 'react';
import {Widget,Slider,Readout,Select,num} from '@/widgets/kit';
import data from './kv.json';
type Axis='channel'|'token';
function quantize(x:number[][],bits:number,axis:Axis){
  const levels=2**bits-1,rows=x.length,cols=x[0].length;
  return x.map((row,i)=>row.map((v,j)=>{
    const group=axis==='token'?row:Array.from({length:rows},(_,k)=>x[k][j]);
    const lo=Math.min(...group),hi=Math.max(...group),scale=Math.max((hi-lo)/levels,1e-12);
    return Math.min(levels,Math.max(0,Math.round((v-lo)/scale)))*scale+lo;
  }));
}
function attention(k:number[][],v:number[][]){const logits=k.map(row=>row.reduce((sum,x,j)=>sum+x*data.query[j],0)/Math.sqrt(data.query.length));const max=Math.max(...logits),p=logits.map(x=>Math.exp(x-max)),sum=p.reduce((a,b)=>a+b,0),prob=p.map(x=>x/sum);return {prob,out:v[0].map((_,j)=>v.reduce((s,row,i)=>s+row[j]*prob[i],0))};}
const reference=attention(data.key,data.value);
export default function Kv({ locale = 'es' }: { locale?: Locale } = {}){
const en = locale === 'en'; const tr = (text: string) => en ? (english[text] ?? text) : text;

  const [bits,setBits]=useState(2),[ka,setKa]=useState<Axis>('channel'),[va,setVa]=useState<Axis>('token');
  const k=quantize(data.key,bits,ka),v=quantize(data.value,bits,va),result=attention(k,v);
  const mse=result.out.reduce((s,x,i)=>s+(x-reference.out[i])**2,0)/result.out.length;
  const tv=result.prob.reduce((s,x,i)=>s+Math.abs(x-reference.prob[i]),0)/2;
  const opts=[{value:'channel' as const,label:tr("Por canal (tokens)")},{value:'token' as const,label:tr("Por token (canales)")}];
  const map=(title:string,values:number[][])=>{const max=Math.max(...values.flat().map(Math.abs));return <div><p>{title}{""}{tr(": 32 tokens × primeras 32 dimensiones")}{""}</p><div style={{display:'grid',gridTemplateColumns:'repeat(32,minmax(0,1fr))'}}>{values.flatMap((row,i)=>row.slice(0,32).map((x,j)=><div key={`${i}-${j}`} title={`token ${i}${en ? ", channel " : ", canal "}${j}: ${num(x,3)}`} style={{height:6,background:x>=0?'var(--viz-1)':'var(--viz-2)',opacity:.08+.92*Math.abs(x)/max}}/>))}</div></div>;};
  return <Widget locale={locale} hint={tr("Cambia los ejes y bits; la consulta final y la caché son de un solo prompt, capa y cabeza.")} onReset={()=>{setBits(2);setKa('channel');setVa('token');}}
    controls={<><Slider label={tr("Bits para claves y valores")} min={2} max={4} step={1} value={bits} onChange={setBits}/><Select label={tr("Claves")} value={ka} options={opts} onChange={setKa}/><Select label={tr("Valores")} value={va} options={opts} onChange={setVa}/></>}
    readouts={<><Readout label={tr("MSE de salida de atención")} value={num(mse,7)} emphasis/><Readout label={tr("Distancia TV de atención")} value={num(tv,5)}/></>}>
    <div style={{padding:'1rem',display:'grid',gap:'1rem'}}>{map(tr("Claves cuantizadas"),k)}{map(tr("Valores cuantizados"),v)}<p style={{color:'var(--ink-2)'}}>{""}{tr("Azul: positivo; naranja: negativo. El cálculo usa las 64 dimensiones y la última consulta después de RoPE; los mapas muestran 32. Escala afín por grupo completo, sin ventana residual.")}{""}</p></div>
  </Widget>;
}
