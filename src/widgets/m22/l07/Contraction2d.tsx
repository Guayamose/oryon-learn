import {useEffect,useState,type PointerEvent} from 'react';
import {Widget,num,r2,useNarrow} from '@/widgets/kit';

type Vec=[number,number];
const COLORS=['var(--viz-1)','var(--viz-2)','var(--viz-3)','var(--viz-4)'];
function bellman(v:Vec,gamma:number):Vec{return [Math.max(.2+gamma*v[0],gamma*v[1]),Math.max(gamma*v[0],.5+gamma*v[1])];}
function policy(v:Vec,gamma:number):[number,number]{return [.2+gamma*v[0]>=gamma*v[1]?0:1,gamma*v[0]>=.5+gamma*v[1]?0:1];}
function fixed(gamma:number):Vec{return [Math.max(.2/(1-gamma),gamma*.5/(1-gamma)),.5/(1-gamma)];}
function advance(v:Vec,gamma:number,steps:number){let current:Vec=[...v];for(let i=0;i<steps;i++)current=bellman(current,gamma);return current;}
const distance=(a:Vec,b:Vec)=>Math.max(Math.abs(a[0]-b[0]),Math.abs(a[1]-b[1]));
function Ready(){
 const [gamma,setGamma]=useState(.8),[first,setFirst]=useState<Vec>([-1,2]),[second,setSecond]=useState<Vec>([2,-1]),[steps,setSteps]=useState(0),[drag,setDrag]=useState<0|1|null>(null),narrow=useNarrow();
 const a=advance(first,gamma,steps),b=advance(second,gamma,steps),nextA=bellman(a,gamma),nextB=bellman(b,gamma),opt=fixed(gamma);
 const d=distance(a,b),nextD=distance(nextA,nextB),extent=Math.max(4,Math.ceil(opt[1]+1)),X=(v:number)=>55+350*(v+extent)/(2*extent),Y=(v:number)=>365-330*(v+extent)/(2*extent);
 const policyColor=(v:Vec)=>{const p=policy(v,gamma);return COLORS[p[0]*2+p[1]];};
 const update=(e:PointerEvent<SVGSVGElement>,which:0|1)=>{const rect=e.currentTarget.getBoundingClientRect(),sx=(e.clientX-rect.left)*460/rect.width,sy=(e.clientY-rect.top)*405/rect.height;const v:Vec=[r2(Math.max(-4,Math.min(4,(sx-55)*2*extent/350-extent))),r2(Math.max(-4,Math.min(4,(365-sy)*2*extent/330-extent)))];if(which===0)setFirst(v);else setSecond(v);setSteps(0);};
 const down=(e:PointerEvent<SVGSVGElement>)=>{const rect=e.currentTarget.getBoundingClientRect(),sx=(e.clientX-rect.left)*460/rect.width,sy=(e.clientY-rect.top)*405/rect.height;const da=Math.hypot(sx-X(a[0]),sy-Y(a[1])),db=Math.hypot(sx-X(b[0]),sy-Y(b[1]));const which=da<=db?0:1;setDrag(which);e.currentTarget.setPointerCapture(e.pointerId);update(e,which);};
 const reset=()=>{setGamma(.8);setFirst([-1,2]);setSecond([2,-1]);setSteps(0);};
 return <Widget layout="bottom" hint="Arrastra uno de los dos puntos o cambia sus coordenadas; después aplica T*." onReset={reset} readouts={<><div>Distancia actual ‖U−V‖∞<br/><strong>{num(d,4)}</strong></div><div>Distancia tras T*<br/><strong>{num(nextD,4)}</strong></div><div>Cociente respecto a γ<br/><strong>{d>1e-12?`${num(nextD/d,4)} ≤ ${num(gamma,2)}`:'Indefinido: distancia cero'}</strong></div></>}>
  <label htmlFor="contract-gamma">Descuento γ: {num(gamma,2)}</label><input id="contract-gamma" type="range" min="0" max="0.9" step="0.05" value={gamma} onChange={e=>setGamma(Number(e.target.value))} style={{width:'100%'}}/>
  <label htmlFor="contract-step">Aplicaciones de T*: {steps}</label><input id="contract-step" type="range" min="0" max="15" value={steps} onChange={e=>setSteps(Number(e.target.value))} style={{width:'100%'}}/>
  <div style={{display:'flex',gap:'.5rem',flexWrap:'wrap'}}><button type="button" disabled={steps===0} onClick={()=>setSteps(s=>s-1)}>Anterior</button><button type="button" disabled={steps===15} onClick={()=>setSteps(s=>s+1)}>Aplicar T*</button></div>
  <svg viewBox="0 0 460 405" role="img" aria-label="Dos puntos, sus imágenes por el operador óptimo y regiones de acción voraz" style={{display:'block',width:'100%',height:'auto',touchAction:'none',cursor:'crosshair'}} onPointerDown={down} onPointerMove={e=>{if(drag!==null)update(e,drag);}} onPointerUp={()=>setDrag(null)} onPointerCancel={()=>setDrag(null)}>
   {Array.from({length:24*24},(_,i)=>{const col=i%24,row=Math.floor(i/24),v:Vec=[-extent+(col+.5)*2*extent/24,-extent+(row+.5)*2*extent/24];return <rect key={i} x={55+col*350/24} y={35+(23-row)*330/24} width={350/24+.1} height={330/24+.1} fill={policyColor(v)} fillOpacity=".10"/>;})}
   <line x1={X(0)} x2={X(0)} y1="35" y2="365" stroke="var(--ink-2)"/><line x1="55" x2="405" y1={Y(0)} y2={Y(0)} stroke="var(--ink-2)"/>
   {([[a,nextA,'var(--viz-1)'],[b,nextB,'var(--viz-2)']] as [Vec,Vec,string][]).map(([v,w,color],i)=><g key={i}><line x1={X(v[0])} y1={Y(v[1])} x2={X(w[0])} y2={Y(w[1])} stroke={color} strokeWidth="3"/><circle cx={X(w[0])} cy={Y(w[1])} r="5" fill="var(--surface)" stroke={color} strokeWidth="3"/><circle cx={X(v[0])} cy={Y(v[1])} r="8" fill={color}/><text x={X(v[0])+10} y={Y(v[1])-8} fill="var(--ink)" fontSize={narrow?19:15}>{i===0?'U':'V'}</text></g>)}
   <rect x={X(opt[0])-5} y={Y(opt[1])-5} width="10" height="10" fill="var(--ink)"/><text x="58" y="27" fill="var(--ink-2)" fontSize={narrow?20:13}>valor del estado 1</text><text x="405" y="389" textAnchor="end" fill="var(--ink-2)" fontSize={narrow?20:13}>valor del estado 0</text><text x="55" y="388" fill="var(--ink-2)" fontSize={narrow?20:13}>{num(-extent,0)}</text><text x="405" y="27" textAnchor="end" fill="var(--ink-2)" fontSize={narrow?20:13}>{num(extent,0)}</text>
  </svg>
  {([['U',first,setFirst],['V',second,setSecond]] as [string,Vec,(v:Vec)=>void][]).map(([name,v,set])=><div key={name}>{[0,1].map(i=><div key={i}><label htmlFor={`contract-${name}-${i}`}>{name} inicial, estado {i}: {num(v[i],2)}</label><input id={`contract-${name}-${i}`} type="range" min="-4" max="4" step="0.1" value={v[i]} onChange={e=>{const next:Vec=[...v];next[i]=Number(e.target.value);set(next);setSteps(0);}} style={{width:'100%'}}/></div>)}</div>)}
  <div style={{display:'flex',flexWrap:'wrap',gap:'.4rem 1rem',fontSize:'var(--text-sm)',color:'var(--ink)'}}>{COLORS.map((color,i)=><span key={i}><span style={{color}}>●</span> estado 0: acción {Math.floor(i/2)}; estado 1: acción {i%2}</span>)}</div>
  <p style={{fontSize:'var(--text-sm)',color:'var(--ink-2)'}}>Círculos llenos: puntos actuales; círculos vacíos: sus imágenes; cuadrado: V*. El fondo codifica las cuatro parejas de acciones voraces en el plano. En cada estado, la acción 0 lleva al estado 0 y la acción 1 al estado 1; empates por acción 0.</p>
  <p style={{fontSize:'var(--text-xs)',color:'var(--ink-2)'}}>MDP determinista: r(0,0)=0,2, r(0,1)=0, r(1,0)=0 y r(1,1)=0,5. Por tanto T*(v)=(máx(0,2+γv₀, γv₁), máx(γv₀, 0,5+γv₁)). Su punto fijo se calcula analíticamente. La desigualdad es ‖T*U−T*V‖∞ ≤ γ‖U−V‖∞: el cociente puede ser menor, y es indefinido cuando ambos puntos coinciden. Al arrastrar se editan los puntos iniciales y se vuelve al paso 0.</p>
 </Widget>;
}
export default function Contraction2d(){const [mounted,setMounted]=useState(false);useEffect(()=>setMounted(true),[]);return mounted?<Ready/>:<p>Preparando la contracción.</p>;}
