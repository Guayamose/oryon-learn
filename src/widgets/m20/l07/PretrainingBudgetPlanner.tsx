import type { Locale } from '@/lib/i18n';
import { english } from './translations';
import {useState} from 'react';
import {Slider, Widget, num} from '@/widgets/kit';

export default function PretrainingBudgetPlanner({ locale = 'es' }: { locale?: Locale } = {}){
const en = locale === 'en'; const tr = (text: string) => en ? (english[text] ?? text) : text;

 const [n,setN]=useState(50),[emb,setEmb]=useState(10),[d,setD]=useState(1000),[speed,setSpeed]=useState(60000),[hours,setHours]=useState(8),[micro,setMicro]=useState(4),[length,setLength]=useState(512),[accum,setAccum]=useState(8);
 const tokens=d*1e6, params=n*1e6, batch=micro*length*accum, steps=Math.ceil(tokens/batch), flops=6*params*tokens, duration=tokens/speed/3600, reachable=speed*hours*3600, ratio=tokens/params, bytes=(n+emb)*1e6*16;
 const reset=()=>{setN(50);setEmb(10);setD(1000);setSpeed(60000);setHours(8);setMicro(4);setLength(512);setAccum(8);};
 return <Widget locale={locale} layout="bottom" hint={tr("Fija un presupuesto y sustituye el rendimiento de ejemplo por una medición para ese modelo y lote.")} onReset={reset} controls={<>
  <Slider label={tr("Parámetros no embedding (millones)")} value={n} min={10} max={200} step={5} onChange={setN} format={x=>`${x} M`}/>
  <Slider label={tr("Parámetros embedding (millones)")} value={emb} min={0} max={100} step={5} onChange={setEmb} format={x=>`${x} M`}/>
  <Slider label={tr("Tokens objetivo (millones)")} value={d} min={50} max={5000} step={50} onChange={setD} format={x=>`${x} M`}/>
  <Slider label={tr("Rendimiento introducido (tokens/s)")} value={speed} min={5000} max={150000} step={5000} onChange={setSpeed} format={x=>`${x}`}/>
  <Slider label={tr("Horas disponibles")} value={hours} min={1} max={48} step={1} onChange={setHours} format={x=>`${x} h`}/>
  <Slider label={tr("Secuencias por micro-lote")} value={micro} min={1} max={16} step={1} onChange={setMicro} format={x=>String(x)}/>
  <Slider label={tr("Longitud por secuencia")} value={length} min={128} max={2048} step={128} onChange={setLength} format={x=>String(x)}/>
  <Slider label={tr("Micro-lotes por actualización")} value={accum} min={1} max={32} step={1} onChange={setAccum} format={x=>String(x)}/>
 </>} readouts={<><div><span>{""}{tr("Cómputo aproximado")}{""}</span><br/><strong>{num(flops/1e18,2)} EFLOP</strong></div><div><span>{""}{tr("Tiempo estimado")}{""}</span><br/><strong>{num(duration,2)} h</strong></div><div><span>{""}{tr("Tokens por parámetro")}{""}</span><br/><strong>{num(ratio,1)}</strong></div><div><span>{""}{tr("Estado del modelo")}{""}</span><br/><strong>{num(bytes/2**30,2)} GiB</strong></div></>}>
  <p style={{color:'var(--ink-2)',fontSize:'var(--text-sm)'}}>{""}{tr("El valor de tokens/s es una hipótesis editable, no una medición de esta GPU. Mide el rendimiento sostenido para cada tamaño, lote y longitud: al cambiar el modelo no se ajusta automáticamente.")}{""}</p>
  <div style={{display:'grid',gridTemplateColumns:'repeat(auto-fit,minmax(min(100%,200px),1fr))',gap:'.6rem'}}>{[{label:tr("Objetivo"),value:`${num(tokens/1e6,0)} M tokens`,color:'var(--viz-1)'},{label:tr("Capacidad con las horas indicadas"),value:`${num(reachable/1e6,1)} M tokens`,color:'var(--viz-2)'},{label:tr("Lote y actualizaciones"),value:`${batch.toLocaleString('es-ES')} tokens · ${steps.toLocaleString('es-ES')}${en ? " steps" : " pasos"}`,color:'var(--viz-3)'}].map(x=><div key={x.label} style={{border:`1px solid ${x.color}`,borderRadius:'.4rem',padding:'.6rem'}}><span>{x.label}</span><br/><strong>{x.value}</strong></div>)}</div>
  <p style={{fontSize:'var(--text-sm)',color:'var(--ink-2)'}}>{duration<=hours?tr("El objetivo cabe en las horas indicadas bajo este rendimiento constante."):tr("El objetivo supera las horas indicadas bajo este rendimiento constante.")} {" "}{tr("El último lote puede necesitar truncado o superar el objetivo; evaluación y guardado no están incluidos.")}{""}</p>
  <p style={{fontSize:'var(--text-xs)',color:'var(--ink-2)'}}>{""}{tr("C ≈ 6ND usa N no embedding y D tokens como aproximación de ida y vuelta; omite detalles de atención y logits. Para el lote se supone una GPU, secuencias completas y ningún padding. La memoria mostrada suma 16 bytes por parámetro total: pesos y gradientes BF16 (2 + 2), copia maestra FP32 (4) y dos momentos FP32 de Adam (8). Es un ejemplo de implementación, no el pico: faltan activaciones, buffers y fragmentación; otras implementaciones usan cantidades distintas.")}{""}</p>
  <p style={{fontSize:'var(--text-xs)',color:'var(--ink-2)'}}>{""}{tr("Referencia contextual:")}{" "}<a href="https://arxiv.org/html/2203.15556">Chinchilla</a> {" "}{tr("usa 70 mil millones de parámetros y 1,4 billones de tokens, razón 20 con sus propias convenciones. Aquí la razón usa solo parámetros no embedding.")}{" "}{ratio<10||ratio>40?tr("Esta razón dista más de un factor dos de 20."):tr("Esta razón está a un factor dos o menos de 20.")} {" "}{tr("Ese umbral es orientativo, no una ley universal ni una estimación del óptimo para este modelo, corpus o coste de inferencia.")}{""}</p>
 </Widget>;
}
