import {useMemo,useState} from 'react';
import {Widget,Readout,num} from '@/widgets/kit';
import model from './sentiment-recorded.json';

const ids=new Map(model.vocab.map((w,i)=>[w,i]));
const neg=(w:string)=>['no','not','never'].includes(w)||w.endsWith("n't");
export function evaluateSentiment(text:string){
 const tokens=(text.toLowerCase().match(/[a-z]+(?:'[a-z]+)?|[^\p{L}\p{N}_\s]/gu)??[]).slice(0,60);let h=0,previous=false;const points:{h:number;flag:number;token:string}[]=[{h:0,flag:0,token:'inicio'}],oov:string[]=[];
 for(const word of tokens){const id=ids.get(word)??0;if(id===0)oov.push(word);const flag=neg(word),sign=flag?0:previous?-1:1;h=model.decay*h+sign*Math.tanh(model.evidence[id]);previous=flag;points.push({h,flag:flag?1:0,token:word})}
 const probability=1/(1+Math.exp(-(model.head*h+model.bias)));return {tokens,points,probability,oov};
}
export default function SentimentLine({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const tr = (es: string, en: string) => locale === 'en' ? en : es;
  const globalsEn: Record<string, string> = {};
 const [text,setText]=useState('the movie is not good'),r=useMemo(()=>evaluateSentiment(text),[text]);const range=Math.max(1,...r.points.map(p=>Math.abs(p.h)))*1.1,x=(h:number)=>200+170*h/range,y=(flag:number)=>flag?55:160;
 return <Widget locale={locale} layout="bottom" hint={tr("Clasificador recurrente restringido entrenado en SST-2; la regla de negación del siguiente token está fijada explícitamente.", "Constrained recurrent classifier trained on SST-2; the next-token negation rule is explicitly fixed.")} onReset={()=>setText('the movie is not good')}
  controls={<label>{tr("Reseña en inglés ", "English review ")}<input value={text} onChange={e=>setText(e.target.value)} style={{width:'100%',padding:'.5rem',border:'1px solid var(--border)',borderRadius:5,background:'var(--surface)',color:'var(--ink)'}} maxLength={500}/></label>}
  readouts={<><Readout label={tr("Probabilidad positiva", "Positive probability")} value={num(r.probability,3)}/><Readout label={tr("Validación SST-2", "SST-2 validation")} value={`${model.validation_correct}/${model.validation_total}`}/></>}>
  <div style={{padding:'1rem'}}><svg viewBox="0 0 400 200" role="img" aria-label={tr("Trayectoria de evidencia y bandera de negación", "Evidence trajectory and negation flag")} style={{width:'100%',maxWidth:650,display:'block',margin:'auto',background:'var(--surface-2)',borderRadius:8}}><line x1="25" y1="160" x2="375" y2="160" stroke="var(--axis)"/><line x1="25" y1="55" x2="375" y2="55" stroke="var(--axis)"/><polyline points={r.points.map(p=>`${x(p.h)},${y(p.flag)}`).join(' ')} fill="none" stroke="var(--viz-1)" strokeWidth="2"/>{r.points.map((p,i)=><circle key={i} cx={x(p.h)} cy={y(p.flag)} r="4" fill={p.flag?'var(--viz-2)':'var(--viz-1)'}><title>{(locale === 'en' ? `${p.token}: evidence ${p.h.toFixed(3)}, negation ${p.flag}` : `${p.token}: evidencia ${p.h.toFixed(3)}, negación ${p.flag}`)}</title></circle>)}</svg><p>{tr("La posición horizontal es la evidencia acumulada; la fila superior indica que una negación afectará al siguiente token. Con entrada neutra el estado se multiplica por 0.995: hay una línea lenta aproximada, no infinitos puntos fijos exactos.", "Horizontal position is accumulated evidence; the upper row indicates a negation will affect the next token. With neutral input the state is multiplied by 0.995: there is an approximate slow line, not infinitely many exact fixed points.")}</p><p>{r.tokens.length?(locale === 'en' ? `Contributions: ${r.points.slice(1).map((p,i)=>`${p.token} ${num(p.h-model.decay*r.points[i].h,3)}`).join(' · ')}.` : `Contribuciones: ${r.points.slice(1).map((p,i)=>`${p.token} ${num(p.h-model.decay*r.points[i].h,3)}`).join(' · ')}.`):tr("Introduce palabras para recorrer la trayectoria.", "Enter words to trace the trajectory.")} {r.oov.length?(locale === 'en' ? `Out of vocabulary: ${[...new Set(r.oov)].join(', ')}.` : `Fuera del vocabulario: ${[...new Set(r.oov)].join(', ')}.`):tr("Sin palabras fuera del vocabulario.", "No out-of-vocabulary words.")}</p></div>
 </Widget>;
}
