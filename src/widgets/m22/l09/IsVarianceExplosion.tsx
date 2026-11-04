import {useEffect,useMemo,useState} from 'react';
import {Widget,num,pct,rng,useNarrow} from '@/widgets/kit';

const REPS=200,SEED=220902;
type Experiment={support:boolean;ordinary:number[];weighted:number[];variance:number|null};
const format=(v:number)=>Math.abs(v)>=1000||v!==0&&Math.abs(v)<.0001?v.toExponential(2):num(v,4);
function experiment(p:number,q:number,horizon:number,n:number):Experiment{
 const support=(p>0||q===0)&&(p<1||q===1);
 if(!support)return {support,ordinary:[],weighted:[],variance:null};
 const one=q===0?0:q*q/p,zero=q===1?0:(1-q)*(1-q)/(1-p),factor=one+zero;
 const second=q===0?0:one*factor**(horizon-1),variance=Math.max(0,second-q*q);
 const random=rng(SEED),ordinary:number[]=[],weighted:number[]=[];
 for(let rep=0;rep<REPS;rep++){
  let numerator=0,denominator=0;
  for(let ep=0;ep<n;ep++){
   let weight=1,last=0;
   for(let t=0;t<horizon;t++){
    const action=random.uniform()<p?1:0;last=action;
    const ratio=action===1?(p===0?0:q/p):(p===1?0:(1-q)/(1-p));
    weight*=ratio;
   }
   numerator+=weight*last;denominator+=weight;
  }
  ordinary.push(numerator/n);if(denominator>0)weighted.push(numerator/denominator);
 }
 return {support,ordinary,weighted,variance};
}
function Ready(){
 const [p,setP]=useState(.5),[q,setQ]=useState(.8),[horizon,setHorizon]=useState(6),[n,setN]=useState(100),narrow=useNarrow();
 const data=useMemo(()=>experiment(p,q,horizon,n),[p,q,horizon,n]);
 const all=[...data.ordinary,...data.weighted],high=Math.max(1,q,...all),bins=24;
 const counts=(values:number[])=>{const out=Array(bins).fill(0) as number[];values.forEach(v=>out[Math.min(bins-1,Math.max(0,Math.floor(v/high*bins)))]++);return out;};
 const histogram=[counts(data.ordinary),counts(data.weighted)],maxCount=Math.max(1,...histogram.flat());
 const summary=(values:number[])=>{if(!values.length)return null;const mean=values.reduce((a,b)=>a+b,0)/values.length,mse=values.reduce((a,b)=>a+(b-q)**2,0)/values.length;return {mean,mse};};
 const reset=()=>{setP(.5);setQ(.8);setHorizon(6);setN(100);};
 return <Widget layout="bottom" hint="Cambia las políticas y el horizonte; observa la dispersión de los dos estimadores." onReset={reset} readouts={<><div>Valor objetivo<br/><strong>{num(q,2)}</strong></div><div>Soporte<br/><strong>{data.support?'Sí':'No'}</strong></div><div>Varianza ordinaria por episodio<br/><strong>{data.variance===null?'No identificada':format(data.variance)}</strong></div><div>WIS definido<br/><strong>{data.weighted.length} / {REPS}</strong></div></>}>
  <label htmlFor="is-behavior">Conducta b(1): {num(p,2)}</label><input id="is-behavior" type="range" min="0" max="1" step="0.05" value={p} onChange={e=>setP(Number(e.target.value))} style={{width:'100%'}}/>
  <label htmlFor="is-target">Objetivo π(1): {num(q,2)}</label><input id="is-target" type="range" min="0" max="1" step="0.05" value={q} onChange={e=>setQ(Number(e.target.value))} style={{width:'100%'}}/>
  <label htmlFor="is-horizon">Horizonte H: {horizon}</label><input id="is-horizon" type="range" min="1" max="12" value={horizon} onChange={e=>setHorizon(Number(e.target.value))} style={{width:'100%'}}/>
  <label htmlFor="is-n">Episodios por réplica: {n}</label><input id="is-n" type="range" min="20" max="400" step="20" value={n} onChange={e=>setN(Number(e.target.value))} style={{width:'100%'}}/>
  <svg viewBox="0 0 520 240" role="img" aria-label="Histogramas de IS ordinario e IS ponderado, con valor verdadero" style={{display:'block',width:'100%',height:'auto'}}>
   {['Ordinario','Ponderado'].map((name,i)=>{const top=28+i*80,values=i===0?data.ordinary:data.weighted;return <g key={name}><text x="110" y={top+27} textAnchor="end" fill="var(--ink)" fontSize={narrow?20:13}>{name}</text><line x1="125" x2="480" y1={top+50} y2={top+50} stroke="var(--line)"/>{values.length?histogram[i].map((count,k)=><rect key={k} x={125+355*k/bins} y={top+50-46*count/maxCount} width={355/bins-1} height={46*count/maxCount} fill={i===0?'var(--viz-1)':'var(--viz-3)'}/>):<text x="133" y={top+27} fill="var(--ink-2)" fontSize={narrow?20:13}>{data.support?'Denominador cero en todas':'Falta soporte'}</text>}<line x1={125+355*q/high} x2={125+355*q/high} y1={top} y2={top+50} stroke="var(--ink)" strokeDasharray="4 4"/></g>;})}
   <text x="125" y="206" fill="var(--ink-2)" fontSize={narrow?20:13}>0</text><text x="480" y="206" textAnchor="end" fill="var(--ink-2)" fontSize={narrow?20:13}>{format(high)}</text><text x="303" y="230" textAnchor="middle" fill="var(--ink-2)" fontSize={narrow?20:13}>Estimación; línea: valor verdadero</text>
  </svg>
  <div style={{overflowX:'auto'}}><table><thead><tr><th>Estimador</th><th>Réplicas definidas</th><th>Media simulada</th><th>ECM simulado</th></tr></thead><tbody>{[['Ordinario',data.ordinary],['Ponderado',data.weighted]].map(([name,values])=>{const v=values as number[],s=summary(v);return <tr key={name as string}><th>{name as string}</th><td>{v.length} / {REPS}</td><td>{s?format(s.mean):'No definido'}</td><td>{s?format(s.mse):'No definido'}</td></tr>;})}</tbody></table></div>
  <p style={{fontSize:'var(--text-sm)',color:'var(--ink-2)'}}>Modelo: durante H pasos se eligen acciones 0 o 1 independientemente; la conducta asigna probabilidad p a 1 y la objetivo q. La única recompensa es 1 si la última acción es 1, y 0 en otro caso. Se simulan {REPS} réplicas de {n} episodios con semilla {SEED}. El retorno objetivo es exactamente q.</p>
  <p style={{fontSize:'var(--text-xs)',color:'var(--ink-2)'}}>Cada peso es el producto de π(a)/b(a) en los H pasos. Si falta soporte, la evaluación por importancia no identifica el valor a partir de esos registros. El estimador ponderado se omite cuando todos sus pesos son cero: la media de la tabla condiciona a estar definido. En este modelo, con soporte, A=q²/p+(1−q)²/(1−p) y Var(ρG)=(q²/p)A<sup>H−1</sup>−q², usando 0/0=0 para acciones imposibles bajo ambas políticas. La varianza crece exponencialmente si A&gt;1 y q&gt;0; si q=p no lo hace. La ponderación es generalmente sesgada a muestra finita, pero no necesariamente en cada configuración. Fuentes: <a href="https://msdnaa.eecs.berkeley.edu/~cs188/fa19/assets/files/SuttonBartoIPRLBook2ndEd.pdf">Sutton y Barto, sección 5.5</a>.</p>
 </Widget>;
}
export default function IsVarianceExplosion(){const [mounted,setMounted]=useState(false);useEffect(()=>setMounted(true),[]);return mounted?<Ready/>:<p>Preparando las estimaciones.</p>;}
