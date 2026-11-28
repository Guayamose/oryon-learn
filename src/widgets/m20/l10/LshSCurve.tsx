import type { Locale } from '@/lib/i18n';
import { english } from './translations';
import {useState} from 'react';
import {Slider, Widget, num, pct, useNarrow} from '@/widgets/kit';

const options=[1,2,3,4,5,6,8,10,12,15,20,24,30,40,60,120];
const candidate=(s:number,b:number,r:number)=>s<=0?0:s>=1?1:-Math.expm1(b*Math.log1p(-Math.pow(s,r)));
// Simpson sobre una distribución uniforme declarada; no son datos empíricos.
const integral=(f:(x:number)=>number,a:number,b:number)=>{
 const n=800,h=(b-a)/n;let sum=f(a)+f(b);
 for(let i=1;i<n;i++)sum+=(i%2?4:2)*f(a+i*h);
 return sum*h/3;
};
// Redondear solo coordenadas evita diferencias SVG entre motores de JS.
const x=(v:number)=>Number((60+490*v).toFixed(3)),y=(v:number)=>Number((260-220*v).toFixed(3));
export default function LshSCurve({ locale = 'es' }: { locale?: Locale } = {}){
const en = locale === 'en'; const tr = (text: string) => en ? (english[text] ?? text) : text;

 const [index,setIndex]=useState(10),[threshold,setThreshold]=useState(.7),narrow=useNarrow();
 const bands=options[index],rows=120/bands;
 const fp=integral(s=>candidate(s,bands,rows),0,threshold),fn=integral(s=>1-candidate(s,bands,rows),threshold,1);
 const approx=Math.pow(1/bands,1/rows),median=Math.pow(-Math.expm1(Math.log(.5)/bands),1/rows);
 const points=Array.from({length:201},(_,i)=>i/200),path=points.map(s=>`${x(s)},${y(candidate(s,bands,rows))}`).join(' ');
 const samples=Array.from({length:101},(_,i)=>threshold*i/100),falsePositive=`${x(0)},${y(0)} `+samples.map(s=>`${x(s)},${y(candidate(s,bands,rows))}`).join(' ')+` ${x(threshold)},${y(0)}`;
 const above=Array.from({length:101},(_,i)=>threshold+(1-threshold)*i/100),falseNegative=`${x(threshold)},${y(1)} `+above.map(s=>`${x(s)},${y(candidate(s,bands,rows))}`).join(' ')+` ${x(1)},${y(1)}`;
 return <Widget locale={locale} layout="bottom" hint={tr("Cambia la forma de las bandas y el umbral de referencia; compara ambos tipos de error bajo la distribución declarada.")} onReset={()=>{setIndex(10);setThreshold(.7)}} controls={<>
  <Slider label={tr("Bandas y filas, 120 hashes")} value={index} min={0} max={options.length-1} step={1} onChange={setIndex} format={()=>`${bands}${en ? " bands × " : " bandas × "}${rows}${en ? " rows" : " filas"}`}/>
  <Slider label={tr("Umbral de Jaccard")} value={threshold} min={.1} max={.9} step={.05} onChange={setThreshold} format={v=>num(v,2)}/>
 </>} readouts={<><div><span>{""}{tr("Probabilidad en J = 0,5")}{""}</span><br/><strong>{pct(candidate(.5,bands,rows),1)}</strong></div><div><span>{""}{tr("Probabilidad en J = 0,8")}{""}</span><br/><strong>{pct(candidate(.8,bands,rows),1)}</strong></div><div><span>{""}{tr("Falsos positivos, condicional")}{""}</span><br/><strong>{pct(fp/threshold,1)}</strong></div><div><span>{""}{tr("Falsos negativos, condicional")}{""}</span><br/><strong>{pct(fn/(1-threshold),1)}</strong></div></>}>
  <p style={{fontSize:'var(--text-sm)',color:'var(--ink-2)'}}>{""}{tr("Cada firma contiene 120 filas, repartidas en bandas completas. Un par es candidato si coincide en todas las filas de al menos una banda. La curva teórica supone filas MinHash independientes sin colisiones adicionales de hash.")}{""}</p>
  <svg viewBox="0 0 580 305" role="img" aria-label={`${en ? "Candidate probability with " : "Probabilidad de candidatura con "}${bands}${en ? " bands of " : " bandas de "}${rows}${en ? " rows and threshold " : " filas y umbral "}${num(threshold,2)}`} style={{display:'block',width:'100%',height:'auto'}}>
   {[0,.25,.5,.75,1].map(v=><g key={v}><line x1="60" x2="550" y1={y(v)} y2={y(v)} stroke="var(--line)"/><text x="52" y={y(v)+4} textAnchor="end" fill="var(--ink-2)" fontSize={narrow?16:12}>{num(v,2)}</text><text x={x(v)} y="280" textAnchor="middle" fill="var(--ink-2)" fontSize={narrow?16:12}>{num(v,2)}</text></g>)}
   <polygon points={falsePositive} fill="var(--viz-1)" opacity=".18"/><polygon points={falseNegative} fill="var(--viz-2)" opacity=".22"/>
   <line x1={x(threshold)} x2={x(threshold)} y1="40" y2="260" stroke="var(--ink-2)" strokeDasharray="5 4"/>
   <polyline points={path} fill="none" stroke="var(--viz-1)" strokeWidth="3"/>
   <text x="305" y="302" textAnchor="middle" fill="var(--ink-2)" fontSize={narrow?16:12}>{""}{tr("Similitud Jaccard")}{""}</text>
  </svg>
  <p style={{fontSize:'var(--text-sm)',color:'var(--ink-2)'}}><span style={{color:'var(--viz-1)'}}>■</span> {" "}{tr("Área bajo la curva antes del umbral: candidatos con J menor.")}{" "}<span style={{color:'var(--viz-2)'}}>■</span> {" "}{tr("Área sobre la curva después del umbral: pares similares que no llegan a ser candidatos. La línea vertical es el umbral de referencia, no una frontera perfecta de LSH.")}{""}</p>
  <p style={{fontSize:'var(--text-xs)',color:'var(--ink-2)'}}>{""}{tr("Para cuantificar áreas suponemos explícitamente J uniforme en [0,1]. Falsos positivos y negativos condicionales dividen sus áreas entre la masa de cada clase,")}{" "}{num(threshold,2)} {" "}{tr("y")}{" "}{num(1-threshold,2)}{""}{tr("; como fracciones de todos los pares son")}{" "}{pct(fp,1)} {" "}{tr("y")}{" "}{pct(fn,1)}{""}{tr(". Las integrales se calculan numéricamente con Simpson. Esta distribución es ilustrativa y puede diferir mucho de la de un corpus real.")}{""}</p>
  <p style={{fontSize:'var(--text-xs)',color:'var(--ink-2)'}}>{""}{tr("La aproximación habitual (1/b)^(1/r) es")}{" "}{num(approx,3)}{""}{tr("; el punto exacto de probabilidad 50 % es")}{" "}{num(median,3)}{""}{tr(". No son en general el mismo punto. Modelo:")}{" "}<a href="http://www.mmds.org/">{""}{tr("Mining of Massive Datasets, capítulo 3")}{""}</a>.</p>
 </Widget>;
}
