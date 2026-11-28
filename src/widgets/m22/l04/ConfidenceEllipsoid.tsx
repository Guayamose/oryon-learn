import {useEffect, useMemo, useState, type PointerEvent} from 'react';
import {Widget, num, r2, rng, useNarrow} from '@/widgets/kit';

const TRUTH = [0.6, 0.3], SIGMA = 0.15, LAMBDA = 1, DELTA = 0.1, SEED = 220401;
type Vec = [number, number];
type Mat = [number, number, number]; // matriz simétrica: diagonal 00, diagonal 11, fuera de diagonal
const dot=(a:Vec,b:Vec)=>a[0]*b[0]+a[1]*b[1];
const mul=(m:Mat,x:Vec):Vec=>[m[0]*x[0]+m[2]*x[1],m[2]*x[0]+m[1]*x[1]];
function experiment(n:number,angle:number) {
 const x:Vec=[Math.cos(angle),Math.sin(angle)], random=rng(SEED), b:Vec=[0,0];
 for(let i=0;i<n;i++){const reward=dot(x,TRUTH as Vec)+random.normal(0,SIGMA);b[0]+=x[0]*reward;b[1]+=x[1]*reward;}
 const a:Mat=[LAMBDA+n*x[0]*x[0],LAMBDA+n*x[1]*x[1],n*x[0]*x[1]];
 const det=a[0]*a[1]-a[2]*a[2], inverse:Mat=[a[1]/det,a[0]/det,-a[2]/det];
 const center=mul(inverse,b);
 const beta=SIGMA*Math.sqrt(2*Math.log(Math.sqrt(det)/(LAMBDA*DELTA)))+Math.sqrt(LAMBDA)*Math.hypot(...TRUTH);
 return {x,a,det,inverse,center,beta};
}
function Ready({locale}:{locale:'es'|'en'}) {
 const en=locale==='en';
 const [n,setN]=useState(8),[angle,setAngle]=useState(0),[context,setContext]=useState<Vec>([.8,.2]);
 const m=useMemo(()=>experiment(n,angle*Math.PI/180),[n,angle]), narrow=useNarrow();
 const actions:Vec[]=[context,[-context[1],context[0]]];
 const score=actions.map(x=>{const mean=dot(x,m.center),bonus=m.beta*Math.sqrt(Math.max(0,dot(x,mul(m.inverse,x))));return {mean,bonus,total:mean+bonus};});
 const winner=score[0].total>=score[1].total?0:1;
 // A = R diag(λ+n, λ) Rᵀ; la raíz inversa en cada dirección es explícita.
 const c=Math.cos(angle*Math.PI/180),s=Math.sin(angle*Math.PI/180),px=(v:number)=>250+84*v,py=(v:number)=>215-84*v;
 const ellipse=Array.from({length:121},(_,i)=>{const t=2*Math.PI*i/120,along=m.beta*Math.cos(t)/Math.sqrt(LAMBDA+n),across=m.beta*Math.sin(t)/Math.sqrt(LAMBDA);return `${i?'L':'M'}${r2(px(m.center[0]+c*along-s*across))},${r2(py(m.center[1]+s*along+c*across))}`;}).join(' ');
 const onPointer=(e:PointerEvent<SVGSVGElement>)=>{if(e.buttons!==1 && e.pointerType==='mouse')return;const rect=e.currentTarget.getBoundingClientRect();const svgX=(e.clientX-rect.left)*500/rect.width,svgY=(e.clientY-rect.top)*430/rect.height;setContext([r2(Math.max(-1,Math.min(1,(svgX-250)/84))),r2(Math.max(-1,Math.min(1,(215-svgY)/84)))]);};
 return <Widget layout="bottom" hint={en ? "Change the data direction and move the context on the plot or with sliders." : "Cambia la dirección de los datos y mueve el contexto en el gráfico o con los deslizadores."} onReset={()=>{setN(8);setAngle(0);setContext([.8,.2]);}} readouts={<><div>{en?"Observations":"Observaciones"}<br/><strong>{n}</strong></div><div>{en?"Observed direction":"Dirección observada"}<br/><strong>{angle}°</strong></div><div>{en?"Optimistic choice":"Elección optimista"}<br/><strong>{en?'Action':'Acción'} {winner===0?'A':'B'}</strong></div></>}>
  <label htmlFor="ellipsoid-n">{en?"Training observations":"Observaciones de entrenamiento"}: {n}</label><input id="ellipsoid-n" type="range" min="0" max="50" value={n} onChange={e=>setN(Number(e.target.value))} style={{width:'100%'}}/>
  <label htmlFor="ellipsoid-angle">{en?"Observation angle":"Ángulo de las observaciones"}: {angle}°</label><input id="ellipsoid-angle" type="range" min="0" max="180" value={angle} onChange={e=>setAngle(Number(e.target.value))} style={{width:'100%'}}/>
  <svg viewBox="0 0 500 430" role="img" aria-label={en ? "Confidence ellipsoid, estimated and true parameters, and adjustable context" : "Elipsoide de confianza, parámetro estimado, parámetro verdadero y contexto ajustable"} onPointerDown={onPointer} onPointerMove={e=>{if(e.buttons===1)onPointer(e);}} style={{display:'block',width:'100%',height:'auto',touchAction:'none',cursor:'crosshair'}}>
   <line x1="20" y1="215" x2="480" y2="215" stroke="var(--line)"/><line x1="250" y1="20" x2="250" y2="410" stroke="var(--line)"/>
   <path d={ellipse} fill="var(--viz-1)" fillOpacity="0.12" stroke="var(--viz-1)" strokeWidth="3"/>
   <circle cx={px(m.center[0])} cy={py(m.center[1])} r="5" fill="var(--viz-1)"/><rect x={px(TRUTH[0])-4} y={py(TRUTH[1])-4} width="8" height="8" fill="var(--ink)"/>
   {actions.map((x,i)=><g key={i}><line x1="250" y1="215" x2={px(x[0])} y2={py(x[1])} stroke={i===0?'var(--viz-2)':'var(--viz-3)'} strokeWidth="3"/><circle cx={px(x[0])} cy={py(x[1])} r="6" fill={i===0?'var(--viz-2)':'var(--viz-3)'}/><text x={px(x[0])+8} y={py(x[1])-8} fill="var(--ink)" fontSize={narrow?20:15}>{i===0?'A':'B'}</text></g>)}
   <text x="25" y="32" fill="var(--ink-2)" fontSize={narrow?19:15}>{en?"parameter plane and action vectors":"plano de parámetros y vectores de acción"}</text><text x="470" y="232" textAnchor="end" fill="var(--ink-2)" fontSize={narrow?19:15}>{en?"component 1":"componente 1"}</text><text x="258" y="404" fill="var(--ink-2)" fontSize={narrow?19:15}>{en?"component 2":"componente 2"}</text>
  </svg>
  <label htmlFor="ellipsoid-x">{en?"Context, component 1":"Contexto, componente 1"}: {num(context[0],2)}</label><input id="ellipsoid-x" type="range" min="-1" max="1" step="0.05" value={context[0]} onChange={e=>setContext([Number(e.target.value),context[1]])} style={{width:'100%'}}/>
  <label htmlFor="ellipsoid-y">{en?"Context, component 2":"Contexto, componente 2"}: {num(context[1],2)}</label><input id="ellipsoid-y" type="range" min="-1" max="1" step="0.05" value={context[1]} onChange={e=>setContext([context[0],Number(e.target.value)])} style={{width:'100%'}}/>
  <div style={{overflowX:'auto'}}><table><thead><tr><th>{en?"Action":"Acción"}</th><th>{en?"Prediction":"Predicción"}</th><th>Bonus</th><th>{en?"Index":"Índice"}</th></tr></thead><tbody>{score.map((v,i)=><tr key={i}><th>{i===0?'A':'B'}</th><td>{num(v.mean,3)}</td><td>{num(v.bonus,3)}</td><td>{num(v.total,3)}</td></tr>)}</tbody></table></div>
  <p style={{fontSize:'var(--text-sm)',color:'var(--ink-2)'}}>{en ? 'Blue point: ridge estimate; square: true parameter, visible for examining the model but unknown to the policy. Ellipses and vectors share coordinates only to visualize directions. Actions are A = (x₁, x₂) and B = (−x₂, x₁).' : "Punto azul: estimación ridge; cuadrado: parámetro verdadero, visible para examinar el modelo pero desconocido para la política. Elipses y vectores comparten coordenadas solo para visualizar direcciones. Las acciones son A = (x₁, x₂) y B = (−x₂, x₁)."}</p>
  <p style={{fontSize:'var(--text-xs)',color:'var(--ink-2)'}}>{en ? <>Linear model with θ = (0.6, 0.3), Gaussian noise standard deviation 0.15, λ = 1 and seed {SEED}. The n observations use one direction. Radius β uses the self-normalized bound with δ = 0.1 and the true norm as a known bound S; coverage is probabilistic, not guaranteed in each realization. Changing angle regenerates the experiment using the same noise sequence. Source: <a href="https://proceedings.neurips.cc/paper_files/paper/2011/file/e1d5be1c7f2f456670de3d53c7b54f4a-Paper.pdf">Abbasi-Yadkori and colleagues, 2011</a>.</> : <>Modelo lineal con θ = (0,6; 0,3), ruido normal de desviación 0,15, λ = 1 y semilla {SEED}. Las n observaciones usan una única dirección. El radio β usa la cota autonormalizada con δ = 0,1 y la norma verdadera como cota S conocida; la cobertura es probabilística, no segura en cada realización. Cambiar el ángulo regenera el experimento con la misma secuencia de ruido. Fuente: <a href="https://proceedings.neurips.cc/paper_files/paper/2011/file/e1d5be1c7f2f456670de3d53c7b54f4a-Paper.pdf">Abbasi-Yadkori y colaboradores, 2011</a>.</>}</p>
 </Widget>;
}
export default function ConfidenceEllipsoid({locale='es'}:{locale?:'es'|'en'}){const [mounted,setMounted]=useState(false);useEffect(()=>setMounted(true),[]);return mounted?<Ready locale={locale}/>:<p>{locale==='en'?'Preparing the ellipsoid.':'Preparando el elipsoide.'}</p>;}
