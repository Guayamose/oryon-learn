import { useMemo, useState } from 'react';
import { Widget, Toggle, Readout, pct } from '@/widgets/kit';

const DIGITS: Record<string,string>={'0':'cero','1':'uno','2':'dos','3':'tres','4':'cuatro','5':'cinco','6':'seis','7':'siete','8':'ocho','9':'nueve','10':'diez'};
function tokens(text:string, normalize:boolean):string[] {
  let s=text.trim();
  if(normalize) s=s.toLocaleLowerCase('es').replace(/\b\d+\b/g,n=>DIGITS[n]??n).replace(/[\p{P}\p{S}]/gu,' ');
  return s ? s.split(/\s+/) : [];
}
function alignment(ref:string[], hyp:string[]) {
  const n=ref.length,m=hyp.length;
  const d=Array.from({length:n+1},(_,i)=>Array.from({length:m+1},(_,j)=>i===0?j:j===0?i:0));
  for(let i=1;i<=n;i++)for(let j=1;j<=m;j++)d[i][j]=Math.min(d[i-1][j]+1,d[i][j-1]+1,d[i-1][j-1]+Number(ref[i-1]!==hyp[j-1]));
  let i=n,j=m,s=0,del=0,ins=0; const steps:{r:string;h:string;kind:string}[]=[];
  while(i||j){
    if(i&&j&&ref[i-1]===hyp[j-1]&&d[i][j]===d[i-1][j-1]){steps.push({r:ref[--i],h:hyp[--j],kind:'igual'});}
    else if(i&&j&&d[i][j]===d[i-1][j-1]+1){steps.push({r:ref[--i],h:hyp[--j],kind:'sustitución'});s++;}
    else if(i&&d[i][j]===d[i-1][j]+1){steps.push({r:ref[--i],h:'∅',kind:'borrado'});del++;}
    else {steps.push({r:'∅',h:hyp[--j],kind:'inserción'});ins++;}
  }
  return {d,steps:steps.reverse(),s,del,ins};
}

/** WER con trazado de una ruta óptima y normalización explícita de texto. */
export default function WerCalculator({ locale = 'es' }: { locale?: 'es' | 'en' }){
 const english = locale === 'en';
 const [ref,setRef]=useState('enciende la luz de la cocina');
 const [hyp,setHyp]=useState('enciende luz de la cocina ya');
 const [normalize,setNormalize]=useState(true);
 const r=useMemo(()=>tokens(ref,normalize),[ref,normalize]);
 const h=useMemo(()=>tokens(hyp,normalize),[hyp,normalize]);
 const result=useMemo(()=>alignment(r,h),[r,h]);
 const inputStyle={width:'100%',boxSizing:'border-box' as const,padding:'0.5rem',color:'var(--ink)',background:'var(--surface)',border:'1px solid var(--line)',borderRadius:'var(--r-xs)'};
 return <Widget layout="bottom" hint={english ? "Edit reference and hypothesis. The displayed path is one possible optimal path; WER may exceed 100%." : "Edita referencia e hipótesis. La ruta mostrada es una de las posibles rutas óptimas; la WER puede superar 100 %."}
  onReset={()=>{setRef('enciende la luz de la cocina');setHyp('enciende luz de la cocina ya');setNormalize(true);}}
  controls={<><label>{english ? "Reference " : "Referencia "}<input style={inputStyle} value={ref} onChange={e=>setRef(e.target.value)} /></label>
   <label>{english ? "Hypothesis " : "Hipótesis "}<input style={inputStyle} value={hyp} onChange={e=>setHyp(e.target.value)} /></label>
   <Toggle label={english ? "Normalize text" : "Normalizar texto"} checked={normalize} onChange={setNormalize} /></>}
  readouts={<><Readout label="WER" value={r.length?pct((result.s+result.del+result.ins)/r.length):(english ? 'Undefined' : 'Indefinida')} emphasis />
   <Readout label="S / B / I" value={`${result.s} / ${result.del} / ${result.ins}`} />
   <Readout label={english ? "Reference words" : "Palabras de referencia"} value={String(r.length)} /></>}>
  <div style={{overflowX:'auto',padding:'0.75rem',minWidth:0}}>
   <div style={{display:'flex',gap:'0.5rem',width:'max-content'}}>{result.steps.map((x,i)=><div key={i} style={{padding:'0.4rem',border:'1px solid var(--line)',borderRadius:'var(--r-xs)',minWidth:'4rem',textAlign:'center'}}><div>{x.r}</div><div>{x.h}</div><small style={{color:'var(--ink-2)'}}>{english ? ({igual:"match",sustitución:"substitution",borrado:"deletion",inserción:"insertion"} as Record<string,string>)[x.kind] : x.kind}</small></div>)}</div>
   <p style={{color:'var(--ink-2)',fontSize:'0.85rem'}}>{english ? "Top: reference. Bottom: hypothesis. Scroll horizontally if the alignment does not fit. Normalization lowercases, separates punctuation and converts digits 0 to 10 to Spanish words." : "Arriba: referencia. Abajo: hipótesis. Desplaza el alineamiento horizontalmente si no cabe. La normalización usa minúsculas, puntuación como separador y cifras 0 a 10 en palabras españolas."}</p>
   <details><summary>{english ? "Distance matrix" : "Matriz de distancias"}</summary><div style={{overflowX:'auto'}}><table style={{borderCollapse:'collapse',fontFamily:'var(--font-mono)',fontSize:'0.8rem'}}><thead><tr><th>{english ? "ref / hyp" : "ref / hip"}</th><th>∅</th>{h.map((x,i)=><th key={i} style={{padding:'0.25rem'}}>{x}</th>)}</tr></thead><tbody>{result.d.map((row,i)=><tr key={i}><th style={{padding:'0.25rem'}}>{i?r[i-1]:'∅'}</th>{row.map((v,j)=><td key={j} style={{padding:'0.25rem',textAlign:'center'}}>{v}</td>)}</tr>)}</tbody></table></div></details>
  </div>
 </Widget>;
}
