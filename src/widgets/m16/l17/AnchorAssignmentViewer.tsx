import { useMemo, useState } from 'react';
import { Legend, Readout, Segmented, Slider, Widget, num, r2 } from '@/widgets/kit';
import { assign, groundTruth, type Box, type Status } from './AnchorAssignmentModel';

type Ratio = '0.5' | '1' | '2';
const statusLabel:Record<Status,string> = {positive:'Positivo',negative:'Negativo',ignore:'Ignorado'};
const color:Record<Status,string> = {positive:'var(--viz-1)',negative:'var(--viz-2)',ignore:'var(--ink-2)'};
const boxRect=(b:Box)=>({x:r2(b[0]),y:r2(b[1]),width:r2(b[2]-b[0]),height:r2(b[3]-b[1])});

export default function AnchorAssignmentViewer() {
  const [scale,setScale]=useState(32), [ratio,setRatio]=useState<Ratio>('1');
  const [positive,setPositive]=useState(.7), [negative,setNegative]=useState(.3);
  const [force,setForce]=useState<'yes'|'no'>('yes'), [selected,setSelected]=useState(12);
  const anchors=useMemo(()=>assign(scale,Number(ratio),positive,negative,force==='yes'),[scale,ratio,positive,negative,force]);
  const chosen=anchors[selected], counts=groundTruth.map((_,i)=>anchors.filter(a=>a.status==='positive'&&a.target===i).length);
  const positives=anchors.filter(a=>a.status==='positive').length;
  const negatives=anchors.filter(a=>a.status==='negative').length;
  const ignored=anchors.length-positives-negatives;
  const forcedOnly=force==='yes' ? anchors.filter(a=>a.forcedBy.length>0&&a.maxIou<positive).length : 0;
  const collisions=anchors.filter(a=>a.forcedBy.length>1).length;
  const width=scale*Math.sqrt(Number(ratio)),height=scale/Math.sqrt(Number(ratio));
  const reset=()=>{setScale(32);setRatio('1');setPositive(.7);setNegative(.3);setForce('yes');setSelected(12);};
  return <Widget layout="bottom" hint="Cambia la geometría y los umbrales; selecciona un centro para examinar su anchor." onReset={reset}
    controls={<>
      <Slider label="Escala del anchor" min={12} max={60} step={4} value={scale} onChange={setScale}/>
      <Segmented<Ratio> label="Proporción anchura / altura" value={ratio} onChange={setRatio} options={[{value:'0.5',label:'1:2'},{value:'1',label:'1:1'},{value:'2',label:'2:1'}]}/>
      <Slider label="Umbral positivo de IoU" min={.3} max={.9} step={.05} value={positive} onChange={v=>{const next=r2(v);setPositive(next);setNegative(current=>Math.min(current,next));}}/>
      <Slider label="Umbral negativo de IoU" min={.1} max={Math.min(.5,positive)} step={.05} value={negative} onChange={v=>setNegative(r2(v))}/>
      <Segmented<'yes'|'no'> label="Forzar mejores anchors" value={force} onChange={setForce} options={[{value:'yes',label:'Sí'},{value:'no',label:'No'}]}/>
      <Slider label="Anchor seleccionado" min={0} max={24} step={1} value={selected} onChange={setSelected}/>
    </>}
    readouts={<>
      <Readout label="Positivos" value={String(positives)} emphasis/>
      <Readout label="Negativos" value={String(negatives)}/>
      <Readout label="Ignorados" value={String(ignored)}/>
      <Readout label="Positivos asignados a A" value={String(counts[0])}/>
      <Readout label="Positivos asignados a B" value={String(counts[1])}/>
      <Readout label="Positivos solo por forzado" value={String(forcedOnly)}/>
      <Readout label="Colisiones de mejores anchors" value={String(collisions)}/>
    </>}>
    <p style={{fontSize:'var(--text-sm)',color:'var(--ink-2)'}}>Escena geométrica explícita en un lienzo de 100 × 100 unidades. A es pequeño y B es alargado. Los 25 puntos son centros de anchors; se dibuja la caja completa del seleccionado. Las dos anotaciones son las cajas discontinuas.</p>
    <svg viewBox="-9 -7 118 116" role="img" aria-label={`Rejilla de anchors, anchor ${selected} seleccionado`} style={{display:'block',width:'100%',height:'auto',maxWidth:530,margin:'8px auto'}}>
      <defs><clipPath id="anchor-scene-clip"><rect x="0" y="0" width="100" height="100"/></clipPath></defs>
      <rect x="0" y="0" width="100" height="100" fill="var(--surface-2)" stroke="var(--line)" strokeWidth=".7"/>
      <g clipPath="url(#anchor-scene-clip)">
        {groundTruth.map((gt,i)=><g key={gt.id}><rect {...boxRect(gt.box)} fill="none" stroke={i?'var(--viz-4)':'var(--viz-3)'} strokeWidth="1" strokeDasharray="3 2"/><text x={gt.box[0]+1} y={gt.box[1]+5} fontSize="5" fill="var(--ink)">{gt.id}</text></g>)}
        <rect {...boxRect(chosen.box)} fill="none" stroke="var(--ink)" strokeWidth="1.1"/>
      </g>
      {anchors.map(a=><g key={a.index} role="button" tabIndex={0} aria-label={`Seleccionar anchor ${a.index}`} onClick={()=>setSelected(a.index)} onKeyDown={e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();setSelected(a.index);}}} style={{cursor:'pointer'}}><circle cx={a.cx} cy={a.cy} r="5" fill="transparent"/><circle cx={a.cx} cy={a.cy} r={a.index===selected?2.5:1.5} fill={color[a.status]} stroke={a.index===selected?'var(--ink)':'var(--surface)'} strokeWidth={a.index===selected?1:.5}/></g>)}
      <text x="0" y="108" fontSize="4" fill="var(--ink-2)">0</text><text x="100" y="108" textAnchor="end" fontSize="4" fill="var(--ink-2)">100</text>
    </svg>
    <Legend items={[{label:'Positivo',color:'var(--viz-1)'},{label:'Negativo',color:'var(--viz-2)'},{label:'Ignorado',color:'var(--ink-2)'},{label:'Objeto A',color:'var(--viz-3)'},{label:'Objeto B',color:'var(--viz-4)'}]}/>
    <p style={{fontSize:'var(--text-sm)',color:'var(--ink-2)'}}>Anchor {selected}: centro ({chosen.cx}, {chosen.cy}), tamaño {num(width,1)} × {num(height,1)}; IoU con A {num(chosen.ious[0],3)}, con B {num(chosen.ious[1],3)}. Estado: <strong>{statusLabel[chosen.status]}</strong>{chosen.status==='positive'?`; objetivo ${groundTruth[chosen.target].id}`:''}. {chosen.forcedBy.length ? `Es mejor anchor de ${chosen.forcedBy.map(i=>groundTruth[i].id).join(' y ')}.` : 'No es mejor anchor de ningún objeto.'}</p>
    <p style={{fontSize:'var(--text-xs)',color:'var(--ink-2)'}}>Los centros están en (10 + 20j, 10 + 20i), con i y j de 0 a 4; escala s y proporción r producen anchura s√r y altura s/√r. Los objetos son A = (24, 28, 39, 50) y B = (36, 34, 84, 60), en xyxy. La caja seleccionada se recorta solo en el dibujo: el IoU usa el anchor completo, también fuera del lienzo.</p>
    <p style={{fontSize:'var(--text-xs)',color:'var(--ink-2)'}}>Sin forzar, un anchor es positivo si su IoU máximo es ≥ umbral positivo, negativo si es &lt; umbral negativo, e ignorado en el intervalo restante. Al activar el forzado, cada objeto propone todos sus anchors empatados en el mayor IoU, siempre que este sea mayor que cero; el empate del máximo se detecta con tolerancia absoluta 10⁻¹². Estos anchors pasan a positivos aunque no alcancen el umbral.</p>
    <p style={{fontSize:'var(--text-xs)',color:'var(--ink-2)'}}>Cada anchor positivo se asigna al objeto con el que tiene mayor IoU; si hay empate se elige A. Si el mismo anchor es el mejor de varios objetos, cuenta como colisión y solo recibe un objetivo. Por eso forzar no garantiza un positivo asignado a cada objeto. Este modelo ilustra una política concreta; las implementaciones reales pueden resolver empates y colisiones de otra forma.</p>
  </Widget>;
}
