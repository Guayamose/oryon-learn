import type { Locale } from '@/lib/i18n';
import { english } from './translations';
import {useMemo,useState} from 'react';
import {Segmented, Toggle, Widget, num, rng, useNarrow} from '@/widgets/kit';
import data from './scaling-widget-data-v2.json';
import {fitPower,predict,quantile,type Fit,type LossKind} from './power-fit';

const train=data.runs.filter(x=>x.role==='fit'),holdout=data.runs.filter(x=>x.role==='holdout');
const scientific=(x:number)=>x.toExponential(2).replace('e+','e');
const round=(x:number)=>Number(x.toFixed(3));

export default function PowerLawFitter({ locale = 'es' }: { locale?: Locale } = {}){
const en = locale === 'en'; const tr = (text: string) => en ? (english[text] ?? text) : text;

 const [kind,setKind]=useState<LossKind>('least'),[withFloor,setWithFloor]=useState(false),[excluded,setExcluded]=useState<string[]>([]);
 const narrow=useNarrow();
 const included=train.filter(x=>!excluded.includes(x.id));
 const calculation=useMemo(()=>{
  const points=included.map(r=>({x:r.C,y:r.loss})),fit=fitPower(points,kind,withFloor),fits:Fit[]=[];
  if(fit){const random=rng(2011);for(let trial=0;trial<100;trial++){const sample=points.map(()=>points[random.int(0,points.length-1)]);const result=fitPower(sample,kind,withFloor);if(result)fits.push(result)}}
  return {fit,fits};
 },[kind,withFloor,excluded]);
 const {fit,fits}=calculation;
 const maxTrain=included.length?Math.max(...included.map(r=>r.C)):Math.max(...train.map(r=>r.C)),minX=Math.min(...train.map(r=>r.C)),maxX=Math.max(maxTrain*100,...train.map(r=>r.C),...holdout.map(r=>r.C));
 const logMin=Math.log10(minX),logMax=Math.log10(maxX),xs=Array.from({length:61},(_,i)=>Math.pow(10,logMin+(logMax-logMin)*i/60));
 const bands=fits.length>=20?xs.map(x=>{const predictions=fits.map(f=>predict(f,x));return {lo:quantile(predictions,.025),hi:quantile(predictions,.975)}}):[];
 const values=[...train.map(r=>r.loss),...holdout.map(r=>r.loss),...(fit?xs.map(x=>predict(fit,x)):[]),...bands.flatMap(b=>[b.lo,b.hi])].filter(v=>Number.isFinite(v)&&v>0);
 const minY=Math.min(...values),maxY=Math.max(...values),padding=Math.max(.0005,(Math.log(maxY)-Math.log(minY))*.06),logYMin=Math.log(minY)-padding,logYMax=Math.log(maxY)+padding;
 const px=(x:number)=>round(65+470*(Math.log10(x)-logMin)/(logMax-logMin));
 const py=(v:number)=>round(255-210*(Math.log(v)-logYMin)/(logYMax-logYMin));
 const line=fit?xs.map(x=>`${px(x)},${py(predict(fit,x))}`).join(' '):'';
 const polygon=bands.length?xs.map((x,i)=>`${px(x)},${py(bands[i].hi)}`).concat(xs.slice().reverse().map((x,i)=>`${px(x)},${py(bands[bands.length-1-i].lo)}`)).join(' '):'';
 const setPoint=(id:string)=>setExcluded(current=>current.includes(id)?current.filter(x=>x!==id):[...current,id]);
 const reset=()=>{setKind('least');setWithFloor(false);setExcluded([])};
 return <Widget locale={locale} layout="bottom" hint={tr("Cambia el estimador y excluye puntos para ver cómo cambia la extrapolación.")} onReset={reset} controls={<>
  <Segmented label={tr("Pérdida del ajuste")} value={kind} onChange={setKind} options={[{value:'least',label:tr("Cuadrados")},{value:'huber',label:'Huber'}]}/>
  <Toggle label={tr("Ajustar término E")} checked={withFloor} onChange={setWithFloor}/>
 </>} readouts={<><div><span>{""}{tr("Puntos de ajuste")}{""}</span><br/><strong>{included.length} / {train.length}</strong></div><div><span>{""}{tr("Exponente α")}{""}</span><br/><strong>{fit?num(fit.exponent,4):tr("No definido")}</strong></div><div><span>{""}{tr("Predicción a 10×")}{""}</span><br/><strong>{fit?num(predict(fit,maxTrain*10),5):tr("No disponible")}</strong></div><div><span>{""}{tr("Predicción a 100×")}{""}</span><br/><strong>{fit?num(predict(fit,maxTrain*100),5):tr("No disponible")}</strong></div></>}>
  <p style={{fontSize:'var(--text-sm)',color:'var(--ink-2)'}}>{""}{tr("Puntos medidos en la prueba corta de la lección: pérdida en nats/token en los mismos textos de validación frente a FLOPs estimados. Los círculos son ajustes disponibles; el rombo es un modelo mayor retenido, que nunca entra en este ajuste. Haz clic en un círculo o usa la lista inferior para excluirlo.")}{""}</p>
  <svg viewBox="0 0 570 300" role="img" aria-label={tr("Pérdida frente a cómputo en ejes logarítmicos, con predicción y modelo retenido")} style={{display:'block',width:'100%',height:'auto'}}>
   {[0,.25,.5,.75,1].map(t=>{const y=round(255-210*t),v=Math.exp(logYMin+(logYMax-logYMin)*t);return <g key={t}><line x1="65" x2="535" y1={y} y2={y} stroke="var(--line)"/><text x="58" y={y+4} textAnchor="end" fill="var(--ink-2)" fontSize={narrow?20:12}>{num(v,3)}</text></g>})}
   {bands.length>0&&<polygon points={polygon} fill="var(--viz-1)" opacity=".17"/>}
   {fit&&<polyline points={line} fill="none" stroke="var(--viz-1)" strokeWidth="3"/>}
   {train.map(r=><g key={r.id} role="button" tabIndex={0} aria-label={`${excluded.includes(r.id)?tr("Incluir"):tr("Excluir")} ${r.id}${en ? ", loss " : ", pérdida "}${num(r.loss,5)}`} onClick={()=>setPoint(r.id)} onKeyDown={e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();setPoint(r.id)}}} style={{cursor:'pointer'}}><circle cx={px(r.C)} cy={py(r.loss)} r="5" fill={excluded.includes(r.id)?'var(--surface)':'var(--viz-1)'} stroke={excluded.includes(r.id)?'var(--ink-2)':'var(--viz-1)'} strokeWidth="2"/><title>{`${r.id}: C=${scientific(r.C)}${en ? ", loss " : ", pérdida "}${num(r.loss,5)}`}</title></g>)}
   {holdout.map(r=><g key={r.id}><rect x={px(r.C)-5} y={py(r.loss)-5} width="10" height="10" transform={`rotate(45 ${px(r.C)} ${py(r.loss)})`} fill="var(--viz-2)"/><title>{`${en ? "Held-out model: " : "Modelo retenido: "}${num(r.loss,5)} nats/token`}</title></g>)}
   {[minX,maxTrain,maxTrain*10,maxTrain*100].map((v,i)=><text key={i} x={px(v)} y="276" textAnchor={i===0?'start':i===3?'end':'middle'} fill="var(--ink-2)" fontSize={narrow?17:11}>{i<2?scientific(v):i===2?'10×':'100×'}</text>)}
   <text x="300" y="297" textAnchor="middle" fill="var(--ink-2)" fontSize={narrow?18:12}>{""}{tr("FLOPs estimados · eje logarítmico")}{""}</text>
  </svg>
  <p style={{fontSize:'var(--text-sm)',color:'var(--ink-2)'}}><span style={{color:'var(--viz-1)'}}>●</span> {" "}{tr("Entrenamientos usados · círculo vacío: excluido ·")}{" "}<span style={{color:'var(--viz-2)'}}>◆</span> {" "}{tr("modelo retenido · banda: percentiles bootstrap puntuales. 10× y 100× se refieren al mayor cómputo de los puntos incluidos. El eje vertical también es logarítmico y está ampliado para mostrar diferencias pequeñas.")}{""}</p>
  <details><summary>{""}{tr("Excluir o recuperar puntos del ajuste")}{""}</summary><div style={{display:'grid',gridTemplateColumns:'repeat(auto-fit,minmax(min(100%,200px),1fr))',gap:'.3rem',marginTop:'.5rem'}}>{train.map(r=><label key={r.id} style={{fontSize:'var(--text-xs)',display:'flex',gap:'.35rem',alignItems:'center'}}><input type="checkbox" checked={!excluded.includes(r.id)} onChange={()=>setPoint(r.id)}/>{r.id} · {num(r.loss,5)}</label>)}</div></details>
  {!fit&&<p style={{fontSize:'var(--text-sm)',color:'var(--ink-2)'}}>{""}{tr("No hay suficientes valores de cómputo distintos: hacen falta al menos")}{" "}{withFloor?4:2} {" "}{tr("para esta parametrización. La predicción se desactiva.")}{""}</p>}
  {fit&&<p style={{fontSize:'var(--text-xs)',color:'var(--ink-2)'}}>{""}{tr("Ajuste L(C) = E + A(C/C₀)")}{""}<sup>−α</sup>{""}{tr(", con C₀ =")}{" "}{scientific(fit.reference)}, E = {num(fit.floor,5)}, A = {num(fit.amplitude,5)}, α = {num(fit.exponent,5)}{""}{tr(". Se minimizan residuos en log L con")}{" "}{kind==='least'?tr("cuadrados"):tr("Huber de transición 0,05")}{""}{tr("; se imponen E ≥ 0, E menor que la mínima pérdida y 0 ≤ α ≤ 3, con varias inicializaciones.")}{" "}{fit.exponent<1e-6?tr("El exponente alcanzó cero: una curva plana no identifica por separado E y A. "):''}{fit.floorBoundary?tr("E está en un límite impuesto, por lo que no está bien identificado. "):''}{""}{tr("El barrido mezcla tamaños y duraciones: un ajuste unidimensional en C no identifica por separado el efecto de N y D.")}{""}</p>}
  <p style={{fontSize:'var(--text-xs)',color:'var(--ink-2)'}}>{""}{tr("La banda usa")}{" "}{fits.length} {" "}{tr("ajustes válidos de 100 remuestras de puntos, semilla 2011, percentiles 2,5 y 97,5 en cada C; solo se dibuja con al menos 20 ajustes válidos. Trata las observaciones como intercambiables y no incluye incertidumbre por hiperparámetros o corpus; los puntos comparten una única semilla, de modo que no es una garantía de cobertura ni una validación de extrapolación.")}{""}</p>
  <p style={{fontSize:'var(--text-xs)',color:'var(--ink-2)'}}>{""}{tr("La ejecución corta usa redes diminutas y 4, 8 o 12 pasos, no la escala del experimento completo. El ajuste conjunto L(N,D) del laboratorio, distinto del ajuste en C de esta figura, congeló una predicción de")}{" "}{num(data.prediction_before_holdout,5)} {" "}{tr("nats/token antes de medir")}{" "}{holdout.length?num(holdout[0].loss,5):tr("el modelo retenido")}{""}{tr("; sus exponentes alcanzaron el límite del optimizador. Estos puntos no prueban una ley de escala ni respaldan una extrapolación de órdenes de magnitud. Los FLOPs incluyen cabeza ligada y atención densa como estimación; D cuenta exposiciones con reemplazo.")}{""}</p>
 </Widget>;
}
