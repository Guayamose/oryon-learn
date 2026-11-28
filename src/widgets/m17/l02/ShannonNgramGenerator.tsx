import { useMemo, useRef, useState } from 'react';
import { Button, Readout, Segmented, Slider, Widget, num, rng } from '@/widgets/kit';
import corpora from './generator-corpora.json';

const EOS = '</s>', START = '<s>', LIMIT = 80;
type Level = 'caracter' | 'palabra';
type Source = keyof typeof corpora;
const sources:Record<Source,string> = {
  quijote: 'Primera parte, capítulo I de El Quijote, obra n.º 2000 de Project Gutenberg.',
  macbeth: 'Primeras dos líneas habladas de Macbeth, acto I, escena I, obra n.º 1533 de Project Gutenberg.'
};
type Walk = { tokens:string[]; context:string[]; reason:'continua'|'eos'|'limite'|'sin contexto' };
type Segment = { tokens:string[]; match:boolean };

function tokenize(text:string, level:Level):string[] {
  const normalized = text.normalize('NFC').toLowerCase();
  if (level === 'caracter') return Array.from(normalized);
  // Equivalente al patrón Unicode de la celda: letras, números y guion bajo.
  return normalized.match(/[\p{L}\p{N}_]+(?:['’][\p{L}\p{N}_]+)*|[^\p{L}\p{N}_\p{White_Space}\u001c-\u001f]/gu) ?? [];
}

function buildModel(train:string[], n:number):Map<string,Map<string,number>> {
  const model = new Map<string,Map<string,number>>();
  let context = Array<string>(n-1).fill(START);
  for (const token of [...train,EOS]) {
    const key = JSON.stringify(context), row = model.get(key) ?? new Map<string,number>();
    row.set(token,(row.get(token) ?? 0)+1);
    model.set(key,row);
    if (n>1) context = [...context,token].slice(-(n-1));
  }
  return model;
}

// Elige tramos no solapados; solo marca una coincidencia exacta de tres o más tokens.
function matchingSegments(output:string[], train:string[]):Segment[] {
  const segments:Segment[] = [];
  let i = 0;
  while (i < output.length) {
    let longest = 0;
    for (let start=0;start<train.length;start++) {
      let length = 0;
      while (start+length<train.length && i+length<output.length && train[start+length]===output[i+length]) length++;
      longest = Math.max(longest,length);
    }
    if (longest >= 3) { segments.push({tokens:output.slice(i,i+longest),match:true}); i += longest; }
    else { segments.push({tokens:[output[i]],match:false}); i++; }
  }
  return segments;
}

const initial = (n:number):Walk => ({tokens:[],context:Array<string>(n-1).fill(START),reason:'continua'});
const visible = (token:string) => token === ' ' ? '␠' : token === '\n' ? '↵' : token === EOS ? 'EOS' : token;

export default function ShannonNgramGenerator({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const tr = (es: string, en: string) => locale === 'en' ? en : es;
  const globalsEn: Record<string, string> = {"Primera parte, capítulo I de El Quijote, obra n.º 2000 de Project Gutenberg.":"Part one, chapter I of Don Quixote, Project Gutenberg work no. 2000.","Primeras dos líneas habladas de Macbeth, acto I, escena I, obra n.º 1533 de Project Gutenberg.":"First two spoken lines of Macbeth, act I, scene I, Project Gutenberg work no. 1533."};
  const [level,setLevel] = useState<Level>('palabra'), [n,setN] = useState(2), [walk,setWalk] = useState<Walk>(()=>initial(2));
  const [source,setSource] = useState<Source>('quijote');
  const generator = useRef(rng(1702));
  const train = useMemo(()=>tokenize(corpora[source],level),[level,source]);
  const model = useMemo(()=>buildModel(train,n),[train,n]);
  const segments = useMemo(()=>matchingSegments(walk.tokens,train),[walk.tokens,train]);
  const row = model.get(JSON.stringify(walk.context));
  const choices = row ? [...row.entries()].sort(([a],[b])=>a<b?-1:a>b?1:0) : [];
  const total = choices.reduce((sum,[,count])=>sum+count,0);
  const resetWalk = (nextN:number) => {generator.current=rng(1702);setWalk(initial(nextN));};
  const changeSource = (next:Source) => {setSource(next);resetWalk(n);};
  const changeLevel = (next:Level) => {setLevel(next);resetWalk(n);};
  const changeOrder = (next:number) => {setN(next);resetWalk(next);};
  const reset = () => {setSource('quijote');setLevel('palabra');setN(2);resetWalk(2);};
  const advance = (steps:number) => {
    let context = [...walk.context], tokens = [...walk.tokens], reason = walk.reason;
    for (let i=0;i<steps && reason==='continua';i++) {
      const counts = model.get(JSON.stringify(context));
      if (!counts) {reason='sin contexto';break;}
      const options = [...counts.entries()].sort(([a],[b])=>a<b?-1:a>b?1:0);
      let draw = generator.current.uniform()*options.reduce((sum,[,count])=>sum+count,0);
      let chosen = options[options.length-1][0];
      for (const [token,count] of options) {draw-=count;if (draw<0) {chosen=token;break;}}
      if (chosen===EOS) {reason='eos';break;}
      tokens.push(chosen);
      if (n>1) context=[...context,chosen].slice(-(n-1));
      if (tokens.length===LIMIT) reason='limite';
    }
    setWalk({tokens,context,reason});
  };
  return <Widget locale={locale} layout="bottom" ariaLabel={tr("Generador reproducible de n-gramas", "Reproducible n-gram generator")} onReset={reset}
    hint={tr("Elige la unidad y el orden; avanza un token o genera hasta el cierre o el límite.", "Choose unit and order; advance one token or generate until closure or the limit.")}
    controls={<>
      <Segmented<Source> label={tr("Fuente", "Source")} value={source} onChange={changeSource} options={[{value:'quijote',label:'Quijote'},{value:'macbeth',label:'Macbeth'}]}/>
      <Segmented<Level> label={tr("Unidad", "Unit")} value={level} onChange={changeLevel} options={[{value:'palabra',label:tr("Palabras y signos", "Words and punctuation")},{value:'caracter',label:tr("Caracteres", "Characters")}]}/>
      <Slider label={tr("Orden del n-grama", "N-gram order")} value={n} min={1} max={7} step={1} onChange={changeOrder}/>
      <div style={{display:'flex',flexWrap:'wrap',gap:8}}><Button variant="primary" disabled={walk.reason!=='continua'} onClick={()=>advance(1)}>{tr("Un paso", "One step")}</Button><Button disabled={walk.reason!=='continua'} onClick={()=>advance(LIMIT+1)}>{tr("Generar hasta terminar", "Generate until finished")}</Button><Button onClick={()=>resetWalk(n)}>{tr("Repetir semilla", "Repeat seed")}</Button></div>
    </>}
    readouts={<><Readout label={tr("Tokens generados", "Generated tokens")} value={(locale === 'en' ? `${walk.tokens.length} of ${LIMIT}` : `${walk.tokens.length} de ${LIMIT}`)}/><Readout label={tr("Estado", "Status")} value={walk.reason==='continua'?tr("En curso", "In progress"):walk.reason==='eos'?'EOS':walk.reason==='limite'?tr("Límite", "Limit"):tr("Contexto sin sucesores", "Context without successors")} emphasis/></>}>
    <p style={{fontSize:'var(--text-sm)',color:'var(--ink-2)'}}>{tr(sources[source], globalsEn[sources[source]] ?? sources[source])} {tr(" Entrenamiento: ", " Training: ")}<q style={{whiteSpace:'pre-wrap'}}>{corpora[source]}</q>{tr(". La celda de esta lección reproduce ambos fragmentos; son muestras diminutas, no obras completas ni evaluaciones representativas. Se normaliza a NFC y minúsculas; el modelo MLE conserva todos los tokens observados y cuenta un EOS.", ". This lesson’s cell reproduces both excerpts; these are tiny samples, not complete works or representative evaluations. Text is NFC normalized and lowercased; the MLE model retains all observed tokens and counts one EOS.")}</p>
    <p style={{fontSize:'var(--text-sm)',color:'var(--ink-2)'}}>{tr("Contexto actual: ", "Current context: ")}<strong>{n===1?tr("vacío, unigrama", "empty, unigram"):walk.context.map(visible).join(' · ')}</strong>{tr(". Las salidas se sortean según sus recuentos, sin suavizado. La semilla 1702 usa el generador del kit: no pretende reproducir el sorteo de Python.", ". Outputs are sampled according to counts, without smoothing. Seed 1702 uses the kit generator: it does not aim to reproduce Python sampling.")}</p>
    <div aria-live="polite" style={{padding:12,background:'var(--surface-2)',border:'1px solid var(--line)',borderRadius:6,minHeight:56,whiteSpace:'pre-wrap',overflowWrap:'anywhere',lineHeight:1.8}}>
      {walk.tokens.length===0?<span style={{color:'var(--ink-2)'}}>{tr("Aún no se han generado tokens.", "No tokens generated yet.")}</span>:segments.map((segment,index)=><span key={index} style={segment.match?{borderBottom:'2px solid var(--viz-1)',fontWeight:600}:undefined}>{segment.tokens.map(token=>level==='caracter'?token:`${token} `).join('')}</span>)}
    </div>
    <p style={{fontSize:'var(--text-xs)',color:'var(--ink-2)'}}>{tr("El subrayado marca tramos contiguos de al menos tres tokens que se compararon exactamente con el entrenamiento. Se elige el tramo más largo desde cada posición y se continúa después, sin solaparlos. En palabras los signos se muestran separados por espacios: la coincidencia es de tokens, no una cita literal con su espaciado original. En caracteres se conservan espacios y se comparan puntos de código normalizados.", "Underlining marks contiguous spans of at least three tokens exactly matched against training. The longest span is chosen from each position, then the search continues without overlap. In word mode punctuation is separated by spaces: matches are token matches, not literal quotations with original spacing. Character mode preserves spaces and compares normalized code points.")}</p>
    {walk.reason==='continua'&&<div style={{overflowX:'auto'}}><table style={{width:'100%',borderCollapse:'collapse',fontSize:'var(--text-sm)'}}><thead><tr><th scope="col" style={{textAlign:'left'}}>{tr("Siguiente token posible", "Possible next token")}</th><th scope="col" style={{textAlign:'right'}}>{tr("Recuento / total", "Count / total")}</th><th scope="col" style={{textAlign:'right'}}>{tr("Probabilidad", "Probability")}</th></tr></thead><tbody>{choices.map(([token,count])=><tr key={token} style={{borderTop:'1px solid var(--line)'}}><th scope="row" style={{textAlign:'left',padding:'5px 0'}}>{visible(token)}</th><td style={{textAlign:'right'}}>{count}/{total}</td><td style={{textAlign:'right'}}>{num(count/total,3)}</td></tr>)}</tbody></table></div>}
    <p style={{fontSize:'var(--text-xs)',color:'var(--ink-2)'}}>{tr("Cambiar fuente, unidad u orden reinicia el estado y la semilla. EOS termina la secuencia; alcanzar ", "Changing source, unit or order resets state and seed. EOS ends the sequence; reaching ")}{LIMIT} {tr(" tokens es un límite de ejecución, no una emisión de EOS. Una coincidencia corta puede ser consecuencia directa de los recuentos y no prueba por sí sola memorización.", " tokens is an execution limit, not an EOS emission. A short match can follow directly from counts and does not by itself prove memorization.")}</p>
  </Widget>;
}
