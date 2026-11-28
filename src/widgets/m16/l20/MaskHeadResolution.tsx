import { useMemo, useState } from 'react';
import { Legend, Readout, Segmented, Slider, Widget, num } from '@/widgets/kit';
import { SIZE, referenceMask, sampleMask, reconstruct, compare, rasterPaths, type Resolution, type Upsampling } from './MaskResolutionModel';
import MaskRoiComparison from './MaskRoiComparison';

type ResolutionChoice='14'|'28'|'56';
const comparisonColors:Record<number,string>={1:'var(--viz-1)',2:'var(--viz-2)',3:'var(--viz-4)'};

export default function MaskResolutionExplorer({locale='es'}:{locale?:'es'|'en'}) {
 const en=locale==='en';
  const [resolution,setResolution]=useState<ResolutionChoice>('14');
  const [mode,setMode]=useState<Upsampling>('nearest');
  const [threshold,setThreshold]=useState(.5);
  const reference=useMemo(()=>referenceMask(),[]);
  const sample=useMemo(()=>sampleMask(reference,Number(resolution) as Resolution),[reference,resolution]);
  const reconstructed=useMemo(()=>reconstruct(sample,mode),[sample,mode]);
  const result=useMemo(()=>compare(reference,reconstructed,threshold),[reference,reconstructed,threshold]);
  const originalPaths=useMemo(()=>rasterPaths(reference,SIZE),[reference]);
  const samplePaths=useMemo(()=>rasterPaths(sample.values,sample.resolution),[sample]);
  const comparisonPaths=useMemo(()=>rasterPaths(result.classes,SIZE),[result]);
  const reset=()=>{setResolution('14');setMode('nearest');setThreshold(.5);};
  const panelStyle={flex:'1 1 160px',minWidth:0};
  return <><Widget layout="bottom" ariaLabel={en?"Mask resolution and reconstruction":"Resolución y reconstrucción de una máscara"} onReset={reset}
    hint={en?"Change resolution, interpolation and threshold. Compare errors against the same reference silhouette.":"Cambia la resolución, la interpolación y el umbral. Compara los errores con la misma silueta de referencia."}
    controls={<>
      <Segmented<ResolutionChoice> label={en?"Grid resolution":"Resolución de la cuadrícula"} value={resolution} onChange={setResolution} options={[{value:'14',label:'14 × 14'},{value:'28',label:'28 × 28'},{value:'56',label:'56 × 56'}]}/>
      <Segmented<Upsampling> label={en?"Reconstruction":"Reconstrucción"} value={mode} onChange={setMode} options={[{value:'nearest',label:(en?"Nearest neighbor":"Vecino cercano")},{value:'bilinear',label:(en?"Bilinear":"Bilineal")}]}/>
      <Slider label={en?"Mask threshold":"Umbral de máscara"} min={.2} max={.8} step={.05} value={threshold} onChange={setThreshold} format={value=>num(value,2)}/>
    </>}
    readouts={<>
      <Readout label="IoU" value={num(result.iou,4)} emphasis/>
      <Readout label={en?"Intersection":"Intersección"} value={String(result.tp)}/>
      <Readout label={en?"False positives":"Falsos positivos"} value={String(result.fp)}/>
      <Readout label={en?"False negatives":"Falsos negativos"} value={String(result.fn)}/>
    </>}>
    <p style={{fontSize:'var(--text-sm)',color:'var(--ink-2)'}}>{en ? <>The silhouette is an artificial geometric model of {SIZE} × {SIZE} pixels. These are not outputs of networks trained at 14, 28 or 56: all three grids are calculated from this same reference.</> : <>La silueta es un modelo geométrico artificial de {SIZE} × {SIZE} píxeles. No son salidas de redes entrenadas a 14, 28 o 56: las tres cuadrículas se calculan a partir de esta misma referencia.</>}</p>
    <div style={{display:'flex',flexWrap:'wrap',gap:12}}>
      <div style={panelStyle}>
        <p style={{fontSize:'var(--text-sm)',fontWeight:600,margin:'4px 0'}}>{en?"1. Reference":"1. Referencia"}</p>
        <svg viewBox={`0 0 ${SIZE} ${SIZE}`} role="img" aria-label={en?"Reference geometric silhouette":"Silueta geométrica de referencia"} style={{width:'100%',display:'block',imageRendering:'pixelated'}}>
          <rect width={SIZE} height={SIZE} fill="var(--surface-2)"/>
          <path d={originalPaths.get(1)} fill="var(--viz-1)"/>
        </svg>
      </div>
      <div style={panelStyle}>
        <p style={{fontSize:'var(--text-sm)',fontWeight:600,margin:'4px 0'}}>{en ? "2. Coverage per cell: " : "2. Cobertura por celda: "}{resolution} × {resolution}</p>
        <svg viewBox={`0 0 ${sample.resolution} ${sample.resolution}`} role="img" aria-label={en ? `Mask average per cell on a ${resolution} by ${resolution} grid` : `Promedio por celda de la máscara en una cuadrícula ${resolution} por ${resolution}`} style={{width:'100%',display:'block',imageRendering:'pixelated'}}>
          <rect width={sample.resolution} height={sample.resolution} fill="var(--surface-2)"/>
          {Array.from(samplePaths,([value,path])=>value>0?<path key={value} d={path} fill="var(--viz-1)" fillOpacity={value}/>:null)}
        </svg>
      </div>
      <div style={panelStyle}>
        <p style={{fontSize:'var(--text-sm)',fontWeight:600,margin:'4px 0'}}>{en?"3. Comparison after reconstruction":"3. Comparación tras reconstruir"}</p>
        <svg viewBox={`0 0 ${SIZE} ${SIZE}`} role="img" aria-label={en ? `Reconstruction versus reference: IoU ${num(result.iou,4)}` : `Comparación de la reconstrucción con la referencia: IoU ${num(result.iou,4)}`} style={{width:'100%',display:'block',imageRendering:'pixelated'}}>
          <rect width={SIZE} height={SIZE} fill="var(--surface-2)"/>
          {Array.from(comparisonPaths,([value,path])=>value>0?<path key={value} d={path} fill={comparisonColors[value]}/>:null)}
        </svg>
      </div>
    </div>
    <Legend items={[{label:(en?"Correct object":"Acierto en objeto"),color:'var(--viz-1)'},{label:(en?"False positive":"Falso positivo"),color:'var(--viz-2)'},{label:(en?"False negative":"Falso negativo"),color:'var(--viz-4)'}]}/>
    <p style={{fontSize:'var(--text-sm)',color:'var(--ink-2)'}}>{en ? <>Each cell stores the exact fraction of positive reference pixels it contains. A stronger shade indicates greater coverage. After upsampling to {SIZE} × {SIZE}, a pixel belongs to the mask if its value is at least {num(threshold,2)}. IoU = intersection / (intersection + false positives + false negatives).</> : <>Cada celda guarda la fracción exacta de píxeles positivos de la referencia que contiene. Un tono más intenso representa mayor cobertura. Tras ampliar a {SIZE} × {SIZE}, un píxel pertenece a la máscara si su valor es mayor o igual que {num(threshold,2)}. IoU = intersección / (intersección + falsos positivos + falsos negativos).</>}</p>
    <p style={{fontSize:'var(--text-xs)',color:'var(--ink-2)'}}>{en ? <>Reference blocks are averaged without overlap. Nearest neighbor replicates each cell value; bilinear interpolates between cell centers and replicates the edge. All errors are counted on the original grid. This illustrates detail loss and resampling, but coverage comes from the true mask and does not measure a learned model’s error or quality.</> : <>Los bloques de la referencia se promedian sin solaparse. Vecino cercano replica el valor de cada celda; bilineal interpola entre centros de celda y replica el borde. Todos los errores se cuentan en la cuadrícula original. Esto ilustra pérdida de detalle y remuestreo, pero la cobertura se obtiene de la máscara verdadera y no mide el error ni la calidad de un modelo aprendido.</>}</p>
  </Widget><MaskRoiComparison locale={locale}/></>;
}
