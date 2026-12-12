import { useState } from 'react';
import type { ImageMetadata } from 'astro';
import { Widget, Select, Readout, Player, useStepper } from '@/widgets/kit';
import sheet0 from './assets/dream-opening-0.png';
import sheet4 from './assets/dream-opening-4.png';
import sheet8 from './assets/dream-opening-8.png';
import sheet12 from './assets/dream-opening-12.png';

// Astro entrega metadatos de imagen; la declaración global de Vite tipa PNG como cadena.
const sheets={'0':sheet0,'4':sheet4,'8':sheet8,'12':sheet12} as unknown as Record<'0'|'4'|'8'|'12',ImageMetadata>;
type Opening=keyof typeof sheets;
export default function DreamReality({locale='es'}:{locale?:'es'|'en'}){
  const en=locale==='en';
  const [opening,setOpening]=useState<Opening>('4');
  const player=useStepper(16,{interval:350});
  const pos=(100*player.step/15)+'%';
  const imageStyle=(row:string)=>({
    width:'100%',aspectRatio:'1',backgroundImage:'url("'+sheets[opening].src+'")',
    backgroundSize:'1600% 200%',backgroundPosition:pos+' '+row,
    imageRendering:'pixelated' as const,border:'1px solid var(--viz-grid)',borderRadius:6,
  });
  return <Widget locale={locale} hint={en ? "The real row and reconstruction use the same recorded actions; the open-loop model receives no new images." : "La fila real y la reconstrucción usan las mismas acciones registradas; el modelo abierto no recibe imágenes nuevas."}
    onReset={()=>{setOpening('4');player.reset();}}
    controls={<><Select label={en ? "Last observation received" : "Última observación que recibe"} value={opening} onChange={v=>{setOpening(v);player.reset();}}
      options={[{value:'0',label:en?'Step 0':'Paso 0'}, {value:'4',label:en?'Step 4':'Paso 4'}, {value:'8',label:en?'Step 8':'Paso 8'}, {value:'12',label:en?'Step 12':'Paso 12'}]} />
      <Player stepper={player} label={s=>(en?'Step ':'Paso ')+s} /></>}
    readouts={<><Readout label={en ? "Regime" : "Régimen"} value={player.step<=Number(opening)?(en?'Observed':'Con observación'):(en?'Open-loop':'En lazo abierto')} />
      <Readout label={en ? "Sequence step" : "Paso de la secuencia"} value={String(player.step)} /></>}>
    <div style={{display:'grid',gridTemplateColumns:'repeat(2,minmax(0,1fr))',gap:12,padding:12}}>
      <div><div style={{color:'var(--ink-2)',marginBottom:6}}>{en?"Real environment":"Entorno real"}</div>
        <div role="img" aria-label={(en?'Real frame ':'Fotograma real ')+player.step} style={imageStyle('0%')} /></div>
      <div><div style={{color:'var(--ink-2)',marginBottom:6}}>{en?"Latent model":"Modelo latente"}</div>
        <div role="img" aria-label={(en?'Model reconstruction or prediction ':'Reconstrucción o predicción del modelo ')+player.step} style={imageStyle('100%')} /></div>
    </div>
  </Widget>;
}

