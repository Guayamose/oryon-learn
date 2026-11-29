import type { Locale } from '@/lib/i18n';
import {useState} from 'react';
import {Widget,Segmented,Readout,num} from '@/widgets/kit';
import recorded from './classifier-recorded.json';

export default function AttentionIntervention({ locale = 'es' }: { locale?: Locale }) {
 const en = locale === 'en';
 const [example,setExample]=useState('statement'),[mode,setMode]=useState('original');
 const sample=recorded.samples[example==='statement'?0:1],original=sample.weights;
 const a=mode==='original'?original:mode==='reverse'?[...original].reverse():Array(original.length).fill(1/original.length);
 const logit=recorded.bias+sample.hidden.reduce((sum,h,i)=>sum+a[i]*h.reduce((v,x,j)=>v+x*recorded.head[j],0),0);
 const p=1/(1+Math.exp(-logit)),baseline=1/(1+Math.exp(-sample.logit));const maxGradient=Math.max(...sample.gradient,1e-12);
 return <Widget locale={locale} layout="bottom" hint={en ? "The BiLSTM was trained on Tatoeba to detect question marks. Real activations are recorded and the head is recomputed with intervened weights." : "El BiLSTM fue entrenado en Tatoeba para detectar el signo de interrogación. Las activaciones reales se guardan; la cabeza se recalcula con los pesos intervenidos."} onReset={()=>{setExample('statement');setMode('original')}}
  controls={<><Segmented label={en ? "Held-out sentence" : "Frase reservada"} value={example} onChange={setExample} options={[{value:'statement',label:(en ? "Statement" : 'Enunciado')},{value:'question',label:(en ? "Question" : 'Pregunta')}]}/><Segmented label={en ? "Imposed attention" : "Atención impuesta"} value={mode} onChange={setMode} options={[{value:'original',label:'Original'},{value:'reverse',label:(en ? "Reversed" : 'Invertida')},{value:'uniform',label:(en ? "Uniform" : 'Uniforme')}]}/></>}
  readouts={<><Readout label={en ? "Question probability" : "Probabilidad de pregunta"} value={num(p,4)}/><Readout label="Original" value={num(baseline,4)}/></>}>
  <div style={{padding:'1rem'}}><p lang="es">{sample.tokens.join(' ')}</p>{sample.tokens.map((token,i)=><div key={i} style={{display:'grid',gridTemplateColumns:'minmax(4rem,1fr) 3fr 4rem',alignItems:'center',gap:'.5rem',marginBottom:'.45rem'}}><span lang="es">{token}</span><div style={{height:12,background:'var(--surface-3)'}}><div style={{width:`${a[i]*100}%`,height:'100%',background:'var(--viz-1)'}}/></div><span>{num(a[i],3)}</span></div>)}<p lang={en ? 'en' : 'es'}>{en ? 'Gradient norm per token with respect to its embedding, normalized by the maximum: ' : 'Norma del gradiente por token respecto a su embedding, normalizada por el mayor: '}{sample.gradient.map((v,i)=>`${sample.tokens[i]} ${num(v/maxGradient,2)}`).join(' · ')}.</p><p>{en ? 'The intervention fixes the encoder states. Reversing weights does not change the words or establish causality. This classifier detects punctuation rather than understanding questions.' : 'La intervención mantiene fijos los estados del encoder: invertir pesos no equivale a cambiar las palabras ni demuestra causalidad. El objetivo de este clasificador es detectar puntuación, no comprender preguntas.'}</p></div>
 </Widget>;
}
