import type { Locale } from '@/lib/i18n';
import { english } from './translations';
import {useEffect,useMemo,useState} from 'react';
import {LineChart,Slider,Widget,num} from '@/widgets/kit';
import {HOFFMANN,loss,matchedSchedule,optimalOnGrid,scheduleSurrogate} from './scaling-model';

export default function KaplanChinchillaSchedule({ locale = 'es' }: { locale?: Locale } = {}){
const en = locale === 'en'; const tr = (text: string) => en ? (english[text] ?? text) : text;

 const [compute,setCompute]=useState(21),[strength,setStrength]=useState(.5),[modelLog,setModelLog]=useState(9),[mounted,setMounted]=useState(false);useEffect(()=>setMounted(true),[]);
 const C=10**compute,N=10**modelLog,D=C/(6*N),long=2e13,baseline=loss(HOFFMANN,N,D),mismatch=scheduleSurrogate(N,D,long,strength);
 const budgets=[1e20,1e21,1e22],fit=(amplitude:number)=>{const x=budgets.map(c=>Math.log10(optimalOnGrid(c,amplitude,long).N));return (x[2]-x[0])/2;};
 const fixed=optimalOnGrid(C,0,long),longOpt=optimalOnGrid(C,strength,long);
 const schedules=useMemo(()=>[{name:tr("Adaptado"),color:'var(--viz-1)',points:Array.from({length:81},(_,i):[number,number]=>[i/80,matchedSchedule(D*i/80,D)])},{name:tr("Horizonte largo"),color:'var(--viz-2)',points:Array.from({length:81},(_,i):[number,number]=>[i/80,matchedSchedule(D*i/80,long)])}],[D,locale]);
 const training=useMemo(()=>[{name:tr("Adaptado"),color:'var(--viz-1)',points:Array.from({length:77},(_,i):[number,number]=>{const t=.05+.95*i/76;return [t,scheduleSurrogate(N,D*t,D,strength)]})},{name:tr("Horizonte largo"),color:'var(--viz-2)',points:Array.from({length:77},(_,i):[number,number]=>{const t=.05+.95*i/76;return [t,scheduleSurrogate(N,D*t,long,strength)]})}],[N,D,strength,locale]);
 const losses=useMemo(()=>{const points=Array.from({length:121},(_,i)=>8+3*i/120);return [{name:tr("Adaptado"),color:'var(--viz-1)',points:points.map((x):[number,number]=>[x,scheduleSurrogate(10**x,C/(6*10**x),C/(6*10**x),strength)])},{name:tr("Horizonte largo"),color:'var(--viz-2)',points:points.map((x):[number,number]=>[x,scheduleSurrogate(10**x,C/(6*10**x),long,strength)])}];},[C,strength,locale]);
 const all=losses.flatMap(s=>s.points.map(p=>p[1])),lo=Math.min(...all),hi=Math.max(...all),margin=Math.max(.1,(hi-lo)*.12);
 const trainAll=training.flatMap(s=>s.points.map(p=>p[1])),trainLo=Math.min(...trainAll),trainHi=Math.max(...trainAll),trainMargin=Math.max(.1,(trainHi-trainLo)*.12);
 const reset=()=>{setCompute(21);setStrength(.5);setModelLog(9);};
 return <Widget locale={locale} layout="bottom" hint={tr("Compara horizontes y observa cómo cambian los óptimos del control analítico.")} onReset={reset} controls={<>
  <Slider label={tr("Cómputo log₁₀ C")} value={compute} min={20} max={22} step={.25} onChange={setCompute} format={x=>num(x,2)}/>
  <Slider label={tr("Tamaño log₁₀ N")} value={modelLog} min={8} max={11} step={.05} onChange={setModelLog} format={x=>num(x,2)}/>
  <Slider label={tr("Amplitud del efecto supuesto")} value={strength} min={0} max={1} step={.05} onChange={setStrength} format={x=>num(x,2)}/>
 </>} readouts={<><div><span>{""}{tr("N óptimo, adaptado")}{""}</span><br/><strong>{fixed.N.toExponential(2)}</strong></div><div><span>{""}{tr("N óptimo, horizonte largo")}{""}</span><br/><strong>{longOpt.N.toExponential(2)}</strong></div><div><span>{""}{tr("L al tamaño elegido")}{""}</span><br/><strong>{num(baseline,3)} / {num(mismatch,3)}</strong></div></>}>
  <p style={{fontSize:'var(--text-sm)',color:'var(--ink-2)'}}>{""}{tr("Control analítico, no entrenamientos medidos. Para el tamaño elegido, D=C/(6N): las dos primeras gráficas muestran la tasa relativa y la pérdida hipotética durante el presupuesto; la tercera compara pérdidas finales para distintos tamaños con el mismo C.")}{""}</p>
  {mounted?<><LineChart series={schedules} x={{label:tr("fracción del presupuesto de tokens"),domain:[0,1]}} y={{label:tr("tasa relativa"),domain:[0,1.1]}} height={200} endDots={false} hover={false}/><LineChart series={training} x={{label:tr("fracción del presupuesto"),domain:[.05,1]}} y={{label:tr("pérdida durante el control"),domain:[Math.max(0,trainLo-trainMargin),trainHi+trainMargin]}} height={210} endDots={false} hover={false}/><LineChart series={losses} x={{label:'log₁₀ N',domain:[8,11]}} y={{label:tr("pérdida final del control"),domain:[Math.max(0,lo-margin),hi+margin]}} height={230} endDots={false} hover={false}/></>:<div style={{height:640}}/>}
  <p style={{fontSize:'var(--text-sm)',color:'var(--ink-2)'}}>{""}{tr("Pendiente estimada de log N* frente a log C en tres presupuestos 10²⁰, 10²¹ y 10²²: adaptado")}{" "}<strong>{num(fit(0),3)}</strong>{""}{tr("; horizonte largo")}{" "}<strong>{num(fit(strength),3)}</strong>{""}{tr(". Se busca el óptimo en 121 tamaños de 10⁸ a 10¹¹: un mínimo en el borde limita la interpretación.")}{""}</p>
  <p style={{fontSize:'var(--text-xs)',color:'var(--ink-2)'}}>{""}{tr("Definimos η(t;H)=[1+cos(π min(t/H,1))]/2 y L(t)=1,69+406,4/N^0,34+410,7/t^0,28+λ(10⁹/N)^0,4 η(t;H), con H=D para el calendario adaptado y H=2·10¹³ para el largo. La curva de pérdida empieza en t=0,05D porque el término de datos diverge en cero. El último término es una penalización elegida para el ejemplo: no se deriva de la curva de aprendizaje ni reproduce un resultado experimental. Cambia el efecto supuesto y comprueba que la diferencia depende del modelo.")}{""}</p>
  <p style={{fontSize:'var(--text-xs)',color:'var(--ink-2)'}}>{""}{tr("En")}{" "}<a href="https://arxiv.org/html/2406.19146">{""}{tr("Porian y colaboradores")}{""}</a>{""}{tr(", contabilizar la última capa, ajustar warmup y ajustar hiperparámetros tuvieron un papel importante. Tras corregir cómputo y warmup, añadir descenso coseno movió el exponente aproximadamente de 0,60 a 0,57; por sí solo no resolvió la discrepancia. Esta simulación no demuestra su causa.")}{""}</p>
 </Widget>;
}
