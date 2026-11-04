import { useMemo, useState } from 'react';
import { Legend, Readout, Segmented, Slider, Widget, num } from '@/widgets/kit';
import { boxes, pointsForLevel, type Level } from './FcosAssignmentModel';

type LevelLabel='8'|'16'|'32';
const objectColor=['var(--viz-1)','var(--viz-2)'];

export default function FcosPointAssignment() {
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
  return <Widget layout="bottom" hint="Pulsa un punto o usa el deslizador; cambia el nivel y los rangos." onReset={reset}
    controls={<>
      <Segmented<LevelLabel> label="Nivel y stride" value={level} onChange={changeLevel} options={[{value:'8',label:'P3 · 8 px'},{value:'16',label:'P4 · 16 px'},{value:'32',label:'P5 · 32 px'}]}/>
      <Slider label="Frontera entre P3 y P4" min={16} max={64} step={8} value={low} onChange={setLow}/>
      <Slider label="Frontera entre P4 y P5" min={64} max={112} step={8} value={high} onChange={setHigh}/>
      <Slider label="Punto seleccionado, orden por filas" min={0} max={points.length-1} step={1} value={selected} onChange={setSelected}/>
    </>}
    readouts={<>
      <Readout label="Puntos positivos en el nivel" value={String(positive)} emphasis/>
      <Readout label="Puntos de fondo en el nivel" value={String(negative)}/>
      <Readout label="Puntos asignados a A" value={String(counts[0])}/>
      <Readout label="Puntos asignados a B" value={String(counts[1])}/>
      <Readout label="Puntos con dos candidatos" value={String(collisions)}/>
      <Readout label="Punto seleccionado" value={`(${point.x}, ${point.y})`}/>
      <Readout label="Objetivo seleccionado" value={target?.id??'Fondo'}/>
      <Readout label="Centerness" value={point.centerness===null?'No aplica':num(point.centerness,4)}/>
    </>}>
    <p style={{fontSize:'var(--text-sm)',color:'var(--ink-2)'}}>Escena sintética de 128 × 96 píxeles, con dos cajas solapadas. Cada punto es el centro de una celda del nivel elegido; el círculo doble señala el punto activo.</p>
    <svg viewBox="-5 -5 138 106" role="img" aria-label={`Puntos de ${stride} píxeles y dos cajas anotadas`} style={{display:'block',width:'100%',height:'auto',maxWidth:650,margin:'8px auto'}}>
      <rect x="0" y="0" width="128" height="96" fill="var(--surface-2)" stroke="var(--line)" strokeWidth=".6"/>
      {boxes.map((item,i)=><g key={item.id}><rect x={item.box[0]} y={item.box[1]} width={item.box[2]-item.box[0]} height={item.box[3]-item.box[1]} fill={objectColor[i]} fillOpacity=".08" stroke={objectColor[i]} strokeWidth="1.2"/><text x={item.box[0]+2} y={item.box[1]+6} fontSize="5" fill="var(--ink)">{item.id}</text></g>)}
      {target && <><line x1={target.box[0]} y1={point.y} x2={target.box[2]} y2={point.y} stroke="var(--ink)" strokeWidth=".7" strokeDasharray="2 2"/><line x1={point.x} y1={target.box[1]} x2={point.x} y2={target.box[3]} stroke="var(--ink)" strokeWidth=".7" strokeDasharray="2 2"/></>}
      {points.map(p=><g key={p.index} onClick={()=>setSelected(p.index)} style={{cursor:'pointer'}}><circle cx={p.x} cy={p.y} r={p.index===selected?2.8:1.7} fill={p.target===null?'var(--ink-2)':objectColor[p.target]} stroke="var(--surface)" strokeWidth=".5"/>{p.index===selected && <circle cx={p.x} cy={p.y} r="3.7" fill="none" stroke="var(--ink)" strokeWidth=".8"/>}<circle cx={p.x} cy={p.y} r={Math.min(stride*.45,4)} fill="transparent"/></g>)}
    </svg>
    <Legend items={[{label:'Asignado a A',color:objectColor[0]},{label:'Asignado a B',color:objectColor[1]},{label:'Fondo',color:'var(--ink-2)'}]}/>
    <p style={{fontSize:'var(--text-sm)',color:'var(--ink-2)'}}>Rango activo para max(l, t, r, b): {stride===8?'[0,':`(${lower},`} {Number.isFinite(upper)?`${upper}]`:'∞)'} píxeles. {target&&point.distances ? `Para ${target.id}: (l, t, r, b) = (${point.distances.join(', ')}) píxeles; centerness = ${num(point.centerness!,4)}.` : 'El punto activo no tiene objeto elegible; no se calculan distancias objetivo ni centerness.'}</p>
    <div style={{display:'flex',flexWrap:'wrap',gap:10}}>{point.candidates.map(c=><div key={c.object} style={{flex:'1 1 220px',border:'1px solid var(--line)',borderRadius:6,padding:10,fontSize:'var(--text-xs)',color:'var(--ink-2)'}}><strong style={{color:'var(--ink)'}}>Candidato {boxes[c.object].id}</strong><br/>Distancias (l, t, r, b): ({c.distances.join(', ')}).<br/>Dentro: {c.inside?'sí':'no'} · Distancia máxima: {num(c.maxDistance,1)} px · Rango: {c.withinRange?'sí':'no'}.<br/>Área: {num(c.area,0)} px² · Elegible: {c.eligible?'sí':'no'}.</div>)}</div>
    <p style={{fontSize:'var(--text-xs)',color:'var(--ink-2)'}}>A = (10, 20, 60, 70) y B = (40, 35, 85, 60), en xyxy. Los centros del nivel de stride s son ((j + 0,5)s, (i + 0,5)s). Para cada caja se calcula l = x − x₁, t = y − y₁, r = x₂ − x y b = y₂ − y; un punto interior requiere las cuatro distancias estrictamente positivas.</p>
    <p style={{fontSize:'var(--text-xs)',color:'var(--ink-2)'}}>Entre las cajas que contienen el punto y cuyo máximo de distancias cae en el rango del nivel se escoge la de menor área; si empatan se elige A. P3 usa [0, {low}], P4 ({low}, {high}] y P5 ({high}, ∞), en píxeles. Esta convención resuelve las fronteras de forma explícita. El ejemplo omite muestreo central y no entrena una red.</p>
    <p style={{fontSize:'var(--text-xs)',color:'var(--ink-2)'}}>Para un punto asignado, centerness = √[(min(l, r)/max(l, r)) · (min(t, b)/max(t, b))]. Vale 1 en el centro geométrico y disminuye hacia los bordes. Cambiar el rango puede excluir una caja sin cambiar su geometría: asignación y regresión son decisiones distintas.</p>
  </Widget>;
}
