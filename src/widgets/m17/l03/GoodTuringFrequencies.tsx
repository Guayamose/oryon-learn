import { useMemo, useState } from 'react';
import { Readout, Segmented, Slider, Widget, num, r2 } from '@/widgets/kit';

// La secuencia y su orden son un modelo de juguete, no una muestra lingüística.
const corpus = 'sol mar sol luna sol luna viento sol luna nube sol luna sol arbol rio flor mar mar mar piedra faro isla uva hoja uva'.split(' ');
type Entry = { c:number; nc:number; next:number; raw:number|null; adjusted:number|null };
type Smoothing = 'pseudocuenta'|'recta';

function frequencies(size:number, alpha:number, smoothing:Smoothing) {
  const prefix=corpus.slice(0,size), occurrences=new Map<string,number>();
  for(const token of prefix) occurrences.set(token,(occurrences.get(token)??0)+1);
  const histogram=new Map<number,number>();
  for(const count of occurrences.values())histogram.set(count,(histogram.get(count)??0)+1);
  const points=[...histogram].filter(([,n])=>n>0).map(([c,n])=>[Math.log(c),Math.log(n)] as const);
  let fit:{intercept:number;slope:number}|null=null;
  if(points.length>=2){
    const meanX=points.reduce((sum,[x])=>sum+x,0)/points.length;
    const meanY=points.reduce((sum,[,y])=>sum+y,0)/points.length;
    const denominator=points.reduce((sum,[x])=>sum+(x-meanX)**2,0);
    if(denominator>0){
      const slope=points.reduce((sum,[x,y])=>sum+(x-meanX)*(y-meanY),0)/denominator;
      fit={slope,intercept:meanY-slope*meanX};
    }
  }
  const fitted=(c:number)=>fit?Math.exp(fit.intercept+fit.slope*Math.log(c)):null;
  const maxCount=Math.max(...occurrences.values());
  const entries:Entry[]=Array.from({length:maxCount+1},(_,i)=>{
    const c=i+1,nc=histogram.get(c)??0,next=histogram.get(c+1)??0;
    const a=fitted(c),b=fitted(c+1);
    const adjusted=smoothing==='recta'?(a!==null&&b!==null?(c+1)*b/a:null):
      (nc+alpha>0?(c+1)*(next+alpha)/(nc+alpha):null);
    return {c,nc,next,raw:nc?(c+1)*next/nc:null,adjusted};
  });
  return {prefix,occurrences,histogram,entries,fit,fitted,singletons:histogram.get(1)??0};
}

export default function GoodTuringFrequencies({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const tr = (es: string, en: string) => locale === 'en' ? en : es;
  const globalsEn: Record<string, string> = {};
  const [size,setSize]=useState(corpus.length),[rawCount,setRawCount]=useState(1),[alpha,setAlpha]=useState(.5);
  const [smoothing,setSmoothing]=useState<Smoothing>('recta');
  const data=useMemo(()=>frequencies(size,alpha,smoothing),[size,alpha,smoothing]);
  const selected=Math.min(rawCount,data.entries.length), entry=data.entries[selected-1];
  const positives=data.entries.flatMap(row=>[row.nc,row.raw,row.adjusted]).filter((value):value is number=>value!==null&&value>0&&Number.isFinite(value));
  if(smoothing==='recta'&&data.fit){for(const row of data.entries){const value=data.fitted(row.c);if(value!==null&&value>0&&Number.isFinite(value))positives.push(value);}}
  const yMin=Math.floor(Math.log10(Math.min(...positives))),yMax=Math.max(yMin+1,Math.ceil(Math.log10(Math.max(...positives))));
  const xPos=(c:number)=>r2(48+280*Math.log(c)/Math.log(data.entries.length));
  const yPos=(value:number)=>r2(145-110*(Math.log10(value)-yMin)/(yMax-yMin));
  const reset=()=>{setSize(corpus.length);setRawCount(1);setAlpha(.5);setSmoothing('recta');};
  return <Widget locale={locale} layout="bottom" ariaLabel={tr("Frecuencias de frecuencias de Good-Turing", "Good-Turing frequencies of frequencies")} onReset={reset}
    hint={tr("Cambia el prefijo y compara el ajuste de la recta con los recuentos crudos y sus huecos.", "Change the prefix and compare the fitted line with raw counts and their gaps.")}
    controls={<>
      <Slider label={tr("Tokens en el prefijo", "Tokens in prefix")} min={5} max={corpus.length} step={1} value={size} onChange={setSize}/>
      <Slider label={tr("Recuento c", "Count c")} min={1} max={data.entries.length} step={1} value={selected} onChange={setRawCount}/>
      <Segmented<Smoothing> label={tr("Suavizado ilustrativo", "Illustrative smoothing")} value={smoothing} onChange={setSmoothing} options={[{value:'recta',label:tr("Recta log-log", "Log-log line")},{value:'pseudocuenta',label:tr("Pseudocuenta", "Pseudocount")}]}/>
      {smoothing==='pseudocuenta'&&<Slider label={tr("Pseudocuenta α", "Pseudocount α")} min={0} max={1} step={.1} value={alpha} onChange={setAlpha} format={value=>num(value,1)}/>}
    </>}
    readouts={<><Readout label={tr("Tipos observados", "Observed types")} value={String(data.occurrences.size)}/><Readout label={tr("Tipos con c apariciones", "Types occurring c times")} value={String(entry.nc)}/><Readout label={tr("c* crudo", "Raw c*")} value={entry.raw===null?tr("Indefinido", "Undefined"):num(entry.raw,3)} emphasis/><Readout label={smoothing==='recta'?tr("c* con recta", "c* with line"):tr("c* con pseudocuenta", "c* with pseudocount")} value={entry.adjusted===null?tr("Indefinido", "Undefined"):num(entry.adjusted,3)}/><Readout label={tr("Masa no vista N₁/N", "Unseen mass N₁/N")} value={num(data.singletons/size,3)}/></>}>
    <p style={{fontSize:'var(--text-sm)',color:'var(--ink-2)'}}>{tr("Secuencia completa de juguete: ", "Complete toy sequence: ")}<q>{corpus.join(' ')}</q>{tr(". Se cuentan solo sus primeros ", ". Only its first ")}{size} {tr(" tokens, no una muestra real de una lengua.", " tokens are counted; this is not a real language sample.")}</p>
    <p style={{fontSize:'var(--text-sm)',color:'var(--ink-2)'}}>{tr("Cada punto de N_c cuenta los tipos que aparecen c veces. El gráfico usa escala logarítmica en ambos ejes; los ceros y valores indefinidos solo aparecen en la tabla. El recuento seleccionado es ", "Each N_c point counts types occurring c times. The chart uses logarithmic scales on both axes; zeroes and undefined values appear only in the table. The selected count is ")}{selected}.</p>
    <svg viewBox="0 0 360 185" role="img" aria-label={(locale === 'en' ? `Logarithmic plot of frequencies and adjusted counts. ${data.entries.map(item=>`c ${item.c}, N ${item.nc}, adjusted c ${item.adjusted===null?'undefined':num(item.adjusted,3)}`).join('; ')}` : `Gráfico logarítmico de frecuencias y recuentos ajustados. ${data.entries.map(item=>`c ${item.c}, N ${item.nc}, c ajustado ${item.adjusted===null?'indefinido':num(item.adjusted,3)}`).join('; ')}`)} style={{display:'block',width:'100%',height:'auto',maxWidth:620}}>
      {[0,.5,1].map(fraction=>{const y=r2(145-110*fraction),value=10**(yMin+fraction*(yMax-yMin));return <g key={fraction}><line x1="48" x2="328" y1={y} y2={y} stroke="var(--line)"/><text x="43" y={r2(y+4)} textAnchor="end" fill="var(--ink-2)" fontSize="12">{num(value,2)}</text></g>})}
      {smoothing==='recta'&&data.fit&&data.entries.slice(1).map((item,i)=>{const previous=data.entries[i],a=data.fitted(previous.c),b=data.fitted(item.c);return a!==null&&b!==null?<line key={item.c} x1={xPos(previous.c)} y1={yPos(a)} x2={xPos(item.c)} y2={yPos(b)} stroke="var(--viz-1)" strokeDasharray="4 3"/>:null;})}
      {data.entries.map(item=><g key={item.c}>
        {item.nc>0&&<circle cx={xPos(item.c)} cy={yPos(item.nc)} r={item.c===selected?5:3.5} fill="var(--viz-1)"/>}
        {item.raw!==null&&item.raw>0&&<circle cx={xPos(item.c)} cy={yPos(item.raw)} r="4" fill="var(--viz-2)"/>}
        {item.adjusted!==null&&item.adjusted>0&&<rect x={r2(xPos(item.c)-3.5)} y={r2(yPos(item.adjusted)-3.5)} width="7" height="7" fill={item.nc?'var(--viz-3)':'var(--surface)'} stroke="var(--viz-3)" strokeWidth="1"/>}
        <text x={xPos(item.c)} y="163" textAnchor="middle" fill="var(--ink-2)" fontSize="12">{item.c}</text>
      </g>)}
      <text x="188" y="180" textAnchor="middle" fill="var(--ink-2)" fontSize="13">{tr("Recuento c, escala logarítmica", "Count c, log scale")}</text>
    </svg>
    <p style={{fontSize:'var(--text-sm)'}}>{tr("Para c = ", "For c = ")}{entry.c}: N_c = {entry.nc}, N_(c+1) = {entry.next}. {entry.raw===null?tr("La fórmula cruda no está definida porque N_c = 0.", "The raw formula is undefined because N_c = 0."):entry.raw===0?tr("La fórmula cruda devuelve cero porque no hay tipos con c+1 apariciones.", "The raw formula returns zero because no types occur c+1 times."):(locale === 'en' ? `The raw formula gives ${num(entry.raw,3)}.` : `La fórmula cruda da ${num(entry.raw,3)}.`)}</p>
    <div style={{overflowX:'auto'}}><table style={{width:'100%',borderCollapse:'collapse',fontSize:'var(--text-sm)',textAlign:'right'}}><thead><tr><th scope="col" style={{textAlign:'left'}}>c</th><th scope="col">N_c</th><th scope="col">N_(c+1)</th><th scope="col">{tr("c* crudo", "Raw c*")}</th><th scope="col">c* {smoothing==='recta'?tr("con recta", "with line"):tr("con α", "with α")}</th></tr></thead><tbody>
      {data.entries.map(item=><tr key={item.c} style={{borderTop:'1px solid var(--line)'}}><th scope="row" style={{textAlign:'left',padding:'5px 0'}}>{item.c}{item.c===selected?tr(" · elegido", " · selected"):''}</th><td>{item.nc}</td><td>{item.next}</td><td>{item.raw===null?tr("Indefinido", "Undefined"):num(item.raw,3)}</td><td>{item.adjusted===null?tr("Indefinido", "Undefined"):`${num(item.adjusted,3)}${item.nc===0?tr(" · sin tipos", " · no types"):''}`}</td></tr>)}
    </tbody></table></div>
    <p style={{fontSize:'var(--text-xs)',color:'var(--ink-2)'}}><span style={{color:'var(--viz-1)'}}>●</span> {tr(" N_c observado y recta ajustada · ", " Observed N_c and fitted line · ")}<span style={{color:'var(--viz-2)'}}>●</span> {tr(" c* crudo · ", " Raw c* · ")}<span style={{color:'var(--viz-3)'}}>■</span> {tr(" c* suavizado con tipos observados · ", " Smoothed c* with observed types · ")}<span style={{color:'var(--viz-3)'}}>□</span> {tr(" valor de la regla sin tipos observados. El punto seleccionado se destaca en N_c cuando existe.", " rule value with no observed types. The selected point is highlighted in N_c when it exists.")}</p>
    <p style={{fontSize:'var(--text-xs)',color:'var(--ink-2)'}}>{tr("Crudo: c* = (c+1)N_(c+1)/N_c, solo definido si N_c > 0. La recta ajusta log N_c frente a log c por mínimos cuadrados sin ponderar, usando solo frecuencias positivas; se necesitan al menos dos recuentos distintos. Después evalúa esa recta en c y c+1. La pseudocuenta usa Ñ_j = N_j + α. Cuando N_c = 0, el valor suavizado lo produce la regla elegida: no hay tipos observados de ese recuento. Según dónde esté el hueco, la recta interpola o extrapola.", "Raw: c* = (c+1)N_(c+1)/N_c, defined only when N_c > 0. The line fits log N_c against log c by unweighted least squares using positive frequencies only; at least two distinct counts are required. It is then evaluated at c and c+1. The pseudocount uses Ñ_j = N_j + α. When N_c = 0, the smoothed value comes from the chosen rule: no types with that count were observed. Depending on the gap’s location, the line interpolates or extrapolates.")}</p>
    <p style={{fontSize:'var(--text-xs)',color:'var(--ink-2)'}}>{tr("Ambas reglas son modelos didácticos, no el procedimiento Simple Good-Turing ni una garantía de mejora. Los recuentos ajustados no son por sí solos una distribución normalizada y pueden superar c; un estimador utilizable necesita definir reserva para tipos no vistos, tratamiento de la cola y normalización. Sin un vocabulario fijado no conocemos N₀ ni cómo repartir N₁/N entre tipos ausentes. Ninguna figura demuestra que el descuento sea constante o que estas cifras se generalicen.", "Both rules are teaching models, not the Simple Good-Turing procedure or a guarantee of improvement. Adjusted counts alone are not a normalized distribution and can exceed c; a usable estimator needs a reserve for unseen types, tail treatment and normalization. Without a fixed vocabulary N₀ is unknown, as is how to distribute N₁/N among absent types. Neither figure demonstrates constant discounting or generalizable numbers.")}</p>
  </Widget>;
}
