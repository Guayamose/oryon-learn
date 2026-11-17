import {useState} from 'react';
import {Widget,Slider,Toggle,Readout,LineChart} from '@/widgets/kit';
import {waiting} from './faithful';
import {nbinomProb} from './lib';
const mean=waiting.reduce((a,b)=>a+b,0)/waiting.length,variance=waiting.reduce((a,b)=>a+(b-mean)**2,0)/waiting.length;
const mu=mean-1,r=mu*mu/(variance-mu),p=r/(r+mu);
const bins=Array.from({length:25},(_,i)=>({mid:i*5+2.5,real:waiting.filter(x=>x>=i*5&&x<(i+1)*5).length/waiting.length}));
const nb=bins.map((v,i)=>[v.mid,Array.from({length:5},(_,j)=>5*i+j).filter(d=>d>=1).reduce((s,d)=>s+nbinomProb(d,r,p),0)] as [number,number]);
export default function DurationDistribution(){
 const [self,setSelf]=useState(.986),[show,setShow]=useState(true);
 const geo=bins.map((v,i)=>[v.mid,Array.from({length:5},(_,j)=>5*i+j).filter(d=>d>=1).reduce((s,d)=>s+(1-self)*self**(d-1),0)] as [number,number]);
 const l1=(curve:[number,number][])=>curve.reduce((s,v,i)=>s+Math.abs(v[1]-bins[i].real),0);
 return <Widget layout="bottom" hint="Compara esperas reales discretas con una duración geométrica y un modelo de duración explícita ajustado por momentos." onReset={()=>{setSelf(.986);setShow(true);}} controls={<><Slider label="Probabilidad de permanecer" value={self} min={.8} max={.995} step={.001} format={v=>v.toFixed(3)} onChange={setSelf}/><Toggle label="Mostrar duración binomial negativa" checked={show} onChange={setShow}/></>} readouts={<><Readout label="Media real (min)" value={mean.toFixed(2)}/><Readout label="Media geométrica (min)" value={(1/(1-self)).toFixed(1)}/><Readout label="Error L1 en intervalos mostrados: geométrica" value={l1(geo).toFixed(3)}/><Readout label="Error L1 en intervalos mostrados: binomial negativa" value={l1(nb).toFixed(3)}/></>}>
 <LineChart height={250} x={{label:'duración en minutos, centro del intervalo'}} y={{label:'proporción en 5 minutos'}} series={[{name:'Esperas observadas',points:bins.map(b=>[b.mid,b.real] as [number,number]),color:'var(--viz-1)'},{name:'Geométrica',points:geo,color:'var(--viz-2)'},...(show?[{name:'Binomial negativa desplazada',points:nb,color:'var(--viz-5)'}]:[])]}/>
 <p style={{color:'var(--ink-2)',fontSize:'.85rem'}}>272 esperas medidas entre erupciones del géiser Old Faithful, conjunto faithful de R; no son estados ocultos observados. Intervalos [0,5), …, [120,125), con cola posterior omitida. La binomial negativa desplazada ajusta media y varianza, no captura todos los rasgos de la distribución bimodal.</p>
 </Widget>;
}
