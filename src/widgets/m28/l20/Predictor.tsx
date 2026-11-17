import {useState} from 'react';
import {Widget, Segmented, num} from '@/widgets/kit';
const train=[[12232,5513],[8497,3930],[15565,7703],[8545,4461],[14408,7452]];
const test=[[6507,2626],[10164,4137],[17940,8577],[10048,5195],[14588,8072]];
export default function Predictor(){
 const [sample,setSample]=useState<'model'|'train'|'test'>('test');const data=sample==='train'?train:test;
 const W=500,H=230,px=(i:number,n:number)=>65+i*370/(n-1),py=(v:number)=>185-v*155;
 const model=sample==='model', values=model?[.2,.5,.8]:data.map(([n,u])=>u/n), shares=[.1,.5,.9];
 return <Widget layout="bottom" hint="Compara el modelo explícito con dos mitades temporales de una muestra pública." onReset={()=>setSample('test')} controls={<Segmented label="Muestra mostrada" value={sample} onChange={setSample} options={[{value:'model',label:'Modelo'},{value:'train',label:'Primera mitad'},{value:'test',label:'Segunda mitad'}]} />}>
 <p>{model?'Modelo con probabilidades de subida 20 %, 50 % y 80 %; tras cada cambio, el estado se reinicia equilibrado. Los cambios son ± medio spread. Para comparar precios y probabilidades, el eje muestra 1/2 + (precio − punto medio) / spread: el microprecio da 20 %, 50 % y 80 %, y el ponderado 10 %, 50 % y 90 %.':'AAPL, muestra LOBSTER nivel 1, 21-06-2012. Cada estado cuenta por evento, no por tiempo; estados consecutivos comparten el mismo movimiento futuro. Se omiten etiquetas de entrenamiento que cruzan el corte temporal. La línea de color muestra frecuencias observadas.'}</p>
 <svg viewBox={`0 0 ${W} ${H}`} style={{width:'100%',maxWidth:600}} role="img" aria-label={`Probabilidad de subida por grupo: ${values.map(v=>num(100*v,1)).join(', ')} por ciento.`}>
 {[0,.25,.5,.75,1].map(v=><g key={v}><line x1="48" x2="470" y1={py(v)} y2={py(v)} stroke="var(--line-strong)"/><text x="42" y={py(v)+5} textAnchor="end" fill="var(--ink-2)" fontSize="15">{Math.round(v*100)} %</text></g>)}
 <line x1="65" x2="435" y1={py(.5)} y2={py(.5)} stroke="var(--ink-2)" strokeDasharray="5 4" />
 {model&&<polyline points={shares.map((v,i)=>`${px(i,3)},${py(v)}`).join(' ')} fill="none" stroke="var(--viz-2)" strokeWidth="2" strokeDasharray="5 4"/>}
 <polyline points={values.map((v,i)=>`${px(i,values.length)},${py(v)}`).join(' ')} fill="none" stroke="var(--viz-1)" strokeWidth="3"/>
 {values.map((v,i)=><g key={i}><circle cx={px(i,values.length)} cy={py(v)} r="5" fill="var(--viz-1)"/><text x={px(i,values.length)} y="208" textAnchor="middle" fill="var(--ink-2)" fontSize="14">{model?`${shares[i]*100} %`:`${i*20}–${(i+1)*20} %`}</text></g>)}
 </svg>
 <p>{model?'Línea continua: microprecio del modelo; discontinua de color: precio ponderado; gris: punto medio. Las equivalencias a probabilidades dependen de los movimientos ± medio spread.':`Frecuencias: ${data.map(([n,u])=>`${num(100*u/n,1)} % (n=${n})`).join(' · ')}. El laboratorio ajusta una aproximación de cinco estados a estos datos.`}</p>
 </Widget>;
}
