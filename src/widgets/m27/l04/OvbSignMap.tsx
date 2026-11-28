import { useState } from 'react';
import { Legend, Readout, Slider, Widget, num, r2, useWidth } from '@/widgets/kit';

const BETA=0.7;
const RHO_MAX=.95;
const GAMMA_MAX=2;
const GRID=24;

/** Modelo poblacional: X y W tienen varianza 1 y correlación ρ; Y=βX+γW+ε. */
export default function OvbSignMap({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const english = locale === 'en';
  const [rho,setRho]=useState(-.6);
  const [gamma,setGamma]=useState(1);
  const [ref,width]=useWidth<HTMLDivElement>(640,260);
  const bias=rho*gamma, short=BETA+bias;
  const height=280,left=48,right=width-18,top=16,bottom=height-40;
  const sx=(r:number)=>left+(r+RHO_MAX)/(2*RHO_MAX)*(right-left);
  const sy=(g:number)=>bottom-(g+GAMMA_MAX)/(2*GAMMA_MAX)*(bottom-top);
  const cells=[];
  for(let row=0;row<GRID;row++) for(let col=0;col<GRID;col++) {
    const r=-RHO_MAX+(col+.5)*2*RHO_MAX/GRID;
    const g=GAMMA_MAX-(row+.5)*2*GAMMA_MAX/GRID;
    const v=r*g;
    cells.push(<rect key={`${row}-${col}`} x={r2(left+col*(right-left)/GRID)} y={r2(top+row*(bottom-top)/GRID)}
      width={r2((right-left)/GRID+.1)} height={r2((bottom-top)/GRID+.1)}
      fill={v>=0?'var(--viz-1)':'var(--viz-2)'} opacity={r2(.08+.75*Math.abs(v)/(RHO_MAX*GAMMA_MAX))} />);
  }
  const trend=english ? (Math.abs(short)<1e-10?'The short-regression slope is zero: it is on the boundary.':short<0?'The short-regression slope turns negative.':'The short-regression slope remains positive.') : Math.abs(short)<1e-10?'La pendiente corta es cero: está en la frontera.':short<0?'La pendiente corta cambia al signo negativo.':'La pendiente corta sigue siendo positiva.';
  const lineWidth=right-left, lineX=(v:number)=>left+(v+1.3)/4.1*lineWidth;
  return <Widget layout="bottom" hint={english ? "Find a correlation and omitted effect that make the short-regression slope negative even though β is positive." : "Busca una correlación y un efecto omitido que hagan negativa la pendiente corta aunque β sea positiva."}
    onReset={()=>{setRho(-.6);setGamma(1);}}
    controls={<>
      <Slider label={english ? "Correlation between X and W: ρ" : "Correlación entre X y W: ρ"} value={rho} min={-.95} max={.95} step={.05} onChange={setRho} />
      <Slider label={english ? "Omitted effect: γ" : "Efecto omitido: γ"} value={gamma} min={-2} max={2} step={.1} onChange={setGamma} />
    </>}
    readouts={<>
      <Readout label={english ? "Structural effect β" : "Efecto estructural β"} value={num(BETA,2)} />
      <Readout label={english ? "Bias γρ" : "Sesgo γρ"} value={num(bias,3)} />
      <Readout label={english ? "Short-regression slope β+γρ" : "Pendiente corta β+γρ"} value={num(short,3)} emphasis />
    </>}>
    <p style={{color:'var(--ink-2)',fontSize:'var(--text-sm)'}}>{english ? "Population model: X and W have zero mean, unit variance and correlation ρ; Y=0.7X+γW+ε, with independent centered ε. Omitting W makes the coefficient of X equal 0.7+γρ. Change both parameters to find a negative slope." : <> Modelo de población: X y W tienen media cero, varianza uno y correlación ρ; Y=0,7X+γW+ε, con ε independiente y centrado. Al omitir W, el coeficiente de X pasa a ser 0,7+γρ. Cambia ambos parámetros y busca que la pendiente aparezca negativa.</>}</p>
    <Legend items={[{label:english ? 'Positive bias' : 'Sesgo positivo',color:'var(--viz-1)',kind:'dot'},{label:english ? 'Negative bias' : 'Sesgo negativo',color:'var(--viz-2)',kind:'dot'}]} />
    <div ref={ref} style={{width:'100%',minWidth:0}}>
      <svg width="100%" height={height} viewBox={`0 0 ${width} ${height}`} role="img" aria-label={english ? "Bias map: correlation horizontal and omitted effect vertical" : "Mapa del sesgo: correlación horizontal y efecto omitido vertical"}>
        {cells}
        <line x1={r2(sx(0))} y1={top} x2={r2(sx(0))} y2={bottom} stroke="var(--ink-2)" strokeWidth="1" />
        <line x1={left} y1={r2(sy(0))} x2={right} y2={r2(sy(0))} stroke="var(--ink-2)" strokeWidth="1" />
        <circle cx={r2(sx(rho))} cy={r2(sy(gamma))} r="6" fill="var(--surface)" stroke="var(--ink)" strokeWidth="2" />
        {[-.95,0,.95].map(v=><text key={v} x={r2(sx(v))} y={bottom+16} textAnchor="middle" fontSize="10" fill="var(--ink-2)">{num(v,2)}</text>)}
        {[-2,0,2].map(v=><text key={v} x={left-7} y={r2(sy(v)+3)} textAnchor="end" fontSize="10" fill="var(--ink-2)">{v}</text>)}
        <text x={r2((left+right)/2)} y={height-2} textAnchor="middle" fontSize="11" fill="var(--ink-2)">{english ? 'Correlation ρ' : 'Correlación ρ'}</text>
        <text transform={`translate(12 ${r2((top+bottom)/2)}) rotate(-90)`} textAnchor="middle" fontSize="11" fill="var(--ink-2)">{english ? 'Effect γ' : 'Efecto γ'}</text>
      </svg>
      <svg width="100%" height="72" viewBox={`0 0 ${width} 72`} role="img" aria-label={english ? "Comparison of short-regression slope and structural effect" : "Comparación de la pendiente corta con el efecto estructural"}>
        <line x1={left} x2={right} y1="31" y2="31" stroke="var(--line)" strokeWidth="2" />
        <line x1={r2(lineX(0))} x2={r2(lineX(0))} y1="19" y2="43" stroke="var(--ink-2)" />
        <line x1={r2(lineX(BETA))} x2={r2(lineX(BETA))} y1="19" y2="43" stroke="var(--viz-1)" strokeWidth="3" />
        <circle cx={r2(lineX(short))} cy="31" r="5" fill="var(--viz-2)" />
        <text x={r2(lineX(0))} y="58" textAnchor="middle" fontSize="10" fill="var(--ink-2)">0</text>
      </svg>
    </div>
    <Legend items={[{label:english ? 'Structural effect β' : 'Efecto estructural β',color:'var(--viz-1)',kind:'line'},{label:english ? 'Short-regression slope' : 'Pendiente corta',color:'var(--viz-2)',kind:'dot'}]} />
    <p style={{color:'var(--ink)',fontSize:'var(--text-sm)'}}>{trend} {english ? 'A negative slope requires γρ<−0.7; negative correlation alone is not enough.' : 'Para que sea negativa se necesita γρ<−0,7; una correlación negativa por sí sola no basta.'}</p>
    <p style={{color:'var(--ink-2)',fontSize:'var(--text-sm)'}}>{english ? "Color shows γρ: greater intensity means greater magnitude. On either axis bias is zero. The identity uses Var(X)=Var(W)=1; with other scales it becomes γCov(X,W)/Var(X). Causal interpretation comes from assumptions of the structural equation, not regression alone." : <> El color muestra γρ: más intensidad significa mayor magnitud. En cualquiera de los ejes el sesgo es cero. La identidad usa Var(X)=Var(W)=1; con otras escalas aparece γCov(X,W)/Var(X). La interpretación causal procede de las hipótesis de la ecuación estructural, no de la regresión por sí sola.</>}</p>
  </Widget>;
}
