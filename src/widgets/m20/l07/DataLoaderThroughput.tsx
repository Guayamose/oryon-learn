import type { Locale } from '@/lib/i18n';
import { english } from './translations';
import {useState} from 'react';
import {Segmented, Slider, Widget, num} from '@/widgets/kit';

type Stage={start:number;end:number;worker:number;copyStart:number;copyEnd:number;gpuStart:number;gpuEnd:number};
export function schedule(workers:number,prefetch:number,read:number,prepare:number,copy:number,train:number,count=10):Stage[]{
 const available=Array(workers).fill(0) as number[], out:Stage[]=[];let copyEnd=0,gpuEnd=0;
 for(let i=0;i<count;i++){
  const worker=i%workers,start=Math.max(available[worker],i>=prefetch?out[i-prefetch].gpuStart:0),end=start+read+prepare;
  available[worker]=end;
  const copyStart=Math.max(end,copyEnd),done=copyStart+copy,gpuStart=Math.max(done,gpuEnd),nextEnd=gpuStart+train;
  out.push({start,end,worker,copyStart,copyEnd:done,gpuStart,gpuEnd:nextEnd});copyEnd=done;gpuEnd=nextEnd;
 }
 return out;
}
export default function DataLoaderThroughput({ locale = 'es' }: { locale?: Locale } = {}){
const en = locale === 'en'; const tr = (text: string) => en ? (english[text] ?? text) : text;

 const [workers,setWorkers]=useState(2),[prefetch,setPrefetch]=useState(2),[read,setRead]=useState(20),[prepare,setPrepare]=useState(20),[copy,setCopy]=useState(8),[train,setTrain]=useState(25),[pin,setPin]=useState<'normal'|'fijada'>('normal');
 const actualCopy=copy*(pin==='fijada'?.5:1),rows=schedule(workers,prefetch,read,prepare,actualCopy,train),total=rows[rows.length-1].gpuEnd,busy=rows.length*train,idle=total-busy,scale=total||1;
 const reset=()=>{setWorkers(2);setPrefetch(2);setRead(20);setPrepare(20);setCopy(8);setTrain(25);setPin('normal');};
 const bar=(start:number,end:number,color:string,label:string)=> <div title={`${label}: ${num(start,1)} a ${num(end,1)} ms`} style={{position:'absolute',left:`${100*start/scale}%`,width:`${100*(end-start)/scale}%`,top:'.2rem',height:'.9rem',background:color,borderRadius:'.2rem'}}/>;
 return <Widget locale={locale} layout="bottom" hint={tr("Cambia los tiempos supuestos y comprueba si la GPU espera al siguiente lote.")} onReset={reset} controls={<>
  <Slider label={tr("Workers independientes")} value={workers} min={1} max={8} step={1} onChange={setWorkers} format={x=>String(x)}/>
  <Slider label={tr("Lotes admitidos antes de uso")} value={prefetch} min={1} max={8} step={1} onChange={setPrefetch} format={x=>String(x)}/>
  <Slider label={tr("Lectura por lote y worker")} value={read} min={1} max={80} step={1} onChange={setRead} format={x=>`${x} ms`}/>
  <Slider label={tr("Preparación por lote")} value={prepare} min={1} max={80} step={1} onChange={setPrepare} format={x=>`${x} ms`}/>
  <Slider label={tr("Copia sin fijar por lote")} value={copy} min={1} max={40} step={1} onChange={setCopy} format={x=>`${x} ms`}/>
  <Slider label={tr("Paso de GPU por lote")} value={train} min={1} max={80} step={1} onChange={setTrain} format={x=>`${x} ms`}/>
  <Segmented label={tr("Memoria para copia")} value={pin} onChange={setPin} options={[{value:'normal',label:'Normal'},{value:'fijada',label:tr("Fijada")}]}/>
 </>} readouts={<><div><span>{""}{tr("Tiempo de diez lotes")}{""}</span><br/><strong>{num(total,1)} ms</strong></div><div><span>{""}{tr("GPU ocupada")}{""}</span><br/><strong>{num(100*busy/total,1)} %</strong></div><div><span>{""}{tr("Espera de GPU")}{""}</span><br/><strong>{num(idle,1)} ms</strong></div></>}>
  <p style={{color:'var(--ink-2)',fontSize:'var(--text-sm)'}}>{""}{tr("Simulación determinista, no una medición. Cada worker lee y prepara un lote en serie; una sola vía de copia y la GPU trabajan en paralelo con ellos. La cola limita lotes iniciados pero aún no entregados a la GPU. Se supone disco sin contención y tiempos iguales entre lotes.")}{""}</p>
  <div role="img" aria-label={`${en ? "Timeline of ten batches: " : "Cronología de diez lotes: "}${num(total,1)}${en ? " milliseconds, GPU busy " : " milisegundos, GPU ocupada "}${num(100*busy/total,1)}${en ? " percent" : " por ciento"}`} style={{display:'grid',gap:'.4rem'}}>{Array.from({length:workers},(_,w)=><div key={w} style={{display:'grid',gridTemplateColumns:'6.2rem 1fr',alignItems:'center',gap:'.3rem'}}><span>Worker {w+1}</span><div style={{position:'relative',height:'1.3rem',background:'var(--surface-2)',border:'1px solid var(--line)'}}>{rows.filter(x=>x.worker===w).map((x,i)=><span key={i}>{bar(x.start,x.start+read,'var(--viz-1)',tr("Lectura"))}{bar(x.start+read,x.end,'var(--viz-2)',tr("Preparación"))}</span>)}</div></div>)}<div style={{display:'grid',gridTemplateColumns:'6.2rem 1fr',alignItems:'center',gap:'.3rem'}}><span>{""}{tr("Copia")}{""}</span><div style={{position:'relative',height:'1.3rem',background:'var(--surface-2)',border:'1px solid var(--line)'}}>{rows.map((x,i)=><span key={i}>{bar(x.copyStart,x.copyEnd,'var(--viz-3)',tr("Copia"))}</span>)}</div></div><div style={{display:'grid',gridTemplateColumns:'6.2rem 1fr',alignItems:'center',gap:'.3rem'}}><span>GPU</span><div style={{position:'relative',height:'1.3rem',background:'var(--surface-2)',border:'1px solid var(--line)'}}>{rows.map((x,i)=><span key={i}>{bar(x.gpuStart,x.gpuEnd,'var(--viz-4)',tr("Entrenamiento"))}</span>)}</div></div></div>
  <p style={{fontSize:'var(--text-xs)',color:'var(--ink-2)'}}>{""}{tr("Leyenda:")}{" "}<span style={{color:'var(--viz-1)'}}>{""}{tr("lectura")}{""}</span>, <span style={{color:'var(--viz-2)'}}>{""}{tr("preparación")}{""}</span>, <span style={{color:'var(--viz-3)'}}>{""}{tr("copia")}{""}</span>, <span style={{color:'var(--viz-4)'}}>{""}{tr("entrenamiento")}{""}</span>{""}{tr("; fondo vacío = recurso ocioso. El intervalo completo incluye el arranque sin datos. En este modelo, fijar memoria reduce la duración de la copia a la mitad por hipótesis; el factor real debe medirse y la fijación consume memoria de host. Más workers no garantiza mejorar si hay contención.")}{""}</p>
 </Widget>;
}
