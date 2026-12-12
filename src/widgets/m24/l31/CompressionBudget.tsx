import {useState} from 'react';
import {Widget, Slider, Readout} from '@/widgets/kit';

export default function CompressionBudget({ locale = 'es' }: { locale?: 'es' | 'en' }){
 const english = locale === 'en';
 const numberLocale = english ? 'en-US' : 'es-ES';
 const [frames,setFrames]=useState(121),[time,setTime]=useState(4),[space,setSpace]=useState(8),[channels,setChannels]=useState(16);
 const temporal=1+Math.ceil((frames-1)/time),h=Math.ceil(480/space),w=Math.ceil(640/space);
 const positions=temporal*h*w,values=positions*channels;
 const fps=24, positionsPerSecond=positions/(frames/fps), scoresGiB=positions**2*2/1024**3;
 // Movimiento sintético de vaivén: cada grupo se reconstruye con su posición media.
 const motion=Array.from({length:8},(_,i)=>.5+.4*Math.sin(i*Math.PI/2));
 const reconstructed=motion.map((_,i)=>{if(i===0)return motion[0];const start=1+Math.floor((i-1)/time)*time;const group=motion.slice(start,Math.min(8,start+time));return group.reduce((a,b)=>a+b,0)/group.length;});
 return <Widget hint={english ? "The first image is encoded separately and remaining frames are padded to complete groups. The calculation assumes fp16 and excludes intermediate activations." : "La primera imagen se codifica aparte y los fotogramas restantes se rellenan hasta completar grupos. El cálculo supone fp16 y excluye activaciones intermedias."}
  onReset={()=>{setFrames(121);setTime(4);setSpace(8);setChannels(16);}}
  controls={<><Slider label={english ? "Frames" : "Fotogramas"} value={frames} min={1} max={241} step={4} onChange={setFrames}/><Slider label={english ? "Temporal compression" : "Compresión temporal"} value={time} min={1} max={8} step={1} onChange={setTime}/><Slider label={english ? "Spatial compression" : "Compresión espacial"} value={space} min={4} max={16} step={4} onChange={setSpace}/><Slider label={english ? "Channels" : "Canales"} value={channels} min={4} max={32} step={4} onChange={setChannels}/></>}
  readouts={<><Readout label={english ? "Shape time × height × width × channels" : "Forma temporal × alto × ancho × canales"} value={`${temporal} × ${h} × ${w} × ${channels}`} /><Readout label={english ? "Latent values" : "Valores latentes"} value={values.toLocaleString(numberLocale)}/><Readout label={english ? "fp16 latent" : "Latente fp16"} value={`${(values*2/1024**2).toFixed(1)} MiB`}/><Readout label={english ? "Positions/s at 24 fps" : "Posiciones/s a 24 fps"} value={positionsPerSecond.toLocaleString(numberLocale,{maximumFractionDigits:0})}/><Readout label={english ? "fp16 matrix per head" : "Matriz por cabeza fp16"} value={`${scoresGiB.toFixed(2)} GiB`}/></>}>
  <svg viewBox="0 0 440 190" role="img" aria-label={english ? "Frames compressed into a spatiotemporal latent grid" : "Fotogramas comprimidos en una rejilla latente espacio-temporal"} style={{display:'block',width:'100%',height:'auto',maxHeight:230}}>
   {[0,1,2].map(i=><g key={i}><rect x={30+i*20} y={35-i*9} width="86" height="95" rx="4" fill="var(--viz-surface)" stroke="var(--viz-1)" strokeWidth="2"/><path d={`M ${43+i*20} ${105-i*9} l 20 -30 20 15 25 -35`} fill="none" stroke="var(--viz-1)"/></g>)}
   <path d="M 155 90 H 230 M 220 82 L 230 90 L 220 98" fill="none" stroke="var(--ink-2)" strokeWidth="2"/>
   {[0,1,2].map(i=><g key={i}><rect x={260+i*18} y={38-i*9} width="80" height="85" fill="var(--viz-surface)" stroke="var(--viz-2)" strokeWidth="2"/>{[1,2,3].map(k=><g key={k}><line x1={260+i*18+k*20} y1={38-i*9} x2={260+i*18+k*20} y2={123-i*9} stroke="var(--viz-grid)"/><line x1={260+i*18} y1={38-i*9+k*21} x2={340+i*18} y2={38-i*9+k*21} stroke="var(--viz-grid)"/></g>)}</g>)}
   <text x="30" y="160" fill="var(--ink-2)" fontSize="13">{frames} {english ? "frames" : "fotogramas"}</text><text x="260" y="160" fill="var(--ink-2)" fontSize="13">{temporal} {english ? "time positions" : "posiciones en tiempo"}</text>
  </svg>
  <p style={{padding:'0 1rem',color:'var(--ink-2)'}}>{english ? "At 24 fps duration is assumed to be " : "A 24 fps se supone una duración de "}{frames}/24 {english ? "seconds. The matrix is materialized global attention: " : "segundos. La matriz corresponde a atención global materializada: "}{positions.toLocaleString(numberLocale)}² {english ? "scores per head; this is not total model memory." : "puntuaciones por cabeza; no es la memoria total del modelo."}</p>
  <svg viewBox="0 0 440 130" role="img" aria-label={english ? "Synthetic motion and temporal-averaging reconstruction" : "Movimiento sintético y reconstrucción por promedio temporal"} style={{display:'block',width:'100%',height:'auto'}}>
   <text x="8" y="20" fill="var(--ink)" fontSize="12">{english ? "Synthetic original" : "Original sintético"}</text><text x="8" y="75" fill="var(--ink)" fontSize="12">{english ? "Group average" : "Promedio por grupo"}</text>
   {[motion,reconstructed].map((row,r)=>row.map((x,i)=><g key={`${r}-${i}`}><rect x={8+i*53} y={27+r*55} width="46" height="27" fill="var(--viz-surface)" stroke="var(--viz-grid)"/><circle cx={12+i*53+x*38} cy={40+r*55} r="4" fill={r?'var(--viz-2)':'var(--viz-1)'}/></g>))}
  </svg>
  <p style={{padding:'0 1rem',color:'var(--ink-2)'}}>{english ? "Constructed example: the point moves and the second row replaces each group by its mean position, keeping the first image separate. It illustrates motion loss; it is not VAE reconstruction." : "Ejemplo construido: el punto se mueve y la segunda fila reemplaza cada grupo por su posición media, manteniendo la primera imagen aparte. Ilustra pérdida de movimiento; no es la reconstrucción de un VAE."}</p>
 </Widget>;
}
