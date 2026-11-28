import type { Locale } from '@/lib/i18n';
import { english } from './translations';
import { useState } from 'react';
import { Slider, Widget, num, pct, useNarrow } from '@/widgets/kit';
import report from './probe-data.json';

type Probe = {layer:number; correct:number; total:number; accuracy:number};
type Model = {name:string; parameters:number; supervised_positions:number; valid_content_positions_seen:number; probes:Probe[]; sample:{prompt:string; method:string; text:string; token_ids:number[]}; score:{kind:string; documents:number; tokens:number; mean_negative_nats_per_token:number}};
const models=report.models as Model[];
const bert=models[0], gpt=models[1], layers=bert.probes.length-1;
const baseline=report.majority_baseline;
const x=(i:number)=>58+470*i/Math.max(1,layers);
const y=(v:number)=>250-210*v;

export default function ProbeVsGenerate({ locale = 'es' }: { locale?: Locale } = {}){
const en = locale === 'en'; const tr = (text: string) => en ? (english[text] ?? text) : text;

 const [layer,setLayer]=useState(0);
 const narrow=useNarrow();
 const pb=bert.probes[layer],pg=gpt.probes[layer];
 return <Widget locale={locale} layout="bottom" hint={tr("Compara las dos sondas en la misma capa y lee qué produce cada modelo.")} onReset={()=>setLayer(0)} controls={<Slider label={tr("Capa de representación")} value={layer} min={0} max={layers} step={1} onChange={setLayer} format={n=>n===0?'0 · embeddings':String(n)}/>} readouts={<><div><span style={{color:'var(--ink-2)'}}>{""}{tr("MLM · capa")}{" "}{layer}</span><br/><strong>{pct(pb.accuracy,1)}</strong> ({pb.correct}/{pb.total})</div><div><span style={{color:'var(--ink-2)'}}>{""}{tr("Causal · capa")}{" "}{layer}</span><br/><strong>{pct(pg.accuracy,1)}</strong> ({pg.correct}/{pg.total})</div><div><span style={{color:'var(--ink-2)'}}>{""}{tr("Clase mayoritaria")}{""}</span><br/><strong>{pct(baseline.accuracy,1)}</strong> ({baseline.correct}/{baseline.total})</div></>}>
  <p style={{color:'var(--ink-2)',fontSize:'var(--text-sm)'}}>{""}{tr("Sondas lineales entrenadas sobre SST-2 train y evaluadas en la misma muestra de validación. Se congelan los modelos y se promedian las representaciones de los tokens de contenido. La capa cero es el embedding antes del primer bloque.")}{""}</p>
  <svg viewBox="0 0 580 295" role="img" aria-label={tr("Exactitud de sondas lineales por capa en ambos modelos y referencia de clase mayoritaria")} style={{width:'100%',height:'auto',display:'block'}}>
   {[0,.25,.5,.75,1].map(v=><g key={v}><line x1="58" x2="528" y1={y(v)} y2={y(v)} stroke="var(--line)"/><text x="50" y={y(v)+4} textAnchor="end" fill="var(--ink-2)" fontSize={narrow?17:12}>{Math.round(v*100)} %</text></g>)}
   <line x1="58" x2="528" y1={y(baseline.accuracy)} y2={y(baseline.accuracy)} stroke="var(--ink-2)" strokeDasharray="6 4"/>
   {models.map((m,k)=><g key={m.name}><polyline fill="none" stroke={`var(--viz-${k+1})`} strokeWidth="3" points={m.probes.map(p=>`${x(p.layer)},${y(p.accuracy)}`).join(' ')}/>{m.probes.map(p=><circle key={p.layer} cx={x(p.layer)} cy={y(p.accuracy)} r={p.layer===layer?7:5} fill={`var(--viz-${k+1})`}><title>{`${m.name}${en ? ", layer " : ", capa "}${p.layer}: ${p.correct}/${p.total}`}</title></circle>)}</g>)}
   {bert.probes.map(p=><text key={p.layer} x={x(p.layer)} y="271" textAnchor="middle" fill="var(--ink-2)" fontSize={narrow?17:12}>{p.layer}</text>)}
   <text x="295" y="291" textAnchor="middle" fill="var(--ink-2)" fontSize={narrow?17:12}>{""}{tr("Capa")}{""}</text>
  </svg>
  <div style={{display:'flex',gap:'1rem',flexWrap:'wrap',color:'var(--ink-2)',fontSize:'var(--text-sm)'}}><span><span style={{color:'var(--viz-1)'}}>●</span> Mini BERT, MLM</span><span><span style={{color:'var(--viz-2)'}}>●</span> Mini GPT, causal</span><span>{""}{tr("╌ Clase mayoritaria de train")}{""}</span></div>
  <p style={{color:'var(--ink-2)',fontSize:'var(--text-sm)'}}>{""}{tr("Con esta prueba breve, ninguna de las sondas supera el control mayoritario en todas las capas. Una sola semilla y")}{" "}{baseline.total} {" "}{tr("ejemplos no establecen una ventaja general entre objetivos. Los resultados no deben confundirse con los de modelos BERT o GPT completos.")}{""}</p>
  <div style={{display:'grid',gap:'.6rem',marginTop:'.7rem'}}>{models.map(m=><div key={m.name} style={{border:'1px solid var(--line)',borderRadius:'.5rem',padding:'.7rem',fontSize:'var(--text-sm)'}}><strong>{m.name}</strong><p style={{color:'var(--ink-2)',margin:'.35rem 0'}}>{""}{tr("Prefijo")}{" "}<code>{JSON.stringify(m.sample.prompt)}</code>; {en ? (m.sample.method === 'relleno simultáneo de ocho máscaras, longitud fijada externamente' ? 'simultaneous filling of eight masks, externally fixed length' : m.sample.method === 'continuación greedy, hasta ocho tokens' ? 'greedy continuation, up to eight tokens' : m.sample.method) : m.sample.method}:</p><code style={{display:'block',whiteSpace:'pre-wrap',overflowWrap:'anywhere'}}>{JSON.stringify(m.sample.text)}</code></div>)}</div>
  <p style={{color:'var(--ink-2)',fontSize:'var(--text-xs)'}}>{""}{tr("El relleno MLM usa ocho máscaras simultáneas y una longitud fijada desde fuera: no es una generación autoregresiva equiparable a la continuación causal. Una muestra aislada tampoco mide calidad. La evaluación calcula pseudo-NLL MLM al ocultar una pieza cada vez y NLL causal sobre")}{" "}{bert.score.tokens} {" "}{tr("piezas; la primera no es una verosimilitud conjunta normalizada.")}{""}</p>
  <p style={{color:'var(--ink-2)',fontSize:'var(--text-xs)'}}>{""}{tr("Ambos modelos tienen")}{" "}{num(bert.parameters,0)} {" "}{tr("parámetros y comienzan con los mismos pesos, lotes y")}{" "}{report.settings.steps} {" "}{tr("pasos sobre WikiText train. La estimación densa es")}{" "}{num(report.settings.estimated_train_flops_per_model/1e9,1)} {" "}{tr("GFLOPs por modelo; omite costes de softmax, normalización y optimizador, y no mide tiempo real. Los pasos supervisan")}{" "}{num(bert.supervised_positions,0)} {" "}{tr("destinos MLM y")}{" "}{num(gpt.supervised_positions,0)} {" "}{tr("causales, incluido EOS. Se entrenó un tokenizador común sin datos de SST-2. Código, muestras, semillas y hashes de los corpus acompañan la celda local.")}{""}</p>
  <p style={{color:'var(--ink-2)',fontSize:'var(--text-xs)'}}>{""}{tr("El procedimiento MLM se basa en")}{" "}<a href="https://arxiv.org/abs/1810.04805">BERT</a> {" "}{tr("y la puntuación en")}{" "}<a href="https://arxiv.org/abs/1910.14659">{""}{tr("Salazar y colaboradores")}{""}</a>{""}{tr(". Son redes pequeñas autocontenidas; la arquitectura de m18 aún no está disponible.")}{""}</p>
 </Widget>;
}
