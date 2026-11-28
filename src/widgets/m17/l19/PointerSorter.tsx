import {useState} from 'react';
import {Widget,Button,Slider,Readout,num} from '@/widgets/kit';
import saved from './pointer-weights.json';

const matvec=(m:number[][],v:number[])=>m.map(row=>row.reduce((sum,x,i)=>sum+x*v[i],0));
function infer(values:number[]){
  const p=saved.p,w=saved.width;
  const h=values.map(value=>Array.from({length:w},(_,j)=>Math.tanh(((value-50)/50)*p.E[0][j]+p.E[1][j])));
  let state=Array(w).fill(0) as number[];const used=new Set<number>(), indices:number[]=[], rows:number[][]=[];
  for(let t=0;t<values.length;t++){
    const ws=matvec(p.W,state), logits=h.map((item,i)=>used.has(i)?-Infinity:matvec(p.U,item).reduce((z,u,j)=>z+p.v[j]*Math.tanh(u+ws[j]),0));
    const max=Math.max(...logits), e=logits.map(v=>Math.exp(v-max)),sum=e.reduce((a,b)=>a+b,0), prob=e.map(v=>v/sum), chosen=prob.indexOf(Math.max(...prob));
    rows.push(prob);indices.push(chosen);used.add(chosen);const as=matvec(p.A,state),bh=matvec(p.B,h[chosen]);state=as.map((v,j)=>Math.tanh(v+bh[j]+p.b[j]));
  }
  return {rows,indices,ordered:indices.map(i=>values[i])};
}
export default function PointerSorter({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const tr = (es: string, en: string) => locale === 'en' ? en : es;
  const globalsEn: Record<string, string> = {};
  const [text,setText]=useState('70, 12, 49, 35'),[values,setValues]=useState([70,12,49,35]),[step,setStep]=useState(1),[status,setStatus]=useState(tr("Pesos grabados tras 10 000 pasos; inferencia real en el navegador.", "Recorded weights after 10,000 steps; real inference in the browser."));
  const result=infer(values),row=result.rows[step-1];
  function apply(){
    const parts=text.split(',').map(s=>s.trim());const parsed=parts.map(Number);
    if(parts.length<2||parts.length>12||parts.some(s=>s==='')||parsed.some(v=>!Number.isFinite(v)||Math.abs(v)>999)){setStatus(tr("Introduce entre 2 y 12 números finitos, separados por comas, entre −999 y 999.", "Enter 2 to 12 finite numbers, separated by commas, between −999 and 999."));return;}
    setValues(parsed);setStep(1);setStatus(parsed.length>6||new Set(parsed).size!==parsed.length||parsed.some(v=>v<0||v>99||!Number.isInteger(v))?tr("Inferencia real fuera de las condiciones de entrenamiento.", "Real inference outside training conditions."):tr("Inferencia real con los pesos grabados.", "Real inference with the recorded weights."));
  }
  return <Widget locale={locale} layout="bottom" hint={tr("Cada fila es una distribución sobre posiciones; las ya elegidas reciben cero.", "Each row is a distribution over positions; previously selected positions receive zero.")}
    onReset={()=>{setText('70, 12, 49, 35');setValues([70,12,49,35]);setStep(1);setStatus(tr("Pesos grabados tras 10 000 pasos; inferencia real en el navegador.", "Recorded weights after 10,000 steps; real inference in the browser."));}}
    controls={<><label>{tr("Lista ", "List ")}<input value={text} onChange={e=>setText(e.target.value)} style={{width:'100%'}}/></label><Button onClick={apply}>{tr("Ordenar con el puntero", "Sort with pointer")}</Button><Slider label={tr("Paso de salida", "Output step")} min={1} max={values.length} step={1} value={step} onChange={setStep}/></>}
    readouts={<><Readout label={tr("Índice elegido", "Selected index")} value={String(result.indices[step-1]+1)}/><Readout label={tr("Valor elegido", "Selected value")} value={String(result.ordered[step-1])}/></>}>
    <div style={{padding:'1rem'}}><p role="status">{status}</p><p><strong>{tr("Salida completa:", "Full output:")}</strong> {result.ordered.join(', ')}</p><div>{row.map((v,i)=><div key={i} style={{marginBottom:'.55rem'}}><div>{tr("Posición ", "Position ")}{i+1}{tr(", valor ", ", value ")}{values[i]}: {num(v,4)}</div><div style={{height:9,background:'var(--surface-3)'}}><div style={{height:'100%',width:`${(v*100).toFixed(3)}%`,background:'var(--viz-1)'}}/></div></div>)}</div><p>{tr("Las posiciones repetidas siguen siendo índices distintos. En entrenamiento las listas tenían entre dos y seis enteros distintos de 0 a 99.", "Repeated values remain distinct positions. Training lists contained two to six distinct integers from 0 to 99.")}</p></div>
  </Widget>;
}
