import type { Locale } from '@/lib/i18n';
import { english } from './translations';
import {useState} from 'react';
import {Slider, Widget, num, pct} from '@/widgets/kit';
import data from './corpus-widget-data.json';
import {funnel,tokenCount,type DocumentRecord,type Stage} from './filter-math';

const records=data.records as DocumentRecord[];
const initial:Stage[]=['language','heuristic','quality','pii','dedup'];
const titles:Record<Stage,string>={language:'Inglés según clasificador',heuristic:'Longitud media de palabra',quality:'Puntuación de calidad',pii:'Excluir indicios de PII',dedup:'Duplicados exactos'};
const defaults=()=>({language:true,heuristic:true,quality:true,pii:true,dedup:true});
const sources=Object.entries(records.reduce<Record<string,number>>((acc,r)=>{acc[r.source]=(acc[r.source]??0)+1;return acc},{})).map(([k,v])=>`${v} ${k}`).join(' · ');
const btn={border:'1px solid var(--line)',background:'var(--surface-2)',color:'var(--ink)',borderRadius:'.3rem',padding:'.25rem .45rem',cursor:'pointer'};

export default function FilterFunnel({ locale = 'es' }: { locale?: Locale } = {}){
const en = locale === 'en'; const tr = (text: string) => en ? (english[text] ?? text) : text;

 const [order,setOrder]=useState<Stage[]>(initial),[enabled,setEnabled]=useState(defaults),[lang,setLang]=useState(.8),[quality,setQuality]=useState(.5),[mean,setMean]=useState(10);
 const stages=funnel(records,order,{languageThreshold:lang,qualityThreshold:quality,maxWordLength:mean,enabled});
 const end=stages[stages.length-1]?.kept??records,allTokens=tokenCount(records),finalTokens=tokenCount(end);
 const move=(index:number,direction:number)=>{const other=index+direction;if(other<0||other>=order.length)return;const copy=order.slice();[copy[index],copy[other]]=[copy[other],copy[index]];setOrder(copy)};
 const reset=()=>{setOrder(initial);setEnabled(defaults());setLang(.8);setQuality(.5);setMean(10)};
 return <Widget locale={locale} layout="bottom" hint={tr("Activa y reordena etapas; compara quién llega a cada decisión y revisa ejemplos excluidos.")} onReset={reset} controls={<>
  <Slider label={tr("Confianza mínima de inglés")} value={lang} min={0} max={1} step={.05} onChange={setLang} format={x=>num(x,2)}/>
  <Slider label={tr("Máximo de longitud media")} value={mean} min={3} max={12} step={.5} onChange={setMean} format={x=>num(x,1)}/>
  <Slider label={tr("Umbral de calidad")} value={quality} min={0} max={1} step={.05} onChange={setQuality} format={x=>num(x,2)}/>
 </>} readouts={<><div><span>{""}{tr("Documentos finales")}{""}</span><br/><strong>{num(end.length,0)} / {num(records.length,0)}</strong></div><div><span>{""}{tr("Tokens contabilizados")}{""}</span><br/><strong>{num(finalTokens.total,0)} / {num(allTokens.total,0)}</strong></div><div><span>{""}{tr("Etapas activas")}{""}</span><br/><strong>{order.filter(s=>enabled[s]).length}</strong></div></>}>
  <p style={{fontSize:'var(--text-sm)',color:'var(--ink-2)'}}>{""}{tr("Muestra medida:")}{" "}{sources}{""}{tr(". FineWeb y FineWeb-Edu ya fueron filtrados antes de esta prueba; dos páginas WARC no representan la web. El tokenizador es SmolLM2-135M. Los datos ausentes pasan sin decisión y se cuentan expresamente; no equivalen a un filtro superado.")}{""}</p>
  <div style={{display:'grid',gap:'.6rem'}}>{stages.map(({stage,before,kept,removed,unknown},index)=>{const beforeTokens=tokenCount(before),keptTokens=tokenCount(kept),retention=beforeTokens.total?keptTokens.total/beforeTokens.total:0;return <div key={stage} style={{border:'1px solid var(--line)',borderRadius:'.5rem',padding:'.65rem'}}>
   <div style={{display:'flex',justifyContent:'space-between',alignItems:'center',gap:'.5rem',flexWrap:'wrap'}}><label style={{display:'flex',gap:'.45rem',alignItems:'center'}}><input type="checkbox" checked={enabled[stage]} onChange={e=>setEnabled({...enabled,[stage]:e.target.checked})}/><strong>{index+1}. {tr(titles[stage])}</strong></label><div style={{display:'flex',gap:'.3rem'}}><button type="button" aria-label={`${en ? "Move up " : "Subir "}${tr(titles[stage])}`} disabled={index===0} onClick={()=>move(index,-1)} style={btn}>↑</button><button type="button" aria-label={`${en ? "Move down " : "Bajar "}${tr(titles[stage])}`} disabled={index===order.length-1} onClick={()=>move(index,1)} style={btn}>↓</button></div></div>
   <p style={{margin:'.4rem 0',fontSize:'var(--text-sm)'}}>{num(kept.length,0)} / {num(before.length,0)} {" "}{tr("documentos ·")}{" "}{num(keptTokens.total,0)} / {num(beforeTokens.total,0)} tokens{beforeTokens.missing||keptTokens.missing?tr(" contabilizados, faltan datos"):` · ${pct(retention,1)}${en ? " of tokens" : " de tokens"}`}</p>
   <div style={{height:'.65rem',background:'var(--surface-2)'}}><div style={{height:'100%',width:`${Math.max(0,Math.min(100,retention*100))}%`,background:'var(--viz-1)'}}/></div>
   <p style={{margin:'.35rem 0',fontSize:'var(--text-xs)',color:'var(--ink-2)'}}>{removed.length} {" "}{tr("excluidos ·")}{" "}{unknown.length} {" "}{tr("sin datos, conservados sin evaluar")}{""}{enabled[stage]?'':tr(" · etapa desactivada")}</p>
   {removed.length>0&&<details><summary>{""}{tr("Ver ejemplos excluidos")}{""}</summary>{removed.slice(0,2).map(r=><p key={r.id} style={{fontSize:'var(--text-xs)',color:'var(--ink-2)',overflowWrap:'anywhere'}}><strong>{r.id}</strong> · {r.source} · {r.tokens===null?tr("tokens sin medir"):`${num(r.tokens,0)} tokens`} {" "}{tr("· inglés")}{" "}{r.language_probability===null?tr("sin medir"):num(r.language_probability,3)} {" "}{tr("· calidad")}{" "}{r.quality_score===null?tr("sin medir"):num(r.quality_score,3)} {" "}{tr("· longitud media")}{" "}{r.metrics.mean_word_length===null?tr("sin medir"):num(r.metrics.mean_word_length,2)}</p>)}{removed.length>2&&<span style={{fontSize:'var(--text-xs)'}}>{""}{tr("Se muestran 2 de")}{" "}{removed.length}.</span>}</details>}
  </div>})}</div>
  <p style={{fontSize:'var(--text-xs)',color:'var(--ink-2)'}}>{""}{tr("La decisión de idioma exige etiqueta principal")}{" "}<code>en</code> {" "}{tr("y puntuación mínima; no es una probabilidad calibrada. La regla de longitud solo exige media entre 3 y el máximo elegido, calculada al separar por espacios, y no reproduce todas las reglas de Gopher. El filtro PII descarta coincidencias de patrones, que pueden ser falsas alarmas. Idioma, longitud e indicios PII se midieron en el texto extraído; la calidad y los tokens, en el texto tras redacción parcial. Reordenar aplica esas mediciones fijas, no vuelve a extraer ni redactar. Los ejemplos muestran IDs opacos y atributos, sin publicar texto web. La deduplicación conserva el primer texto de cada hash entre los documentos que alcanzan esa etapa. Alterar el orden puede cambiar la etapa responsable de una exclusión.")}{""}</p>
  <p style={{fontSize:'var(--text-xs)',color:'var(--ink-2)'}}>{""}{tr("Procedencia: laboratorio de esta lección; dos rangos WARC Common Crawl y primeras filas de")}{" "}<a href="https://huggingface.co/datasets/HuggingFaceFW/fineweb">FineWeb</a> y <a href="https://huggingface.co/datasets/HuggingFaceFW/fineweb-edu">FineWeb-Edu</a>{""}{tr(". La extracción, revisiones y hashes figuran en los metadatos del JSON. No se evalúa toxicidad en esta muestra.")}{""}</p>
 </Widget>;
}
