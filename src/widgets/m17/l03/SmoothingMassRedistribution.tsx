import { useMemo, useState } from 'react';
import { Readout, Segmented, Select, Slider, Widget, num, r2 } from '@/widgets/kit';

type Word = 'el'|'gato'|'perro'|'duerme'|'come'|'</s>'|'<unk>';
type Context = Word|'<s>';
type Method = 'mle'|'add'|'gt'|'absolute'|'kn';
type Distribution = number[]|null;
type Evaluation = { kind:'finite'|'infinite'|'undefined'; value:number|null; zeros:number; undefinedEvents:number; events:number };
const vocabulary:Word[] = ['el','gato','perro','duerme','come','</s>','<unk>'];
const train:Word[][] = [['el','gato','duerme'],['el','gato','come'],['el','perro','duerme'],['el','gato','duerme'],['perro','come']];
const validation:Word[][] = [['el','perro','come'],['perro','duerme'],['el','gato','perro']];
const methods:Record<Method,string> = {mle:'MLE',add:'Add-k',gt:'Good-Turing crudo',absolute:'Descuento absoluto',kn:'Kneser-Ney'};

function events(sentences:Word[][]):[Context,Word][] {
  return sentences.flatMap(sentence=>{
    let previous:Context='<s>';
    return [...sentence,'</s>' as Word].map(word=>{const pair:[Context,Word]=[previous,word];previous=word;return pair;});
  });
}
const trainPairs=events(train), validationPairs=events(validation);
const contexts:Context[] = ['<s>','el','gato','perro','duerme','come','<unk>'];
const tokenLabel=(word:Context) => word==='</s>'?'EOS':word==='<s>'?'BOS':word==='<unk>'?'UNK':word;

function distribution(method:Method, context:Context, k:number, d:number):Distribution {
  const row=vocabulary.map(word=>trainPairs.filter(pair=>pair[0]===context&&pair[1]===word).length);
  const total=row.reduce((a,b)=>a+b,0), types=row.filter(count=>count>0).length;
  const raw=vocabulary.map(word=>trainPairs.filter(([,token])=>token===word).length);
  const rawTotal=raw.reduce((a,b)=>a+b,0);
  const unigram=raw.map(count=>(count+.5)/(rawTotal+.5*vocabulary.length));
  const pairTypes=[...new Set(trainPairs.map(pair=>JSON.stringify(pair)))].map(key=>JSON.parse(key) as [Context,Word]);
  const continuation=vocabulary.map(word=>pairTypes.filter(([,token])=>token===word).length/pairTypes.length);
  // La mezcla uniforme mantiene UNK en el soporte; es una variante declarada.
  const knBase=continuation.map(p=>.99*p+.01/vocabulary.length);
  if(method==='mle') return total?row.map(count=>count/total):null;
  if(method==='add') return row.map(count=>(count+k)/(total+k*vocabulary.length));
  if(method==='gt') {
    if(!total)return null;
    const unseen=vocabulary.length-types;
    const histogram=new Map<number,number>();
    for(const count of row)if(count>0)histogram.set(count,(histogram.get(count)??0)+1);
    const reserve=(histogram.get(1)??0)/total;
    if(reserve>0&&!unseen)return null;
    const adjusted=row.map(count=>count?((count+1)*(histogram.get(count+1)??0)/(histogram.get(count)??1)):0);
    const sum=adjusted.reduce((a,b)=>a+b,0), remaining=1-reserve;
    if(remaining>0&&sum===0)return null;
    return row.map((count,i)=>count>0?(sum?remaining*adjusted[i]/sum:0):(unseen?reserve/unseen:0));
  }
  const base=method==='absolute'?unigram:knBase;
  if(!total)return base;
  const weight=d*types/total;
  return row.map((count,i)=>Math.max(count-d,0)/total+weight*base[i]);
}

function evaluate(method:Method,k:number,d:number):Evaluation {
  let loss=0,zeros=0,undefinedEvents=0;
  for(const [context,word] of validationPairs){
    const row=distribution(method,context,k,d);
    if(!row){undefinedEvents++;continue;}
    const p=row[vocabulary.indexOf(word)];
    if(p<=0)zeros++;else loss-=Math.log(p);
  }
  if(undefinedEvents)return {kind:'undefined',value:null,zeros,undefinedEvents,events:validationPairs.length};
  return zeros?{kind:'infinite',value:null,zeros,undefinedEvents:0,events:validationPairs.length}:
    {kind:'finite',value:Math.exp(loss/validationPairs.length),zeros:0,undefinedEvents:0,events:validationPairs.length};
}
const resultLabel=(result:Evaluation, locale:'es'|'en')=>result.kind==='finite'?num(result.value as number,3):result.kind==='infinite'?'∞':locale==='en'?'Undefined':'Indefinida';

export default function SmoothingMassRedistribution({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const tr = (es: string, en: string) => locale === 'en' ? en : es;
  const globalsEn: Record<string, string> = {};
  const [context,setContext]=useState<Context>('gato'),[method,setMethod]=useState<Method>('kn');
  const [k,setK]=useState(.5),[d,setD]=useState(.5);
  const row=useMemo(()=>distribution(method,context,k,d),[method,context,k,d]);
  const result=useMemo(()=>evaluate(method,k,d),[method,k,d]);
  const corpusCounts=vocabulary.map(word=>trainPairs.filter(pair=>pair[0]===context&&pair[1]===word).length);
  const total=row?.reduce((a,b)=>a+b,0), unseen=row?.reduce((sum,p,i)=>sum+(corpusCounts[i]===0?p:0),0);
  const parameterized=method==='add'||method==='absolute'||method==='kn';
  const curve=useMemo(()=>parameterized?Array.from({length:21},(_,i)=>{
    const parameter=method==='add'?.05+i*.0475:i/20;
    return {parameter,result:evaluate(method,method==='add'?parameter:k,method==='add'?d:parameter)};
  }):[],[parameterized,method,k,d]);
  const finiteValues=curve.filter(item=>item.result.kind==='finite').map(item=>item.result.value as number);
  const logMax=Math.max(1,...finiteValues.map(Math.log10));
  const pointX=(i:number)=>45+i*13.5,pointY=(value:number)=>r2(118-88*Math.log10(value)/logMax);
  const reset=()=>{setContext('gato');setMethod('kn');setK(.5);setD(.5);};
  return <Widget locale={locale} layout="bottom" ariaLabel={tr("Redistribución de masa en modelos de bigramas", "Mass redistribution in bigram models")} onReset={reset}
    hint={tr("Elige contexto y método, cambia el parámetro y comprueba la masa asignada a sucesores no vistos.", "Choose context and method, change the parameter and inspect mass assigned to unseen successors.")}
    controls={<>
      <Select<Context> label={tr("Contexto anterior", "Previous context")} value={context} onChange={setContext} options={contexts.map(value=>({value,label:tokenLabel(value)}))}/>
      <Segmented<Method> label={tr("Estimador", "Estimator")} value={method} onChange={setMethod} options={[
        {value:'mle',label:'MLE'},{value:'add',label:'Add-k'},{value:'gt',label:'Good-Turing'},{value:'absolute',label:tr("Descuento", "Discount")},{value:'kn',label:'KN'},
      ]}/>
      {method==='add'&&<Slider label={tr("Pseudocuenta k", "Pseudocount k")} min={.05} max={1} step={.05} value={k} onChange={setK} format={v=>num(v,2)}/>}
      {(method==='absolute'||method==='kn')&&<Slider label={tr("Descuento d", "Discount d")} min={0} max={1} step={.05} value={d} onChange={setD} format={v=>num(v,2)}/>}
    </>}
    readouts={<><Readout label={tr("Masa total de la fila", "Total row mass")} value={total===undefined?tr("Indefinida", "Undefined"):num(total,4)}/><Readout label={tr("Masa en sucesores no vistos", "Mass on unseen successors")} value={unseen===undefined?tr("Indefinida", "Undefined"):num(unseen,4)}/><Readout label={tr("PPL de validación", "Validation PPL")} value={resultLabel(result, locale)} emphasis/><Readout label={tr("Eventos cero en validación", "Zero-probability validation events")} value={`${result.zeros} / ${result.events}`}/><Readout label={tr("Eventos indefinidos", "Undefined events")} value={`${result.undefinedEvents} / ${result.events}`}/></>}>
    <p style={{fontSize:'var(--text-sm)',color:'var(--ink-2)'}}>{tr("Cinco frases de juguete para entrenar: ", "Five toy training sentences: ")}{train.map(sentence=>`«${sentence.join(' ')}»`).join(', ')}{tr(". Validación fija: ", ". Fixed validation: ")}{validation.map(sentence=>`«${sentence.join(' ')}»`).join(', ')}{tr(". Cada frase empieza en BOS y aporta un único EOS; UNK está reservado en el vocabulario, pero no aparece en entrenamiento.", ". Each sentence starts with BOS and contributes one EOS; UNK is reserved in the vocabulary but does not appear in training.")}</p>
    <p style={{fontSize:'var(--text-sm)',color:'var(--ink-2)'}}>{tr("El color distingue sucesores observados tras ", "Color distinguishes successors observed after ")}<strong>{tokenLabel(context)}</strong> {tr(" y sucesores con recuento cero. La selección del contexto solo cambia la fila mostrada: la validación usa siempre los mismos ", " and zero-count successors. Context selection changes only the displayed row: validation always uses the same ")}{validationPairs.length} {tr(" eventos de las tres frases.", " events from the three sentences.")}</p>
    {row?<div style={{display:'grid',gap:6}}>{vocabulary.map((word,i)=><div key={word} style={{display:'grid',gridTemplateColumns:'70px minmax(0, 1fr) 54px',gap:8,alignItems:'center',fontSize:'var(--text-sm)'}}><span>{tokenLabel(word)}</span><span style={{display:'block',height:14,background:'var(--surface-2)'}}><span style={{display:'block',height:'100%',width:`${r2(100*row[i])}%`,background:corpusCounts[i]?'var(--viz-1)':'var(--viz-2)'}}/></span><span style={{textAlign:'right'}}>{num(row[i],3)}</span></div>)}</div>:<p role="status">{tr("La fila es indefinida para este contexto con este estimador.", "The row is undefined for this context with this estimator.")}</p>}
    <p style={{fontSize:'var(--text-xs)',color:'var(--ink-2)'}}><span style={{color:'var(--viz-1)'}}>■</span> {tr(" Visto tras este contexto · ", " Seen after this context · ")}<span style={{color:'var(--viz-2)'}}>■</span> {tr(" No visto tras este contexto. Una barra ausente puede tener probabilidad cero.", " Unseen after this context. An absent bar can have zero probability.")}</p>
    {parameterized&&<><p style={{fontSize:'var(--text-sm)',fontWeight:600}}>{tr("Perplejidad de validación frente a ", "Validation perplexity versus ")}{method==='add'?'k':'d'}</p>
      <svg viewBox="0 0 340 150" role="img" aria-label={tr("Perplejidad de validación sobre una rejilla de valores del parámetro; infinito se dibuja fuera del eje", "Validation perplexity over a grid of parameter values; infinity is plotted outside the axis")} style={{display:'block',width:'100%',height:'auto',maxWidth:600}}>
        <line x1="45" x2="315" y1="118" y2="118" stroke="var(--line)"/><line x1="45" x2="315" y1="30" y2="30" stroke="var(--line)"/>
        <text x="40" y="122" textAnchor="end" fill="var(--ink-2)" fontSize="11">1</text><text x="40" y="34" textAnchor="end" fill="var(--ink-2)" fontSize="10">{num(10**logMax,1)}</text>
        {curve.slice(1).map((item,i)=>{const prev=curve[i];return item.result.kind==='finite'&&prev.result.kind==='finite'?<line key={i} x1={pointX(i)} y1={pointY(prev.result.value as number)} x2={pointX(i+1)} y2={pointY(item.result.value as number)} stroke="var(--viz-3)" strokeWidth="2"/>:null;})}
        {curve.map((item,i)=>item.result.kind==='finite'?<circle key={i} cx={pointX(i)} cy={pointY(item.result.value as number)} r="2.5" fill="var(--viz-3)"/>:item.result.kind==='infinite'?<text key={i} x={pointX(i)} y="18" textAnchor="middle" fill="var(--viz-3)" fontSize="14">∞</text>:null)}
        <text x="45" y="140" textAnchor="middle" fill="var(--ink-2)" fontSize="11">{method==='add'?'0,05':'0'}</text><text x="315" y="140" textAnchor="middle" fill="var(--ink-2)" fontSize="11">1</text>
      </svg><p style={{fontSize:'var(--text-xs)',color:'var(--ink-2)'}}>{tr("Eje vertical logarítmico. El símbolo ∞ se sitúa fuera de la escala; no sustituye el infinito por un valor finito. La lectura superior corresponde al valor exacto del control.", "Logarithmic vertical axis. The ∞ symbol sits outside the scale; it does not replace infinity with a finite value. The readout above corresponds to the exact control value.")}</p></>}
    <p style={{fontSize:'var(--text-xs)',color:'var(--ink-2)'}}>{tr("Add-k reparte pseudocuentas entre los siete símbolos. El descuento absoluto usa unigrama add-0,5 como base. KN usa predecesores distintos entre los pares de entrenamiento y mezcla 99 % de esa base con 1 % uniforme, una extensión explícita para dar soporte a UNK. Con d = 0, un sucesor no visto tras un contexto observado puede seguir teniendo probabilidad cero.", "Add-k distributes pseudocounts among the seven symbols. Absolute discounting uses add-0.5 unigram as its base. KN uses distinct predecessors among training pairs and mixes 99% of that base with 1% uniform, an explicit extension to support UNK. With d = 0, a successor unseen after an observed context may still have zero probability.")}</p>
    <p style={{fontSize:'var(--text-xs)',color:'var(--ink-2)'}}>{tr("Good-Turing usa N₁/N como masa no vista, la reparte uniformemente entre símbolos ausentes y renormaliza los recuentos ajustados crudos para repartir la masa restante. Una fila ausente o una fila cuya masa restante no puede distribuirse es indefinida. La PPL es infinita si un evento tiene probabilidad cero; si una fila necesaria es indefinida, la PPL también queda indefinida. La muestra es didáctica y no mide rendimiento de una lengua real.", "Good-Turing uses N₁/N as unseen mass, distributes it uniformly among absent symbols and renormalizes raw adjusted counts to distribute remaining mass. An absent row or a row whose remaining mass cannot be distributed is undefined. PPL is infinite if an event has zero probability; if a needed row is undefined, PPL is also undefined. This teaching sample does not measure performance on a real language.")}</p>
  </Widget>;
}
