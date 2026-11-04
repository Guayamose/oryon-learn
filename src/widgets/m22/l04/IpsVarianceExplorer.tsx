import {useEffect, useMemo, useState} from 'react';
import {Widget, num, pct, rng, useNarrow} from '@/widgets/kit';

const TRUTH=[[.15,.80],[.70,.25]], SEED=220402, N=250, REPS=200;
const COLORS=['var(--viz-1)','var(--viz-2)','var(--viz-3)','var(--viz-4)'];
type Series={name:string;values:number[]};
function experiment(epsilon:number,quality:number,target:'personal'|'logging') {
 const random=rng(SEED), series:Series[]=['DM','IPS','SNIPS','DR'].map(name=>({name,values:[]}));
 const actionFor=(context:number)=>target==='personal'?(context===0?1:0):0;
 const supported=epsilon>0 || target==='logging';
 const truth=(TRUTH[0][actionFor(0)]+TRUTH[1][actionFor(1)])/2;
 for(let run=0;run<REPS;run++){
  let dm=0,ips=0,weight=0,correction=0;
  for(let i=0;i<N;i++){
   const context=random.uniform()<.5?0:1;
   const action=random.uniform()<epsilon/2?1:0;
   const reward=random.uniform()<TRUTH[context][action]?1:0;
   const chosen=actionFor(context), qhat=.5+quality*(TRUTH[context][chosen]-.5);
   const propensity=action===0?1-epsilon/2:epsilon/2;
   const w=action===chosen?1/propensity:0;
   dm+=qhat;ips+=w*reward;weight+=w;correction+=w*(reward-qhat);
  }
  series[0].values.push(dm/N);
  if(supported){series[1].values.push(ips/N);if(weight>0)series[2].values.push(ips/weight);series[3].values.push((dm+correction)/N);}
 }
 return {series,truth,supported};
}
function Ready(){
 const [epsilon,setEpsilon]=useState(.2),[quality,setQuality]=useState(.25),[target,setTarget]=useState<'personal'|'logging'>('personal');
 const result=useMemo(()=>experiment(epsilon,quality,target),[epsilon,quality,target]), narrow=useNarrow();
 const all=result.series.flatMap(s=>s.values), low=Math.min(0,result.truth,...all), high=Math.max(1,result.truth,...all), span=Math.max(.1,high-low), bins=24;
 const hist=(values:number[])=>{const counts=Array(bins).fill(0) as number[];values.forEach(v=>counts[Math.min(bins-1,Math.max(0,Math.floor((v-low)/span*bins)))]++);return counts;};
 const distributions=result.series.map(s=>hist(s.values)), maxCount=Math.max(1,...distributions.flat());
 const x=(value:number)=>125+355*(value-low)/span;
 return <Widget layout="bottom" hint="Reduce la exploración y compara los estimadores entre registros independientes." onReset={()=>{setEpsilon(.2);setQuality(.25);setTarget('personal');}} readouts={<><div>Valor verdadero<br/><strong>{num(result.truth,3)}</strong></div><div>Propensión a la acción 1<br/><strong>{pct(epsilon/2,1)}</strong></div><div>Soporte de la política objetivo<br/><strong>{result.supported?'Sí':'Falta en un contexto'}</strong></div></>}>
  <label htmlFor="ips-epsilon">Exploración ε: {num(epsilon,2)}</label><input id="ips-epsilon" type="range" min="0" max="1" step="0.02" value={epsilon} onChange={e=>setEpsilon(Number(e.target.value))} style={{width:'100%'}}/>
  <label htmlFor="ips-quality">Modelo q̂: mezcla con el modelo verdadero {pct(quality,0)}</label><input id="ips-quality" type="range" min="0" max="1" step="0.05" value={quality} onChange={e=>setQuality(Number(e.target.value))} style={{width:'100%'}}/>
  <label htmlFor="ips-target">Política objetivo</label><select id="ips-target" value={target} onChange={e=>setTarget(e.target.value as 'personal'|'logging')} style={{display:'block',width:'100%',maxWidth:'28rem'}}><option value="personal">Personalizada</option><option value="logging">Acción 0 en ambos contextos</option></select>
  <p style={{fontSize:'var(--text-sm)',color:'var(--ink-2)'}}>{target==='personal'?'Acción 1 en el contexto 0 y acción 0 en el contexto 1.':'Acción 0 en ambos contextos.'}</p>
  <svg viewBox="0 0 520 310" role="img" aria-label="Histogramas de las estimaciones DM, IPS, SNIPS y doblemente robusta" style={{display:'block',width:'100%',height:'auto'}}>
   {result.series.map((s,i)=>{const top=20+i*60,counts=distributions[i];return <g key={s.name}><text x="112" y={top+28} textAnchor="end" fill="var(--ink)" fontSize={narrow?20:14}>{s.name}</text><line x1="125" x2="480" y1={top+45} y2={top+45} stroke="var(--line)"/>{s.values.length===0?<text x="135" y={top+29} fill="var(--ink-2)" fontSize={narrow?20:13}>No identificable sin soporte</text>:counts.map((n,k)=><rect key={k} x={125+355*k/bins} y={top+45-40*n/maxCount} width={355/bins-1} height={40*n/maxCount} fill={COLORS[i]}/>)}<line x1={x(result.truth)} x2={x(result.truth)} y1={top} y2={top+45} stroke="var(--ink)" strokeDasharray="4 4"/></g>;})}
   <text x="125" y="278" fill="var(--ink-2)" fontSize={narrow?20:13}>{num(low,2)}</text><text x="480" y="278" textAnchor="end" fill="var(--ink-2)" fontSize={narrow?20:13}>{num(high,2)}</text><text x="303" y="302" textAnchor="middle" fill="var(--ink-2)" fontSize={narrow?20:13}>Valor estimado; línea: valor verdadero</text>
  </svg>
  {narrow ? <div style={{display:'grid',gap:8}}>{result.series.map(s=>{const mean=s.values.length?s.values.reduce((a,b)=>a+b,0)/s.values.length:0,sd=s.values.length>1?Math.sqrt(s.values.reduce((a,b)=>a+(b-mean)**2,0)/(s.values.length-1)):0;return <div key={s.name} style={{border:'1px solid var(--line)',borderRadius:8,padding:'0.6rem',color:'var(--ink)',fontSize:'var(--text-sm)'}}><strong>{s.name}</strong><div>Réplicas definidas: {s.values.length} / {REPS}</div><div>Media: {s.values.length?num(mean,3):'No identificable'}</div><div>Desviación típica: {s.values.length>1?num(sd,3):'No disponible'}</div></div>;})}</div> : <div style={{overflowX:'auto'}}><table><thead><tr><th>Estimador</th><th>Réplicas definidas</th><th>Media</th><th>Desviación típica</th></tr></thead><tbody>{result.series.map(s=>{const mean=s.values.length?s.values.reduce((a,b)=>a+b,0)/s.values.length:0,sd=s.values.length>1?Math.sqrt(s.values.reduce((a,b)=>a+(b-mean)**2,0)/(s.values.length-1)):0;return <tr key={s.name}><th>{s.name}</th><td>{s.values.length} / {REPS}</td><td>{s.values.length?num(mean,3):'No identificable'}</td><td>{s.values.length>1?num(sd,3):'No disponible'}</td></tr>;})}</tbody></table></div>}
  <p style={{fontSize:'var(--text-sm)',color:'var(--ink-2)'}}>Dos contextos equiprobables, recompensa Bernoulli con medias [0,15; 0,80] y [0,70; 0,25]. La política de registro elige la acción 0 salvo exploración uniforme con probabilidad ε. Cada réplica contiene {N} registros; se usan {REPS} réplicas y semilla {SEED}.</p>
  <p style={{fontSize:'var(--text-xs)',color:'var(--ink-2)'}}>q̂ es un modelo fijado para este control: mezcla entre 0,5 y la matriz verdadera, no un modelo entrenado. La línea marca el valor calculado a partir de esa matriz, conocido solo en esta simulación. SNIPS se omite en las réplicas con suma de pesos cero; su media mostrada condiciona a que esté definido. Sin soporte, el valor no se identifica de los registros sin hipótesis adicionales; DM aún produce una predicción que depende de q̂. IPS y DR usan las propensiones exactas, pero sus muestras pueden variar mucho. Fuente: <a href="https://arxiv.org/abs/1103.4601">Dudík, Langford y Li, 2011</a>.</p>
 </Widget>;
}
export default function IpsVarianceExplorer(){const [mounted,setMounted]=useState(false);useEffect(()=>setMounted(true),[]);return mounted?<Ready/>:<p>Preparando las réplicas de evaluación.</p>;}
