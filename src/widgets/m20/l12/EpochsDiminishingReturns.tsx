import type { Locale } from '@/lib/i18n';
import { english } from './translations';
import {useEffect,useMemo,useState} from 'react';
import {LineChart,Slider,Widget,num} from '@/widgets/kit';

const COLORS=['var(--viz-1)','var(--viz-2)'];
const RDATA=15.4, RMODEL=5.3;
function effective(U:number,repeats:number,r:number){return U*(1-r*Math.expm1(-repeats/r));}
function prediction(C:number,U:number,epochs:number,fresh:boolean){
 const D=U*epochs,N=C/(6*D),unique=fresh?D:U,rd=fresh?0:epochs-1;
 const base=Math.min(N,.051*unique),rn=N/base-1;
 const deff=effective(unique,rd,RDATA),neff=effective(base,rn,RMODEL);
 return {N,deff,neff,L:1.87+521/neff**.35+1488/deff**.35};
}

export default function EpochsDiminishingReturns({ locale = 'es' }: { locale?: Locale } = {}){
const en = locale === 'en'; const tr = (text: string) => en ? (english[text] ?? text) : text;

 const [logU,setLogU]=useState(10),[logC,setLogC]=useState(21),[epochs,setEpochs]=useState(4),[mounted,setMounted]=useState(false);useEffect(()=>setMounted(true),[]);
 const U=10**logU,C=10**logC,chosen=prediction(C,U,epochs,false),fresh=prediction(C,U,epochs,true);
 const data=useMemo(()=>[{name:tr("Efectivos"),color:COLORS[0],points:Array.from({length:80},(_,i):[number,number]=>{const e=1+39*i/79;return [e,effective(1,e-1,RDATA)]})},{name:tr("Todos nuevos"),color:COLORS[1],points:[[1,1],[40,40]] as [number,number][] }],[locale]);
 const losses=useMemo(()=>[false,true].map((mode,i)=>({name:mode?tr("Todos nuevos"):tr("Repetidos"),color:COLORS[i],points:Array.from({length:80},(_,j):[number,number]=>{const e=1+39*j/79;return [e,prediction(C,U,e,mode).L]})})),[C,U,locale]);
 const lv=losses.flatMap(s=>s.points.map(p=>p[1])),lo=Math.min(...lv),hi=Math.max(...lv),pad=Math.max(.02,(hi-lo)*.12);
 const reset=()=>{setLogU(10);setLogC(21);setEpochs(4)};
 return <Widget locale={locale} layout="bottom" hint={tr("Cambia el corpus, el presupuesto y las épocas para separar tokens procesados de datos efectivos.")} onReset={reset} controls={<>
  <Slider label={tr("Tokens únicos log₁₀ U")} value={logU} min={8} max={11} step={.25} onChange={setLogU} format={x=>num(x,2)}/>
  <Slider label={tr("Cómputo log₁₀ C")} value={logC} min={19} max={23} step={.25} onChange={setLogC} format={x=>num(x,2)}/>
  <Slider label={tr("Épocas")} value={epochs} min={1} max={40} step={1} onChange={setEpochs} format={x=>num(x,0)}/>
 </>} readouts={<><div><span>{""}{tr("Datos efectivos / U")}{""}</span><br/><strong>{num(chosen.deff/U,2)}</strong></div><div><span>{""}{tr("N con C fijo")}{""}</span><br/><strong>{chosen.N.toExponential(3)}</strong></div><div><span>{""}{tr("Pérdida repetida / nueva")}{""}</span><br/><strong>{num(chosen.L,3)} / {num(fresh.L,3)}</strong></div></>}>
  <p style={{fontSize:'var(--text-sm)',color:'var(--ink-2)'}}>{""}{tr("Comparamos procesar e·U tokens repitiendo un corpus de U con procesar la misma cantidad de tokens distintos. En ambas curvas N=C/(6eU): al fijar cómputo, aumentar las épocas también reduce N.")}{""}</p>
  {mounted?<><LineChart series={data} x={{label:tr("épocas"),domain:[1,40]}} y={{label:tr("datos / U"),domain:[0,40]}} height={220} endDots={false} hover={false}/><LineChart series={losses} x={{label:tr("épocas"),domain:[1,40]}} y={{label:tr("pérdida predicha"),domain:[Math.max(0,lo-pad),hi+pad]}} height={230} endDots={false} hover={false}/></>:<div style={{height:450}}/>}
  <div style={{display:'flex',flexWrap:'wrap',gap:'1rem',fontSize:'var(--text-sm)'}}>{[1,4,16,40].map(e=>{const repeated=prediction(C,U,e,false),newData=prediction(C,U,e,true);return <div key={e}><strong>{e} {e===1?tr("época"):tr("épocas")}</strong><br/>D′/U: {num(repeated.deff/U,2)}<br/>{""}{tr("L repetida / nueva:")}{" "}{num(repeated.L,3)} / {num(newData.L,3)}</div>})}</div>
  <p style={{fontSize:'var(--text-xs)',color:'var(--ink-2)'}}>{""}{tr("Según el ajuste de")}{" "}<a href="https://arxiv.org/html/2305.16264#A1.E17">{""}{tr("Muennighoff y colaboradores")}{""}</a>{""}{tr(", R=e−1 y D′=U[1+15,4(1−exp(−R/15,4))]. También se corrige el exceso de parámetros: Uₙ=min(N,0,051U), Rₙ=N/Uₙ−1 y N′=Uₙ[1+5,3(1−exp(−Rₙ/5,3))]. La predicción es 1,87+521/N′^0,35+1488/D′^0,35. Para datos nuevos se sustituye U por eU y R por cero.")}{""}</p>
  <p style={{fontSize:'var(--text-xs)',color:'var(--ink-2)'}}>{""}{tr("El estudio observó diferencias pequeñas hasta unas cuatro épocas en sus experimentos. No es una garantía universal: estas curvas son la extrapolación del ajuste publicado, no entrenamientos medidos aquí; la calidad y el dominio de los datos importan.")}{""}</p>
 </Widget>;
}
