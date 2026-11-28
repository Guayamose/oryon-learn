import {useEffect,useMemo,useState} from 'react';
import {Slider,Widget,num,pct,useNarrow} from '@/widgets/kit';

type Branch={mass:number;posterior:number|null;decision:string};
type Result={evsi:number;evpi:number;baseLoss:number;testLoss:number;positive:Branch;negative:Branch};

// Pérdida 100 si ocurre el daño sin parche; el parche perfecto cuesta 30.
export function informationValue(p:number,sensitivity:number,specificity:number):Result{
 if(![p,sensitivity,specificity].every(x=>Number.isFinite(x)&&x>=0&&x<=1))throw new Error('Probabilidad fuera de [0,1]');
 const loss=100,cost=30,positiveH=p*sensitivity,positiveSafe=(1-p)*(1-specificity);
 const negativeH=p*(1-sensitivity),negativeSafe=(1-p)*specificity;
 const branch=(harm:number,safe:number):Branch=>{
  const mass=harm+safe;return {mass,posterior:mass?harm/mass:null,
   decision:mass===0?'Señal imposible':cost*mass<loss*harm?'Parchear':'No parchear'};
 };
 const positive=branch(positiveH,positiveSafe),negative=branch(negativeH,negativeSafe);
 const baseLoss=Math.min(cost,p*loss);
 const testLoss=Math.min(cost*positive.mass,loss*positiveH)+Math.min(cost*negative.mass,loss*negativeH);
 return {evsi:Math.max(0,baseLoss-testLoss),evpi:Math.max(0,baseLoss-p*Math.min(cost,loss)),baseLoss,testLoss,positive,negative};
}

function Ready({locale}:{locale:'es'|'en'}){
 const en=locale==='en';
 const decisionText=(v:string)=>en ? ({'Señal imposible':'Impossible signal','Parchear':'Patch','No parchear':'Do not patch'} as Record<string,string>)[v] ?? v : v;
 const [prior,setPrior]=useState(.4),[sensitivity,setSensitivity]=useState(.8),[specificity,setSpecificity]=useState(.9),[testCost,setTestCost]=useState(4);
 const narrow=useNarrow();const current=informationValue(prior,sensitivity,specificity);
 const samples=useMemo(()=>Array.from({length:101},(_,i)=>({p:i/100,...informationValue(i/100,sensitivity,specificity)})),[sensitivity,specificity]);
 const maxY=Math.max(1,...samples.flatMap(s=>[s.evsi,s.evpi]));const peak=samples.reduce((a,b)=>b.evsi>a.evsi?b:a);
 const x=(v:number)=>58+465*v,y=(v:number)=>232-185*v/maxY;
 const reset=()=>{setPrior(.4);setSensitivity(.8);setSpecificity(.9);setTestCost(4)};
 return <Widget layout="bottom" hint={en ? "Change the prior and test quality; compare its value with its cost." : "Cambia el prior y la calidad del test; compara su valor con el precio."} onReset={reset} controls={<>
  <Slider label={en ? "Prior probability of damage" : "Probabilidad previa de daño"} min={0} max={1} step={.01} value={prior} onChange={setPrior} format={v=>pct(v,0)}/>
  <Slider label={en ? "Sensitivity" : "Sensibilidad"} min={0} max={1} step={.01} value={sensitivity} onChange={setSensitivity} format={v=>pct(v,0)}/>
  <Slider label={en ? "Specificity" : "Especificidad"} min={0} max={1} step={.01} value={specificity} onChange={setSpecificity} format={v=>pct(v,0)}/>
  <Slider label={en ? "Test cost" : "Coste del test"} min={0} max={25} step={1} value={testCost} onChange={setTestCost} format={v=>num(v,0)}/>
 </>} readouts={<><div>{en ? "Gross EVSI" : "EVSI bruto"}<br/><strong>{num(current.evsi,2)}</strong></div><div>EVPI<br/><strong>{num(current.evpi,2)}</strong></div><div>{en ? "Test minus cost" : "Test menos coste"}<br/><strong>{num(current.evsi-testCost,2)}</strong></div><div>{en ? "Initial decision" : "Decisión inicial"}<br/><strong>{Math.abs(current.evsi-testCost)<1e-10?(en?'Indifferent':'Indiferente'):current.evsi>testCost?(en?'Run test':'Hacer el test'):(en?'Do not test':'No hacer el test')}</strong></div></>}>
  <svg viewBox="0 0 555 275" role="img" aria-label={en ? "Value of perfect and test information versus prior probability" : "Valor de información perfecta y del test frente a la probabilidad previa"} style={{display:'block',width:'100%',height:'auto'}}>
   {[0,.5,1].map(t=><g key={t}><line x1="58" x2="523" y1={y(t*maxY)} y2={y(t*maxY)} stroke="var(--line)"/><text x="50" y={y(t*maxY)+4} textAnchor="end" fill="var(--ink-2)" fontSize={narrow?16:12}>{num(t*maxY,1)}</text></g>)}
   <polyline points={samples.map(s=>`${x(s.p)},${y(s.evpi)}`).join(' ')} fill="none" stroke="var(--viz-2)" strokeWidth="3" strokeDasharray="7 4"/>
   <polyline points={samples.map(s=>`${x(s.p)},${y(s.evsi)}`).join(' ')} fill="none" stroke="var(--viz-1)" strokeWidth="3"/>
   <line x1={x(prior)} x2={x(prior)} y1="47" y2="232" stroke="var(--ink-2)" strokeDasharray="3 4"/><circle cx={x(prior)} cy={y(current.evsi)} r="5" fill="var(--viz-1)"/>
   <text x="58" y="254" fill="var(--ink-2)" fontSize={narrow?16:12}>0 %</text><text x="523" y="254" textAnchor="end" fill="var(--ink-2)" fontSize={narrow?16:12}>100 %</text><text x="290" y="273" textAnchor="middle" fill="var(--ink-2)" fontSize={narrow?16:12}>{en ? 'Prior probability of damage' : 'Probabilidad previa de daño'}</text>
  </svg>
  <p style={{fontSize:'var(--text-sm)',color:'var(--ink-2)'}}>{en ? `Solid: test EVSI. Dashed: EVPI. On the grid of 101 priors, the greatest displayed EVSI is ${num(peak.evsi,2)} at ${pct(peak.p,0)}; this is a discrete search.` : <>Línea continua: EVSI del test. Línea discontinua: EVPI. En la malla de 101 priores, el mayor EVSI mostrado es {num(peak.evsi,2)} en {pct(peak.p,0)}; esta búsqueda es discreta.</>}</p>
  <p style={{fontSize:'var(--text-sm)',color:'var(--ink-2)'}}>{en ? `If the test is positive: ${decisionText(current.positive.decision).toLowerCase()}${current.positive.posterior===null?'':`, posterior probability ${pct(current.positive.posterior,0)}`}. If negative: ${decisionText(current.negative.decision).toLowerCase()}${current.negative.posterior===null?'':`, posterior probability ${pct(current.negative.posterior,0)}`}.` : <>Si el test es positivo: {current.positive.decision.toLowerCase()}{current.positive.posterior===null?'':`, probabilidad posterior ${pct(current.positive.posterior,0)}`}. Si es negativo: {current.negative.decision.toLowerCase()}{current.negative.posterior===null?'':`, probabilidad posterior ${pct(current.negative.posterior,0)}`}.</>}</p>
  <p style={{fontSize:'var(--text-xs)',color:'var(--ink-2)'}}>{en ? `Explicit model: perfect patch costs 30 and damage is 100 if it occurs unpatched. Without testing choose ${prior*100>30?'patch':'do not patch'}, with expected loss ${num(current.baseLoss,2)}. Gross value is expected savings before paying for the test; the signal can always be ignored. Ties favor no patch and perfect information is free.` : <>Modelo explícito: parche perfecto con coste 30 y daño de 100 si ocurre sin parche. Sin test conviene {prior*100>30?'parchear':'no parchear'}, con pérdida esperada {num(current.baseLoss,2)}. El valor bruto es el ahorro esperado antes de pagar el test; siempre puedes ignorar la señal. Los empates se resuelven sin parchear y la información perfecta no tiene coste.</>}</p>
 </Widget>;
}
export default function ValueOfInformationSlider({locale='es'}:{locale?:'es'|'en'}){const [mounted,setMounted]=useState(false);useEffect(()=>setMounted(true),[]);return mounted?<Ready locale={locale}/>:<p>{locale==='en'?'Preparing the value-of-information calculation.':'Preparando el cálculo del valor de información.'}</p>}
