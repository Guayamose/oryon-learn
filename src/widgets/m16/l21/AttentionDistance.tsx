import { useMemo, useState } from 'react';
import { Readout, Segmented, Slider, Widget, num, useNarrow } from '@/widgets/kit';
import data from './vit-analysis.json';

type Exported = { source:string; revision:string; image_indices:number[]; distance_unit:string; short:boolean;
  distance:{pretrained:number[][];random_seed_16211:number[][]} };
const run=data as Exported;
type Mode='pretrained'|'random_seed_16211';

export default function AttentionDistance({locale='es'}:{locale?:'es'|'en'}) {
 const en=locale==='en';
  const [mode,setMode]=useState<Mode>('pretrained'),[layer,setLayer]=useState(0),[head,setHead]=useState(0);
  const narrow=useNarrow();
  const values=run.distance[mode];
  const max=useMemo(()=>Math.max(...Object.values(run.distance).flat(2)),[]);
  const chosen=values[layer];
  const selectedHead=Math.min(head,chosen.length-1);
  const mean=chosen.reduce((a,b)=>a+b,0)/chosen.length;
  const x=(l:number)=>46+l*316/Math.max(1,values.length-1);
  const y=(d:number)=>186-d*150/max;
  return <Widget layout="bottom" ariaLabel={en?"Attention distance by layer and head":"Distancia de atención por capa y cabeza"} onReset={()=>{setMode('pretrained');setLayer(0);setHead(0);}}
    hint={en?"Switch between pretrained weights and initialization, then select a layer to compare its heads.":"Cambia entre pesos preentrenados e inicialización y selecciona una capa para comparar sus cabezas."}
    controls={<><Segmented<Mode> label={en?"Weights":"Pesos"} value={mode} onChange={setMode} options={[{value:'pretrained',label:(en?"Pretrained":"Preentrenados")},{value:'random_seed_16211',label:(en?"Initialization":"Inicialización")}]}/>
      <Slider label={en?"Layer":"Capa"} min={1} max={values.length} step={1} value={layer+1} onChange={v=>setLayer(v-1)}/>
      <Slider label={en?"Head":"Cabeza"} min={1} max={chosen.length} step={1} value={selectedHead+1} onChange={v=>setHead(v-1)}/></>}
    readouts={<><Readout label={en?"Heads":"Cabezas"} value={String(chosen.length)}/><Readout label={en?"Selected head":"Cabeza seleccionada"} value={`${num(chosen[selectedHead],2)} ${run.distance_unit}`}/><Readout label={en?"Mean over heads":"Media de cabezas"} value={`${num(mean,2)} ${run.distance_unit}`}/>
      <Readout label={en?"Minimum and maximum":"Mínima y máxima"} value={`${num(Math.min(...chosen),2)} / ${num(Math.max(...chosen),2)}`}/></>}>
    <p style={{fontSize:'var(--text-sm)',color:'var(--ink-2)'}}>{en ? <>Each point is a head. The chosen layer is highlighted. Distance measures separation on the patch grid, weighted by attention and averaged over queries and images.</> : <>Cada punto es una cabeza. La capa elegida aparece resaltada. La distancia mide la separación en la rejilla de parches, ponderada por atención y promediada sobre consultas e imágenes.</>}</p>
    <svg viewBox="0 0 400 224" role="img" aria-label={en?"Distance points by layer and head":"Puntos de distancia por capa y cabeza"} style={{display:'block',width:'100%',height:'auto'}}>
      <line x1="46" y1="186" x2="362" y2="186" stroke="var(--line)"/><line x1="46" y1="36" x2="46" y2="186" stroke="var(--line)"/>
      <text x="41" y="40" textAnchor="end" fill="var(--ink-2)" fontSize={narrow?14:11}>{num(max,1)}</text><text x="41" y="190" textAnchor="end" fill="var(--ink-2)" fontSize={narrow?14:11}>0</text>
      <text x="12" y="115" transform="rotate(-90 12 115)" textAnchor="middle" fill="var(--ink-2)" fontSize={narrow?14:11}>{en ? "Distance" : "Distancia"} ({run.distance_unit})</text>
      {values.map((heads,l)=><g key={l}><text x={x(l)} y="204" textAnchor="middle" fill="var(--ink-2)" fontSize={narrow?12:10}>{l+1}</text>
        {heads.map((d,h)=><circle key={h} cx={x(l)+(h-(heads.length-1)/2)*2} cy={y(d)} r={l===layer&&h===selectedHead?5:l===layer?4:3} fill={l===layer?'var(--viz-1)':'var(--viz-2)'} stroke={l===layer&&h===selectedHead?'var(--ink)':'none'} strokeWidth="1.5" opacity={l===layer?1:.65}/>)}</g>)}
      <text x="204" y="219" textAnchor="middle" fill="var(--ink-2)" fontSize={narrow?14:11}>{en?"Layer":"Capa"}</text>
    </svg>
    <p style={{fontSize:'var(--text-xs)',color:'var(--ink-2)'}}>{en ? <>Source: {run.short ? "short" : "lab"} run with {run.source}, revision {run.revision}, on {run.image_indices.length} CIFAR test images enlarged to 224 × 224. CLS is excluded from queries and keys and the remainder is divided by the remaining mass, with a floor of 10⁻¹². The control uses this implementation’s PyTorch initialization with seed 16211; it is not a training trajectory. Horizontal point offsets within a layer improve readability and do not represent another variable. This summary does not establish causality or segmentation.</> : <>Fuente: ejecución {run.short?'corta':'del laboratorio'} con {run.source}, revisión {run.revision}, sobre {run.image_indices.length} imágenes CIFAR de test ampliadas a 224 × 224. Se excluye CLS tanto de consultas como de claves y se divide por la masa restante, con un suelo de 10⁻¹². El control usa la inicialización PyTorch de esta implementación con semilla 16211; no es una trayectoria de entrenamiento. La separación horizontal de puntos dentro de una capa facilita su lectura y no representa otra variable. Este resumen no demuestra causalidad ni segmentación.</>}</p>
  </Widget>;
}
