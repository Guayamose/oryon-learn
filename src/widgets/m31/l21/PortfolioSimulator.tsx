import type { Locale } from '@/lib/i18n';
import { english } from './translations';
import { useMemo, useState } from 'react';
import { Widget, Slider, Readout, BarChart, rng } from '@/widgets/kit';

export default function PortfolioSimulator({ locale = 'es' }: { locale?: Locale } = {}){
const en = locale === 'en'; const tr = (text: string) => en ? (english[text] ?? text) : text;

 const [risky,setRisky]=useState(2);const [prob,setProb]=useState(20);const [reward,setReward]=useState(10);const [cost,setCost]=useState(1);const [detect,setDetect]=useState(70);const [falseStop,setFalseStop]=useState(10);
 const stats=useMemo(()=>{const random=rng(3121), no:number[]=[], stop:number[]=[];
  for(let i=0;i<3000;i++){let a=0,b=0;for(let j=0;j<4;j++){const p=j<risky?prob/100:0.7;const gain=j<risky?reward:2;const ok=random.uniform()<p;const signal=random.uniform()<(ok?falseStop/100:detect/100);a+=(ok?gain:0)-cost;b+=signal?-cost/2:(ok?gain:0)-cost;}no.push(a);stop.push(b);}
  return [no,stop].map(xs=>{const mean=xs.reduce((a,b)=>a+b,0)/xs.length;return {mean,variance:xs.reduce((a,b)=>a+(b-mean)**2,0)/xs.length};});
 },[risky,prob,reward,cost,detect,falseStop]);
 return <Widget locale={locale} layout="bottom" hint={tr("3.000 carteras sintéticas con semilla fija. El hito puede abandonar éxitos; recompensas y costes son unidades comparables, no predicciones reales.")} onReset={()=>{setRisky(2);setProb(20);setReward(10);setCost(1);setDetect(70);setFalseStop(10);}} controls={<><Slider label={tr("Proyectos arriesgados (de 4)")} value={risky} min={0} max={4} step={1} onChange={setRisky}/><Slider label={tr("Éxito arriesgado (%)")} value={prob} min={0} max={100} step={5} onChange={setProb}/><Slider label={tr("Recompensa arriesgada")} value={reward} min={0} max={20} step={1} onChange={setReward}/><Slider label={tr("Coste por proyecto")} value={cost} min={0} max={4} step={0.5} onChange={setCost}/><Slider label={tr("Detectar fracaso (%)")} value={detect} min={0} max={100} step={5} onChange={setDetect}/><Slider label={tr("Abandonar éxito (%)")} value={falseStop} min={0} max={100} step={5} onChange={setFalseStop}/></>} readouts={<><Readout label={tr("Varianza sin hito")} value={stats[0].variance.toFixed(2)}/><Readout label={tr("Varianza con hito")} value={stats[1].variance.toFixed(2)}/></>}>
 <BarChart data={[{label:tr("Sin abandono"),value:stats[0].mean},{label:tr("Con abandono"),value:stats[1].mean}]} y={{label:tr("Valor neto medio")}}/>
 <p>{""}{tr("Hay cuatro proyectos independientes: los seguros tienen éxito 0,7 y recompensa 2; los demás usan los controles. El hito consume la mitad del coste y solo detiene si emite señal. El resto del coste y la recompensa ocurren únicamente al continuar.")}{""}</p>
 </Widget>;
}
