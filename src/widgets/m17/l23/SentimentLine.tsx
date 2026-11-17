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
export default function SentimentLine(){
 const [text,setText]=useState('the movie is not good'),r=useMemo(()=>evaluateSentiment(text),[text]);const range=Math.max(1,...r.points.map(p=>Math.abs(p.h)))*1.1,x=(h:number)=>200+170*h/range,y=(flag:number)=>flag?55:160;
 return <Widget layout="bottom" hint="Clasificador recurrente restringido entrenado en SST-2; la regla de negación del siguiente token está fijada explícitamente." onReset={()=>setText('the movie is not good')}
  controls={<label>Reseña en inglés <input value={text} onChange={e=>setText(e.target.value)} style={{width:'100%',padding:'.5rem',border:'1px solid var(--border)',borderRadius:5,background:'var(--surface)',color:'var(--ink)'}} maxLength={500}/></label>}
  readouts={<><Readout label="Probabilidad positiva" value={num(r.probability,3)}/><Readout label="Validación SST-2" value={`${model.validation_correct}/${model.validation_total}`}/></>}>
  <div style={{padding:'1rem'}}><svg viewBox="0 0 400 200" role="img" aria-label="Trayectoria de evidencia y bandera de negación" style={{width:'100%',maxWidth:650,display:'block',margin:'auto',background:'var(--surface-2)',borderRadius:8}}><line x1="25" y1="160" x2="375" y2="160" stroke="var(--axis)"/><line x1="25" y1="55" x2="375" y2="55" stroke="var(--axis)"/><polyline points={r.points.map(p=>`${x(p.h)},${y(p.flag)}`).join(' ')} fill="none" stroke="var(--viz-1)" strokeWidth="2"/>{r.points.map((p,i)=><circle key={i} cx={x(p.h)} cy={y(p.flag)} r="4" fill={p.flag?'var(--viz-2)':'var(--viz-1)'}><title>{`${p.token}: evidencia ${p.h.toFixed(3)}, negación ${p.flag}`}</title></circle>)}</svg><p>La posición horizontal es la evidencia acumulada; la fila superior indica que una negación afectará al siguiente token. Con entrada neutra el estado se multiplica por 0.995: hay una línea lenta aproximada, no infinitos puntos fijos exactos.</p><p>{r.tokens.length?`Contribuciones: ${r.points.slice(1).map((p,i)=>`${p.token} ${num(p.h-model.decay*r.points[i].h,3)}`).join(' · ')}.`:'Introduce palabras para recorrer la trayectoria.'} {r.oov.length?`Fuera del vocabulario: ${[...new Set(r.oov)].join(', ')}.`:'Sin palabras fuera del vocabulario.'}</p></div>
 </Widget>;
}
