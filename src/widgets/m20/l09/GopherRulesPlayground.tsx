import type { Locale } from '@/lib/i18n';
import { english } from './translations';
import {useMemo, useState} from 'react';
import {Button, Select, Widget, num, useNarrow} from '@/widgets/kit';

const examples={es:'La educación pública es un derecho.\nLas escuelas comparten recursos.\nLa comunidad apoya la lectura.',codigo:'function suma(a, b) {\n  return a + b;\n}\nconsole.log(suma(1, 2));',repetido:'Oferta de ejemplo disponible ahora.\nOferta de ejemplo disponible ahora.\nOferta de ejemplo disponible ahora.\nOferta de ejemplo disponible ahora.',ingles:'The library can be a place of learning, and the students have access to books.\nThe community can work with the school to make the books available.\nPeople of all ages have time to read and learn with others.'};
type Example=keyof typeof examples;
type Metric={name:string;value:number|null;limit:string;fails:boolean|null};
const size=(s:string)=>Array.from(s).length;
const words=(s:string)=>s.match(/\S+/gu)??[];
const ratio=(a:number,b:number)=>b?a/b:null;
function duplicates(items:string[]){const seen=new Set<string>();let count=0,chars=0;for(const item of items){if(seen.has(item)){count++;chars+=size(item);}else seen.add(item);}return {count,chars};}
function ngramFraction(ws:string[],n:number,total:number):number|null{
 if(!total||ws.length<n)return null;
 const grams=Array.from({length:ws.length-n+1},(_,i)=>JSON.stringify(ws.slice(i,i+n)));
 if(n<=4){const counts=new Map<string,number>();for(const g of grams)counts.set(g,(counts.get(g)??0)+1);let top=0;for(const [g,count] of counts){const joined=(JSON.parse(g) as string[]).join(' ');top=Math.max(top,size(joined)*count);}return top/total;}
 const seen=new Set<string>();let count=0,i=0;
 while(i<grams.length){const gram=grams[i];if(seen.has(gram)){count+=ws.slice(i,i+n).reduce((s,w)=>s+size(w),0);i+=n;}else{seen.add(gram);i++;}}
 return count/total;
}
export function analyze(text:string){
 const ws=words(text),lines=text.split(/\r?\n/u).filter(x=>x.trim().length>0),paragraphs=text.trim()?text.trim().split(/\r?\n\s*\r?\n/u):[],chars=size(text),lineDup=duplicates(lines),paraDup=duplicates(paragraphs);
 const avg=ratio(ws.reduce((s,w)=>s+size(w),0),ws.length),hash=ratio((text.match(/#/gu)??[]).length,ws.length),ellipsis=ratio((text.match(/\.\.\.|…/gu)??[]).length,ws.length);
 const bullets=ratio(lines.filter(x=>/^\s*[•-]/u.test(x)).length,lines.length),endEllipsis=ratio(lines.filter(x=>/(?:\.\.\.|…)\s*$/u.test(x)).length,lines.length),alpha=ratio(ws.filter(w=>/\p{L}/u.test(w)).length,ws.length);
 const stop=new Set(['the','be','to','of','and','that','have','with']),stops=new Set(ws.map(w=>w.toLowerCase().replace(/^\P{L}+|\P{L}+$/gu,'')).filter(w=>stop.has(w))).size;
 const metric=(name:string,value:number|null,limit:string,passes:(v:number)=>boolean):Metric=>({name,value,limit,fails:value===null?null:!passes(value)});
 const quality=[metric('Palabras',ws.length,'50 a 100.000',v=>v>=50&&v<=100000),metric('Longitud media de palabra',avg,'3 a 10 caracteres',v=>v>=3&&v<=10),metric('# por palabra',hash,'≤ 0,10',v=>v<=.1),metric('Elipsis por palabra',ellipsis,'≤ 0,10',v=>v<=.1),metric('Líneas con viñeta',bullets,'≤ 0,90',v=>v<=.9),metric('Líneas que acaban en elipsis',endEllipsis,'≤ 0,30',v=>v<=.3),metric('Palabras con alguna letra',alpha,'≥ 0,80',v=>v>=.8),metric('Palabras funcionales inglesas distintas',ws.length?stops:null,'≥ 2',v=>v>=2)];
 const rep=[metric('Fracción de líneas duplicadas',ratio(lineDup.count,lines.length),'≤ 0,30',v=>v<=.3),metric('Caracteres en líneas duplicadas',ratio(lineDup.chars,chars),'≤ 0,20',v=>v<=.2),metric('Fracción de párrafos duplicados',ratio(paraDup.count,paragraphs.length),'≤ 0,30',v=>v<=.3),metric('Caracteres en párrafos duplicados',ratio(paraDup.chars,chars),'≤ 0,20',v=>v<=.2)];
 for(let n=2;n<=10;n++){const threshold=n===2?.20:n===3?.18:n===4?.16:(20-n)/100;rep.push(metric(n<=4?`Caracteres del ${n}-grama más frecuente`:`Caracteres en ${n}-gramas duplicados`,ngramFraction(ws,n,chars),`≤ ${num(threshold,2)}`,v=>v<=threshold));}
 const retained=lines.filter(line=>/[.!?"'”’]\s*$/u.test(line)&&words(line).length>=5&&!/javascript|terms of use|privacy policy|cookie policy|uses cookies|use of cookies|use cookies/iu.test(line));
 const sentences=(retained.join('\n').match(/[.!?]+(?=\s|["'”’]|$)/gu)??[]).length;
 return {quality,rep,c4:{lines:lines.length,retained:retained.length,curly:text.includes('{'),lorem:/lorem ipsum/iu.test(text),sentences},wordCount:ws.length};
}

const cells={borderBottom:'1px solid var(--line)',padding:'.35rem',textAlign:'left' as const};
function Table({title,rows,locale='es'}:{title:string;rows:Metric[];locale?:Locale}){
 const en=locale==='en'; const tr=(text:string)=>en?(english[text]??text):text; const display=(text:string)=>en?tr(text).replace(/^Caracteres del (\d+)-grama más frecuente$/, 'Characters in most frequent $1-gram').replace(/^Caracteres en (\d+)-gramas duplicados$/, 'Characters in duplicate $1-grams'):text;
 const narrow=useNarrow(),value=(r:Metric)=>r.value===null?tr("No definido"):num(r.value,r.name==='Palabras'||r.name==='Palabras funcionales inglesas distintas'?0:3),state=(r:Metric)=>r.fails===null?'No evaluable':r.fails?'No pasa':'Pasa',color=(r:Metric)=>r.fails===null?'var(--ink-2)':r.fails?'var(--viz-2)':'var(--viz-3)';
 return <><h4>{title}</h4>{narrow?<div aria-label={`${en ? "Rules for" : "Reglas de"} ${title}`} style={{display:'grid',gap:'.35rem'}}>{rows.map(r=><div key={r.name} style={{borderBottom:'1px solid var(--line)',padding:'.3rem 0',fontSize:'var(--text-sm)'}}><strong>{display(r.name)}</strong><div style={{display:'flex',justifyContent:'space-between',gap:'.4rem',flexWrap:'wrap'}}><span>{tr("Valor:")} {value(r)}</span><span>{tr("Límite:")} {en ? tr(r.limit).replace(',', '.') : r.limit}</span><strong style={{color:color(r)}}>{tr(state(r))}</strong></div></div>)}</div>:<div tabIndex={0} aria-label={`${en ? "Table for" : "Tabla de"} ${title}`} style={{overflowX:'auto'}}><table style={{width:'100%',borderCollapse:'collapse',minWidth:'510px',fontSize:'var(--text-sm)'}}><thead><tr><th style={cells}>{tr("Regla")}</th><th style={cells}>{tr("Valor")}</th><th style={cells}>{tr("Límite")}</th><th style={cells}>{tr("Resultado")}</th></tr></thead><tbody>{rows.map(r=><tr key={r.name}><th scope="row" style={cells}>{display(r.name)}</th><td style={cells}>{value(r)}</td><td style={cells}>{en ? tr(r.limit).replace(',', '.') : r.limit}</td><td style={{...cells,color:color(r)}}>{tr(state(r))}</td></tr>)}</tbody></table></div>}</>;
}
export default function GopherRulesPlayground({ locale = 'es' }: { locale?: Locale } = {}){
const en = locale === 'en'; const tr = (text: string) => en ? (english[text] ?? text) : text;

 const [example,setExample]=useState<Example>('es'),[text,setText]=useState(examples.es),result=useMemo(()=>analyze(text),[text]);
 const fails=[...result.quality,...result.rep].filter(x=>x.fails).length;
 const choose=(e:Example)=>{setExample(e);setText(examples[e]);};
 return <Widget locale={locale} layout="bottom" hint={tr("Edita el documento y compara reglas de documento de Gopher con una aproximación a las operaciones por línea de C4.")} onReset={()=>choose('es')} controls={<><Select label={tr("Ejemplo inicial")} value={example} onChange={choose} options={[{value:'es',label:tr("Español")},{value:'codigo',label:tr("Código")},{value:'repetido',label:tr("Repetición")},{value:'ingles',label:tr("Inglés")}]}/><Button onClick={()=>setText('')}>{""}{tr("Vaciar texto")}{""}</Button></>} readouts={<><div><span>{""}{tr("Palabras aproximadas")}{""}</span><br/><strong>{result.wordCount}</strong></div><div><span>{""}{tr("Reglas Gopher que fallan")}{""}</span><br/><strong>{fails}</strong></div><div><span>{""}{tr("Líneas C4 conservadas")}{""}</span><br/><strong>{result.c4.retained} / {result.c4.lines}</strong></div></>}>
  <p style={{fontSize:'var(--text-sm)',color:'var(--ink-2)'}}>{""}{tr("Las reglas miden propiedades superficiales, no calidad o licencias. El filtro de palabras inglesas y el mínimo de longitud pueden rechazar español, código, poesía o documentos útiles.")}{""}</p>
  <label htmlFor="gopher-text" style={{fontWeight:600}}>{""}{tr("Texto del documento")}{""}</label><textarea id="gopher-text" value={text} maxLength={12000} onChange={e=>setText(e.target.value)} rows={7} style={{display:'block',width:'100%',maxWidth:'100%',boxSizing:'border-box',marginTop:'.4rem',padding:'.6rem',border:'1px solid var(--line)',borderRadius:'.4rem',background:'var(--surface)',color:'var(--ink)',font:'inherit',resize:'vertical'}}/>
  <p style={{fontSize:'var(--text-xs)',color:'var(--ink-2)'}}>{""}{tr("Máximo 12.000 unidades UTF-16 para mantener interactiva la página. Palabras = fragmentos separados por espacios; caracteres = puntos de código Unicode; líneas vacías omitidas. Repeticiones = apariciones posteriores a la primera. Las definiciones de tokenización y párrafo son una simplificación declarada, no reproducen exactamente el pipeline original.")}{""}</p>
  <Table locale={locale} title={tr("Gopher: calidad")} rows={result.quality}/><Table locale={locale} title={tr("Gopher: repetición")} rows={result.rep}/>
  <p style={{fontSize:'var(--text-xs)',color:'var(--ink-2)'}}>{""}{tr("En n=2,3,4 contamos caracteres del n-grama más frecuente por todas sus apariciones, incluyendo solapes y espacios entre palabras; por eso el cociente puede exceder 1. En n=5 a 10 contamos solo apariciones posteriores, sin reutilizar palabras solapadas y sin espacios. El denominador es el número de puntos de código del documento. Las secuencias más cortas que n no producen una métrica definida.")}{""}</p>
  <h4>{""}{tr("C4: aproximación separada")}{""}</h4><p style={{fontSize:'var(--text-sm)',color:'var(--ink-2)'}}>{en ? 'Of ' : 'De '}{result.c4.lines} {" "}{tr("líneas no vacías,")}{" "}{result.c4.retained} {" "}{tr("pasan aquí puntuación final, mínimo de cinco palabras y exclusión de avisos de JavaScript o políticas. Tras esa selección contamos")}{" "}{result.c4.sentences} {" "}{tr("finales de oración aproximados:")}{" "}{result.c4.sentences>=3?tr("alcanza"):tr("no alcanza")} {" "}{tr("tres. Llave de apertura:")}{" "}{result.c4.curly?tr("presente"):tr("ausente")}{""}{tr("; «lorem ipsum»:")}{" "}{result.c4.lorem?tr("presente"):tr("ausente")}{""}{tr(". C4 descarta documentos con llave o texto de relleno y páginas con menos de tres oraciones.")}{""}</p>
  <p style={{fontSize:'var(--text-xs)',color:'var(--ink-2)'}}>{""}{tr("El conteo de oraciones y la detección de puntuación son aproximaciones; no aplicamos identificación de idioma, lista de términos ofensivos, eliminación de citas ni deduplicación entre documentos. No se presenta esta salida como reproducción completa de C4. Fuentes:")}{" "}<a href="https://arxiv.org/html/2112.11446#A1">{""}{tr("Gopher, apéndice A")}{""}</a>, <a href="https://arxiv.org/html/1910.10683#S2.SS2">{en ? 'T5 and C4' : 'T5 y C4'}</a> {en ? 'and' : 'y'} <a href="https://github.com/huggingface/datatrove/blob/main/src/datatrove/pipeline/filters/gopher_repetition_filter.py">{""}{tr("reglas de repetición de datatrove")}{""}</a>.</p>
 </Widget>;
}
