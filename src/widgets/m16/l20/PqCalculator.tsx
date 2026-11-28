import { useMemo, useState, type PointerEvent } from 'react';
import { Legend, Readout, Segmented, Slider, Widget, num } from '@/widgets/kit';
import { WIDTH, HEIGHT, truth, predictions, raster, runs, compute, pairStats, type Category } from './PanopticQualityModel';

const colors:Record<string,string>={A:'var(--viz-1)',B:'var(--viz-2)',C:'var(--viz-4)',T:'var(--viz-3)',P1:'var(--viz-1)',P2:'var(--viz-2)',P3:'var(--viz-4)',P4:'var(--viz-3)'};
const clamp=(value:number,min:number,max:number)=>Math.max(min,Math.min(max,value));
const show=(value:number|null)=>value===null?'No definida':num(value,3);
type Drag={x:number;y:number;dx:number;dy:number};

export default function PanopticQualityCalculator({locale='es'}:{locale?:'es'|'en'}) {
 const en=locale==='en';
  const display=(value:number|null)=>value===null?(en?'Undefined':'No definida'):num(value,3);
  const [dx,setDx]=useState(0),[dy,setDy]=useState(0),[category,setCategory]=useState<Category>('person');
  const [drag,setDrag]=useState<Drag|null>(null);
  const actual=useMemo(()=>raster(truth),[]);
  const predicted=useMemo(()=>raster(predictions(dx,dy)),[dx,dy]);
  const actualRuns=useMemo(()=>runs(actual),[actual]),predictedRuns=useMemo(()=>runs(predicted),[predicted]);
  const metrics=useMemo(()=>compute(dx,dy,category),[dx,dy,category]);
  const pair=useMemo(()=>pairStats(dx,dy,'A','P1'),[dx,dy]);
  const point=(event:PointerEvent<SVGSVGElement>)=>{
    const matrix=event.currentTarget.getScreenCTM();if(!matrix)return null;
    const p=event.currentTarget.createSVGPoint();p.x=event.clientX;p.y=event.clientY;
    return p.matrixTransform(matrix.inverse());
  };
  const start=(event:PointerEvent<SVGSVGElement>)=>{
    const p=point(event);if(!p)return;
    const x=Math.floor(p.x),y=Math.floor(p.y);
    if(x<0||x>=WIDTH||y<0||y>=HEIGHT||predicted[y*WIDTH+x]!=='P1')return;
    setDrag({x:p.x,y:p.y,dx,dy});event.currentTarget.setPointerCapture(event.pointerId);event.preventDefault();
  };
  const move=(event:PointerEvent<SVGSVGElement>)=>{
    if(!drag)return;const p=point(event);if(!p)return;
    setDx(clamp(drag.dx+Math.round(p.x-drag.x),-6,40));
    setDy(clamp(drag.dy+Math.round(p.y-drag.y),-6,16));
  };
  const labels=(pixels:(string|null)[],ids:string[])=>ids.flatMap(id=>{
    let sx=0,sy=0,n=0;
    pixels.forEach((value,i)=>{if(value===id){sx+=i%WIDTH+.5;sy+=Math.floor(i/WIDTH)+.5;n++;}});
    return n?[<text key={id} x={sx/n} y={sy/n+.8} textAnchor="middle" fontSize="2.5" fontWeight="bold" fill="var(--ink)" stroke="var(--surface)" strokeWidth=".35" paintOrder="stroke" pointerEvents="none">{id}</text>]:[];
  });
  const panel=(kind:'truth'|'prediction')=>{
    const isTruth=kind==='truth',pixels=isTruth?actual:predicted,segments=isTruth?actualRuns:predictedRuns;
    return <div style={{flex:'1 1 250px',minWidth:0}}>
      <p style={{fontSize:'var(--text-sm)',fontWeight:600,margin:'4px 0'}}>{isTruth?(en?"Reference":"Referencia"):(en?"Prediction: move P1":"Predicción: mueve P1")}</p>
      <svg viewBox={`0 0 ${WIDTH} ${HEIGHT}`} role="img" aria-label={isTruth?(en?"Reference partition with three people and one tree":"Partición de referencia con tres personas y un árbol"):(en?"Predicted partition. Drag P1 or use sliders.":"Partición predicha. Arrastra P1 o usa los deslizadores.")}
        onPointerDown={isTruth?undefined:start} onPointerMove={isTruth?undefined:move} onPointerUp={()=>setDrag(null)} onPointerCancel={()=>setDrag(null)}
        style={{display:'block',width:'100%',height:'auto',touchAction:isTruth?'auto':'none',cursor:isTruth?'default':'move'}}>
        <rect width={WIDTH} height={HEIGHT} fill="var(--surface-2)" stroke="var(--line)" strokeWidth=".3"/>
        {segments.map((run,i)=><rect key={i} x={run.x} y={run.y} width={run.width} height="1" fill={colors[run.id]}/>)}
        {labels(pixels,isTruth?['A','B','C','T']:['P1','P2','P3','P4'])}
      </svg>
    </div>;
  };
  const reset=()=>{setDx(0);setDy(0);setCategory('person');setDrag(null);};
  return <Widget layout="bottom" ariaLabel={en?"Panoptic quality calculator":"Calculadora de calidad panóptica"} onReset={reset}
    hint={en?"Drag P1 in the prediction or move it with the controls. Change category to calculate its metrics.":"Arrastra P1 en la predicción o desplázala con los controles. Cambia la categoría para calcular sus métricas."}
    controls={<>
      <Segmented<Category> label={en?"Evaluated category":"Categoría evaluada"} value={category} onChange={setCategory} options={[{value:'person',label:(en?"Person":"Persona")},{value:'tree',label:(en?"Tree":"Árbol")}]}/>
      <Slider label={en?"P1 horizontal shift (pixels)":"Desplazamiento horizontal de P1 (píxeles)"} min={-6} max={40} step={1} value={dx} onChange={setDx}/>
      <Slider label={en?"P1 vertical shift (pixels)":"Desplazamiento vertical de P1 (píxeles)"} min={-6} max={16} step={1} value={dy} onChange={setDy}/>
    </>}
    readouts={<>
      <Readout label="TP" value={String(metrics.tp)}/><Readout label="FP" value={String(metrics.fp)}/><Readout label="FN" value={String(metrics.fn)}/>
      <Readout label="SQ" value={display(metrics.sq)}/><Readout label="RQ" value={display(metrics.rq)}/><Readout label="PQ" value={display(metrics.pq)} emphasis/>
    </>}>
    <p style={{fontSize:'var(--text-sm)',color:'var(--ink-2)'}}>{en ? <>The two {WIDTH} × {HEIGHT} grids are artificial geometric partitions. Each segment has an identifier. P1 moves pixel by pixel; the remaining rectangles stay fixed.</> : <>Las dos cuadrículas de {WIDTH} × {HEIGHT} son particiones geométricas artificiales. Cada segmento tiene un identificador. P1 se desplaza de píxel en píxel; los demás rectángulos permanecen fijos.</>}</p>
    <div style={{display:'flex',flexWrap:'wrap',gap:12}}>{panel('truth')}{panel('prediction')}</div>
    <Legend items={[{label:(en?"Person A / P1":"Persona A / P1"),color:colors.A},{label:(en?"Person B / P2":"Persona B / P2"),color:colors.B},{label:(en?"Person C / P3":"Persona C / P3"),color:colors.C},{label:(en?"Tree T / P4":"Árbol T / P4"),color:colors.T}]}/>
    <p style={{fontSize:'var(--text-sm)',color:'var(--ink-2)'}}>{en ? <>A versus P1: intersection {pair.intersection}, union {pair.union}, IoU {display(pair.iou)}. It {pair.iou > .5 ? "exceeds" : "does not exceed"} the strict 0.5 threshold. Try horizontal shift 2 and vertical 0 to reach exactly 0.5.</> : <>A frente a P1: intersección {pair.intersection}, unión {pair.union}, IoU {display(pair.iou)}. {pair.iou>.5?'Supera':'No supera'} el umbral estricto de 0,5. Prueba desplazamiento horizontal 2 y vertical 0 para llegar exactamente a 0,5.</>}</p>
    <p style={{fontSize:'var(--text-sm)',color:'var(--ink-2)'}}>{en ? <><strong>{category === "person" ? "Person" : "Tree"} matches:</strong> {metrics.matches.length ? metrics.matches.map(m=>`${m.truth} ↔ ${m.prediction} (IoU ${display(m.iou)}, ${m.intersection}/${m.union})`).join("; ") : "none"}. Unmatched predictions: {metrics.falsePositives.join(", ") || "none"}. Unmatched references: {metrics.falseNegatives.join(", ") || "none"}.</> : <><strong>Emparejamientos de {category==='person'?'persona':'árbol'}:</strong> {metrics.matches.length?metrics.matches.map(m=>`${m.truth} ↔ ${m.prediction} (IoU ${display(m.iou)}, ${m.intersection}/${m.union})`).join('; '):'ninguno'}. Predicciones sin pareja: {metrics.falsePositives.join(', ')||'ninguna'}. Referencias sin pareja: {metrics.falseNegatives.join(', ')||'ninguna'}.</>}</p>
    <p style={{fontSize:'var(--text-xs)',color:'var(--ink-2)'}}>{en ? <>Only segments of the same category with IoU &gt; 0.5 are matched. SQ = sum of IoU / TP; RQ = TP / (TP + FP/2 + FN/2); PQ = sum of IoU / (TP + FP/2 + FN/2). Without TP, SQ is undefined. If there are errors but no matches, PQ and RQ are zero.</> : <>Solo se emparejan segmentos de la misma categoría con IoU &gt; 0,5. SQ = suma de IoU / TP; RQ = TP / (TP + FP/2 + FN/2); PQ = suma de IoU / (TP + FP/2 + FN/2). Sin TP, SQ no está definida. Si hay errores pero ninguna pareja, PQ y RQ son cero.</>}</p>
    <p style={{fontSize:'var(--text-xs)',color:'var(--ink-2)'}}>{en ? <>If predictions overlap, the pixel belongs to the first in order P1, P2, P3, P4; segments with no pixels disappear from the count. The rest is a background category excluded from these metrics. Void and crowd regions, which require additional treatment in full evaluation, are not represented.</> : <>Si las predicciones se solapan, el píxel pertenece a la primera en el orden P1, P2, P3, P4; los segmentos sin píxeles desaparecen del recuento. El resto es una categoría de fondo excluida de estas métricas. No se representan regiones void ni crowd, que requieren tratamiento adicional en la evaluación completa.</>}</p>
  </Widget>;
}
