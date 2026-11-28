import type { Locale } from '@/lib/i18n';
import { useState } from 'react';
import { Widget, Segmented, Readout } from '@/widgets/kit';
import results from './landscape.json';

type Length = '128'|'512'|'1024'|'4096';
/** Mapa de tiempos de una ejecución real, con empates visibles. */
export default function TuneLandscape({ locale = 'es' }: { locale?: Locale }) {
  const en = locale === 'en';
  const [length,setLength]=useState<Length>('512');
  const items=results.filter(x=>x.length===Number(length));
  const min=Math.min(...items.map(x=>x.ms));
  const max=Math.max(...items.map(x=>x.ms));
  const blocks=[...new Set(items.map(x=>x.block))];
  return <Widget layout="bottom" hint={en ? "Change the length, compare configurations, and look for ties." : "Cambia la longitud; compara configuraciones y observa los empates."} onReset={()=>setLength('512')}
    controls={<Segmented label={en ? "Columns per row" : "Columnas por fila"} value={length} onChange={setLength} options={(['128','512','1024','4096'] as Length[]).map(value=>({value,label:value}))} />}
    readouts={<><Readout label={en ? "Best recorded time" : "Mejor tiempo registrado"} value={`${(min*1000).toFixed(2)} µs`} emphasis /><Readout label={en ? "Configurations tied at the minimum" : "Configuraciones empatadas"} value={String(items.filter(x=>x.ms===min).length)} /></>}>
    <div style={{display:'grid',gridTemplateColumns:'minmax(5rem,1fr) repeat(3,minmax(0,1fr))',gap:'0.35rem',textAlign:'center',alignItems:'stretch'}}>
      <span>{en ? 'Block size' : 'Bloque'}</span>{[2,4,8].map(w=><span key={w}>{w} warps</span>)}
      {blocks.map(block=><div key={block} style={{display:'contents'}}><span>{block}</span>{[2,4,8].map(w=>{const item=items.find(x=>x.block===block&&x.warps===w)!;const level=max===min?0:(item.ms-min)/(max-min);return <span key={w} style={{minWidth:0,padding:'0.65rem 0.1rem',border:'1px solid var(--line)',borderRadius:'var(--r-sm)',background:`color-mix(in srgb, var(--viz-1) ${Math.round(15+45*level)}%, var(--surface))`,color:'var(--ink)'}}>{(item.ms*1000).toFixed(2)} µs</span>;})}</div>)}
    </div>
    <p style={{fontSize:'var(--text-xs)',color:'var(--ink-2)'}}>{en ? "More intense shading means a longer time for the selected length. These are medians from a run with 256 FP32 rows, Triton 3.6, and an RTX 3060 in WSL under shared load. The measurement resolution produces ties. The best configuration depends on the setting." : "Más intensidad indica más tiempo dentro de la longitud seleccionada. Son medianas de una ejecución con 256 filas FP32, Triton 3.6 y RTX 3060 en WSL, bajo carga compartida; la resolución observada produce empates. No identifica una configuración universal."}</p>
  </Widget>;
}
