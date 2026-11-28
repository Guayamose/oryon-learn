import {useState} from 'react';
import {Slider,Widget,num,pct,useNarrow} from '@/widgets/kit';

export function bernoulliKl(p:number,q:number):number {
 if(q===0)return p===0?0:Infinity;
 if(q===1)return p===1?0:Infinity;
 return (p===0?0:p*Math.log(p/q))+(p===1?0:(1-p)*Math.log((1-p)/(1-q)));
}
export function klIndex(p:number,n:number,t:number):number {
 if(n<1||t<3||p<0||p>1)throw new Error('Parámetros fuera del dominio');
 if(p===1)return 1;
 const budget=(Math.log(t)+3*Math.log(Math.log(t)))/n;
 let left=p,right=1;
 for(let i=0;i<55;i++){const mid=(left+right)/2;if(bernoulliKl(p,mid)<=budget)left=mid;else right=mid;}
 return left;
}
export default function KlUcbVsUcbIndex({locale='es'}:{locale?:'es'|'en'}){
 const en=locale==='en';
 const [p,setP]=useState(.1),[n,setN]=useState(100),[t,setT]=useState(1000);const narrow=useNarrow();
 const effectiveT=Math.max(t,n+1),budget=(Math.log(effectiveT)+3*Math.log(Math.log(effectiveT)))/n;
 const raw=p+Math.sqrt(2*Math.log(effectiveT)/n),hoeffding=Math.min(1,raw),kl=klIndex(p,n,effectiveT);
 const x=(v:number)=>100+410*v;
 return <Widget layout="bottom" hint={en ? "Change the observed mean and visits: compare both upper bounds on the valid Bernoulli scale." : "Mueve la media observada y las visitas: compara los dos techos con la escala válida de Bernoulli."} onReset={()=>{setP(.1);setN(100);setT(1000)}}
  controls={<><Slider label={en ? "Observed mean" : "Media observada"} value={p} min={0} max={1} step={.01} onChange={setP} format={v=>pct(v,0)}/><Slider label={en ? "Arm pulls n" : "Tiradas del brazo n"} value={n} min={1} max={500} step={1} onChange={setN}/><Slider label={en ? "Next round t" : "Ronda siguiente t"} value={t} min={10} max={5000} step={10} onChange={setT}/></>}
  readouts={<><div>KL-UCB<br/><strong>{num(kl,3)}</strong></div><div>{en?'Unclipped UCB1':'UCB1 sin recorte'}<br/><strong>{num(raw,3)}</strong></div><div>{en?'KL budget / n':'Presupuesto KL / n'}<br/><strong>{num(budget,4)}</strong></div></>}>
  <svg viewBox="0 0 560 220" role="img" aria-label={en ? "Comparison of KL-UCB and UCB1 indices" : "Comparación de los índices de KL-UCB y UCB1"} style={{width:'100%',height:'auto'}}>
   {[0,.25,.5,.75,1].map(v=><g key={v}><line x1={x(v)} x2={x(v)} y1="32" y2="174" stroke="var(--viz-grid)"/><text x={x(v)} y="198" textAnchor="middle" fill="var(--ink-2)" fontSize={narrow?20:13}>{num(v,2)}</text></g>)}
   {[{name:'KL-UCB',v:kl,c:'var(--viz-1)',y:70},{name:'UCB1',v:hoeffding,c:'var(--viz-2)',y:135}].map(row=><g key={row.name}><text x="92" y={row.y+5} textAnchor="end" fill="var(--ink)" fontSize={narrow?20:13}>{row.name}</text><line x1={x(p)} x2={x(row.v)} y1={row.y} y2={row.y} stroke={row.c} strokeWidth="7"/><circle cx={x(p)} cy={row.y} r="5" fill="var(--surface)" stroke="var(--ink)" strokeWidth="2"/><circle cx={x(row.v)} cy={row.y} r="6" fill={row.c}/></g>)}
  </svg>
  <p style={{color:'var(--ink-2)',fontSize:'var(--text-xs)'}}>{en ? 'Hollow circle: empirical mean. Each bar ends at its index; the plot clips UCB1 at 1 while the readout retains the unclipped index. These are upper bounds, not probabilities that an arm is optimal.' : "Círculo vacío: media empírica. Cada barra termina en su índice; el gráfico recorta UCB1 a 1, pero la lectura conserva el índice sin recortar. Las cantidades son techos, no probabilidades de que el brazo sea óptimo."}</p>
  <p style={{color:'var(--ink-2)',fontSize:'var(--text-xs)'}}>{en ? <>KL-UCB is the largest q in [p,1] satisfying n·kl(p,q) ≤ ln(t)+3 ln ln(t), calculated by bisection. UCB1 uses p+√(2 ln(t)/n). The rules use different budgets; this comparison does not assert universal dominance. The p control is continuous to explore the index: some p and n pairs do not correspond to an integer number of Bernoulli successes. To avoid n≥t, t={effectiveT}; n=0 requires trying the arm before either formula. Source: <a href="https://arxiv.org/abs/1102.2490">Garivier and Cappé, KL-UCB</a>.</> : <>KL-UCB es el mayor q en [p,1] con n·kl(p,q) ≤ ln(t)+3 ln ln(t), calculado por bisección. UCB1 usa p+√(2 ln(t)/n). Las dos reglas utilizan presupuestos distintos; su comparación aquí no afirma dominancia universal. El control p es continuo para explorar el índice: algunas parejas p y n no corresponden a un número entero de éxitos Bernoulli. Para evitar n≥t se usa t={effectiveT}; n=0 requiere explorar el brazo antes de aplicar cualquiera de las fórmulas. Fuente: <a href="https://arxiv.org/abs/1102.2490">Garivier y Cappé, KL-UCB</a>.</>}</p>
 </Widget>;
}
