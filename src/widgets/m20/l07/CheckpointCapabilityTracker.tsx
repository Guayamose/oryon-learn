import type { Locale } from '@/lib/i18n';
import { english } from './translations';
import {useState} from 'react';
import {Segmented, Slider, Widget, num, pct, useNarrow} from '@/widgets/kit';
import data from './wsd-published.json';
import quick from './checkpoint-quick.json';

type Point = number[];
type Run = 'Cosine (baseline)' | 'WSD, decay 10%' | 'WSD, decay 20%';
const evaluations = data.eval as Record<Run,Record<string,Point[]>>;
const metrics = [
 ['hellaswag','HellaSwag'],['mmlu','MMLU'],['arc','ARC'],['piqa','PIQA'],
 ['commonsenseqa','CommonsenseQA'],['winogrande','WinoGrande'],['openbookqa','OpenBookQA'],
] as const;
const dotX=(v:number)=>190+335*v;

export default function CheckpointCapabilityTracker({ locale = 'es' }: { locale?: Locale } = {}){
const en = locale === 'en'; const tr = (text: string) => en ? (english[text] ?? text) : text;

 const [run,setRun]=useState<Run>('WSD, decay 20%'),[first,setFirst]=useState(20),[second,setSecond]=useState(90),[local,setLocal]=useState<'0'|'1'>('1');
 const narrow=useNarrow(), results=evaluations[run], count=results.hellaswag.length;
 const i=Math.round(first*(count-1)/100),j=Math.round(second*(count-1)/100);
 const t1=results.hellaswag[i][0],t2=results.hellaswag[j][0];
 const event=quick.events[Number(local)];
 return <Widget locale={locale} layout="bottom" hint={tr("Elige dos checkpoints realmente evaluados y compara sus resultados por tarea.")} onReset={()=>{setRun('WSD, decay 20%');setFirst(20);setSecond(90);setLocal('1');}} controls={<>
  <Segmented label={tr("Entrenamiento publicado")} value={run} onChange={setRun} options={[{value:'Cosine (baseline)',label:tr("Coseno")},{value:'WSD, decay 10%',label:'WSD 10 %'},{value:'WSD, decay 20%',label:'WSD 20 %'}]}/>
  <Slider label="Checkpoint A" value={first} min={0} max={100} step={1} onChange={setFirst} format={()=>`${num(t1/1e9,2)} G`}/>
  <Slider label="Checkpoint B" value={second} min={0} max={100} step={1} onChange={setSecond} format={()=>`${num(t2/1e9,2)} G`}/>
  <Segmented label={tr("Prueba local de reanudación")} value={local} onChange={setLocal} options={[{value:'0',label:tr("Paso 2")},{value:'1',label:tr("Paso 4")}]}/>
 </>} readouts={<><div><span>Checkpoint A</span><br/><strong>{num(t1/1e9,3)} {" "}{tr("mil millones")}{""}</strong><br/>{""}{tr("de tokens procesados")}{""}</div><div><span>Checkpoint B</span><br/><strong>{num(t2/1e9,3)} {" "}{tr("mil millones")}{""}</strong><br/>{""}{tr("de tokens procesados")}{""}</div><div><span>{""}{tr("Evaluaciones disponibles")}{""}</span><br/><strong>{count} checkpoints</strong><br/>{""}{tr("en esta ejecución")}{""}</div></>}>
  <p style={{fontSize:'var(--text-sm)',color:'var(--ink-2)'}}>{""}{tr("Cada fila compara dos evaluaciones reales del mismo entrenamiento de 1.000 millones de parámetros. El deslizador selecciona entre checkpoints disponibles, no calcula valores intermedios. La posición exacta puede cambiar al elegir otra ejecución.")}{""}</p>
  <svg viewBox="0 0 560 295" style={{display:'block',width:'100%',height:'auto'}} role="img" aria-label={tr("Resultados de dos checkpoints en siete evaluaciones publicadas")}>
   {[0,.25,.5,.75,1].map(v=><g key={v}><line x1={dotX(v)} x2={dotX(v)} y1="20" y2="246" stroke="var(--line)"/><text x={dotX(v)} y="270" textAnchor="middle" fill="var(--ink-2)" fontSize={narrow?16:12}>{Math.round(v*100)} %</text></g>)}
   {metrics.map(([key,label],k)=>{const a=results[key][i][1],b=results[key][j][1],y=34+k*32;return <g key={key}><text x="180" y={y+4} textAnchor="end" fill="var(--ink)" fontSize={narrow?16:13}>{label}</text><line x1={dotX(a)} x2={dotX(b)} y1={y} y2={y} stroke="var(--ink-2)" strokeWidth="2"/><circle cx={dotX(a)} cy={y} r="5" fill="var(--viz-1)"><title>{`${label}, A: ${pct(a,1)}`}</title></circle><circle cx={dotX(b)} cy={y} r="5" fill="var(--viz-2)"><title>{`${label}, B: ${pct(b,1)}`}</title></circle></g>})}
  </svg>
  <div style={{display:'grid',gridTemplateColumns:'repeat(auto-fit,minmax(min(100%,210px),1fr))',gap:'.35rem',fontSize:'var(--text-sm)'}}>{metrics.map(([key,label])=><div key={key} style={{borderBottom:'1px solid var(--line)',padding:'.25rem'}}><strong>{label}</strong><br/><span style={{color:'var(--viz-1)'}}>A {pct(results[key][i][1],1)}</span> · <span style={{color:'var(--viz-2)'}}>B {pct(results[key][j][1],1)}</span></div>)}</div>
  <p style={{fontSize:'var(--text-sm)',color:'var(--ink-2)'}}>{""}{tr("Las tareas tienen formatos, dificultad y azar distintos: una cifra mayor en otra fila no demuestra mayor capacidad general. Un cambio entre dos puntos tampoco separa progreso real de ruido ni establece que todas las capacidades mejoren de forma monótona.")}{""}</p>
  <div style={{border:'1px solid var(--line)',borderRadius:'.5rem',padding:'.8rem',marginTop:'.7rem'}}>
   <strong>{""}{tr("Un circuito real diminuto: paso")}{" "}{event.step}</strong>
   <p style={{fontSize:'var(--text-sm)',color:'var(--ink-2)'}}>{""}{tr("Modelo de")}{" "}{num(quick.parameters,0)} {" "}{tr("parámetros,")}{" "}{event.tokens} {" "}{tr("tokens entrenados y semilla")}{" "}{quick.seed}{""}{tr(". Estos datos proceden de la prueba local de reanudación, completamente separada de las curvas anteriores.")}{""}</p>
   <div style={{display:'grid',gridTemplateColumns:'repeat(auto-fit,minmax(min(100%,180px),1fr))',gap:'.5rem'}}>{Object.entries(event.validation).map(([name,v])=><div key={name}><strong>{name}</strong><br/>{num(v.bits_per_byte,4)} bits/byte<br/><span style={{fontSize:'var(--text-xs)',color:'var(--ink-2)'}}>{v.documents} {" "}{tr("documentos ·")}{" "}{num(v.bytes,0)} bytes</span></div>)}<div><strong>{""}{tr("Opciones")}{""}</strong><br/>{event.choices.correct}/{event.choices.total}<br/><span style={{fontSize:'var(--text-xs)',color:'var(--ink-2)'}}>{""}{tr("tres ejemplos, no un benchmark")}{""}</span></div></div>
   <p style={{fontSize:'var(--text-sm)',color:'var(--ink-2)'}}>{""}{tr("Prefijo:")}{" "}<code>{JSON.stringify(event.sample.prompt)}</code>{""}{tr(". Continuación greedy de hasta 12 tokens:")}{""}</p>
   <code style={{display:'block',whiteSpace:'pre-wrap',overflowWrap:'anywhere'}}>{JSON.stringify(event.sample.text)}</code>
   <p style={{fontSize:'var(--text-xs)',color:'var(--ink-2)'}}>{""}{tr("Los símbolos de sustitución son los que produjo la decodificación de la prueba, no una corrección manual. Las opciones se puntúan mediante log-probabilidad media por token. Dos documentos por dominio y tres preguntas solo verifican el circuito; no permiten concluir que el modelo haya aprendido una capacidad. La reanudación coincidió con la ejecución continua en este entorno.")}{""}</p>
  </div>
  <p style={{fontSize:'var(--text-xs)',color:'var(--ink-2)'}}>{""}{tr("Fuente:")}{" "}<a href="https://huggingface.co/spaces/HuggingFaceTB/smol-training-playbook/blob/32a5444eda2a18d4f3e3ab63f49128ad54d35528/app/src/content/article.mdx">{""}{tr("The Smol Training Playbook, Hugging Face y Thibaud Frere")}{""}</a>{""}{tr(", datos de evaluación publicados y convertidos a JSON sin suavizado, licencia")}{" "}<a href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</a>{""}{tr(". Los resultados son los valores del CSV, no una evaluación nueva ni una demostración de capacidades de un modelo entrenado en esta lección.")}{""}</p>
 </Widget>;
}
