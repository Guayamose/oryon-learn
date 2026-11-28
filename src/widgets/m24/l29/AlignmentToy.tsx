import { useMemo, useState } from 'react';
import { Widget, Slider, Segmented, Readout } from '@/widgets/kit';

/** Mapa didáctico bajo una regla explícita de similitud léxica; no es un TTS entrenado. */
export default function AlignmentToy({ locale = 'es' }: { locale?: 'es' | 'en' }){
 const english = locale === 'en';
 const [text,setText]=useState('rojo rojo rojo azul');
 const [mode,setMode]=useState<'attention'|'duration'>('attention');
 const [frame,setFrame]=useState(4);
 const words=useMemo(()=>text.trim().toLocaleLowerCase('es').split(/\s+/).filter(Boolean),[text]);
 const count=words.length*3;const f=Math.min(frame,Math.max(0,count-1));
 const expected=Math.floor(f/3);const matches=words.filter(w=>w===words[expected]).length;
 const selected=words.length?(mode==='attention'?words.indexOf(words[expected]):expected):-1;
 const value=(j:number,t:number)=>{
   const target=Math.floor(t/3);
   if(mode==='duration')return Number(j===target);
   const equal=words.filter(w=>w===words[target]).length;
   const other=words.length-equal;
   return words[j]===words[target]?(other>0?0.92:1)/equal:(other>0?0.08/other:0);
 };
 return <Widget layout="bottom" hint={english ? "Try repeated words. The teaching rule distributes weight among identical words; durations are fixed at three frames per word." : "Prueba palabras repetidas. La regla didáctica reparte peso entre palabras idénticas; las duraciones se fijan a tres tramas por palabra."}
  onReset={()=>{setText('rojo rojo rojo azul');setMode('attention');setFrame(4);}}
  controls={<><label>{english ? "Sentence " : "Frase "}<input value={text} onChange={e=>setText(e.target.value)} style={{width:'100%',boxSizing:'border-box',padding:'.5rem',background:'var(--surface)',color:'var(--ink)',border:'1px solid var(--line)',borderRadius:'var(--r-xs)'}} /></label>
   <Segmented label={english ? "Rule" : "Regla"} value={mode} onChange={setMode} options={[{value:'attention',label:(english ? 'Similarity' : 'Similitud')},{value:'duration',label:(english ? 'Durations' : 'Duraciones')}]} />
   {count>1&&<Slider label={english ? "Frame" : "Trama"} value={f} min={0} max={count-1} step={1} onChange={setFrame} />}</>}
  readouts={<><Readout label={english ? "Expected index" : "Índice esperado"} value={words.length?String(expected+1):(english ? 'No text' : 'Sin texto')} />
   <Readout label={english ? "Chosen index" : "Índice elegido"} value={selected<0?(english ? 'No text' : 'Sin texto'):String(selected+1)} />
   <Readout label={english ? "Matches" : "Coincidencias"} value={String(matches||0)} /></>}>
  {words.length>0?<div style={{overflowX:'auto',padding:'1rem',minWidth:0}}>
   <div style={{display:'grid',gridTemplateColumns:`5rem repeat(${count}, 1.4rem)`,gap:2,width:'max-content'}}>
    <span />{Array.from({length:count},(_,t)=><span key={t} style={{textAlign:'center',fontSize:'.7rem',color:'var(--ink-2)'}}>{t+1}</span>)}
    {words.map((word,j)=><div key={j} style={{display:'contents'}}><span style={{fontSize:'.8rem',overflow:'hidden',textOverflow:'ellipsis'}}>{j+1}. {word}</span>{Array.from({length:count},(_,t)=><span key={t} title={`${english ? "word" : "palabra"} ${j+1}, ${english ? "frame" : "trama"} ${t+1}, ${english ? "weight" : "peso"} ${value(j,t).toFixed(2)}`} style={{height:'1.2rem',background:'var(--viz-1)',opacity:.08+.92*value(j,t),outline:t===f?'1px solid var(--ink)':'none'}} />)}</div>)}
   </div>
   <p style={{color:'var(--ink-2)',fontSize:'.85rem'}}>{english ? "Columns: frames; rows: words. Scroll horizontally to see the full grid. On ties the rule picks the first match. The outline marks the selected frame." : "Columnas: tramas; filas: palabras. Desliza horizontalmente para ver la rejilla completa. Con empates la regla escoge la primera coincidencia. El contorno marca la trama seleccionada."}</p>
  </div>:<p style={{padding:'1rem'}}>{english ? "Enter a sentence to build the grid." : "Escribe una frase para construir la rejilla."}</p>}
 </Widget>;
}
