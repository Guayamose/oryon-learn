import type { Locale } from '@/lib/i18n';
import { english } from './translations';
import {useEffect,useMemo,useState} from 'react';
import {LineChart,Plot,usePlot,Widget,num,rng} from '@/widgets/kit';

const budgets=[19,20,21,22,23], offsets=[-.75,-.5,-.25,0,.25,.5,.75];
const colors=['var(--viz-1)','var(--viz-2)','var(--viz-3)','var(--viz-4)','var(--viz-5)'];
function minimum(logC:number){return (Math.log10(.34*406.4/(.28*410.7))+.28*(logC-Math.log10(6)))/(.34+.28)}
function loss(logC:number,logN:number){return 1.69+406.4*10**(-.34*logN)+410.7*10**(-.28*(logC-Math.log10(6)-logN))}
function quadratic(xs:number[],ys:number[]){
 if(new Set(xs).size<3)return null;
 const m=Array.from({length:3},(_,i)=>[...Array.from({length:3},(_,j)=>xs.reduce((s,x)=>s+x**(i+j),0)),xs.reduce((s,x,k)=>s+ys[k]*x**i,0)]);
 for(let i=0;i<3;i++){let pivot=i;for(let j=i+1;j<3;j++)if(Math.abs(m[j][i])>Math.abs(m[pivot][i]))pivot=j;if(Math.abs(m[pivot][i])<1e-10)return null;[m[i],m[pivot]]=[m[pivot],m[i]];const z=m[i][i];for(let j=i;j<4;j++)m[i][j]/=z;for(let k=0;k<3;k++)if(k!==i){const z2=m[k][i];for(let j=i;j<4;j++)m[k][j]-=z2*m[i][j]}}
 const [a,b,c]=m.map(row=>row[3]),vertex=-b/(2*c);return c>0&&Number.isFinite(vertex)?{a,b,c,vertex}:null;
}
function slope(xs:number[],ys:number[]){const x=xs.reduce((a,b)=>a+b,0)/xs.length,y=ys.reduce((a,b)=>a+b,0)/ys.length,den=xs.reduce((s,v)=>s+(v-x)**2,0);return den?xs.reduce((s,v,i)=>s+(v-x)*(ys[i]-y),0)/den:null}
type Profile={C:number;center:number;xs:number[];ys:number[];fit:{a:number;b:number;c:number;vertex:number}|null;interior:boolean|null;color:string};
function ProfileMarks({profiles}:{profiles:Profile[]}){const {sx,sy}=usePlot();return <>{profiles.map(p=><g key={p.C}>{p.fit&&<path d={Array.from({length:61},(_,i)=>{const x=-.75+1.5*i/60,f=p.fit!;return `${i?'L':'M'}${sx(p.center+x)} ${sy(f.a+f.b*x+f.c*x*x)}`}).join(' ')} fill="none" stroke={p.color} strokeWidth="2"/>}{p.xs.map((x,i)=><circle key={x} cx={sx(p.center+x)} cy={sy(p.ys[i])} r="4" fill={p.color} stroke="var(--viz-surface)" strokeWidth="1"/>)}</g>)}</>}

export default function IsoflopExplorer({ locale = 'es' }: { locale?: Locale } = {}){
const en = locale === 'en'; const tr = (text: string) => en ? (english[text] ?? text) : text;

 const [chosen,setChosen]=useState([true,true,true,true,false]),[points,setPoints]=useState(()=>budgets.map(()=>offsets.map(()=>true))),[active,setActive]=useState(1),[mounted,setMounted]=useState(false);useEffect(()=>setMounted(true),[]);
 const result=useMemo(()=>{
  const profiles=budgets.flatMap((C,i)=>{if(!chosen[i])return [];const ids=offsets.map((_,k)=>k).filter(k=>points[i][k]),center=minimum(C),xs=ids.map(k=>offsets[k]),ys=xs.map(x=>loss(C,center+x)),fit=quadratic(xs,ys),interior=fit&&fit.vertex>=Math.min(...xs)&&fit.vertex<=Math.max(...xs);return [{C,center,xs,ys,fit,interior,color:colors[i]}]});
  const valid=profiles.filter(p=>p.interior&&p.fit),a=valid.length>=2?slope(valid.map(p=>p.C),valid.map(p=>p.center+p.fit!.vertex)):null;
  const random=rng(2012),resamples:number[]=[];
  if(valid.length>=2)for(let b=0;b<300;b++){const bs=valid.map(p=>{const ix=Array.from({length:p.xs.length},()=>random.int(0,p.xs.length-1)),x=ix.map(j=>p.xs[j]),y=ix.map(j=>p.ys[j]),f=quadratic(x,y);return f&&f.vertex>=Math.min(...x)&&f.vertex<=Math.max(...x)?p.center+f.vertex:null});if(bs.every(v=>v!==null)){const s=slope(valid.map(p=>p.C),bs as number[]);if(s!==null)resamples.push(s)}}
  resamples.sort((a,b)=>a-b);const interval=resamples.length>=30?[resamples[Math.floor(.025*(resamples.length-1))],resamples[Math.floor(.975*(resamples.length-1))]]:null;
  return {profiles,valid,a,interval,count:resamples.length};
 },[chosen,points]);
 const curves=result.profiles.flatMap(p=>{const observed=p.xs.map((x,i):[number,number]=>[p.center+x,p.ys[i]]);if(!p.fit)return [{name:`C=10^${p.C}${en ? ", points" : ", puntos"}`,color:p.color,points:observed}];const f=p.fit,fit=Array.from({length:51},(_,i):[number,number]=>{const x=-.75+1.5*i/50;return [p.center+x,f.a+f.b*x+f.c*x*x]});return [{name:`C=10^${p.C}${en ? ", parabola" : ", parábola"}`,color:p.color,points:fit},{name:`C=10^${p.C}${en ? ", points" : ", puntos"}`,color:p.color,points:observed}];});
 const minSeries=[{name:tr("Mínimos interiores"),color:'var(--viz-1)',points:result.valid.map(p=>[p.C,p.center+p.fit!.vertex] as [number,number])}];
 const values=curves.flatMap(s=>s.points.map(p=>p[1])),lo=values.length?Math.min(...values):0,hi=values.length?Math.max(...values):1,pad=Math.max(.05,(hi-lo)*.1);
 const toggle=(list:boolean[],set:(x:boolean[])=>void,i:number)=>set(list.map((v,j)=>j===i?!v:v));
 return <Widget locale={locale} layout="bottom" hint={tr("Quita puntos o presupuestos y comprueba si los mínimos siguen rodeados por datos.")} onReset={()=>{setChosen([true,true,true,true,false]);setPoints(budgets.map(()=>offsets.map(()=>true)));setActive(1)}} controls={<>
  <fieldset style={{border:0,padding:0,margin:0}}><legend>{""}{tr("Presupuestos log₁₀ C")}{""}</legend><div style={{display:'flex',gap:'.7rem',flexWrap:'wrap'}}>{budgets.map((c,i)=><label key={c}><input type="checkbox" checked={chosen[i]} onChange={()=>toggle(chosen,setChosen,i)}/> {c}</label>)}</div></fieldset>
  <label>{""}{tr("Editar puntos del perfil")}{" "}<select value={active} onChange={e=>setActive(Number(e.target.value))}>{budgets.map((c,i)=><option key={c} value={i}>C = 10^{c}</option>)}</select></label>
  <fieldset style={{border:0,padding:0,margin:0}}><legend>{""}{tr("Puntos relativos al óptimo analítico de este perfil, log₁₀ N")}{""}</legend><div style={{display:'flex',gap:'.7rem',flexWrap:'wrap'}}>{offsets.map((x,i)=><label key={x}><input type="checkbox" checked={points[active][i]} onChange={()=>setPoints(points.map((row,j)=>j===active?row.map((v,k)=>k===i?!v:v):row))}/> {num(x,2)}</label>)}</div></fieldset>
 </>} readouts={<><div><span>{""}{tr("Exponente ajustado")}{""}</span><br/><strong>{result.a===null?tr("Sin ajuste"):num(result.a,3)}</strong></div><div><span>{""}{tr("Bootstrap condicional 95 %")}{""}</span><br/><strong>{result.interval?`${num(result.interval[0],3)}${en ? " to " : " a "}${num(result.interval[1],3)}`:tr("No disponible")}</strong></div><div><span>{""}{tr("Réplicas válidas")}{""}</span><br/><strong>{result.count} / 300</strong></div></>}>
  <p style={{fontSize:'var(--text-sm)',color:'var(--ink-2)'}}>{""}{tr("Puntos calculados, no entrenamientos: L=1,69+406,4/N^0,34+410,7/D^0,28, D=C/(6N). Cada perfil usa siete tamaños alrededor de su óptimo analítico; líneas y puntos del mismo color corresponden al mismo presupuesto.")}{""}</p>
  <div style={{display:'flex',flexWrap:'wrap',gap:'.8rem',fontSize:'var(--text-xs)'}}>{result.profiles.map(p=><span key={p.C} style={{color:p.color}}>● C=10^{p.C}</span>)}</div>
  {mounted&&curves.length?<Plot x={[7,12]} y={[Math.max(0,lo-pad),hi+pad]} equal={false} height={270} xLabel="log₁₀ N" yLabel={tr("pérdida")} margin={{left:56,right:15,top:12,bottom:40}} ariaLabel={tr("Perfiles de pérdida y parábolas")}><ProfileMarks profiles={result.profiles}/></Plot>:null}
  {mounted&&result.valid.length>=2?<LineChart series={minSeries} x={{label:'log₁₀ C',domain:[19,23]}} y={{label:tr("log₁₀ N óptimo"),domain:[7,12]}} height={220} endDots hover={false}/>:<p>{""}{tr("Se necesitan al menos dos perfiles con mínimos interiores para ajustar el exponente.")}{""}</p>}
  <p style={{fontSize:'var(--text-xs)',color:'var(--ink-2)'}}>{""}{tr("Se ajusta una parábola por mínimos cuadrados en log₁₀ N. Se descartan parábolas no convexas y vértices fuera del rango de puntos seleccionados. El intervalo remuestrea puntos dentro de cada perfil, con semilla 2012 y 300 intentos; no incluye incertidumbre del ajuste original ni variabilidad de entrenamiento. Si faltan réplicas válidas, no se muestra intervalo. La pendiente analítica de esta ley es 0,28/(0,34+0,28)=")}{""}{num(.28/.62,3)}.</p>
  <p style={{fontSize:'var(--text-xs)',color:'var(--ink-2)'}}>{""}{tr("El modelo paramétrico y el método de perfiles están descritos por")}{" "}<a href="https://arxiv.org/html/2203.15556#S3.SS2">{""}{tr("Hoffmann y colaboradores")}{""}</a>{""}{tr(". Los perfiles publicados proceden de entrenamientos; este ejemplo sirve para estudiar el ajuste, no para reproducir sus mediciones.")}{""}</p>
 </Widget>;
}
