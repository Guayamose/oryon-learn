import { useEffect, useMemo, useState } from 'react';
import { LineChart, Readout, Segmented, Slider, Widget, num, type Series } from '@/widgets/kit';
import { filterPeriodic, frequencyResponse, stripe, type ImageGrid } from './lib';
import { Raster } from './Visual';

type Mode='filter'|'none';
const f=26/64;const original=stripe(f);
function asImage(row:number[]):ImageGrid{const height=row.length/4;return {width:row.length,height,values:Array.from({length:height},()=>row.map(v=>(v+1)/2)).flat()};}
export default function ScaleSpaceSlider(){
 const [sigma,setSigma]=useState(1);const [mode,setMode]=useState<Mode>('filter');const [ready,setReady]=useState(false);useEffect(()=>setReady(true),[]);
 const blurred=useMemo(()=>filterPeriodic(original,sigma),[sigma]);const sampled=(mode==='filter'?blurred:original).filter((_,i)=>i%2===0);
 const sampledAgain=(mode==='filter'?filterPeriodic(sampled,sigma):sampled).filter((_,i)=>i%2===0);
 const response=frequencyResponse(sigma,f);const alias=Math.abs(2*f-Math.round(2*f));
 const series:Series[]=[{name:'Original',color:'var(--viz-1)',points:original.map((v,i)=>[i,v])},{name:'Suavizada',color:'var(--viz-2)',points:blurred.map((v,i)=>[i,v])}];
 return <Widget layout="bottom" hint="Cambia σ y compara el muestreo con y sin prefiltro." onReset={()=>{setSigma(1);setMode('filter');}}
 controls={<><Slider label="σ local del filtro" min={0} max={2} step={.25} value={sigma} onChange={setSigma}/><Segmented<Mode> label="Antes de decimar" value={mode} onChange={setMode} options={[{value:'filter',label:'Suavizar'},{value:'none',label:'Sin filtro'}]}/></>}
 readouts={<><Readout label="Frecuencia original (ciclos/píxel)" value={num(f,5)}/><Readout label="Alias tras primer paso" value={`${num(alias,4)} ciclos/muestra`}/><Readout label="Respuesta del primer filtro" value={num(mode==='filter'?response:1,5)}/><Readout label="Dimensiones de la pirámide" value="64→32→16 muestras"/></>}>
 <p style={{color:'var(--ink-2)',fontSize:'var(--text-sm)'}}>Una textura periódica cosenoidal de frecuencia 26/64 ciclos por píxel se decima tomando muestras pares. Las imágenes comparten origen y escala de intensidad: el filtro discreto gaussiano se normaliza, se trunca a 3σ y usa extensión circular.</p>
 {ready?<><div style={{display:'grid',gridTemplateColumns:'repeat(auto-fit,minmax(130px,1fr))',gap:12}}><div>Escala suavizada, 64 muestras<Raster image={asImage(blurred)} label="Textura suavizada"/></div><div>Nivel 1, 32 muestras<Raster image={asImage(sampled)} label="Primer nivel decimado"/></div><div>Nivel 2, 16 muestras<Raster image={asImage(sampledAgain)} label="Segundo nivel decimado"/></div></div><LineChart series={series} x={{label:'Píxel original',domain:[0,63]}} y={{label:'Coseno',domain:[-1,1]}} height={220} endDots={false}/></>:<div role="status" style={{height:330}}>Preparando las escalas…</div>}
 <p style={{color:'var(--ink-2)',fontSize:'var(--text-xs)'}}>La frecuencia observada tras la primera reducción se pliega a {num(alias,4)} ciclos por nueva muestra. La respuesta mostrada conserva el signo: su módulo da la atenuación y, si es negativa, invierte la fase. Suavizar no garantiza eliminar el alias para cualquier señal. {mode==='filter'?'El segundo nivel aplica el mismo σ local en su propia malla antes de decimar; no es la escala acumulada medida en píxeles originales.':'Sin filtro se deciman directamente ambos niveles.'}</p>
 </Widget>;
}
