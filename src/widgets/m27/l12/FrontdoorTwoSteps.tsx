import { useMemo, useState } from 'react';
import { Legend, Player, Readout, Slider, Widget, num, pct, useStepper } from '@/widgets/kit';

type Inputs={confounding:number;mediator:number;outcomeConfounding:number};
type Result={px:number[];pm:number[];ymx:number[][];inner:number[];observed:number[];frontdoor:number[];truth:number[]};

/** Suma exacta de la distribución discreta y la intervención del SCM. */
export function frontdoorModel({confounding,mediator,outcomeConfounding}:Inputs):Result {
  const pu=[.6,.4], px1u=[.5-confounding/2,.5+confounding/2], pm=[.2,mediator];
  const px=[0,0],joint=Array.from({length:2},()=>Array(2).fill(0));
  const ymx=Array.from({length:2},()=>Array(2).fill(0));
  for(let x=0;x<2;x++) for(let u=0;u<2;u++) {
    const weight=pu[u]*(x?px1u[u]:1-px1u[u]);
    px[x]+=weight;
    for(let m=0;m<2;m++) {
      const pM=m?pm[x]:1-pm[x],pY=.1+.35*m+outcomeConfounding*u;
      joint[m][x]+=weight*pM;
      ymx[m][x]+=weight*pM*pY;
    }
  }
  for(let m=0;m<2;m++) for(let x=0;x<2;x++) ymx[m][x]/=joint[m][x];
  const inner=[0,1].map(m=>ymx[m][0]*px[0]+ymx[m][1]*px[1]);
  const frontdoor=[0,1].map(x=>(1-pm[x])*inner[0]+pm[x]*inner[1]);
  const observed=[0,1].map(x=>(1-pm[x])*ymx[0][x]+pm[x]*ymx[1][x]);
  const truth=[0,1].map(x=>pu.reduce((acc,p,u)=>acc+p*((1-pm[x])*(.1+outcomeConfounding*u)+pm[x]*(.45+outcomeConfounding*u)),0));
  return {px,pm,ymx,inner,observed,frontdoor,truth};
}

function Pair({name,values}:{name:string;values:number[]}) {
  return <div style={{display:'grid',gridTemplateColumns:'minmax(7rem,1fr) minmax(0,3fr)',gap:'.4rem',alignItems:'center',margin:'.5rem 0'}}>
    <span style={{color:'var(--ink)',fontSize:'var(--text-sm)'}}>{name}</span>
    <div style={{display:'grid',gap:'.25rem'}}>{values.map((v,i)=><div key={i} style={{display:'flex',alignItems:'center',gap:'.5rem'}}>
      <div style={{height:'.55rem',flex:'1 1 auto',background:'var(--surface-3)',borderRadius:'.25rem'}}><div style={{width:`${Math.round(v*10000)/100}%`,height:'100%',borderRadius:'.25rem',background:i?'var(--viz-2)':'var(--viz-1)'}} /></div>
      <span style={{fontSize:'.75rem',fontVariantNumeric:'tabular-nums',color:'var(--ink)',minWidth:'3.7rem',textAlign:'right'}}>{pct(v,1)}</span>
    </div>)}</div>
  </div>;
}

/** Identificación frontdoor en un SCM binario sin efecto directo de X en Y. */
export default function FrontdoorTwoSteps() {
  const [confounding,setConfounding]=useState(.6),[mediator,setMediator]=useState(.8),[outcomeConfounding,setOutcomeConfounding]=useState(.4);
  const stepper=useStepper(3,{interval:1500,startAtEnd:true});
  const result=useMemo(()=>frontdoorModel({confounding,mediator,outcomeConfounding}),[confounding,mediator,outcomeConfounding]);
  const stages=['X cambia M','Efecto de M ajustado por X','Encadenar ambos pasos'];
  const paragraph={color:'var(--ink-2)',fontSize:'var(--text-sm)',margin:'.6rem 0'};
  const box=(i:number)=>({border:'1px solid '+(stepper.step===i?'var(--viz-1)':'var(--line)'),borderRadius:'.4rem',padding:'.55rem .7rem',minWidth:0});
  return <Widget layout="bottom" hint="Reproduce los pasos y cambia la fuerza de la confusión o el primer salto."
    onReset={()=>{setConfounding(.6);setMediator(.8);setOutcomeConfounding(.4);stepper.setPlaying(false);stepper.setStep(2);}}
    controls={<>
      <Slider label="Fuerza de U sobre X" min={0} max={.8} step={.05} value={confounding} onChange={setConfounding} />
      <Slider label="P(M=1 | X=1)" min={.25} max={.9} step={.05} value={mediator} onChange={setMediator} />
      <Slider label="Efecto de U sobre Y" min={0} max={.45} step={.05} value={outcomeConfounding} onChange={setOutcomeConfounding} />
    </>}
    readouts={<>
      <Readout label="Diferencia observada" value={num(result.observed[1]-result.observed[0],3)} />
      <Readout label="Frontdoor" value={num(result.frontdoor[1]-result.frontdoor[0],3)} emphasis />
      <Readout label="Intervención real en el modelo" value={num(result.truth[1]-result.truth[0],3)} />
    </>}>
    <p style={paragraph}>El grafo es U→X, U→Y, X→M→Y: U está oculto y no existe una flecha X→Y. Las probabilidades de las dos fórmulas se obtienen sumando exactamente la distribución conjunta, sin muestreo.</p>
    <Player stepper={stepper} label={s=>stages[s]} />
    <div style={{display:'grid',gap:'.5rem',margin:'.7rem 0'}}>
      <div style={box(0)}><strong>Paso 1. X cambia la distribución de M</strong><Pair name="P(M=1|X)" values={result.pm} /><p style={paragraph}>Como no hay confusión entre X y M, esta distribución también es P(M=1|do(X)).</p></div>
      <div style={box(1)}><strong>Paso 2. Ajusta el efecto de M por X</strong><Pair name="P(Y=1|do(M))" values={result.inner} /><p style={paragraph}>Para cada m se calcula Σₓ P(Y=1|M=m,X=x)P(X=x); se pondera por la distribución global de X.</p></div>
      <div style={box(2)}><strong>Paso 3. Encadena los saltos</strong><Pair name="P(Y=1|do(X))" values={result.frontdoor} /><p style={paragraph}>Σₘ P(M=m|X)P(Y=1|do(M=m)). El mismo resultado sale de intervenir directamente en el modelo conocido.</p></div>
    </div>
    <Legend items={[{label:'Valor 0',color:'var(--viz-1)'},{label:'Valor 1',color:'var(--viz-2)'}]} />
    <p style={paragraph}>Modelo explícito: U es Bernoulli con P(U=1)=0,4; P(X=1|U=u)=0,5+c(u−0,5); P(M=1|X=0)=0,2 y P(M=1|X=1) es el segundo control; P(Y=1|M=m,U=u)=0,1+0,35m+gu. Los sorteos exógenos son independientes. c y g son el primer y tercer control; todas las probabilidades necesarias son positivas en los rangos mostrados.</p>
    <p style={paragraph}>Los supuestos son sustantivos: M intercepta todos los caminos dirigidos de X a Y, no hay confusión no bloqueada entre X y M, y X bloquea los caminos traseros entre M y Y. Sin ellos o sin soporte, la fórmula puede fallar aunque las cuentas se ejecuten. La coincidencia aquí es consecuencia del SCM, no una prueba de que se cumpla en datos reales.</p>
  </Widget>;
}
