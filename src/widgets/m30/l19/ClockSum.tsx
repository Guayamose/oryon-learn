import {useState} from 'react';
import {Widget,Slider,Segmented,Readout,Legend,num,r2} from '@/widgets/kit';
const P=17;
/** Algoritmo idealizado, no datos de entrenamiento. */
export default function ClockSum({locale='es'}:{locale?:'es'|'en'}){
 const en=locale==='en';
 const [a,setA]=useState(4),[b,setB]=useState(7),[count,setCount]=useState('1');
 const n=Number(count), target=(a+b)%P;
 const scores=Array.from({length:P},(_,c)=>Array.from({length:n},(_,i)=>Math.cos(2*Math.PI*(i+1)*(a+b-c)/P)).reduce((x,y)=>x+y,0));
 const others=scores.filter((_,i)=>i!==target),margin=scores[target]-Math.max(...others);
 const cx=85,cy=85,r=60;
 const endpoint=(value:number)=>{const angle=2*Math.PI*value/P;return [r2(cx+r*Math.cos(angle)),r2(cy-r*Math.sin(angle))] as const};
 return <Widget layout="bottom" hint={en ? "Change the operands or number of frequencies; height represents the trigonometric logit." : "Cambia los operandos o el número de frecuencias; la altura representa el logit trigonométrico."} onReset={()=>{setA(4);setB(7);setCount('1');}}
  controls={<><Slider label="a" min={0} max={P-1} step={1} value={a} onChange={setA}/><Slider label="b" min={0} max={P-1} step={1} value={b} onChange={setB}/><Segmented label={en ? "Frequencies k = 1, …, n" : "Frecuencias k = 1, …, n"} value={count} onChange={setCount} options={['1','2','3','4'].map(x=>({value:x,label:x}))}/></>}
  readouts={<><Readout label={en ? "Sum modulo 17" : "Suma módulo 17"} value={String(target)}/><Readout label={en ? "Margin over second output" : "Margen frente a la segunda salida"} value={num(margin,3)}/></>}>
  <div style={{padding:'1rem',display:'grid',gap:'0.8rem'}}>
   <div>{en ? "Frequency k=1 clock: addition corresponds to adding angles. Logits combine the selected frequencies." : "Reloj de la frecuencia k=1: sumar equivale a sumar ángulos. Los logits combinan las frecuencias seleccionadas."}</div>
   <Legend items={[{label:'a',color:'var(--viz-2)',kind:'line'},{label:'b',color:'var(--viz-3)',kind:'line'},{label:'a + b',color:'var(--viz-1)',kind:'line'}]}/>
   <svg viewBox="0 0 170 170" width="170" height="170" role="img" aria-label={en ? `Angles of ${a}, ${b} and their sum ${target} modulo ${P}` : `Ángulos de ${a}, ${b} y su suma ${target} módulo ${P}`} style={{maxWidth:'100%'}}><circle cx={cx} cy={cy} r={r} fill="none" stroke="var(--line)" strokeWidth="2"/>{[[a,'var(--viz-2)'],[b,'var(--viz-3)'],[target,'var(--viz-1)']].map(([value,color],i)=>{const [x,y]=endpoint(value as number);return <line key={i} x1={cx} y1={cy} x2={x} y2={y} stroke={color as string} strokeWidth={i===2?4:2} strokeDasharray={i===2?undefined:'4 3'}/>})}<circle cx={cx} cy={cy} r="3" fill="var(--ink)"/></svg>
   <div style={{display:'grid',gridTemplateColumns:'repeat(17,minmax(0,1fr))',gap:'2px',height:'90px',alignItems:'end'}}>{scores.map((v,c)=><div key={c} title={`c=${c}: ${num(v,3)}`} style={{height:`${r2(Math.max(3,100*(v+n)/(2*n)))}%`,background:c===target?'var(--viz-1)':'var(--viz-2)',minWidth:0}}/>)}</div>
   <div style={{color:'var(--ink-2)'}}>{en ? 'Bars from c=0 to 16, with linear height from −n to n; the maximum is at c=' : 'Barras de c=0 a 16, altura lineal desde −n hasta n; el máximo corresponde a c='}{target}. {en ? 'Each set includes k=1, which guarantees a unique maximum for this modulus.' : 'Cada conjunto incluye k=1, que garantiza un máximo único para este módulo.'}</div>
  </div>
 </Widget>;
}

