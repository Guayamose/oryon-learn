import { useMemo, useState } from 'react';
import { Legend, Readout, Segmented, Slider, Widget, num } from '@/widgets/kit';
import { boxes, pointsForLevel, type Level } from './FcosAssignmentModel';

type LevelLabel='8'|'16'|'32';
const objectColor=['var(--viz-1)','var(--viz-2)'];

export default function FcosPointAssignment({locale='es'}:{locale?:'es'|'en'}) {
  const en=locale==='en';
  const [level,setLevel]=useState<LevelLabel>('8'), [low,setLow]=useState(48), [high,setHigh]=useState(80), [selected,setSelected]=useState(86);
  const stride=Number(level) as Level;
  const points=useMemo(()=>pointsForLevel(stride,low,high),[stride,low,high]);
  const point=points[selected], target=point.target===null?null:boxes[point.target];
  const counts=boxes.map((_,i)=>points.filter(p=>p.target===i).length);
  const positive=counts[0]+counts[1],negative=points.length-positive;
  const collisions=points.filter(p=>p.candidates.filter(c=>c.eligible).length>1).length;
  const lower=stride===8?0:stride===16?low:high,upper=stride===8?low:stride===16?high:Infinity;
  const changeLevel=(value:LevelLabel)=>{setLevel(value);setSelected(current=>Math.min(current,(128/Number(value))*(96/Number(value))-1));};
  const reset=()=>{setLevel('8');setLow(48);setHigh(80);setSelected(86);};
  return <Widget layout="bottom" hint={en?"Click a point or use the slider; change the level and ranges.":"Pulsa un punto o usa el deslizador; cambia el nivel y los rangos."} onReset={reset}
    controls={<>
      <Segmented<LevelLabel> label={en?"Level and stride":"Nivel y stride"} value={level} onChange={changeLevel} options={[{value:'8',label:'P3 · 8 px'},{value:'16',label:'P4 · 16 px'},{value:'32',label:'P5 · 32 px'}]}/>
      <Slider label={en?"Boundary between P3 and P4":"Frontera entre P3 y P4"} min={16} max={64} step={8} value={low} onChange={setLow}/>
      <Slider label={en?"Boundary between P4 and P5":"Frontera entre P4 y P5"} min={64} max={112} step={8} value={high} onChange={setHigh}/>
      <Slider label={en?"Selected point, row-major order":"Punto seleccionado, orden por filas"} min={0} max={points.length-1} step={1} value={selected} onChange={setSelected}/>
    </>}
    readouts={<>
      <Readout label={en?"Positive points at this level":"Puntos positivos en el nivel"} value={String(positive)} emphasis/>
      <Readout label={en?"Background points at this level":"Puntos de fondo en el nivel"} value={String(negative)}/>
      <Readout label={en?"Points assigned to A":"Puntos asignados a A"} value={String(counts[0])}/>
      <Readout label={en?"Points assigned to B":"Puntos asignados a B"} value={String(counts[1])}/>
      <Readout label={en?"Points with two candidates":"Puntos con dos candidatos"} value={String(collisions)}/>
      <Readout label={en?"Selected point":"Punto seleccionado"} value={`(${point.x}, ${point.y})`}/>
      <Readout label={en?"Selected target":"Objetivo seleccionado"} value={target?.id??(en?"Background":"Fondo")}/>
      <Readout label="Centerness" value={point.centerness===null?(en?"Not applicable":"No aplica"):num(point.centerness,4)}/>
    </>}>
    <p style={{fontSize:'var(--text-sm)',color:'var(--ink-2)'}}>{en ? <>Synthetic 128 × 96 pixel scene with two overlapping boxes. Each point is the center of a cell at the chosen level; the double circle marks the active point.</> : <>Escena sintética de 128 × 96 píxeles, con dos cajas solapadas. Cada punto es el centro de una celda del nivel elegido; el círculo doble señala el punto activo.</>}</p>
    <svg viewBox="-5 -5 138 106" role="img" aria-label={en ? `Points at ${stride} pixels and two annotated boxes` : `Puntos de ${stride} píxeles y dos cajas anotadas`} style={{display:'block',width:'100%',height:'auto',maxWidth:650,margin:'8px auto'}}>
      <rect x="0" y="0" width="128" height="96" fill="var(--surface-2)" stroke="var(--line)" strokeWidth=".6"/>
      {boxes.map((item,i)=><g key={item.id}><rect x={item.box[0]} y={item.box[1]} width={item.box[2]-item.box[0]} height={item.box[3]-item.box[1]} fill={objectColor[i]} fillOpacity=".08" stroke={objectColor[i]} strokeWidth="1.2"/><text x={item.box[0]+2} y={item.box[1]+6} fontSize="5" fill="var(--ink)">{item.id}</text></g>)}
      {target && <><line x1={target.box[0]} y1={point.y} x2={target.box[2]} y2={point.y} stroke="var(--ink)" strokeWidth=".7" strokeDasharray="2 2"/><line x1={point.x} y1={target.box[1]} x2={point.x} y2={target.box[3]} stroke="var(--ink)" strokeWidth=".7" strokeDasharray="2 2"/></>}
      {points.map(p=><g key={p.index} onClick={()=>setSelected(p.index)} style={{cursor:'pointer'}}><circle cx={p.x} cy={p.y} r={p.index===selected?2.8:1.7} fill={p.target===null?'var(--ink-2)':objectColor[p.target]} stroke="var(--surface)" strokeWidth=".5"/>{p.index===selected && <circle cx={p.x} cy={p.y} r="3.7" fill="none" stroke="var(--ink)" strokeWidth=".8"/>}<circle cx={p.x} cy={p.y} r={Math.min(stride*.45,4)} fill="transparent"/></g>)}
    </svg>
    <Legend items={[{label:(en?"Assigned to A":"Asignado a A"),color:objectColor[0]},{label:(en?"Assigned to B":"Asignado a B"),color:objectColor[1]},{label:(en?"Background":"Fondo"),color:'var(--ink-2)'}]}/>
    <p style={{fontSize:'var(--text-sm)',color:'var(--ink-2)'}}>{en ? <>Active range for max(l, t, r, b): {stride===8?"[0,":`(${lower},`} {Number.isFinite(upper)?`${upper}]`:"∞)"} pixels. {target && point.distances ? `For ${target.id}: (l, t, r, b) = (${point.distances.join(", ")}) pixels; centerness = ${num(point.centerness!,4)}.` : "The active point has no eligible object; target distances and centerness are not calculated."}</> : <>Rango activo para max(l, t, r, b): {stride===8?'[0,':`(${lower},`} {Number.isFinite(upper)?`${upper}]`:'∞)'} píxeles. {target&&point.distances ? `Para ${target.id}: (l, t, r, b) = (${point.distances.join(', ')}) píxeles; centerness = ${num(point.centerness!,4)}.` : 'El punto activo no tiene objeto elegible; no se calculan distancias objetivo ni centerness.'}</>}</p>
    <div style={{display:'flex',flexWrap:'wrap',gap:10}}>{point.candidates.map(c=><div key={c.object} style={{flex:'1 1 220px',border:'1px solid var(--line)',borderRadius:6,padding:10,fontSize:'var(--text-xs)',color:'var(--ink-2)'}}><strong style={{color:'var(--ink)'}}>{en ? "Candidate " : "Candidato "}{boxes[c.object].id}</strong><br/>{en ? "Distances" : "Distancias"} (l, t, r, b): ({c.distances.join(', ')}).<br/>{en ? "Inside: " : "Dentro: "}{c.inside ? (en ? "yes" : "sí") : "no"}{en ? " · Maximum distance: " : " · Distancia máxima: "} {num(c.maxDistance,1)} px{en ? " · Range: " : " · Rango: "}{c.withinRange ? (en ? "yes" : "sí") : "no"}.<br/>{en ? "Area: " : "Área: "}{num(c.area,0)} px²{en ? " · Eligible: " : " · Elegible: "}{c.eligible ? (en ? "yes" : "sí") : "no"}.</div>)}</div>
    <p style={{fontSize:'var(--text-xs)',color:'var(--ink-2)'}}>{en ? <>A = (10, 20, 60, 70) and B = (40, 35, 85, 60), in xyxy. Centers at stride s are ((j + 0.5)s, (i + 0.5)s). For each box, l = x − x₁, t = y − y₁, r = x₂ − x and b = y₂ − y; an interior point requires all four distances to be strictly positive.</> : <>A = (10, 20, 60, 70) y B = (40, 35, 85, 60), en xyxy. Los centros del nivel de stride s son ((j + 0,5)s, (i + 0,5)s). Para cada caja se calcula l = x − x₁, t = y − y₁, r = x₂ − x y b = y₂ − y; un punto interior requiere las cuatro distancias estrictamente positivas.</>}</p>
    <p style={{fontSize:'var(--text-xs)',color:'var(--ink-2)'}}>{en ? <>Among boxes containing the point and whose maximum distance falls within the level range, the one with the smallest area is chosen; ties select A. P3 uses [0, {low}], P4 ({low}, {high}] and P5 ({high}, ∞), in pixels. This convention resolves boundaries explicitly. The example omits center sampling and does not train a network.</> : <>Entre las cajas que contienen el punto y cuyo máximo de distancias cae en el rango del nivel se escoge la de menor área; si empatan se elige A. P3 usa [0, {low}], P4 ({low}, {high}] y P5 ({high}, ∞), en píxeles. Esta convención resuelve las fronteras de forma explícita. El ejemplo omite muestreo central y no entrena una red.</>}</p>
    <p style={{fontSize:'var(--text-xs)',color:'var(--ink-2)'}}>{en ? <>For an assigned point, centerness = √[(min(l, r)/max(l, r)) · (min(t, b)/max(t, b))]. It is 1 at the geometric center and decreases toward the edges. Changing the range can exclude a box without changing its geometry: assignment and regression are distinct decisions.</> : <>Para un punto asignado, centerness = √[(min(l, r)/max(l, r)) · (min(t, b)/max(t, b))]. Vale 1 en el centro geométrico y disminuye hacia los bordes. Cambiar el rango puede excluir una caja sin cambiar su geometría: asignación y regresión son decisiones distintas.</>}</p>
  </Widget>;
}
