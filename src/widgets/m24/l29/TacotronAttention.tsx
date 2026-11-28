import {useState} from 'react';
import {Widget,Select,Readout} from '@/widgets/kit';
import data from './alignment-data.json';

/** Atención medida de Tacotron2, promediada en bloques temporales para mostrarla. */
export default function TacotronAttention({ locale = 'es' }: { locale?: 'es' | 'en' }){
 const english = locale === 'en';
 const [choice,setChoice]=useState('0');const d=data[Number(choice)],W=720,H=220;
 const cw=W/d.values.length,ch=H/d.tokens.length;
 return <Widget layout="bottom" hint={english ? "Choose one of three fixed sentences. The matrix is actual Tacotron2 attention averaged over 96 time blocks; it does not predict arbitrary text behavior." : "Elige una de tres frases fijadas. La matriz es la atención real de Tacotron2, promediada en 96 bloques temporales; no predice qué ocurriría con un texto arbitrario."} onReset={()=>setChoice('0')}
  controls={<Select label={english ? "Measured sentence" : "Frase medida"} value={choice} onChange={setChoice} options={[{value:'0',label:(english ? 'Short sentence' : 'Frase breve')},{value:'1',label:(english ? 'With repetitions' : 'Con repeticiones')},{value:'2',label:(english ? 'Longer sentence' : 'Frase más larga')}]}/>}
  readouts={<><Readout label={english ? "Original frames" : "Tramas originales"} value={String(d.frames)}/><Readout label={english ? "Input symbols" : "Símbolos de entrada"} value={String(d.tokens.length)}/><Readout label={english ? "Symbols maximal in any frame" : "Símbolos con máximo en alguna trama"} value={`${d.visited} / ${d.tokens.length}`}/></>}>
  <p lang="en">{d.text}</p>
  <p>{english ? "Audio for this sentence: SpeechBrain Tacotron2 and HiFi-GAN." : "Audio de esta frase: Tacotron2 y HiFi-GAN de SpeechBrain."}</p>
  <audio key={choice} aria-label={`${english ? "Synthesized speech" : "Voz sintetizada"}: ${d.text}`} controls preload="metadata" src={`/data/m24/l29/tacotron-${choice}.wav`} style={{display:'block',width:'100%',maxWidth:480}}/>
  <p>{english ? "Columns: time; rows: normalized characters. Intensity is mean attention weight. An absent maximum does not alone demonstrate an audible omission." : "Columnas: tiempo; filas: caracteres normalizados. La intensidad es peso medio de atención. Un máximo ausente no demuestra por sí solo una omisión audible."}</p>
  <div style={{overflowX:'auto'}}><svg viewBox={`0 0 ${W} ${H}`} width="720" height="220" role="img" aria-label={`${english ? "Attention map for" : "Mapa de atención de"} ${d.text}`} style={{display:'block',background:'var(--surface-2)'}}>
   {d.values.flatMap((row,t)=>row.map((weight,i)=><rect key={`${t}-${i}`} x={t*cw} y={i*ch} width={cw+.1} height={ch+.1} fill="var(--viz-1)" opacity={weight}/>))}
  </svg></div>
  <p style={{fontSize:'.85rem',color:'var(--ink-2)'}}>{english ? "Text starts at top and ends at bottom; scroll horizontally to inspect all 96 columns on mobile." : "Inicio del texto arriba, fin abajo; desplaza horizontalmente para inspeccionar las 96 columnas en móvil."}</p>
 </Widget>;
}
