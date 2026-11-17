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
export default function DreamReality(){
  const [opening,setOpening]=useState<Opening>('4');
  const player=useStepper(16,{interval:350});
  const pos=(100*player.step/15)+'%';
  const imageStyle=(row:string)=>({
    width:'100%',aspectRatio:'1',backgroundImage:'url("'+sheets[opening].src+'")',
    backgroundSize:'1600% 200%',backgroundPosition:pos+' '+row,
    imageRendering:'pixelated' as const,border:'1px solid var(--viz-grid)',borderRadius:6,
  });
  return <Widget hint="La fila real y la reconstrucción usan las mismas acciones registradas; el modelo abierto no recibe imágenes nuevas."
    onReset={()=>{setOpening('4');player.reset();}}
    controls={<><Select label="Última observación que recibe" value={opening} onChange={v=>{setOpening(v);player.reset();}}
      options={[{value:'0',label:'Paso 0'}, {value:'4',label:'Paso 4'}, {value:'8',label:'Paso 8'}, {value:'12',label:'Paso 12'}]} />
      <Player stepper={player} label={s=>'Paso '+s} /></>}
    readouts={<><Readout label="Régimen" value={player.step<=Number(opening)?'Con observación':'En lazo abierto'} />
      <Readout label="Paso de la secuencia" value={String(player.step)} /></>}>
    <div style={{display:'grid',gridTemplateColumns:'repeat(2,minmax(0,1fr))',gap:12,padding:12}}>
      <div><div style={{color:'var(--ink-2)',marginBottom:6}}>Entorno real</div>
        <div role="img" aria-label={'Fotograma real '+player.step} style={imageStyle('0%')} /></div>
      <div><div style={{color:'var(--ink-2)',marginBottom:6}}>Modelo latente</div>
        <div role="img" aria-label={'Reconstrucción o predicción del modelo '+player.step} style={imageStyle('100%')} /></div>
    </div>
  </Widget>;
}

