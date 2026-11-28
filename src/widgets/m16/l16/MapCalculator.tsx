import { useMemo, useState } from 'react';
import { Legend, Readout, Slider, Widget, num, pct, r2 } from '@/widgets/kit';
import { ap101, detections, evaluate, truths, type Box } from './MapCalculatorModel';

const px = (x:number) => r2(48+264*x), py = (y:number) => r2(176-144*y);
const rect = (b:Box) => ({x:b[0],y:b[1],width:b[2]-b[0],height:b[3]-b[1]});

export default function MapCalculator({locale='es'}:{locale?:'es'|'en'}) {
  const en=locale==='en';
  const [threshold,setThreshold] = useState(.5), [count,setCount] = useState(1);
  const rows = useMemo(()=>evaluate(threshold),[threshold]);
  const visible = rows.slice(0,count), current=visible.at(-1), image=current?.detection.image ?? 0;
  const interpolated=Array.from({length:101},(_,j)=>visible.reduce((p,row)=>row.recall >= j/100 ? Math.max(p,row.precision) : p,0));
  const raw=visible.map(row=>`${px(row.recall)},${py(row.precision)}`).join(' ');
  const reset=()=>{setThreshold(.5);setCount(1);};
  return <Widget layout="bottom" hint={en?"Advance through detections and change IoU to repeat matching.":"Avanza por las detecciones y cambia el IoU para repetir el emparejamiento."} onReset={reset}
    controls={<>
      <Slider label={en?"Detections processed":"Detecciones procesadas"} min={0} max={detections.length} step={1} value={count} onChange={setCount}/>
      <Slider label={en?"Minimum IoU threshold":"Umbral mínimo de IoU"} min={.5} max={.95} step={.05} value={threshold} onChange={v=>setThreshold(Math.round(v*100)/100)}/>
    </>}
    readouts={<>
      <Readout label={en?"True positives":"Verdaderos positivos"} value={String(current?.tp ?? 0)}/>
      <Readout label={en?"False positives":"Falsos positivos"} value={String(current?.fp ?? 0)}/>
      <Readout label={en?"Precision":"Precisión"} value={current ? pct(current.precision,1) : (en?"No detections":"Sin detecciones")} />
      <Readout label={en?"Recall":"Exhaustividad"} value={pct(current?.recall ?? 0,1)}/>
      <Readout label={en?"Partial AP, 101 points":"AP parcial, 101 puntos"} value={pct(ap101(visible),2)} emphasis/>
      <Readout label={en?"AP with all detections":"AP con todas las detecciones"} value={pct(ap101(rows),2)}/>
    </>}>
    <p style={{fontSize:'var(--text-sm)',color:'var(--ink-2)'}}>{en ? <>Explicit geometric example: six objects of one class in two images and ten detections sorted by score. Each object admits one detection. The current detection is the solid box; dashed boxes are annotations.</> : <>Ejemplo geométrico explícito: seis objetos de una clase en dos imágenes y diez detecciones ordenadas por puntuación. Cada objeto admite una sola detección. La detección actual es la caja continua; las discontinuas son anotaciones.</>}</p>
    <div style={{display:'flex',flexWrap:'wrap',gap:24}}>
      <div style={{flex:'1 1 260px',minWidth:0}}>
        <strong style={{fontSize:'var(--text-sm)'}}>{en ? "Image " : "Imagen "}{image+1} · {current ? current.detection.id : (en?"no detection processed":"ninguna detección procesada")}</strong>
        <svg viewBox="-8 -8 116 116" role="img" aria-label={en ? `Annotated boxes and current detection for image ${image+1}` : `Cajas anotadas y detección actual de la imagen ${image+1}`} style={{display:'block',width:'100%',height:'auto',maxWidth:310,margin:'8px auto'}}>
          <rect x="0" y="0" width="100" height="100" fill="var(--surface-2)" stroke="var(--line)"/>
          {truths.filter(gt=>gt.image===image).map(gt=><g key={gt.id}><rect {...rect(gt.box)} fill="none" stroke="var(--ink-2)" strokeWidth="1" strokeDasharray="3 2"/><text x={gt.box[0]+1} y={Math.max(4,gt.box[1]-1)} fontSize="5" fill="var(--ink)">{gt.id}</text></g>)}
          {current && <rect {...rect(current.detection.box)} fill="none" stroke={current.match?'var(--viz-1)':'var(--viz-2)'} strokeWidth="2"/>}
        </svg>
        <Legend items={[{label:(en?"Annotation":"Anotación"),color:'var(--ink-2)'},{label:(en?"True positive":"Verdadero positivo"),color:'var(--viz-1)'},{label:(en?"False positive":"Falso positivo"),color:'var(--viz-2)'}]}/>
        <p style={{fontSize:'var(--text-xs)',color:'var(--ink-2)'}}>{en ? <>{current ? `${current.detection.id}, score ${num(current.detection.score,2)}: ${current.match ? `matched to ${current.match} at IoU ${num(current.iou,3)}` : `unmatched; maximum IoU with any annotation ${num(current.iou,3)}`}.` : "No detection has been processed yet."}</> : <>{current ? `${current.detection.id}, puntuación ${num(current.detection.score,2)}: ${current.match ? `se asigna a ${current.match} con IoU ${num(current.iou,3)}` : `sin asignación; IoU máximo con cualquier anotación ${num(current.iou,3)}`}.` : 'Aún no se ha procesado ninguna detección.'}</>}</p>
      </div>
      <div style={{flex:'1 1 260px',minWidth:0}}>
        <strong style={{fontSize:'var(--text-sm)'}}>{en?"Precision versus recall":"Precisión frente a exhaustividad"}</strong>
        <svg viewBox="0 0 340 210" role="img" aria-label={en?"Precision-recall curve and 101 interpolated levels":"Curva de precisión y exhaustividad y 101 niveles interpolados"} style={{display:'block',width:'100%',height:'auto',maxWidth:420}}>
          {[0,.5,1].map(v=><g key={v}><line x1={px(0)} x2={px(1)} y1={py(v)} y2={py(v)} stroke="var(--line)"/><text x="41" y={py(v)+4} textAnchor="end" fontSize="11" fill="var(--ink-2)">{num(v,1)}</text><text x={px(v)} y="192" textAnchor="middle" fontSize="11" fill="var(--ink-2)">{num(v,1)}</text></g>)}
          {interpolated.map((p,i)=><line key={i} x1={px(i/100)} x2={px(i/100)} y1={py(p)} y2={py(0)} stroke="var(--viz-1)" strokeWidth="1.5" opacity="0.35"/>)}
          {visible.length>0 && <polyline points={raw} fill="none" stroke="var(--viz-2)" strokeWidth="2"/>}
          {visible.map((row,i)=><circle key={row.detection.id} cx={px(row.recall)} cy={py(row.precision)} r={i===visible.length-1?5:3} fill="var(--viz-2)" stroke="var(--surface)" strokeWidth="1"/>)}
          <text x="180" y="207" textAnchor="middle" fontSize="12" fill="var(--ink-2)">{en?"Recall":"Exhaustividad"}</text>
          <text x="48" y="20" fontSize="12" fill="var(--ink-2)">{en?"Precision":"Precisión"}</text>
        </svg>
        <Legend items={[{label:(en?"Observed points":"Puntos observados"),color:'var(--viz-2)'},{label:(en?"101 interpolated samples":"101 muestras interpoladas"),color:'var(--viz-1)'}]}/>
        <p style={{fontSize:'var(--text-xs)',color:'var(--ink-2)'}}>{en ? <>Each blue line lies at a recall level 0.00, 0.01, …, 1.00 and reaches the highest observed precision from that level onward; it is zero if the level is not reached. AP is the mean of those 101 values. Connecting the orange points only helps follow the order.</> : <>Cada línea azul está situada en un nivel de recall 0,00, 0,01, …, 1,00 y alcanza la mayor precisión observada a partir de ese nivel; si no se alcanza, vale cero. La AP es la media de esos 101 valores. La unión de puntos naranjas solo facilita seguir el orden.</>}</p>
      </div>
    </div>
    <div style={{display:'flex',flexWrap:'wrap',gap:6,marginTop:12}} aria-label={en?"Detection sequence":"Secuencia de detecciones"}>
      {rows.map((row,i)=><span key={row.detection.id} style={{border:'1px solid var(--line)',borderRadius:6,padding:'4px 6px',fontSize:'var(--text-xs)',color:i<count?'var(--ink)':'var(--ink-2)',background:i===count-1?'var(--accent-soft)':'var(--surface-2)'}}>{row.detection.id}: {i<count?(row.match?`${en ? "TP" : "VP"} ${row.match}`:'FP'):(en?"pending":"pendiente")}</span>)}
    </div>
    <p style={{fontSize:'var(--text-xs)',color:'var(--ink-2)'}}>{en ? <>Each detection seeks the available annotation in the same image with highest IoU; it is accepted if IoU ≥ threshold. A duplicate can have high IoU and be a false positive if the object was already matched. Threshold changes recompute all assignments. This is AP for one class and one threshold, not full COCO mAP: there are no ignored areas, crowd objects or detection limits here.</> : <>Cada detección busca la anotación disponible de la misma imagen con mayor IoU; se acepta si IoU ≥ umbral. Un duplicado puede tener IoU alto y ser falso positivo si el objeto ya estaba asignado. Los cambios de umbral rehacen todas las asignaciones. Es AP de una clase y un umbral, no el mAP completo de COCO: aquí no hay áreas ignoradas, objetos crowd ni límite de detecciones.</>}</p>
    <p style={{fontSize:'var(--text-xs)',color:'var(--ink-2)'}}>{en ? <>Continuous xyxy coordinates, in units of a 100 × 100 canvas. Example annotations and detections are explicitly defined in the interactive code; scores are hypothetical and do not represent a measured detector.</> : <>Coordenadas continuas xyxy, en unidades de un lienzo 100 × 100. Las anotaciones y las detecciones del ejemplo están definidas explícitamente en el código del interactivo; las puntuaciones son hipotéticas y no representan un detector medido.</>}</p>
  </Widget>;
}
