import type { Locale } from '@/lib/i18n';
import { english } from './translations';
import {useEffect,useMemo,useState} from 'react';
import {Slider,Widget,num} from '@/widgets/kit';

type Law={c:number;b:number;t:number[];train_rmse:number;holdout_rmse:number;optimizer_success:boolean;parameters_near_bounds:string[];jacobian_condition:number|null};
type Report={domains:string[];laws:Law[];config:{quick:boolean;seed:number;mixture_steps:number};mixtures:{split:string}[]};
const files=import.meta.glob('./mixture-report.json',{eager:true,import:'default'});
const report=files['./mixture-report.json'] as Report|undefined;
const weights=(a:number,b:number):[number,number,number]=>[a,(1-a)*b,(1-a)*(1-b)];
const roundVisual=(x:number)=>Number(x.toFixed(3));
const point=(r:number[])=>({x:300*r[0]+70*r[1]+530*r[2],y:30*r[0]+390*(r[1]+r[2])});
const loss=(law:Law,r:number[])=>law.c+Math.exp(law.b+law.t[0]*r[0]+law.t[1]*r[1]);
function simplex(x:number,y:number):[number,number,number]{const a=(390-y)/360,b=(530-x-230*a)/460,c=1-a-b,v=[a,b,c].map(z=>Math.max(0,z)),s=v.reduce((x,z)=>x+z,0);return s?[v[0]/s,v[1]/s,v[2]/s]:[1/3,1/3,1/3]}
function MixtureReady({data,locale='es'}:{data:Report;locale?:Locale}){
const en = locale === 'en'; const tr = (text: string) => en ? (english[text] ?? text) : text;

 const [a,setA]=useState(1/3),[share,setShare]=useState(.5),[domain,setDomain]=useState(-1),r=weights(a,share),pred=data.laws.map(l=>loss(l,r));
 const [mounted,setMounted]=useState(false);useEffect(()=>setMounted(true),[]);
 const grid=useMemo(()=>{const z=[] as {p:{x:number;y:number};values:number[]}[];for(let i=0;i<=20;i++)for(let j=0;j<=20-i;j++){const r=[i/20,j/20,1-(i+j)/20];z.push({p:point(r),values:data.laws.map(l=>loss(l,r))})}return z},[data]);
 const selected=(v:number[])=>domain<0?v.reduce((s,x)=>s+x,0)/v.length:v[domain],all=grid.map(x=>selected(x.values)),lo=Math.min(...all),hi=Math.max(...all),pareto=grid.filter(p=>!grid.some(q=>q!==p&&q.values.every((x,i)=>x<=p.values[i])&&q.values.some((x,i)=>x<p.values[i])));
 const triangles=useMemo(()=>{const cells=[] as number[][][];for(let i=0;i<20;i++)for(let j=0;j<20-i;j++){const v=(x:number,y:number)=>[x/20,y/20,1-(x+y)/20];cells.push([v(i,j),v(i+1,j),v(i,j+1)]);if(i+j<19)cells.push([v(i+1,j),v(i+1,j+1),v(i,j+1)])}return cells},[]);
 const apply=(w:number[])=>{setA(w[0]);setShare(w[0]>=1?.5:w[1]/(1-w[0]))};
 const move=(e:React.PointerEvent<SVGSVGElement>)=>{const svg=e.currentTarget,ctm=svg.getScreenCTM();if(!ctm)return;const pt=new DOMPoint(e.clientX,e.clientY).matrixTransform(ctm.inverse());apply(simplex(pt.x,pt.y))};
 const p=point(r),maxPred=Math.max(...pred,1e-9);
 return <Widget locale={locale} layout="bottom" hint={tr("Arrastra la mezcla o usa los controles para explorar compromisos de pérdida.")} onReset={()=>{setA(1/3);setShare(.5);setDomain(-1)}} controls={<>
  <Slider label={`${en ? "Weight of " : "Peso de "}${data.domains[0]}`} value={a} min={0} max={1} step={.01} onChange={setA} format={x=>`${num(100*x,1)} %`}/>
  <Slider label={`${en ? "Fraction of " : "Fracción de "}${data.domains[1]}${en ? " in the remainder" : " en el resto"}`} value={share} min={0} max={1} step={.01} onChange={setShare} format={x=>`${num(100*x,1)} %`}/>
  <label>{""}{tr("Color del mapa")}{" "}<select value={domain} onChange={e=>setDomain(Number(e.target.value))}><option value={-1}>{""}{tr("Media uniforme de dominios")}{""}</option>{data.domains.map((n,i)=><option key={n} value={i}>{n}</option>)}</select></label>
 </>} readouts={<>{data.domains.map((n,i)=><div key={n}><span>{n}</span><br/><strong>{num(100*r[i],1)} %</strong></div>)}</>}>
  <p style={{fontSize:'var(--text-sm)',color:'var(--ink-2)'}}>{""}{tr("Cada vértice asigna todo el entrenamiento a un dominio. El color muestra la pérdida predicha por el ajuste medido; los puntos pequeños son mezclas no dominadas entre una malla discreta, no una garantía del frente continuo.")}{""}</p>
  {mounted?<><svg viewBox="0 0 600 445" role="img" aria-label={tr("Símplex de proporciones; usa los dos deslizadores para cambiar la mezcla")} style={{width:'100%',maxWidth:600,display:'block',margin:'0 auto',touchAction:'none'}} onPointerDown={e=>{e.currentTarget.setPointerCapture(e.pointerId);move(e)}} onPointerMove={e=>{if(e.buttons)move(e)}}>
   {triangles.map((cell,i)=>{const mid=cell[0].map((_,j)=>(cell[0][j]+cell[1][j]+cell[2][j])/3),v=selected(data.laws.map(l=>loss(l,mid))),shade=roundVisual(hi>lo?Math.max(0,Math.min(100,100*(v-lo)/(hi-lo))):50);return <polygon key={i} points={cell.map(x=>{const p=point(x);return `${p.x},${p.y}`}).join(' ')} fill={`color-mix(in srgb, var(--viz-2) ${shade}%, var(--viz-1))`}/>})}
   <path d="M300 30 L70 390 L530 390 Z" fill="none" stroke="var(--ink)" strokeWidth="2"/>
   {pareto.map((v,i)=><circle key={i} cx={v.p.x} cy={v.p.y} r="2.6" fill="var(--viz-surface)"/>)}
   <circle cx={p.x} cy={p.y} r="8" fill="var(--viz-3)" stroke="var(--ink)" strokeWidth="2"/>
   <text x="300" y="20" textAnchor="middle" fill="var(--ink)" fontSize="17">{data.domains[0]}</text><text x="70" y="416" textAnchor="middle" fill="var(--ink)" fontSize="17">{data.domains[1]}</text><text x="530" y="416" textAnchor="middle" fill="var(--ink)" fontSize="17">{data.domains[2]}</text>
  </svg>
  <p style={{fontSize:'var(--text-xs)',color:'var(--ink-2)'}}>{""}{tr("Escala de color:")}{" "}{num(lo,3)} {en ? 'to' : 'a'} {num(hi,3)} {" "}{tr("nats/token. La media usa igual peso en los tres dominios de validación, distinto de ponderar por las proporciones de entrenamiento.")}{""}</p>
  <div style={{display:'grid',gap:'.4rem'}}>{data.domains.map((name,i)=>{const condition=data.laws[i].jacobian_condition;return <div key={name}><span>{name}: {num(pred[i],3)} {" "}{tr("nats/token; RMSE retenido")}{" "}{num(data.laws[i].holdout_rmse,4)}; κ₂(J) {typeof condition==='number'&&Number.isFinite(condition)?condition.toExponential(2):tr("no finito")}</span><div style={{background:'var(--surface-2)',height:8}}><div style={{height:'100%',width:`${roundVisual(100*pred[i]/maxPred)}%`,background:`var(--viz-${i+1})`}}/></div></div>})}</div></>:<div style={{minHeight:360,fontSize:'var(--text-sm)',color:'var(--ink-2)'}}>{""}{tr("Preparando la visualización de la mezcla.")}{""}</div>}
  <p style={{fontSize:'var(--text-xs)',color:'var(--ink-2)'}}>{""}{tr("Ley ajustada por dominio: Lᵢ=cᵢ+exp(bᵢ+tᵢ₁r₁+tᵢ₂r₂), r₃=1−r₁−r₂. Los coeficientes usan las proporciones realizadas, no las solicitadas. Ejecución")}{" "}{data.config.quick?tr("reducida"):tr("completa")} {" "}{tr("con semilla")}{" "}{data.config.seed}, {data.config.mixture_steps} {" "}{tr("pasos por mezcla,")}{" "}{data.mixtures.filter(x=>x.split==='fit').length} {" "}{tr("mezclas de ajuste y")}{" "}{data.mixtures.filter(x=>x.split==='holdout').length} {" "}{tr("reservadas. El vértice puro del tercer dominio se reserva para evaluar; partes del mapa pueden quedar fuera de la región convexa del ajuste y son extrapolaciones. Los colores son predicciones, no mediciones directas en cada punto; el experimento no demuestra transferencia a modelos grandes.")}{""}</p>
  {data.laws.some(x=>x.parameters_near_bounds.length>0)&&<p style={{fontSize:'var(--text-sm)',color:'var(--ink)'}}>{""}{tr("Advertencia: algún parámetro alcanzó un límite del ajuste; sus coeficientes no identifican una relación fiable.")}{""}</p>}
  <p style={{fontSize:'var(--text-xs)',color:'var(--ink-2)'}}>{""}{tr("κ₂(J) es la razón entre valores singulares mayor y menor del jacobiano sin normalizar. Una condición muy alta indica sensibilidad y posible falta de identificación de parámetros; depende de su escala y no hay un umbral universal. La convergencia y un RMSE pequeño no garantizan coeficientes estables.")}{""}</p>
 </Widget>;
}
export default function MixtureSimplex({ locale = 'es' }: { locale?: Locale } = {}){
const en = locale === 'en'; const tr = (text: string) => en ? (english[text] ?? text) : text;
if(!report)return <p>{""}{tr("El ajuste de la ley de mezcla está pendiente de la ejecución y validación de los modelos pequeños.")}{""}</p>;if(report.domains?.length!==3||report.laws?.length!==3||report.laws.some(x=>!x.optimizer_success||![x.c,x.b,...x.t,x.holdout_rmse].every(Number.isFinite)))return <p>{""}{tr("El ajuste de mezcla no es válido o no ha convergido; no se muestran predicciones.")}{""}</p>;return <MixtureReady locale={locale} data={report}/>}
