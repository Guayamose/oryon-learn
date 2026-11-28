import { useState } from 'react';
import { Readout, Segmented, Slider, Widget } from '@/widgets/kit';

type Level = 2 | 3 | 4 | 5;
type ObjectSize = { name:string; width:number; height:number; color:string };
const objects:ObjectSize[] = [
  {name:'Pequeño',width:32,height:32,color:'var(--viz-1)'},
  {name:'Mediano',width:112,height:112,color:'var(--viz-2)'},
  {name:'Grande',width:448,height:448,color:'var(--viz-3)'},
];
const levels:Level[]=[2,3,4,5];
const levelFor=(w:number,h:number):Level => Math.max(2,Math.min(5,Math.floor(4+Math.log2(Math.sqrt(w*h)/224)))) as Level;

export default function FpnTopDown({locale='es'}:{locale?:'es'|'en'}) {
  const en=locale==='en';
  const [level,setLevel]=useState<Level>(3), [stage,setStage]=useState(3), [size,setSize]=useState(112);
  const selected=levelFor(size,size), stride=2**level;
  const reset=()=>{setLevel(3);setStage(3);setSize(112);};
  return <Widget layout="bottom" ariaLabel={en?"FPN top-down path":"Camino descendente de una FPN"} hint={en?"Advance the flow, change level and compare assignments by size.":"Avanza el flujo, cambia de nivel y compara las asignaciones por tamaño."} onReset={reset}
    controls={<>
      <Slider label={en?"Flow stage":"Etapa del recorrido"} min={0} max={3} step={1} value={stage} onChange={setStage}/>
      <Segmented label={en?"Output level":"Nivel de salida"} value={String(level)} onChange={v=>setLevel(Number(v) as Level)} options={levels.map(v=>({value:String(v),label:`P${v}`}))}/>
      <Slider label={en?"Square RoI side in pixels":"Lado de una RoI cuadrada en píxeles"} min={16} max={512} step={8} value={size} onChange={setSize}/>
    </>}
    readouts={<><Readout label={en?"Selected level":"Nivel seleccionado"} value={`P${level}`}/><Readout label={en?"Level stride":"Stride del nivel"} value={String(stride)}/><Readout label={en?"Chosen RoI":"RoI elegida"} value={`${size} × ${size}`}/><Readout label={en?"RoI assignment":"Asignación de la RoI"} value={`P${selected}`} emphasis/></>}>
    <p style={{fontSize:'var(--text-sm)',color:'var(--ink-2)'}}>{en ? <>Schematic model: C2–C5 are bottom-up outputs; lateral arrows transform channels and the top-down path adds an upsampled version. The final convolution produces each P map. Blocks do not represent measured activations.</> : <>Modelo esquemático: C2-C5 son las salidas ascendentes; las flechas laterales transforman canales y el camino descendente suma una versión ampliada. La convolución final produce cada mapa P. Los bloques no representan activaciones medidas.</>}</p>
    <p style={{fontSize:'var(--text-sm)',color:'var(--ink-2)'}}>{en ? <>Bottom-up path: C2 to C5. Top-down path: M5 to M2 and their P maps.</> : <>Ruta ascendente: C2 a C5. Ruta descendente: M5 a M2 y sus mapas P.</>}</p>
    <svg viewBox="0 20 560 285" role="img" aria-label={en?"FPN bottom-up and top-down connection diagram":"Diagrama de conexiones ascendentes y descendentes en FPN"} style={{display:'block',width:'100%',height:'auto',maxWidth:720}}>
      {levels.map((v,i)=>{const x=80+i*120;return <g key={v}>
        <rect x={x-28} y="37" width="56" height="42" rx="5" fill="var(--surface)" stroke="var(--viz-1)" strokeWidth="2"/>
        <text x={x} y="63" textAnchor="middle" fill="var(--ink)" fontSize="20">C{v}</text>
        {i<3 && <path d={`M ${x+30} 58 H ${x+88} M ${x+82} 53 L ${x+88} 58 L ${x+82} 63`} fill="none" stroke="var(--viz-1)" strokeWidth="2" opacity={stage>=1?1:.2}/>}
        <path d={`M ${x} 82 V 188 M ${x-5} 182 L ${x} 188 L ${x+5} 182`} fill="none" stroke="var(--viz-2)" strokeWidth="2" opacity={stage>=2?1:.15}/>
        <rect x={x-28} y="194" width="56" height="42" rx="5" fill="var(--surface)" stroke={v===level?'var(--viz-3)':'var(--line)'} strokeWidth={v===level?3:1}/>
        <text x={x} y="220" textAnchor="middle" fill="var(--ink)" fontSize="20">M{v}</text>
        {i<3 && <path d={`M ${x+90} 215 H ${x+32} M ${x+38} 210 L ${x+32} 215 L ${x+38} 220`} fill="none" stroke="var(--viz-3)" strokeWidth="2" opacity={stage>=3?1:.15}/>}
        <path d={`M ${x} 237 V 261 M ${x-4} 256 L ${x} 261 L ${x+4} 256`} fill="none" stroke="var(--ink-2)" strokeWidth="1.5" opacity={stage>=3?1:.15}/>
        <rect x={x-28} y="264" width="56" height="32" rx="5" fill="var(--surface)" stroke={v===level?'var(--viz-3)':'var(--line)'} strokeWidth={v===level?3:1}/>
        <text x={x} y="285" textAnchor="middle" fill="var(--ink)" fontSize="20">P{v}</text>
      </g>})}
    </svg>
    <p style={{fontSize:'var(--text-sm)',color:'var(--ink-2)'}}>{en ? <>P6 is obtained from P5 for the RPN; the RoI head uses P2–P5. M2–M5 represent internal sums before smoothing. Top-down arrows connect those maps; a 3×3 convolution produces each P output separately. Level P{level}: stride {stride}; on a transformed 800 × 1216 image, assuming exact division, the map has {800/stride} × {1216/stride} positions. Lateral convolutions are 1×1; the figure omits channels.</> : <>P6 se obtiene de P5 para la RPN; la cabeza de RoI usa P2-P5. M2-M5 representan las sumas internas previas al suavizado. Las flechas descendentes conectan esos mapas; una convolución 3×3 produce cada salida P por separado. Nivel P{level}: stride {stride}; sobre una imagen transformada de 800 × 1216, suponiendo división exacta, el mapa tiene {800/stride} × {1216/stride} posiciones. Las laterales son 1×1; la figura omite canales.</>}</p>
    <div style={{display:'flex',gap:'0.75rem',flexWrap:'wrap',alignItems:'end'}}>
      {objects.map(o=>{const k=levelFor(o.width,o.height);return <div key={o.name} style={{border:'1px solid var(--line)',padding:'0.5rem',opacity:k===level?1:.55}}><span style={{color:o.color}}>●</span> {en ? ({"Pequeño":"Small","Mediano":"Medium","Grande":"Large"} as Record<string,string>)[o.name] : o.name}: {o.width} × {o.height} → P{k}</div>})}
    </div>
    <p style={{fontSize:'var(--text-xs)',color:'var(--ink-2)'}}>{en ? <>For the chosen RoI: raw level {Math.floor(4+Math.log2(size/224))}; after clamping to P2–P5, P{selected}. This rule applies to size in the transformed image and does not determine the anchors’ IoU labels.</> : <>Para la RoI elegida: nivel bruto {Math.floor(4+Math.log2(size/224))}; tras limitar a P2-P5, P{selected}. Esta regla se aplica al tamaño en la imagen transformada y no decide la etiqueta IoU de los anchors.</>}</p>
  </Widget>;
}
