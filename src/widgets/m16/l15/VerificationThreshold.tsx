import { useMemo, useState } from 'react';
import { Legend, Readout, Segmented, Slider, Widget, num, pct, r2 } from '@/widgets/kit';
import data from './verification-short.json';

type Split = 'validation' | 'test';
type PairSet = {positive:number[]; negative:number[]; queries:number; gallery:number};
type Rates = {acceptedPositive:number; acceptedNegative:number; tar:number; far:number};
const sorted = (values:number[]) => [...values].sort((a,b)=>a-b);
const splitData:Record<Split,PairSet> = {
  validation:{...data.splits.validation,positive:sorted(data.splits.validation.positive),negative:sorted(data.splits.validation.negative)},
  test:{...data.splits.test,positive:sorted(data.splits.test.positive),negative:sorted(data.splits.test.negative)},
};
// Los umbrales recorren solamente distancias observadas en validación, más
// un valor por debajo de cero que rechaza todas las comparaciones.
const thresholds = [-Number.EPSILON,...Array.from(new Set([...splitData.validation.positive,...splitData.validation.negative])).sort((a,b)=>a-b)];
const calibrated = thresholds.findIndex(value=>value===data.threshold);
if (calibrated<0) throw new Error('El umbral calibrado no aparece en los pares de validación');

function upperBound(values:number[],threshold:number):number {
  let lo=0,hi=values.length;
  while(lo<hi) {const mid=(lo+hi)>>>1;if(values[mid]<=threshold) lo=mid+1;else hi=mid;}
  return lo;
}
function rates(pairs:PairSet,threshold:number):Rates {
  const acceptedPositive=upperBound(pairs.positive,threshold), acceptedNegative=upperBound(pairs.negative,threshold);
  return {acceptedPositive,acceptedNegative,tar:acceptedPositive/pairs.positive.length,far:acceptedNegative/pairs.negative.length};
}
function histogram(pairs:PairSet,bins:number) {
  const positive=Array(bins).fill(0) as number[], negative=Array(bins).fill(0) as number[];
  for(const value of pairs.positive) positive[Math.min(bins-1,Math.floor(value*bins/2))]++;
  for(const value of pairs.negative) negative[Math.min(bins-1,Math.floor(value*bins/2))]++;
  return {positive:positive.map(n=>n/pairs.positive.length),negative:negative.map(n=>n/pairs.negative.length)};
}
function roc(pairs:PairSet) {
  const result:{far:number;tar:number}[]=[{far:0,tar:0}];
  let p=0,n=0;
  while(p<pairs.positive.length || n<pairs.negative.length) {
    const value=Math.min(pairs.positive[p]??Infinity,pairs.negative[n]??Infinity);
    while(p<pairs.positive.length && pairs.positive[p]<=value) p++;
    while(n<pairs.negative.length && pairs.negative[n]<=value) n++;
    result.push({far:n/pairs.negative.length,tar:p/pairs.positive.length});
  }
  return result;
}
const gx=(x:number)=>r2(48+244*x), gy=(y:number)=>r2(168-140*y);

export default function VerificationThreshold({locale='es'}:{locale?:'es'|'en'}) {
  const en=locale==='en';
  const [split,setSplit]=useState<Split>('validation'), [index,setIndex]=useState(calibrated);
  const pairs=splitData[split], threshold=thresholds[index];
  const current=rates(pairs,threshold);
  const hist=useMemo(()=>histogram(pairs,24),[pairs]);
  const curve=useMemo(()=>roc(pairs),[pairs]);
  const maxHist=Math.max(...hist.positive,...hist.negative,0.01);
  const path=useMemo(()=>{
    const parts:string[]=[];let previous='';
    for(const point of curve) {
      const pos=`${gx(point.far)} ${gy(point.tar)}`;
      if(pos!==previous) {parts.push(`${parts.length?'L':'M'} ${pos}`);previous=pos;}
    }
    return parts.join(' ');
  },[curve]);
  const reset=()=>{setSplit('validation');setIndex(calibrated);};
  return <Widget layout="bottom" hint={en?"Move the threshold and compare validation with the held-out test set.":"Desplaza el umbral y compara la validación con el test reservado."} onReset={reset}
    controls={<>
      <Segmented<Split> label={en?"Displayed pairs":"Pares mostrados"} value={split} onChange={setSplit} options={[{value:'validation',label:(en?"Validation":"Validación")},{value:'test',label:'Test'}]}/>
      <Slider label={en?"Threshold position among validation distances":"Posición del umbral entre distancias de validación"} min={0} max={thresholds.length-1} step={1} value={index} onChange={setIndex}/>
    </>}
    readouts={<>
      <Readout label={en?"Distance threshold":"Umbral de distancia"} value={index===0?(en?"Reject all":"Rechazar todos"):num(threshold,6)} emphasis/>
      <Readout label="TAR" value={pct(current.tar,2)}/>
      <Readout label="FAR" value={pct(current.far,2)}/>
      <Readout label={en?"Same-class pairs accepted":"Pares de igual clase aceptados"} value={`${current.acceptedPositive} / ${pairs.positive.length}`}/>
      <Readout label={en?"Different-class pairs accepted":"Pares de distinta clase aceptados"} value={`${current.acceptedNegative} / ${pairs.negative.length}`}/>
    </>}>
    <p style={{fontSize:'var(--text-sm)',color:'var(--ink-2)'}}>{en ? <>A pair is accepted if its 1 − cosine dissimilarity is less than or equal to the threshold. The vertical line marks the cutoff. Bars show proportions within each group, not absolute counts.</> : <>Se acepta un par si su disimilitud 1 − coseno es menor o igual que el umbral. La línea vertical marca el corte. Las barras muestran proporciones dentro de cada grupo, no recuentos absolutos.</>}</p>
    <svg viewBox="0 0 320 200" role="img" aria-label={en ? `Distance histogram for ${split === "validation" ? "validation" : "test"}` : `Histograma de distancias para ${split==='validation'?'validación':'test'}`} style={{display:'block',width:'100%',height:'auto',maxWidth:540}}>
      {[0,.5,1].map(f=><g key={f}><line x1="48" x2="292" y1={gy(f)} y2={gy(f)} stroke="var(--line)"/><text x="42" y={gy(f)+4} textAnchor="end" fontSize="12" fill="var(--ink-2)">{num(100*f*maxHist,0)}%</text></g>)}
      {hist.positive.map((value,i)=>{
        const width=244/24, x=48+i*width;
        return <g key={i}><rect x={r2(x)} y={gy(value/maxHist)} width={r2(width/2)} height={r2(168-gy(value/maxHist))} fill="var(--viz-1)"/><rect x={r2(x+width/2)} y={gy(hist.negative[i]/maxHist)} width={r2(width/2)} height={r2(168-gy(hist.negative[i]/maxHist))} fill="var(--viz-2)"/></g>;
      })}
      <line x1={gx(Math.max(0,threshold)/2)} x2={gx(Math.max(0,threshold)/2)} y1="28" y2="168" stroke="var(--ink)" strokeWidth="2" strokeDasharray="4 3"/>
      {[0,.5,1,1.5,2].map(value=><text key={value} x={gx(value/2)} y="187" textAnchor="middle" fontSize="12" fill="var(--ink-2)">{num(value,1)}</text>)}
    </svg>
    <Legend items={[{label:(en?"Same class":"Misma clase"),color:'var(--viz-1)'},{label:(en?"Different class":"Distinta clase"),color:'var(--viz-2)'},{label:(en?"Threshold":"Umbral"),color:'var(--ink)'}]}/>
    <p style={{fontSize:'var(--text-xs)',color:'var(--ink-2)'}}>{en ? <>Dissimilarity ranges from 0 to 2 for unit vectors; it is not Euclidean distance. This split contains {pairs.queries} queries, {pairs.gallery} gallery images, {pairs.positive.length} same-class comparisons and {pairs.negative.length} different-class comparisons.</> : <>La disimilitud toma valores de 0 a 2 para vectores unitarios; no es la distancia euclídea. En esta partición hay {pairs.queries} consultas, {pairs.gallery} imágenes de galería, {pairs.positive.length} comparaciones de la misma clase y {pairs.negative.length} de clases distintas.</>}</p>
    <strong style={{fontSize:'var(--text-sm)'}}>{en?"ROC obtained from these same pairs":"ROC obtenida con estos mismos pares"}</strong>
    <svg viewBox="0 0 320 205" role="img" aria-label={en ? `ROC curve for ${split === "validation" ? "validation" : "test"}` : `Curva ROC para ${split==='validation'?'validación':'test'}`} style={{display:'block',width:'100%',height:'auto',maxWidth:540}}>
      {[0,.5,1].map(value=><g key={value}><line x1="48" x2="292" y1={gy(value)} y2={gy(value)} stroke="var(--line)"/><text x="42" y={gy(value)+4} textAnchor="end" fontSize="12" fill="var(--ink-2)">{num(value,1)}</text><text x={gx(value)} y="186" textAnchor="middle" fontSize="12" fill="var(--ink-2)">{num(value,1)}</text></g>)}
      <path d={path} fill="none" stroke="var(--viz-1)" strokeWidth="2"/>
      <circle cx={gx(current.far)} cy={gy(current.tar)} r="5" fill="var(--viz-2)" stroke="var(--surface)" strokeWidth="1"/>
      <text x="170" y="202" textAnchor="middle" fontSize="12" fill="var(--ink-2)">{en?"FAR · different-class acceptance":"FAR · aceptación de distintas clases"}</text>
      <text x="48" y="18" fontSize="12" fill="var(--ink-2)">TAR</text>
    </svg>
    <p style={{fontSize:'var(--text-xs)',color:'var(--ink-2)'}}>{en ? <>TAR = accepted same-class pairs / same-class pairs; FAR = accepted different-class pairs / different-class pairs. The ROC sweeps this split’s thresholds and the point highlights the current threshold. Ties are accepted together.</> : <>TAR = aceptaciones de pares de igual clase / pares de igual clase; FAR = aceptaciones de pares de distinta clase / pares de distinta clase. La ROC barre los umbrales de esta partición y el punto resalta el umbral actual. Los empates se aceptan juntos.</>}</p>
    <p style={{fontSize:'var(--text-xs)',color:'var(--ink-2)'}}>{en ? <>The initial threshold {num(data.threshold,6)} was chosen on validation for FAR ≤ {pct(data.target_far,0)}; test is shown with that same threshold. If you change it after looking at test, test ceases to be an independent evaluation. Reset restores the calibrated threshold and validation.</> : <>El umbral inicial {num(data.threshold,6)} se escogió con validación para FAR ≤ {pct(data.target_far,0)}; el test se muestra con ese mismo umbral. Si lo modificas después de mirar test, test deja de ser una evaluación independiente. El botón Restablecer recupera el umbral calibrado y la validación.</>}</p>
    <p style={{fontSize:'var(--text-xs)',color:'var(--ink-2)'}}>{en ? <>Flower category pairs from this lesson’s short run, not people: {data.steps} steps and one seed, checkpoint {data.selected_step}. Source: <a href={`https://huggingface.co/datasets/${data.repo}/tree/${data.revision}`} target="_blank" rel="noreferrer">{data.repo}, revision {data.revision.slice(0,8)}</a>, using extractor {data.weights}. Comparisons share images and are not independent. Empirical FAR changes in steps of 1/{pairs.negative.length}; that granularity is not a confidence interval and does not guarantee an operational rate.</> : <>Pares de categorías de flores del ensayo corto de esta lección, no de personas: {data.steps} pasos y una semilla, checkpoint {data.selected_step}. Fuente: <a href={`https://huggingface.co/datasets/${data.repo}/tree/${data.revision}`} target="_blank" rel="noreferrer">{data.repo}, revisión {data.revision.slice(0,8)}</a>, con extractor {data.weights}. Las comparaciones comparten imágenes y no son independientes. La FAR empírica cambia en saltos de 1/{pairs.negative.length}; esa granularidad no es un intervalo de confianza ni garantiza una tasa operativa.</>}</p>
  </Widget>;
}
