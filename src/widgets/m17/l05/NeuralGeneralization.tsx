import { useState } from 'react';
import { Button, Readout, Widget, num, r2, rng } from '@/widgets/kit';

// Cada frase es una secuencia completa. «el perro salta» queda fuera.
const sentences=[['el','gato','duerme'],['el','perro','duerme'],['el','gato','come'],['el','perro','come'],['el','gato','salta']];
const vocab=['el','gato','perro','duerme','come','salta','EOS'];
const bos=vocab.length, embeddingSize=2, hiddenSize=4, learningRate=.2, maxSteps=1000;
type Example={context:[number,number]; target:number};
type Model={E:number[][]; W:number[][]; b:number[]; O:number[][]; c:number[]};
type Snapshot={step:number; loss:number; heldout:number; cat:[number,number]; dog:[number,number]};
type State={model:Model; history:Snapshot[]; steps:number};

const examples:Example[]=sentences.flatMap(sentence=>{
  let context:[number,number]=[bos,bos]; const output:Example[]=[];
  for(const word of [...sentence,'EOS']){const target=vocab.indexOf(word);output.push({context:[...context],target});context=[context[1],target];}
  return output;
});

function initialize():Model {
  const gen=rng(1705), rand=()=>.4*(gen.uniform()-.5);
  return {E:Array.from({length:vocab.length+1},()=>Array.from({length:embeddingSize},rand)),
    W:Array.from({length:hiddenSize},()=>Array.from({length:2*embeddingSize},rand)),b:Array(hiddenSize).fill(0),
    O:Array.from({length:vocab.length},()=>Array.from({length:hiddenSize},rand)),c:Array(vocab.length).fill(0)};
}

function forward(model:Model, context:[number,number]) {
  const input=[...model.E[context[0]],...model.E[context[1]]];
  const hidden=model.W.map((row,i)=>Math.tanh(model.b[i]+row.reduce((sum,x,j)=>sum+x*input[j],0)));
  const logits=model.O.map((row,i)=>model.c[i]+row.reduce((sum,x,j)=>sum+x*hidden[j],0));
  const maximum=Math.max(...logits), exp=logits.map(x=>Math.exp(x-maximum)), z=exp.reduce((a,b)=>a+b,0);
  return {input,hidden,probabilities:exp.map(x=>x/z)};
}

function gradients(model:Model) {
  const dE=model.E.map(row=>row.map(()=>0)),dW=model.W.map(row=>row.map(()=>0)),db=model.b.map(()=>0);
  const dO=model.O.map(row=>row.map(()=>0)),dc=model.c.map(()=>0); let loss=0;
  for(const {context,target} of examples){
    const {input,hidden,probabilities}=forward(model,context);
    loss-=Math.log(probabilities[target])/examples.length;
    const dz=probabilities.map((p,i)=>(p-Number(i===target))/examples.length);
    for(let i=0;i<vocab.length;i++){dc[i]+=dz[i];for(let j=0;j<hiddenSize;j++)dO[i][j]+=dz[i]*hidden[j];}
    for(let j=0;j<hiddenSize;j++){
      let back=0;for(let i=0;i<vocab.length;i++)back+=model.O[i][j]*dz[i];
      const dh=back*(1-hidden[j]*hidden[j]); db[j]+=dh;
      for(let z=0;z<input.length;z++){
        dW[j][z]+=dh*input[z];
        dE[context[Math.floor(z/embeddingSize)]][z%embeddingSize]+=dh*model.W[j][z];
      }
    }
  }
  return {loss,E:dE,W:dW,b:db,O:dO,c:dc};
}

function heldout(model:Model){return forward(model,[vocab.indexOf('el'),vocab.indexOf('perro')]).probabilities[vocab.indexOf('salta')];}
function snapshot(model:Model,step:number):Snapshot {
  return {step,loss:gradients(model).loss,heldout:heldout(model),
    cat:[...model.E[vocab.indexOf('gato')]] as [number,number],dog:[...model.E[vocab.indexOf('perro')]] as [number,number]};
}
function clone(model:Model):Model{return {E:model.E.map(x=>[...x]),W:model.W.map(x=>[...x]),b:[...model.b],O:model.O.map(x=>[...x]),c:[...model.c]};}
function initial():State {const model=initialize();return {model,history:[snapshot(model,0)],steps:0};}
function advance(state:State,amount:number):State {
  const model=clone(state.model),history=[...state.history];let step=state.steps;
  for(let i=0;i<amount&&step<maxSteps;i++){
    const g=gradients(model);
    for(let a=0;a<model.E.length;a++)for(let b=0;b<embeddingSize;b++)model.E[a][b]-=learningRate*g.E[a][b];
    for(let a=0;a<hiddenSize;a++){model.b[a]-=learningRate*g.b[a];for(let b=0;b<2*embeddingSize;b++)model.W[a][b]-=learningRate*g.W[a][b];}
    for(let a=0;a<vocab.length;a++){model.c[a]-=learningRate*g.c[a];for(let b=0;b<hiddenSize;b++)model.O[a][b]-=learningRate*g.O[a][b];}
    step++;if(step%10===0||i===amount-1||step===maxSteps)history.push(snapshot(model,step));
  }
  return {model,history,steps:step};
}

function kn(previous:string,word:string,discount=.5) {
  const pairs=sentences.flatMap(sentence=>{let prev='<bos>';const result:[string,string][]=[];
    for(const token of [...sentence,'EOS']){result.push([prev,token]);prev=token;}return result;});
  const row=pairs.filter(pair=>pair[0]===previous), types=new Set(pairs.map(pair=>JSON.stringify(pair)));
  const predecessors=new Set(pairs.filter(pair=>pair[1]===word).map(pair=>pair[0]));
  const continuation=predecessors.size/types.size, distinct=new Set(row.map(pair=>pair[1])).size;
  const count=row.filter(pair=>pair[1]===word).length;
  return row.length?Math.max(count-discount,0)/row.length+discount*distinct/row.length*continuation:continuation;
}

export default function NeuralGeneralization({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const tr = (es: string, en: string) => locale === 'en' ? en : es;
  const globalsEn: Record<string, string> = {};
  const [state,setState]=useState<State>(initial),last=state.history[state.history.length-1];
  const positions=state.history.flatMap(s=>[s.cat,s.dog]);
  const extent=Math.max(.1,...positions.flatMap(p=>p.map(Math.abs)))*1.15;
  const x=(v:number)=>r2(175+135*v/extent),y=(v:number)=>r2(130-105*v/extent);
  const path=(key:'cat'|'dog')=>state.history.map((s,i)=>`${i?'L':'M'}${x(s[key][0])},${y(s[key][1])}`).join(' ');
  const knValue=kn('perro','salta');
  const distance=Math.hypot(last.cat[0]-last.dog[0],last.cat[1]-last.dog[1]);
  return <Widget locale={locale} layout="bottom" ariaLabel={tr("Entrenamiento de un modelo neuronal de ventana", "Training a neural window model")} onReset={()=>setState(initial())}
    hint={tr("Entrena la red paso a paso y observa la pareja de embeddings y la probabilidad de una continuación no vista.", "Train the network step by step and observe the embedding pair and probability of an unseen continuation.")}
    controls={<div style={{display:'flex',gap:8,flexWrap:'wrap'}}><Button variant="primary" disabled={state.steps>=maxSteps} onClick={()=>setState(s=>advance(s,1))}>{tr("Un paso", "One step")}</Button><Button disabled={state.steps>=maxSteps} onClick={()=>setState(s=>advance(s,25))}>{tr("25 pasos", "25 steps")}</Button><Button disabled={state.steps>=maxSteps} onClick={()=>setState(s=>advance(s,100))}>{tr("100 pasos", "100 steps")}</Button></div>}
    readouts={<><Readout label={tr("Pasos de gradiente", "Gradient steps")} value={String(state.steps)}/><Readout label={tr("Pérdida media train (nats)", "Mean training loss (nats)")} value={num(last.loss,3)}/><Readout label={tr("Red: p(salta | el perro)", "Network: p(salta | el perro)")} value={num(last.heldout,4)} emphasis/><Readout label="KN: p(salta | perro)" value={num(knValue,4)}/><Readout label={tr("Distancia entre embeddings", "Distance between embeddings")} value={num(distance,3)}/></>}>
    <p style={{fontSize:'var(--text-sm)',color:'var(--ink-2)'}}>{tr("Cinco frases de entrenamiento: ", "Five training sentences: ")}{sentences.map(s=>`«${s.join(' ')}»`).join(', ')}{tr(". La continuación «el perro salta» no aparece. Cada frase recibe un inicio y un EOS; las cinco aportan ", ". The continuation «el perro salta» is absent. Each sentence receives a start and EOS; the five contribute ")}{examples.length} {tr(" eventos puntuados.", " scored events.")}</p>
    <svg viewBox="0 0 350 275" role="img" aria-label={(locale === 'en' ? `Two-dimensional trajectory of gato and perro. Current distance ${num(distance,3)}` : `Trayectoria de gato y perro en dos dimensiones. Distancia actual ${num(distance,3)}`)} style={{width:'100%',height:'auto',display:'block',maxWidth:560}}>
      <line x1="40" x2="310" y1="130" y2="130" stroke="var(--line)"/><line x1="175" x2="175" y1="25" y2="235" stroke="var(--line)"/>
      <path d={path('cat')} fill="none" stroke="var(--viz-1)" strokeWidth="2"/><path d={path('dog')} fill="none" stroke="var(--viz-2)" strokeWidth="2"/>
      <circle cx={x(last.cat[0])} cy={y(last.cat[1])} r="6" fill="var(--viz-1)"/><circle cx={x(last.dog[0])} cy={y(last.dog[1])} r="6" fill="var(--viz-2)"/>
      <text x="175" y="262" textAnchor="middle" fill="var(--ink-2)" fontSize="11">{tr("Primera coordenada del embedding", "First embedding coordinate")}</text><text x="4" y="16" fill="var(--ink-2)" fontSize="11">{tr("Segunda coordenada", "Second coordinate")}</text>
    </svg>
    <p style={{fontSize:'var(--text-xs)',color:'var(--ink-2)'}}><span style={{color:'var(--viz-1)'}}>●</span> {tr(" gato · ", " gato · ")}<span style={{color:'var(--viz-2)'}}>●</span> {tr(" perro. Las líneas muestran posiciones guardadas cada diez pasos y al pulsar un control. Los ejes se reescalan para contener la trayectoria.", " perro. Lines show positions saved every ten steps and when a control is pressed. Axes rescale to contain the trajectory.")}</p>
    <p style={{fontSize:'var(--text-sm)',color:'var(--ink-2)'}}>{tr("La red concatena dos embeddings de dimensión 2, aplica cuatro unidades tanh y una softmax sobre ", "The network concatenates two 2-dimensional embeddings, applies four tanh units and a softmax over ")}{vocab.length} {tr(" salidas. Cada paso usa el gradiente exacto medio de las ", " outputs. Each step uses the exact mean gradient of ")}{examples.length} {tr(" predicciones, tasa ", " predictions, learning rate ")}{num(learningRate,1)} {tr(" y semilla 1705. El bigrama interpolado KN usa los mismos pares de frases, descuento 0,5 y probabilidades de continuación; no observa «el». Son modelos y contextos distintos, no una comparación concluyente.", " and seed 1705. The interpolated KN bigram uses the same sentence pairs, discount 0.5 and continuation probabilities; it does not observe «el». These are different models and contexts, not a conclusive comparison.")}</p>
    <p style={{fontSize:'var(--text-xs)',color:'var(--ink-2)'}}>{tr("La secuencia reservada solo se consulta para inspección y no interviene en el gradiente. La pérdida de entrenamiento, la probabilidad reservada y la distancia pueden evolucionar de manera distinta; una muestra no demuestra una ventaja general ni garantiza que los vectores se acerquen.", "The held-out sequence is consulted only for inspection and does not contribute to the gradient. Training loss, held-out probability and distance may evolve differently; one sample does not demonstrate a general advantage or guarantee that vectors move closer.")}</p>
  </Widget>;
}
