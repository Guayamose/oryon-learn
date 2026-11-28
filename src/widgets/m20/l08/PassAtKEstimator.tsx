import type { Locale } from '@/lib/i18n';
import { english } from './translations';
import {useState} from 'react';
import {Slider, Widget, num} from '@/widgets/kit';

export function estimates(n:number,k:number,p:number){
 if(!Number.isInteger(n)||!Number.isInteger(k)||k<1||k>n||p<0||p>1)throw Error('Parámetros inválidos');
 let total=0,meanU=0,meanB=0,squareU=0,squareB=0,choose=1;
 for(let c=0;c<=n;c++){
  if(c>0)choose*= (n-c+1)/c;
  const probability=p===0?(c===0?1:0):p===1?(c===n?1:0):choose*p**c*(1-p)**(n-c);
  let failure=1;for(let i=0;i<k;i++)failure*=Math.max(0,n-c-i)/(n-i);
  const u=1-failure,b=1-(1-c/n)**k;
  total+=probability;meanU+=probability*u;meanB+=probability*b;squareU+=probability*u*u;squareB+=probability*b*b;
 }
 meanU/=total;meanB/=total;squareU/=total;squareB/=total;
 return {truth:1-(1-p)**k,meanU,meanB,varU:Math.max(0,squareU-meanU**2),varB:Math.max(0,squareB-meanB**2)};
}
export default function PassAtKEstimator({ locale = 'es' }: { locale?: Locale } = {}){
const en = locale === 'en'; const tr = (text: string) => en ? (english[text] ?? text) : text;

 const [n,setN]=useState(20),[k,setK]=useState(5),[percent,setPercent]=useState(15),p=percent/100,x=estimates(n,k,p),reset=()=>{setN(20);setK(5);setPercent(15);};
 const bars=[{label:tr("Valor verdadero"),value:x.truth,color:'var(--viz-1)'},{label:tr("Media del estimador sin sesgo"),value:x.meanU,color:'var(--viz-2)'},{label:tr("Media del estimador ingenuo"),value:x.meanB,color:'var(--viz-3)'}];
 return <Widget locale={locale} layout="bottom" hint={tr("Cambia n, k y la probabilidad de acierto de un problema y compara los dos estimadores.")} onReset={reset} controls={<>
  <Slider label={tr("Muestras por problema n")} value={n} min={5} max={100} step={1} onChange={x=>{setN(x);setK(Math.min(k,x));}} format={x=>String(x)}/>
  <Slider label={tr("Intentos evaluados k")} value={k} min={1} max={n} step={1} onChange={setK} format={x=>String(x)}/>
  <Slider label={tr("Acierto real por muestra")} value={percent} min={0} max={100} step={1} onChange={setPercent} format={x=>`${x} %`}/>
 </>} readouts={<><div><span>{""}{tr("pass@k real")}{""}</span><br/><strong>{num(x.truth,4)}</strong></div><div><span>{""}{tr("Sesgo sin sesgo")}{""}</span><br/><strong>{num(x.meanU-x.truth,6)}</strong></div><div><span>{""}{tr("Sesgo ingenuo")}{""}</span><br/><strong>{num(x.meanB-x.truth,6)}</strong></div></>}>
  <p style={{fontSize:'var(--text-sm)',color:'var(--ink-2)'}}>{""}{tr("En un problema con probabilidad p por muestra, n intentos independientes producen c aciertos con distribución binomial. Las barras son esperanzas exactas sobre todos los posibles valores de c, no resultados de una ejecución de código generado.")}{""}</p>
  <div style={{display:'grid',gap:'.6rem'}}>{bars.map(b=><div key={b.label}><div style={{display:'flex',justifyContent:'space-between',gap:'.4rem',flexWrap:'wrap'}}><strong>{b.label}</strong><span>{num(b.value,4)}</span></div><div style={{height:'.8rem',borderRadius:'.3rem',background:'var(--surface-2)',border:'1px solid var(--line)'}}><div style={{height:'100%',width:`${100*b.value}%`,background:b.color,borderRadius:'.2rem'}}/></div></div>)}</div>
  <p style={{fontSize:'var(--text-sm)',color:'var(--ink-2)'}}>{""}{tr("Varianza entre conjuntos de n muestras: sin sesgo")}{" "}<strong>{num(x.varU,6)}</strong>{""}{tr("; ingenuo")}{" "}<strong>{num(x.varB,6)}</strong>{""}{tr(". Una menor varianza no elimina el sesgo. En k=1 ambos coinciden; en p=0 o 1 la varianza es cero.")}{""}</p>
  <p style={{fontSize:'var(--text-xs)',color:'var(--ink-2)'}}>{""}{tr("El valor buscado es 1−(1−p)ᵏ. El estimador de")}{" "}<a href="https://arxiv.org/html/2107.03374">HumanEval</a> {" "}{tr("es 1−C(n−c,k)/C(n,k), con cociente cero si n−c<k. El ingenuo sustituye p por c/n en 1−(1−p)ᵏ. Se promedian resultados por problema; p puede variar entre problemas. La interpretación insesgada requiere muestras independientes de la misma distribución para cada problema y k≤n.")}{""}</p>
 </Widget>;
}
