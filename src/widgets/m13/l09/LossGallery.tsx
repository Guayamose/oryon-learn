import {useState} from 'react';
import {Widget, Segmented, Slider, Readout, LineChart, num} from '@/widgets/kit';
type Kind='zero'|'hinge'|'logistic'|'exp'|'square'|'ramp'|'perceptron';
function loss(k:Kind,z:number){if(k==='zero')return z<=0?1:0;if(k==='hinge')return Math.max(0,1-z);if(k==='logistic')return Math.log1p(Math.exp(-z));if(k==='exp')return Math.exp(-z);if(k==='square')return (1-z)**2;if(k==='perceptron')return Math.max(0,-z);return Math.min(1,Math.max(0,1-z));}
export default function LossGallery(){const [k,setK]=useState<Kind>('hinge'),[eta,setEta]=useState(.7);const xs=Array.from({length:121},(_,i)=>-3+i*.05),a=eta===.5?0:eta>.5?1:-1;
 const best=k==='logistic'?Math.log(eta/(1-eta)):k==='exp'?.5*Math.log(eta/(1-eta)):k==='square'?2*eta-1:k==='perceptron'?0:k==='zero'&&eta===.5?1:a;
 const left=xs.map(x=>[x,Math.min(5,loss(k,x))] as [number,number]), right=xs.map(x=>[x,Math.min(5,eta*loss(k,x)+(1-eta)*loss(k,-x))] as [number,number]);
 return <Widget onReset={()=>{setK('hinge');setEta(.7);}} hint="El minimizador mostrado puede no ser único; en 0-1 se da un representante. La pérdida del perceptrón admite cero como mínimo para cualquier η. Las curvas se recortan a 5."
 controls={<><Segmented label="Pérdida" value={k} onChange={setK} options={[{value:'zero',label:'0-1'},{value:'hinge',label:'Bisagra'},{value:'logistic',label:'Logística'},{value:'exp',label:'Exponencial'},{value:'square',label:'Cuadrática'},{value:'ramp',label:'Rampa'},{value:'perceptron',label:'Perceptrón'}]}/><Slider label="η = P(Y=1 | X)" value={eta} min={.05} max={.95} step={.05} onChange={setEta} format={x=>num(x,2)}/></>}
 readouts={<><Readout label="Minimizador α*" value={num(best,3)} emphasis/><Readout label="Signo de Bayes" value={eta>.5?'+':eta<.5?'−':'empate'}/></>}>
 <LineChart height={210} series={[{name:'pérdida φ(margen)',color:'var(--viz-1)',points:left}]} x={{label:'margen',domain:[-3,3]}} y={{label:'pérdida',domain:[0,5]}}/><LineChart height={210} series={[{name:'riesgo condicional Cη(α)',color:'var(--viz-2)',points:right}]} x={{label:'puntuación α',domain:[-3,3]}} y={{label:'riesgo',domain:[0,5]}}/>
 </Widget>;
}
