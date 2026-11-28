import { useMemo, useState } from 'react';
import { Readout, Segmented, Select, Slider, Widget, num, r2 } from '@/widgets/kit';

type Context = 'de'|'a'|'en'|'por'|'ausente';
type Word = 'york'|'casa';
type Measure = 'unigram'|'mle'|'continuation'|'kn';
type Row = { word:Word; raw:number; predecessors:string[]; count:number; unigram:number; mle:number|null; continuation:number; kn:number };
const words:Word[] = ['york','casa'];
const contextOptions:Context[] = ['de','a','en','por','ausente'];

function calculate(repetitions:number, context:Context, discount:number) {
  const corpus:[string,Word][] = [
    ...Array.from({length:repetitions},()=>['de','york'] as [string,Word]),
    ['de','casa'],['a','casa'],['en','casa'],['por','casa'],
  ];
  const unique = new Set(corpus.map(pair=>JSON.stringify(pair)));
  const contextPairs = corpus.filter(([previous])=>previous===context);
  const successors = new Set(contextPairs.map(([,word])=>word));
  const total = contextPairs.length;
  const lambda = total ? discount*successors.size/total : null;
  const rows:Row[] = words.map(word=>{
    const raw = corpus.filter(([,next])=>next===word).length;
    const predecessors = [...new Set(corpus.filter(([,next])=>next===word).map(([previous])=>previous))];
    const count = contextPairs.filter(([,next])=>next===word).length;
    const continuation = predecessors.length/unique.size;
    return {word,raw,predecessors,count,unigram:raw/corpus.length,mle:total?count/total:null,continuation,
      kn:total?Math.max(count-discount,0)/total+(lambda ?? 0)*continuation:continuation};
  });
  return {corpus,rows,total,types:unique.size,successors:successors.size,lambda};
}

const label:Record<Measure,string> = {unigram:'Frecuencia unigramas',mle:'MLE del contexto',continuation:'Continuación',kn:'Kneser-Ney'};

export default function ContinuationCountExplorer({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const tr = (es: string, en: string) => locale === 'en' ? en : es;
  const globalsEn: Record<string, string> = {"Frecuencia unigramas":"Unigram frequency","MLE del contexto":"Context MLE","Continuación":"Continuation","Kneser-Ney":"Kneser-Ney"};
  const [repetitions,setRepetitions]=useState(4), [context,setContext]=useState<Context>('de');
  const [discount,setDiscount]=useState(.75), [measure,setMeasure]=useState<Measure>('continuation');
  const data=useMemo(()=>calculate(repetitions,context,discount),[repetitions,context,discount]);
  const reset=()=>{setRepetitions(4);setContext('de');setDiscount(.75);setMeasure('continuation');};
  return <Widget locale={locale} layout="bottom" ariaLabel={tr("Recuentos de continuación para bigramas", "Bigram continuation counts")} onReset={reset}
    hint={tr("Repite el bigrama de york, cambia el contexto y compara las distribuciones que realmente producen los recuentos.", "Repeat the de york bigram, change context and compare the distributions actually produced by the counts.")}
    controls={<>
      <Slider label={tr("Repeticiones de (de, york)", "Repetitions of (de, york)")} min={1} max={12} step={1} value={repetitions} onChange={setRepetitions}/>
      <Select<Context> label={tr("Contexto anterior", "Previous context")} value={context} onChange={setContext} options={contextOptions.map(value=>({value,label:value==='ausente'?tr("otro, no observado", "other, unobserved"):value}))}/>
      <Slider label={tr("Descuento absoluto d", "Absolute discount d")} min={0} max={1} step={0.05} value={discount} onChange={setDiscount} format={value=>num(value,2)}/>
      <Segmented<Measure> label={tr("Distribución dibujada", "Displayed distribution")} value={measure} onChange={setMeasure} options={[
        {value:'unigram',label:tr("Unigrama", "Unigram")},{value:'mle',label:'MLE'},{value:'continuation',label:tr("Continuación", "Continuation")},{value:'kn',label:'Kneser-Ney'},
      ]}/>
    </>}
    readouts={<><Readout label={tr("Ocurrencias de bigramas", "Bigram occurrences")} value={String(data.corpus.length)}/><Readout label={tr("Tipos de bigrama", "Bigram types")} value={String(data.types)}/><Readout label={tr("Ocurrencias del contexto", "Context occurrences")} value={String(data.total)}/><Readout label={tr("Masa interpolada λ", "Interpolated mass λ")} value={data.lambda===null?tr("Base directa", "Direct base"):num(data.lambda,3)}/></>}>
    <p style={{fontSize:'var(--text-sm)',color:'var(--ink-2)'}}>{tr("Corpus de juguete: (de, york) aparece ", "Toy corpus: (de, york) occurs ")}{repetitions} {repetitions===1?tr("vez", "time"):tr("veces", "times")}{tr("; (de, casa), (a, casa), (en, casa) y (por, casa) aparecen una vez cada uno. Son pares dados, sin inicios ni EOS. Con cuatro repeticiones reproduce el corpus de los ejercicios de esta lección.", "; (de, casa), (a, casa), (en, casa) and (por, casa) each occur once. These are given pairs, without starts or EOS. With four repetitions this reproduces the corpus in this lesson’s exercises.")}</p>
    <p style={{fontSize:'var(--text-sm)'}}><strong>{tr(label[measure], globalsEn[label[measure]] ?? label[measure])}:</strong> {measure==='mle'&&!data.total?tr("no está definida para un contexto ausente.", "is undefined for an absent context."):tr("cada barra muestra la probabilidad de una continuación.", "each bar shows the probability of a continuation.")}</p>
    <svg viewBox="0 0 360 145" role="img" aria-label={(locale === 'en' ? `${tr(label[measure], globalsEn[label[measure]] ?? label[measure])}: ${data.rows.map(row=>`${row.word}, ${row[measure]===null?'undefined':num(row[measure] as number,3)}`).join('; ')}` : `${tr(label[measure], globalsEn[label[measure]] ?? label[measure])}: ${data.rows.map(row=>`${row.word}, ${row[measure]===null?'no definida':num(row[measure] as number,3)}`).join('; ')}`)} style={{display:'block',width:'100%',height:'auto',maxWidth:600}}>
      {[0,.25,.5,.75,1].map(tick=><g key={tick}><line x1={80+tick*240} x2={80+tick*240} y1="12" y2="111" stroke="var(--line)"/><text x={80+tick*240} y="130" textAnchor="middle" fill="var(--ink-2)" fontSize="11">{num(tick,2)}</text></g>)}
      {data.rows.map((row,i)=>{const value=row[measure],y=26+i*46;return <g key={row.word}><text x="70" y={y+10} textAnchor="end" fill="var(--ink)" fontSize="13">{row.word}</text>{value!==null&&<rect x="80" y={y} width={r2(value*240)} height="16" fill={i===0?'var(--viz-1)':'var(--viz-2)'}/>}<text x="330" y={y+12} textAnchor="start" fill="var(--ink)" fontSize="11">{value===null?'ND':num(value,2)}</text></g>})}
    </svg>
    <p style={{fontSize:'var(--text-xs)',color:'var(--ink-2)'}}>{tr("Desliza horizontalmente la tabla para ver todas las distribuciones.", "Scroll the table horizontally to see all distributions.")}</p>
    <div role="region" aria-label={tr("Comparación de distribuciones desplazable", "Scrollable distribution comparison")} tabIndex={0} style={{overflowX:'auto'}}><table style={{width:'100%',borderCollapse:'collapse',fontSize:'var(--text-sm)',textAlign:'right'}}><thead><tr><th scope="col" style={{textAlign:'left'}}>{tr("Sucesor", "Successor")}</th><th scope="col">{tr("Frecuencia bruta", "Raw frequency")}</th><th scope="col">{tr("Predecesores distintos", "Distinct predecessors")}</th><th scope="col">{tr("Unigrama", "Unigram")}</th><th scope="col">MLE</th><th scope="col">{tr("Continuación", "Continuation")}</th><th scope="col">KN</th></tr></thead><tbody>
      {data.rows.map(row=><tr key={row.word} style={{borderTop:'1px solid var(--line)'}}><th scope="row" style={{textAlign:'left',padding:'5px 0'}}>{row.word}</th><td>{row.raw}</td><td>{row.predecessors.length} ({row.predecessors.join(', ')})</td><td>{num(row.unigram,3)}</td><td>{row.mle===null?tr("No definido", "Undefined"):num(row.mle,3)}</td><td>{num(row.continuation,3)}</td><td>{num(row.kn,3)}</td></tr>)}
    </tbody></table></div>
    <p style={{fontSize:'var(--text-xs)',color:'var(--ink-2)'}}>{tr("El unigrama divide las ocurrencias del sucesor por ", "Unigram divides successor occurrences by ")}{data.corpus.length}{tr(". La continuación divide sus predecesores distintos por los ", ". Continuation divides its distinct predecessors by the ")}{data.types} {tr(" tipos de bigrama. Para el contexto elegido, MLE divide cada recuento por C(h) = ", " bigram types. For the chosen context, MLE divides each count by C(h) = ")}{data.total}{tr("; si C(h) = 0 no hay fila MLE definida.", "; if C(h) = 0 no MLE row is defined.")}</p>
    <p style={{fontSize:'var(--text-xs)',color:'var(--ink-2)'}}>{tr("Con C(h) > 0, KN = max(C(h,w) − d, 0)/C(h) + λP_cont(w), con λ = dT(h)/C(h) y T(h) = ", "For C(h) > 0, KN = max(C(h,w) − d, 0)/C(h) + λP_cont(w), where λ = dT(h)/C(h) and T(h) = ")}{data.successors}{tr(". Si el contexto no aparece, usamos directamente P_cont. Aquí el soporte solo contiene «york» y «casa»; cualquier otro sucesor tiene probabilidad cero. El ejemplo no demuestra cómo se comportaría un corpus real.", ". If the context is absent, we use P_cont directly. The support here contains only «york» and «casa»; any other successor has zero probability. This example does not demonstrate how a real corpus would behave.")}</p>
  </Widget>;
}
