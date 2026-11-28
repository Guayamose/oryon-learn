import type { Locale } from '@/lib/i18n';
import { english } from './translations';
import {useMemo,useState} from 'react';
import {Widget,Toggle,Readout,rng} from '@/widgets/kit';

/** Naive Bayes sobre marcadores sintéticos, sin acceso a la premisa. */
export default function HypothesisOnly({ locale = 'es' }: { locale?: Locale } = {}){
const en = locale === 'en'; const tr = (text: string) => en ? (english[text] ?? text) : text;

 const [neg,setNeg]=useState(true),[generic,setGeneric]=useState(true);
 const result=useMemo(()=>{
  const gen=rng(1402);const build=(n:number)=>Array.from({length:n},(_,i)=>{const y=i%3;return {y,neg:gen.uniform()<(y===1?.85:.05),generic:gen.uniform()<(y===0?.85:.05)}});
  const train=build(600),test=build(300);const features=[...(neg?['neg' as const]:[]),...(generic?['generic' as const]:[])];
  const counts=Array.from({length:3},(_,y)=>features.map(f=>(1+train.filter(t=>t.y===y&&t[f]).length)/(2+train.filter(t=>t.y===y).length)));
  const confusion=Array.from({length:3},()=>[0,0,0]);
  for(const item of test){const logits=counts.map(row=>row.reduce((s,p,j)=>s+Math.log(item[features[j]]?p:1-p),0));const pred=logits.indexOf(Math.max(...logits));confusion[item.y][pred]++}
  return {confusion,acc:(confusion[0][0]+confusion[1][1]+confusion[2][2])/3};
 },[neg,generic]);
 return <Widget locale={locale} layout="bottom" controls={<><Toggle label={tr("Conservar marcador de negación")} checked={neg} onChange={setNeg}/><Toggle label={tr("Conservar marcador genérico")} checked={generic} onChange={setGeneric}/></>} readouts={<><Readout label={tr("Precisión solo hipótesis")} value={`${result.acc.toFixed(1)} %`}/><Readout label={tr("Azar balanceado")} value="33.3 %"/></>} onReset={()=>{setNeg(true);setGeneric(true)}} hint={tr("Datos de juguete generados por un mecanismo explícito: marcadores correlacionados con las clases, no anotaciones humanas.")}>
 <table><thead><tr><th>{""}{tr("Verdadera / predicha")}{""}</th><th>{""}{tr("Implica")}{""}</th><th>{""}{tr("Contradice")}{""}</th><th>Neutral</th></tr></thead><tbody>{result.confusion.map((row,i)=><tr key={i}><th>{[tr("Implica"),tr("Contradice"),'Neutral'][i]}</th>{row.map((v,j)=><td key={j}>{v}</td>)}</tr>)}</tbody></table><p>{""}{tr("En este mundo simulado la negación aparece con probabilidad 0.85 en contradicciones y 0.05 en las demás clases; el marcador genérico sigue el mismo patrón para implicaciones. Entrenamiento y prueba son muestras distintas y balanceadas.")}{""}</p></Widget>;
}
