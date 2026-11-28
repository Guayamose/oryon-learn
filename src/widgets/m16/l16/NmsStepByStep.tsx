import { useMemo, useState } from 'react';
import { Legend, Readout, Segmented, Slider, Widget, num, r2 } from '@/widgets/kit';
import data from './nms-real-data.json';

type Mode = 'hard' | 'soft';
type Scope = 'class' | 'global';
type Candidate = { id:number; box:number[]; score:number; label:number };
type Effect = { id:number; before:number; after:number; iou:number; removed:boolean };
type Frame = { chosen:Candidate | null; remaining:Candidate[]; picked:Candidate[]; effects:Effect[] };
const source:Candidate[] = data.predictions;
const names:Record<string,string> = data.classes;

export function overlap(a:number[], b:number[]):number {
  const w=Math.max(0,Math.min(a[2],b[2])-Math.max(a[0],b[0]));
  const h=Math.max(0,Math.min(a[3],b[3])-Math.max(a[1],b[1]));
  const intersection=w*h;
  const aa=Math.max(0,a[2]-a[0])*Math.max(0,a[3]-a[1]);
  const ab=Math.max(0,b[2]-b[0])*Math.max(0,b[3]-b[1]);
  const union=aa+ab-intersection;
  return union>0 ? intersection/union : 0;
}

export function nmsFrames(input:Candidate[], threshold:number, scoreFloor:number, mode:Mode, scope:Scope):Frame[] {
  let remaining=input.filter(x=>x.score>=scoreFloor).map(x=>({...x,box:[...x.box]}));
  const picked:Candidate[]=[];
  const frames:Frame[]=[{chosen:null,remaining:remaining.map(x=>({...x})),picked:[],effects:[]}];
  while(remaining.length) {
    remaining.sort((a,b)=>b.score-a.score || a.id-b.id);
    const chosen=remaining.shift()!;
    picked.push(chosen);
    const effects:Effect[]=[];
    remaining=remaining.flatMap((item)=>{
      if(scope==='class' && chosen.label!==item.label) return [item];
      const iou=overlap(chosen.box,item.box);
      if(iou<=threshold) return [item];
      const next=mode==='hard' ? 0 : item.score*(1-iou);
      const removed=mode==='hard' || next<scoreFloor;
      effects.push({id:item.id,before:item.score,after:next,iou,removed});
      return removed ? [] : [{...item,score:next}];
    });
    frames.push({chosen:{...chosen},remaining:remaining.map(x=>({...x})),picked:picked.map(x=>({...x})),effects});
  }
  return frames;
}

export default function NmsPrototype({locale='es'}:{locale?:'es'|'en'}) {
  const en=locale==='en';
  const [mode,setMode]=useState<Mode>('hard');
  const [scope,setScope]=useState<Scope>('class');
  const [iou,setIou]=useState(.3), [floor,setFloor]=useState(.02), [step,setStep]=useState(0);
  const frames=useMemo(()=>nmsFrames(source,iou,floor,mode,scope),[iou,floor,mode,scope]);
  const current=Math.min(step,frames.length-1), frame=frames[current];
  const affected=frame.effects.filter(e=>e.removed).length;
  const width=500, height=r2(width*data.height/data.width);
  const sx=(v:number)=>r2(v*width/data.width), sy=(v:number)=>r2(v*height/data.height);
  const update = <T,>(setter:(v:T)=>void,value:T) => {setter(value);setStep(0);};
  const reset=()=>{setMode('hard');setScope('class');setIou(.3);setFloor(.02);setStep(0);};
  return <Widget layout="bottom" hint={en?"Advance one selection and observe which candidates change; switch the rule and scope.":"Avanza una selección y observa qué candidatos cambian; alterna la regla y el ámbito."} onReset={reset}
    controls={<>
      <Segmented<Mode> label={en?"Rule":"Regla"} value={mode} onChange={v=>update(setMode,v)} options={[{value:'hard',label:(en?"Greedy NMS":"NMS voraz")},{value:'soft',label:(en?"Linear Soft-NMS":"Soft-NMS lineal")}]}/>
      <Segmented<Scope> label={en?"Compare boxes":"Comparar cajas"} value={scope} onChange={v=>update(setScope,v)} options={[{value:'class',label:(en?"Within class":"Dentro de clase")},{value:'global',label:(en?"All":"Todas")}]}/>
      <Slider label={en?"IoU threshold":"Umbral de IoU"} min={0} max={1} step={.05} value={iou} onChange={v=>update(setIou,v)}/>
      <Slider label={en?"Minimum score":"Puntuación mínima"} min={0} max={.5} step={.01} value={floor} onChange={v=>update(setFloor,v)}/>
      <Slider label={en?"Selections completed":"Selecciones completadas"} min={0} max={Math.max(1,frames.length-1)} step={1} value={current} onChange={setStep}/>
    </>}
    readouts={<>
      <Readout label={en?"Selected":"Seleccionada"} value={frame.chosen ? `${names[frame.chosen.label] ?? frame.chosen.label} #${frame.chosen.id}` : (en?"None":"Ninguna")} emphasis/>
      <Readout label={en?"Score when selected":"Puntuación al elegir"} value={frame.chosen ? num(frame.chosen.score,4) : (en?"No selection":"Sin selección")}/>
      <Readout label={en?"Discarded in this step":"Descartadas en este paso"} value={String(affected)}/>
      <Readout label={en?"Affected boxes":"Cajas afectadas"} value={String(frame.effects.length)}/>
      <Readout label={en?"First affected: IoU":"Primer afectado: IoU"} value={frame.effects.length ? num(frame.effects[0].iou,4) : (en?"None":"Ninguno")}/>
      <Readout label={en?"First affected: score":"Primer afectado: puntuación"} value={frame.effects.length ? `${num(frame.effects[0].before,4)} → ${frame.effects[0].removed ? (en?"discarded":"descartada") : num(frame.effects[0].after,4)}` : (en?"No change":"Sin cambio")}/>
      <Readout label={en?"Pending / selected":"Pendientes / elegidas"} value={`${frame.remaining.length} / ${frame.picked.length}`}/>
    </>}>
    <p style={{fontSize:'var(--text-sm)',color:'var(--ink-2)'}}>{en ? <>Each rectangle is a real detection. The thick border marks the box selected at this step; earlier selected boxes and pending candidates also remain visible.</> : <>Cada rectángulo es una detección real. El borde grueso marca la seleccionada en este paso; también se conservan en pantalla las elegidas antes y las candidatas pendientes.</>}</p>
    <svg viewBox={`0 0 ${width} ${height}`} role="img" aria-label={en ? `VOC image with ${frame.picked.length} selected boxes and ${frame.remaining.length} pending candidates` : `Imagen VOC con ${frame.picked.length} cajas elegidas y ${frame.remaining.length} candidatas pendientes`} style={{width:'100%',height:'auto',display:'block',maxWidth:620}}>
      <image href={data.image} x="0" y="0" width={width} height={height} preserveAspectRatio="none"/>
      {frame.remaining.map(item=><rect key={item.id} x={sx(item.box[0])} y={sy(item.box[1])} width={r2(sx(item.box[2])-sx(item.box[0]))} height={r2(sy(item.box[3])-sy(item.box[1]))} fill="none" stroke="var(--viz-1)" strokeWidth="1.5" strokeDasharray="5 3" vectorEffect="non-scaling-stroke"><title>{`${names[item.label] ?? item.label}: ${num(item.score,4)}`}</title></rect>)}
      {frame.picked.filter(item=>item.id!==frame.chosen?.id).map(item=><rect key={item.id} x={sx(item.box[0])} y={sy(item.box[1])} width={r2(sx(item.box[2])-sx(item.box[0]))} height={r2(sy(item.box[3])-sy(item.box[1]))} fill="none" stroke="var(--viz-3)" strokeWidth="2.5" vectorEffect="non-scaling-stroke"><title>{en ? `Previously selected: ${names[item.label] ?? item.label}, score ${num(item.score,4)}` : `Elegida antes: ${names[item.label] ?? item.label}, puntuación ${num(item.score,4)}`}</title></rect>)}
      {frame.chosen && <rect x={sx(frame.chosen.box[0])} y={sy(frame.chosen.box[1])} width={r2(sx(frame.chosen.box[2])-sx(frame.chosen.box[0]))} height={r2(sy(frame.chosen.box[3])-sy(frame.chosen.box[1]))} fill="none" stroke="var(--viz-2)" strokeWidth="4" vectorEffect="non-scaling-stroke"/>}
    </svg>
    <Legend items={[{label:(en?"Pending candidate":"Candidata pendiente"),color:'var(--viz-1)',kind:'dash'},{label:(en?"Previously selected":"Elegida antes"),color:'var(--viz-3)'},{label:(en?"Currently selected":"Seleccionada ahora"),color:'var(--viz-2)'}]}/>
    <p style={{fontSize:'var(--text-xs)',color:'var(--ink-2)'}}>{en ? <>At each iteration the highest current score is chosen, breaking ties by index. A box is modified only if IoU &gt; threshold and its class matches when “Within class” is selected. Hard discards it; linear Soft multiplies its score by 1 − IoU and re-sorts. It is removed if it falls below the minimum score.</> : <>En cada iteración se elige la mayor puntuación actual, con desempate por índice. Solo se modifica una caja si IoU &gt; umbral y su clase coincide cuando se ha seleccionado «Dentro de clase». Hard la descarta; Soft lineal multiplica su puntuación por 1 − IoU y vuelve a ordenar. Si cae por debajo de la puntuación mínima se elimina.</>}</p>
    <p style={{fontSize:'var(--text-xs)',color:'var(--ink-2)'}}>{en ? <>VOC2007 val, image {data.protocol.id}; Faster R-CNN outputs with COCO weights. These detections already passed the detector’s internal NMS: a second suppression is applied here to study the algorithm, and pre-NMS proposals are not shown. Removing boxes can also affect distinct objects; this figure alone does not establish an AP improvement.</> : <>VOC2007 val, imagen {data.protocol.id}; salidas de Faster R-CNN con pesos COCO. Estas detecciones ya pasaron la NMS interna del detector: aquí se aplica una segunda supresión para estudiar el algoritmo, no se muestran propuestas previas a NMS. La pérdida de cajas también puede afectar objetos distintos y no se deduce una mejora de AP solo de esta figura.</>}</p>
  </Widget>;
}
