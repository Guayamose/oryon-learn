import { useState } from 'react';
import { Widget, Slider, Segmented, Toggle, Readout, num, r2 } from '@/widgets/kit';

const cases = { abc: ['BOS','A','B','C','D','E','F','A'], xyz: ['BOS','X','Y','Z','W','V','U','X'] };
type Case = keyof typeof cases;
const softmax = (s: number[]) => {const m=Math.max(...s); const v=s.map(x=>Math.exp(x-m));const z=v.reduce((a,b)=>a+b,0);return v.map(x=>x/z);};

/** Inducción mediante dos cabezas con puntuaciones y valores definidos explícitamente. */
export default function InductionMechanism({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const [choice,setChoice] = useState<Case>('abc');
  const [beta,setBeta] = useState(10);
  const [ablate,setAblate] = useState(false);
  const [long,setLong] = useState(false);
  const source=cases[choice], tokens=long ? source : [...source.slice(0,5),source[7]], T=tokens.length;
  const previous=tokens.map((_,i)=>{const w=softmax(tokens.slice(0,i+1).map((__,j)=>j===i-1?beta:0));return tokens.map(t=>w.reduce((sum,a,j)=>sum+(tokens[j]===t?a:0),0));});
  const q=tokens[T-1];
  const scores=tokens.map((_,j)=>ablate?0:beta*previous[j][tokens.indexOf(q)]);
  const attention=softmax(scores);
  const values=tokens.map(t=>attention.reduce((sum,a,j)=>sum+(tokens[j]===t?a:0),0));
  const best=values.indexOf(Math.max(...values));
  return <Widget layout="bottom" hint={en ? "Change the length, increase sharpness, and ablate the previous head to see what happens to copying." : "Cambia la longitud, aumenta la nitidez y elimina la cabeza anterior para observar qué ocurre con la copia."} onReset={()=>{setChoice('abc');setBeta(10);setAblate(false);setLong(false);}}
    controls={<><Segmented label={en ? "Sequence" : "Secuencia"} value={choice} onChange={setChoice} options={[{value:'abc',label:'A B … A'},{value:'xyz',label:'X Y … X'}]}/><Toggle label={en ? "Add two intermediate tokens" : "Añadir dos tokens intermedios"} checked={long} onChange={setLong}/><Slider label={en ? "Attention sharpness" : "Nitidez de atención"} value={beta} min={0} max={30} step={1} onChange={setBeta}/><Toggle label={en ? "Ablate previous head" : "Eliminar cabeza anterior"} checked={ablate} onChange={setAblate}/></>}
    readouts={<><Readout label={en ? "Highest-value prediction" : "Predicción de mayor valor"} value={tokens[best]}/><Readout label={en ? "Attention to previous successor" : "Atención al sucesor anterior"} value={num(attention[2],3)} /></>}>
    <div style={{padding:'1rem',display:'grid',gap:'0.6rem'}}>
      <div style={{display:'grid',gridTemplateColumns:`repeat(${T}, minmax(0,1fr))`,gap:'0.25rem',textAlign:'center'}}>{tokens.map((t,i)=><span key={i} style={{background:'var(--surface-2)',borderRadius:'var(--r-xs)',padding:'0.5rem 0'}}>{t}</span>)}</div>
      <div style={{color:'var(--ink-2)'}}>{en ? "Most prevalent token in the first head's write:" : "Token más presente en la escritura de la primera cabeza:"}</div>
      <div style={{display:'grid',gridTemplateColumns:`repeat(${T}, minmax(0,1fr))`,gap:'0.25rem',textAlign:'center'}}>{previous.map((v,i)=><span key={i}>{ablate ? '∅' : tokens[v.indexOf(Math.max(...v))]}</span>)}</div>
      <div style={{color:'var(--ink-2)'}}>{en ? "Second-head attention from the last token:" : "Atención de la segunda cabeza desde el último token:"}</div>
      <div style={{display:'grid',gridTemplateColumns:`repeat(${T}, minmax(0,1fr))`,gap:'0.25rem',alignItems:'end',height:'6rem'}}>{attention.map((a,i)=><div key={i} style={{display:'grid',gridTemplateRows:'1fr auto',height:'100%',textAlign:'center',fontSize:'0.75rem'}}><div style={{height:'100%',display:'flex',alignItems:'end',justifyContent:'center'}}><div style={{background:'var(--viz-1)',width:'60%',height:`${r2(a*100)}%`}}/></div><span>{num(a,2)}</span></div>)}</div>
      <div style={{color:'var(--ink-2)'}}>{en ? "The first head writes a mixture of previous tokens at each position; the second queries that write and copies the token at the attended position." : "La primera cabeza escribe en cada posición una mezcla de tokens anteriores; la segunda consulta esa escritura y copia el token de la posición atendida."}</div>
    </div>
  </Widget>;
}
