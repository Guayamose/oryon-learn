import type { Locale } from '@/lib/i18n';
import { useMemo, useState } from 'react';
import { Legend, Readout, Segmented, Slider, Widget, num, r2, useWidth } from '@/widgets/kit';
import { normalizedUtility, utilityLottery, type UtilityFamily } from './UtilityModel';

export default function UtilityLottery({ locale = 'es' }: { locale?: Locale }) {
  const en = locale === 'en';
  const [family,setFamily]=useState<UtilityFamily>('cara'),[low,setLow]=useState(60),[high,setHigh]=useState(140),[absolute,setAbsolute]=useState(.01),[gamma,setGamma]=useState(2);
  const [ref,width]=useWidth<HTMLDivElement>(640,260),parameter=family==='cara'?absolute:gamma;
  const result=useMemo(()=>utilityLottery(low,high,family,parameter),[low,high,family,parameter]);
  const margin=Math.max(5,(high-low)*.12,result.mean*.08),xmin=Math.max(low*.5,low-margin),xmax=high+margin;
  const points=Array.from({length:101},(_,i)=>{const x=xmin+(xmax-xmin)*i/100;return {x,y:normalizedUtility(x,result.mean,family,parameter)};});
  const uLow=normalizedUtility(low,result.mean,family,parameter),uHigh=normalizedUtility(high,result.mean,family,parameter),uExpected=(uLow+uHigh)/2;
  const all=points.map(p=>p.y),lo=Math.min(...all,uExpected,0),hi=Math.max(...all,uExpected,0),pad=Math.max(1e-6,(hi-lo)*.08),ymin=lo-pad,ymax=hi+pad;
  const left=52,right=width-18,top=14,bottom=216;
  const sx=(v:number)=>left+(v-xmin)/(xmax-xmin)*(right-left),sy=(v:number)=>bottom-(v-ymin)/(ymax-ymin)*(bottom-top);
  const curve=points.map(p=>`${r2(sx(p.x))},${r2(sy(p.y))}`).join(' ');
  const paragraph={color:'var(--ink-2)',fontSize:'var(--text-sm)',lineHeight:1.5,margin:'.6rem 0'};
  const reset=()=>{setFamily('cara');setLow(60);setHigh(140);setAbsolute(.01);setGamma(2);};
  return <Widget locale={locale} layout="bottom" onReset={reset} hint={en ? "Adjust both prizes and the curvature, then compare the exact risk premium with Pratt’s approximation." : "Ajusta ambos premios y la curvatura; compara la prima exacta con Pratt."}
    controls={<><Segmented label={en ? "Utility family" : "Familia de utilidad"} value={family} onChange={setFamily} options={[{value:'cara' as const,label:'CARA'},{value:'crra' as const,label:'CRRA'}]}/><Slider label={en ? "Lower prize" : "Premio bajo"} min={10} max={200} step={5} value={low} onChange={v=>{setLow(v);if(v>high)setHigh(v);}}/><Slider label={en ? "Higher prize" : "Premio alto"} min={10} max={200} step={5} value={high} onChange={v=>{setHigh(v);if(v<low)setLow(v);}}/>{family==='cara'?<Slider label={en ? "Absolute risk aversion α" : "Aversión absoluta α"} min={0} max={.1} step={.005} value={absolute} format={v=>num(v,3)} onChange={setAbsolute}/>:<Slider label={en ? "Relative risk aversion γ" : "Aversión relativa γ"} min={0} max={6} step={.25} value={gamma} format={v=>num(v,2)} onChange={setGamma}/>}</>}
    readouts={<><Readout label="E[W]" value={num(result.mean,2)}/><Readout label={en ? "Certainty equivalent" : "Equivalente cierto"} value={num(result.certainty,2)} emphasis/><Readout label={en ? "Exact risk premium" : "Prima exacta"} value={num(result.premium,2)}/><Readout label={en ? "Pratt approximation" : "Aproximación de Pratt"} value={num(result.pratt,2)}/><Readout label="A(E[W])" value={num(result.absolute,4)}/><Readout label="R(E[W])" value={num(result.relative,3)}/><Readout label="Var(W)" value={num(result.variance,2)}/></>}>
    <p style={paragraph}>{en ? <>The lottery pays {num(low,0)} or {num(high,0)}, each with probability ½. The chord joins their utilities and its midpoint gives expected utility. The certainty equivalent is the guaranteed wealth with the same utility.</> : <>La lotería entrega {num(low,0)} o {num(high,0)} con probabilidad ½ cada uno. La cuerda une sus utilidades: su punto medio es la utilidad esperada. El equivalente cierto es la riqueza segura con esa misma utilidad.</>}</p>
    <div ref={ref} style={{width:'100%',minWidth:0}}><svg width="100%" height="252" viewBox={`0 0 ${width} 252`} role="img" aria-label={(en ? `Utility curve, certainty equivalent ${num(result.certainty,2)}, and expected wealth ${num(result.mean,2)}` : `Curva de utilidad, equivalente cierto ${num(result.certainty,2)} y riqueza esperada ${num(result.mean,2)}`)}>
      <line x1={left} x2={right} y1={bottom} y2={bottom} stroke="var(--ink-2)"/><line x1={left} x2={left} y1={top} y2={bottom} stroke="var(--ink-2)"/>
      <polyline points={curve} fill="none" stroke="var(--viz-1)" strokeWidth="2.4"/>
      <line x1={r2(sx(low))} y1={r2(sy(uLow))} x2={r2(sx(high))} y2={r2(sy(uHigh))} stroke="var(--viz-2)" strokeWidth="2.4"/>
      <line x1={r2(sx(result.certainty))} x2={r2(sx(result.certainty))} y1={r2(sy(uExpected))} y2={bottom} stroke="var(--viz-3)" strokeWidth="1.5" strokeDasharray="4 3"/>
      <line x1={r2(sx(result.certainty))} x2={r2(sx(result.mean))} y1={r2(sy(uExpected))} y2={r2(sy(uExpected))} stroke="var(--viz-3)" strokeWidth="1.5" strokeDasharray="4 3"/>
      <circle cx={r2(sx(low))} cy={r2(sy(uLow))} r="3" fill="var(--viz-2)"/><circle cx={r2(sx(high))} cy={r2(sy(uHigh))} r="3" fill="var(--viz-2)"/>
      <circle cx={r2(sx(result.certainty))} cy={r2(sy(uExpected))} r="4.5" fill="var(--viz-3)" stroke="var(--surface)" strokeWidth="1.5"/>
      <circle cx={r2(sx(result.mean))} cy={r2(sy(uExpected))} r="3.5" fill="var(--viz-2)"/>
      <text x={left} y="231" textAnchor="start" fill="var(--ink-2)" fontSize="10">{num(xmin,0)}</text><text x={right} y="231" textAnchor="end" fill="var(--ink-2)" fontSize="10">{num(xmax,0)}</text><text x={(left+right)/2} y="249" textAnchor="middle" fill="var(--ink-2)" fontSize="11">{en ? "Final wealth W" : "Riqueza final W"}</text>
      <text x="12" y="115" transform="rotate(-90 12 115)" textAnchor="middle" fill="var(--ink-2)" fontSize="10">{en ? "Rescaled utility" : "Utilidad reescalada"}</text>
    </svg></div>
    <Legend items={[{label:(en ? "Utility" : "Utilidad"),color:'var(--viz-1)'},{label:(en ? "Lottery chord" : "Cuerda de la lotería"),color:'var(--viz-2)'},{label:(en ? "Certainty equivalent" : "Equivalente cierto"),color:'var(--viz-3)',kind:'dot'}]}/>
    <p style={paragraph}>{en ? "The exact risk premium is E[W]−CE. Pratt’s local approximation is A(E[W])·Var(W)/2, where A(w)=−U″(w)/U′(w). It comes from a small-risk expansion and can differ substantially from the exact premium when the prizes are far apart." : "La prima exacta es E[W]−EC. La aproximación local de Pratt es A(E[W])·Var(W)/2, donde A(w)=−U″(w)/U′(w). Se basa en una expansión para riesgos pequeños y puede alejarse de la prima exacta si los premios están muy separados."}</p>
    <p style={paragraph}>{family==='cara'?(en ? "For CARA, U(w)=(1−exp(−αw))/α when α>0 and U(w)=w when α=0. Absolute risk aversion stays constant at A(w)=α." : "En CARA, U(w)=(1−exp(−αw))/α si α>0 y U(w)=w si α=0. Como A(w)=α, la aversión absoluta no cambia con la riqueza."):(en ? "For CRRA, U(w)=(w¹⁻ᵞ−1)/(1−γ) when γ≠1 and U(w)=log(w) when γ=1. Relative risk aversion is γ and absolute risk aversion is γ/w. Both prizes stay positive." : "En CRRA, U(w)=(w¹⁻ᵞ−1)/(1−γ) si γ≠1 y U(w)=log(w) si γ=1. La aversión relativa es γ y la absoluta es γ/w; todos los premios permanecen positivos.")}{en ? " The plot uses a positive affine transformation of U centered at E[W], which preserves the certainty equivalent." : " La curva dibuja una transformación afín creciente de U, con origen en E[W], que conserva el equivalente cierto."}</p>
    <p style={paragraph}>{en ? "The risk premium is zero for equal prizes or linear utility. Risk aversion expresses preferences in the model. See " : "Si los premios se igualan, la prima es cero; también lo es con utilidad lineal. La aversión al riesgo expresa preferencias del modelo, no predice por sí sola rendimientos futuros. Véase "}<a href="https://doi.org/10.2307/1913738" target="_blank" rel="noreferrer">Pratt (1964)</a>.</p>
  </Widget>;
}
