import { useMemo, useState } from 'react';
import { Readout, Slider, Widget, num } from '@/widgets/kit';

type Box = readonly [number,number,number,number];
type GroundTruth = {name:string; category:number; box:Box};
type Prediction = {box:Box; probabilities:number[]};
const truth:GroundTruth[] = [
  {name:'A',category:0,box:[.08,.12,.30,.32]},
  {name:'B',category:1,box:[.42,.37,.70,.59]},
  {name:'C',category:2,box:[.62,.66,.91,.87]},
];
const predictions:Prediction[]=Array.from({length:10},(_,i)=>{
  const cx=.13+.22*(i%4), cy=.20+.28*Math.floor(i/4);
  const logits=Array.from({length:4},(_,k)=>Math.sin((i+1)*(k+2)));
  const exps=logits.map(Math.exp), total=exps.reduce((a,b)=>a+b,0);
  return {box:[cx-.11,cy-.09,cx+.11,cy+.09] as Box,probabilities:exps.map(x=>x/total)};
});
function area(b:Box) {return Math.max(0,b[2]-b[0])*Math.max(0,b[3]-b[1]);}
function giou(a:Box,b:Box) {
  const inter=Math.max(0,Math.min(a[2],b[2])-Math.max(a[0],b[0]))*Math.max(0,Math.min(a[3],b[3])-Math.max(a[1],b[1]));
  const union=area(a)+area(b)-inter;
  const cover=(Math.max(a[2],b[2])-Math.min(a[0],b[0]))*(Math.max(a[3],b[3])-Math.min(a[1],b[1]));
  return inter/union-(cover-union)/cover;
}
const cxcywh=(b:Box)=>[(b[0]+b[2])/2,(b[1]+b[3])/2,b[2]-b[0],b[3]-b[1]];
export function matrix(classWeight:number,boxWeight:number,giouWeight:number) {
  return truth.map(t=>predictions.map(p=>{
    const a=cxcywh(p.box),b=cxcywh(t.box);
    const l1=a.reduce((sum,x,i)=>sum+Math.abs(x-b[i]),0);
    return -classWeight*p.probabilities[t.category]+boxWeight*l1+giouWeight*(1-giou(p.box,t.box));
  }));
}
export function optimum(cost:number[][]) {
  let best=Infinity,assignment=[0,1,2];
  // Enumeración exhaustiva de 10×9×8 asignaciones; empates: primera en orden lexicográfico.
  for(let i=0;i<10;i++) for(let j=0;j<10;j++) if(j!==i) for(let k=0;k<10;k++) if(k!==i && k!==j) {
    const value=cost[0][i]+cost[1][j]+cost[2][k];
    if(value<best){best=value;assignment=[i,j,k];}
  }
  return {best,assignment};
}
export default function HungarianMatchingDemo({locale='es'}:{locale?:'es'|'en'}) {
  const en=locale==='en';
  const [cw,setCw]=useState(1),[bw,setBw]=useState(5),[gw,setGw]=useState(2),[shown,setShown]=useState(3);
  const cost=useMemo(()=>matrix(cw,bw,gw),[cw,bw,gw]);
  const result=useMemo(()=>optimum(cost),[cost]);
  const reset=()=>{setCw(1);setBw(5);setGw(2);setShown(3);};
  return <Widget layout="bottom" ariaLabel={en?"Optimal query-to-object assignment":"Asignación óptima de consultas a objetos"} hint={en?"Change the weights and reveal the optimal solution one pair at a time.":"Modifica los pesos y revela la solución óptima una pareja cada vez."} onReset={reset}
    controls={<>
      <Slider label={en?"Class weight":"Peso de clase"} min={0} max={5} step={.5} value={cw} onChange={setCw}/>
      <Slider label={en?"L1 weight":"Peso L1"} min={0} max={10} step={.5} value={bw} onChange={setBw}/>
      <Slider label={en?"GIoU weight":"Peso GIoU"} min={0} max={5} step={.5} value={gw} onChange={setGw}/>
      <Slider label={en?"Optimal pairs shown":"Parejas óptimas mostradas"} min={0} max={3} step={1} value={shown} onChange={setShown}/>
    </>}
    readouts={<><Readout label={en?"Minimum total cost":"Coste mínimo total"} value={num(result.best,4)} emphasis/><Readout label={en?"Pairs":"Parejas"} value={String(result.assignment.length)}/><Readout label={en?"Unmatched queries":"Consultas sin pareja"} value="7"/></>}>
    <p style={{fontSize:'var(--text-sm)',color:'var(--ink-2)'}}>{en ? <>Three objects, ten queries and normalized boxes form an explicit geometric model, not DETR output. Each cell shows the cost of assigning a query to an object: −class weight × probability + L1 weight × distance + GIoU weight × (1 − GIoU).</> : <>Tres objetos, diez consultas y cajas normalizadas forman un modelo geométrico explícito, no una salida de DETR. Cada celda muestra el coste de asignar una consulta a un objeto: −peso de clase × probabilidad + peso L1 × distancia + peso GIoU × (1 − GIoU).</>}</p>
    <svg viewBox="0 0 100 100" role="img" aria-label={en?"Boxes of objects and assigned queries":"Cajas de objetos y de las consultas asignadas"} style={{display:'block',width:'100%',height:'auto',maxWidth:360,margin:'auto'}}>
      <rect x="0" y="0" width="100" height="100" fill="var(--surface-2)" stroke="var(--line)"/>
      {predictions.map((p,i)=><rect key={i} x={100*p.box[0]} y={100*p.box[1]} width={100*(p.box[2]-p.box[0])} height={100*(p.box[3]-p.box[1])} fill="none" stroke="var(--ink-2)" strokeWidth=".35" strokeDasharray="1 1"/>)}
      {truth.map((t,j)=><g key={t.name}><rect x={100*t.box[0]} y={100*t.box[1]} width={100*(t.box[2]-t.box[0])} height={100*(t.box[3]-t.box[1])} fill="none" stroke="var(--viz-1)" strokeWidth="1.2"/><text x={100*t.box[0]+1} y={100*t.box[1]+5} fontSize="4" fill="var(--viz-1)">{t.name}</text>{j<shown && <rect x={100*predictions[result.assignment[j]].box[0]} y={100*predictions[result.assignment[j]].box[1]} width={100*(predictions[result.assignment[j]].box[2]-predictions[result.assignment[j]].box[0])} height={100*(predictions[result.assignment[j]].box[3]-predictions[result.assignment[j]].box[1])} fill="none" stroke="var(--viz-2)" strokeWidth="1.2" strokeDasharray="2 1"/>}</g>)}
    </svg>
    <p style={{fontSize:'var(--text-xs)',color:'var(--ink-2)'}}>{en ? <>Blue: ground-truth objects. Dashed gray: queries. Dashed orange: displayed matched queries.</> : <>Azul: objetos reales. Gris discontinuo: consultas. Naranja discontinuo: consultas emparejadas mostradas.</>}</p>
    <p style={{fontSize:'var(--text-xs)',color:'var(--ink-2)'}}>{en ? <>Scroll the table horizontally to see all ten queries.</> : <>Desliza horizontalmente la tabla para ver las diez consultas.</>}</p>
    <div role="region" aria-label={en?"Scrollable cost matrix":"Matriz de costes desplazable"} tabIndex={0} style={{overflowX:'auto',maxWidth:'100%'}}>
      <table style={{borderCollapse:'collapse',fontSize:'var(--text-xs)',minWidth:620}}>
        <thead><tr><th>{en?"Object / query":"Objeto / consulta"}</th>{predictions.map((_,i)=><th key={i} style={{padding:'0.35rem'}}>Q{i}</th>)}</tr></thead>
        <tbody>{truth.map((t,j)=><tr key={t.name}><th style={{padding:'0.35rem',textAlign:'left'}}>{t.name}</th>{cost[j].map((v,i)=><td key={i} style={{padding:'0.35rem',textAlign:'center',border:'1px solid var(--line)',background:j<shown && result.assignment[j]===i?'var(--surface-2)':'transparent',fontWeight:j<shown && result.assignment[j]===i?700:400}}>{num(v,2)}</td>)}</tr>)}</tbody>
      </table>
    </div>
    <p style={{fontSize:'var(--text-sm)',color:'var(--ink-2)'}}>{result.assignment.slice(0,shown).map((i,j)=>`${truth[j].name} → Q${i}`).join(' · ') || (en?"The solution is not yet shown.":"La solución todavía no se muestra.")}</p>
    <p style={{fontSize:'var(--text-xs)',color:'var(--ink-2)'}}>{en ? <>Reproducible model: query i has center (0.13 + 0.22·(i mod 4), 0.20 + 0.28·floor(i/4)) and size 0.22 × 0.18. Its four logits are sin((i+1)(k+2)), k=0,1,2,3, converted to probabilities with softmax; the last is “no object”. Objects A, B and C use classes 0, 1 and 2 and xyxy boxes (0.08; 0.12; 0.30; 0.32), (0.42; 0.37; 0.70; 0.59) and (0.62; 0.66; 0.91; 0.87).</> : <>Modelo reproducible: consulta i tiene centro (0,13 + 0,22·(i mod 4), 0,20 + 0,28·suelo(i/4)) y tamaño 0,22 × 0,18. Sus cuatro logits son sin((i+1)(k+2)), k=0,1,2,3, y se convierten en probabilidades con softmax; el último es «sin objeto». Los objetos A, B y C usan clases 0, 1 y 2 y cajas xyxy (0,08; 0,12; 0,30; 0,32), (0,42; 0,37; 0,70; 0,59) y (0,62; 0,66; 0,91; 0,87).</>}</p>
    <p style={{fontSize:'var(--text-xs)',color:'var(--ink-2)'}}>{en ? <>All 10×9×8 assignments are enumerated and the minimum-cost one selected, breaking ties lexicographically. The control reveals pairs from that solution; it does not simulate internal steps of the Hungarian algorithm. One-to-one assignment during training does not guarantee absence of duplicates at inference.</> : <>Se enumeran las 10×9×8 asignaciones y se escoge la de coste mínimo, con desempate lexicográfico. El control revela parejas de esa solución: no simula pasos internos del algoritmo húngaro. La asignación uno a uno durante entrenamiento no garantiza ausencia de duplicados en inferencia.</>}</p>
  </Widget>;
}
