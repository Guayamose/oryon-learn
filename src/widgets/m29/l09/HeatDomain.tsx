import { useMemo, useState } from 'react';
import { Widget, Plot, Polygon, Curve, Arrow, Select, Segmented, Slider, Button, Toggle, Readout, Callout, num } from '@/widgets/kit';
import { gridSolve, type Boundary } from './gridFem';
import { triangle, type Point } from './lib';

const OUTER:Point[]=[[.08,.08],[.92,.08],[.92,.92],[.08,.92]];
const HOLE:Point[]=[[.4,.4],[.6,.4],[.6,.6],[.4,.6]];

/** Dibujo de contornos y FEM P1 sobre una aproximación escalonada del dominio. */
export default function HeatDomain({locale='es'}:{locale?:'es'|'en'}){
  const en=locale==='en';
  const [outer,setOuter]=useState<Point[]>(OUTER),[holes,setHoles]=useState<Point[][]>([HOLE]);
  const [active,setActive]=useState('0'),[edgeKey,setEdgeKey]=useState('0:0'),[bc,setBc]=useState<Record<string,Boundary>>({});
  const [draw,setDraw]=useState<'view'|'draw'>('view'),[n,setN]=useState(12),[showFlux,setShowFlux]=useState(false);
  const [pointX,setPointX]=useState(.25),[pointY,setPointY]=useState(.25);
  const polys=[outer,...holes], solution=useMemo(()=>gridSolve(outer,holes,n,bc),[outer,holes,n,bc]);
  const max=solution?.values ? Math.max(...solution.values,1e-12):1;
  const fluxes=useMemo(()=>solution?.values?solution.tris.map(ids=>{
    const points=ids.map(j=>solution.nodes[j]),g=triangle(points)!.grads;
    const flux:Point=[-ids.reduce((s,j,i)=>s+solution.values![j]*g[i][0],0),-ids.reduce((s,j,i)=>s+solution.values![j]*g[i][1],0)];
    const center:Point=[points.reduce((s,p)=>s+p[0],0)/3,points.reduce((s,p)=>s+p[1],0)/3];return {center,flux};
  }):[],[solution]);
  const maxFlux=Math.max(0,...fluxes.map(f=>Math.hypot(...f.flux)));
  const boundaries=polys.flatMap((p,k)=>p.length>=3?p.map((_,i)=>({value:`${k}:${i}`,label:en?`${k===0?'Outer':`Hole ${k}`}, edge ${i+1}`:`${k===0?'Exterior':`Hueco ${k}`}, borde ${i+1}`})):[]);
  const selected=boundaries.some(e=>e.value===edgeKey)?edgeKey:(boundaries[0]?.value??'0:0');
  const type=bc[selected]??(selected.startsWith('0:')?'dirichlet':'neumann');
  const append=(p:Point)=>{
    if(draw!=='draw')return;
    const q:Point=[Math.max(0,Math.min(1,p[0])),Math.max(0,Math.min(1,p[1]))],idx=Number(active);
    if(idx===0)setOuter(x=>[...x,q]);else setHoles(all=>all.map((h,i)=>i===idx-1?[...h,q]:h));
  };
  return <Widget layout="bottom" hint={en?'Choose draw and click points in order or use coordinate controls; select each edge and its condition. The mesh approximates the contour.':'Elige dibujar y pulsa puntos en orden o usa los controles de coordenadas; selecciona cada borde y su condición. La malla aproxima el contorno.'} onReset={()=>{setOuter(OUTER);setHoles([HOLE]);setActive('0');setEdgeKey('0:0');setBc({});setDraw('view');setN(12);setShowFlux(false);setPointX(.25);setPointY(.25);}}
    controls={<><Segmented label={en?'Interaction':'Interacción'} value={draw} onChange={setDraw} options={[{value:'view',label:en?'Explore':'Explorar'},{value:'draw',label:en?'Draw':'Dibujar'}]}/><Select label={en?'Active contour':'Contorno activo'} value={active} onChange={setActive} options={polys.map((_,i)=>({value:String(i),label:i===0?(en?'Outer':'Exterior'):(en?`Hole ${i}`:`Hueco ${i}`)}))}/>
      <Button onClick={()=>{if(active==='0')setOuter([]);else setHoles(h=>h.map((p,i)=>i===Number(active)-1?[]:p));setBc(old=>Object.fromEntries(Object.entries(old).filter(([key])=>!key.startsWith(`${active}:`))));setDraw('draw');}}>{en?'Start contour':'Empezar contorno'}</Button>
      <Button onClick={()=>{setHoles(h=>[...h,[]]);setActive(String(holes.length+1));setDraw('draw');}}>{en?'Add hole':'Añadir hueco'}</Button>
      {draw==='draw'&&<><Slider label={en?'Point x coordinate':'Coordenada x del punto'} value={pointX} min={0} max={1} step={.05} onChange={setPointX}/><Slider label={en?'Point y coordinate':'Coordenada y del punto'} value={pointY} min={0} max={1} step={.05} onChange={setPointY}/><Button onClick={()=>append([pointX,pointY])}>{en?'Add point by coordinates':'Añadir punto por coordenadas'}</Button></>}
      <Select label={en?'Edge for condition':'Borde para condición'} value={selected} onChange={setEdgeKey} options={boundaries.length?boundaries:[{value:'0:0',label:en?'Draw a contour':'Dibuja un contorno'}]}/>
      <Segmented label={en?'Edge condition':'Condición del borde'} value={type} onChange={v=>setBc(old=>({...old,[selected]:v as Boundary}))} options={[{value:'dirichlet',label:'Dirichlet'},{value:'neumann',label:'Neumann'},{value:'robin',label:'Robin'}]}/>
      <Slider label={en?'Cells per side':'Celdas por lado'} value={n} min={8} max={20} step={2} onChange={setN}/><Toggle label={en?'Show heat flux':'Mostrar flujo de calor'} checked={showFlux} onChange={setShowFlux}/></>}
    readouts={<><Readout label={en?'Nodes':'Nodos'} value={String(solution?.nodes.length??0)}/><Readout label={en?'Triangles':'Triángulos'} value={String(solution?.tris.length??0)}/><Readout label={en?'Maximum temperature':'Máximo de temperatura'} value={solution?.values?num(max,4):(en?'no solution':'sin solución')}/><Readout label={en?'Maximum flux':'Máximo de flujo'} value={solution?.values?num(maxFlux,4):(en?'unavailable':'no disponible')}/><Readout label={en?'Algebraic residual':'Residuo algebraico'} value={solution?.values?solution.residual.toExponential(2):(en?'unavailable':'no disponible')}/>{(!solution || !solution.values)&&<Callout tone="warn">{en?(solution?.message==='Sin Dirichlet ni Robin: la fuente positiva es incompatible con Neumann nulo.'?'Without Dirichlet or Robin, the positive source is incompatible with zero Neumann.':solution?.message==='El sistema no converge: revisa componentes y condiciones de borde.'?'The system does not converge: check components and boundary conditions.':'Use simple contours of at least three points, with interior holes that neither touch nor overlap and that cover at least one cell.'):(solution?.message??'Usa contornos simples de al menos tres puntos, con huecos interiores que no se toquen ni se solapen, y que abarquen alguna celda.')}</Callout>}</>}>
    <Plot x={[-.08,1.08]} y={[-.08,1.08]} equal height={380} axes={false} grid={false} ariaLabel={en?'Approximate domain and temperature':'Dominio aproximado y temperatura'} onClick={append}>
      {draw==='view'&&solution?.values&&solution.tris.map((ids,i)=>{const v=ids.reduce((s,j)=>s+solution.values![j],0)/3;const level=Math.max(1,Math.min(7,Math.ceil(7*v/max)));return <Polygon key={i} points={ids.map(j=>solution.nodes[j])} fill={`var(--seq-${level}00)`} fillOpacity={.9} stroke="var(--line)" width={.25}/>;})}
      {draw==='view'&&showFlux&&fluxes.filter((_,i)=>i%Math.max(1,Math.floor(fluxes.length/30))===0).map(({center,flux},i)=><Arrow key={i} from={center} to={[center[0]+.06*flux[0]/Math.max(maxFlux,1e-12),center[1]+.06*flux[1]/Math.max(maxFlux,1e-12)]} color="var(--ink)" width={1.5}/>)}
      <g style={{pointerEvents:'none'}}>{polys.map((p,i)=>p.length>0?<Curve key={i} points={p.length>=3?[...p,p[0]]:p} color={i===Number(active)?'var(--viz-2)':'var(--ink-2)'} width={2}/>:null)}</g>
    </Plot>
    <p>{en?'Uniform source 1, conductivity 1; Dirichlet fixes temperature 0, Neumann fixes flux 0 and Robin uses coefficient 1 and ambient 0. Arrows represent flux on a common scale; color ranges from 0 to the maximum. The stepped boundary approximates the drawing, so refinement also changes geometry.':'Fuente uniforme 1, conductividad 1; Dirichlet fija temperatura 0, Neumann fija flujo 0 y Robin usa coeficiente 1 y ambiente 0. Las flechas representan flujo con escala común; el color va de 0 al máximo. La frontera escalonada aproxima el dibujo, por lo que refinar también cambia la geometría.'}</p>
  </Widget>;
}
