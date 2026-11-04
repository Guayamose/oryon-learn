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

export default function ContinuationCountExplorer() {
  const [repetitions,setRepetitions]=useState(4), [context,setContext]=useState<Context>('de');
  const [discount,setDiscount]=useState(.75), [measure,setMeasure]=useState<Measure>('continuation');
  const data=useMemo(()=>calculate(repetitions,context,discount),[repetitions,context,discount]);
  const reset=()=>{setRepetitions(4);setContext('de');setDiscount(.75);setMeasure('continuation');};
  return <Widget layout="bottom" ariaLabel="Recuentos de continuación para bigramas" onReset={reset}
    hint="Repite el bigrama de york, cambia el contexto y compara las distribuciones que realmente producen los recuentos."
    controls={<>
      <Slider label="Repeticiones de (de, york)" min={1} max={12} step={1} value={repetitions} onChange={setRepetitions}/>
      <Select<Context> label="Contexto anterior" value={context} onChange={setContext} options={contextOptions.map(value=>({value,label:value==='ausente'?'otro, no observado':value}))}/>
      <Slider label="Descuento absoluto d" min={0} max={1} step={0.05} value={discount} onChange={setDiscount} format={value=>num(value,2)}/>
      <Segmented<Measure> label="Distribución dibujada" value={measure} onChange={setMeasure} options={[
        {value:'unigram',label:'Unigrama'},{value:'mle',label:'MLE'},{value:'continuation',label:'Continuación'},{value:'kn',label:'Kneser-Ney'},
      ]}/>
    </>}
    readouts={<><Readout label="Ocurrencias de bigramas" value={String(data.corpus.length)}/><Readout label="Tipos de bigrama" value={String(data.types)}/><Readout label="Ocurrencias del contexto" value={String(data.total)}/><Readout label="Masa interpolada λ" value={data.lambda===null?'Base directa':num(data.lambda,3)}/></>}>
    <p style={{fontSize:'var(--text-sm)',color:'var(--ink-2)'}}>Corpus de juguete: (de, york) aparece {repetitions} {repetitions===1?'vez':'veces'}; (de, casa), (a, casa), (en, casa) y (por, casa) aparecen una vez cada uno. Son pares dados, sin inicios ni EOS. Con cuatro repeticiones reproduce el corpus de los ejercicios de esta lección.</p>
    <p style={{fontSize:'var(--text-sm)'}}><strong>{label[measure]}:</strong> {measure==='mle'&&!data.total?'no está definida para un contexto ausente.':'cada barra muestra la probabilidad de una continuación.'}</p>
    <svg viewBox="0 0 360 145" role="img" aria-label={`${label[measure]}: ${data.rows.map(row=>`${row.word}, ${row[measure]===null?'no definida':num(row[measure] as number,3)}`).join('; ')}`} style={{display:'block',width:'100%',height:'auto',maxWidth:600}}>
      {[0,.25,.5,.75,1].map(tick=><g key={tick}><line x1={80+tick*240} x2={80+tick*240} y1="12" y2="111" stroke="var(--line)"/><text x={80+tick*240} y="130" textAnchor="middle" fill="var(--ink-2)" fontSize="11">{num(tick,2)}</text></g>)}
      {data.rows.map((row,i)=>{const value=row[measure],y=26+i*46;return <g key={row.word}><text x="70" y={y+10} textAnchor="end" fill="var(--ink)" fontSize="13">{row.word}</text>{value!==null&&<rect x="80" y={y} width={r2(value*240)} height="16" fill={i===0?'var(--viz-1)':'var(--viz-2)'}/>}<text x="330" y={y+12} textAnchor="start" fill="var(--ink)" fontSize="11">{value===null?'ND':num(value,2)}</text></g>})}
    </svg>
    <p style={{fontSize:'var(--text-xs)',color:'var(--ink-2)'}}>Desliza horizontalmente la tabla para ver todas las distribuciones.</p>
    <div role="region" aria-label="Comparación de distribuciones desplazable" tabIndex={0} style={{overflowX:'auto'}}><table style={{width:'100%',borderCollapse:'collapse',fontSize:'var(--text-sm)',textAlign:'right'}}><thead><tr><th scope="col" style={{textAlign:'left'}}>Sucesor</th><th scope="col">Frecuencia bruta</th><th scope="col">Predecesores distintos</th><th scope="col">Unigrama</th><th scope="col">MLE</th><th scope="col">Continuación</th><th scope="col">KN</th></tr></thead><tbody>
      {data.rows.map(row=><tr key={row.word} style={{borderTop:'1px solid var(--line)'}}><th scope="row" style={{textAlign:'left',padding:'5px 0'}}>{row.word}</th><td>{row.raw}</td><td>{row.predecessors.length} ({row.predecessors.join(', ')})</td><td>{num(row.unigram,3)}</td><td>{row.mle===null?'No definido':num(row.mle,3)}</td><td>{num(row.continuation,3)}</td><td>{num(row.kn,3)}</td></tr>)}
    </tbody></table></div>
    <p style={{fontSize:'var(--text-xs)',color:'var(--ink-2)'}}>El unigrama divide las ocurrencias del sucesor por {data.corpus.length}. La continuación divide sus predecesores distintos por los {data.types} tipos de bigrama. Para el contexto elegido, MLE divide cada recuento por C(h) = {data.total}; si C(h) = 0 no hay fila MLE definida.</p>
    <p style={{fontSize:'var(--text-xs)',color:'var(--ink-2)'}}>Con C(h) &gt; 0, KN = max(C(h,w) − d, 0)/C(h) + λP_cont(w), con λ = dT(h)/C(h) y T(h) = {data.successors}. Si el contexto no aparece, usamos directamente P_cont. Aquí el soporte solo contiene «york» y «casa»; cualquier otro sucesor tiene probabilidad cero. El ejemplo no demuestra cómo se comportaría un corpus real.</p>
  </Widget>;
}
