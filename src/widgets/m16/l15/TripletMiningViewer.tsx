import { useMemo, useState } from 'react';
import { Legend, Readout, Segmented, Slider, Widget, num, pct, r2, rng } from '@/widgets/kit';

type Method = 'random' | 'semi' | 'hard';
type Scenario = 'ordinary' | 'symmetric';
type Point = {x:number; y:number; label:number};
type Choice = {a:number; p:number; n:number; dap:number; dan:number; loss:number};
type Frame = {points:Point[]; choices:Choice[]; loss:number; omitted:number; dispersion:number};
const initial: Point[] = [
  {x:-1.00,y:-.40,label:0}, {x:-.70,y:-.20,label:0},
  {x:-.30,y:.20,label:1}, {x:.10,y:.60,label:1},
  {x:.45,y:-.40,label:2}, {x:.90,y:.10,label:2},
];
const symmetric: Point[] = [
  {x:-.8,y:0,label:0},{x:.8,y:0,label:0},
  {x:-.8,y:0,label:1},{x:.8,y:0,label:1},
  {x:-.8,y:0,label:2},{x:.8,y:0,label:2},
];
const palette = ['var(--viz-1)','var(--viz-2)','var(--viz-3)'];
const totalSteps = 30, rate = .08;
const distance = (a:Point,b:Point) => (a.x-b.x)**2 + (a.y-b.y)**2;

function choices(points:Point[], method:Method, margin:number, seed:number, step:number) {
  const selected:Choice[] = [];
  let omitted=0;
  for (let a=0;a<points.length;a++) {
    // Hay dos elementos por clase: el positivo es el otro, nunca el ancla.
    const p=points.findIndex((point,i)=>i!==a && point.label===points[a].label);
    if (p<0) {omitted++;continue;}
    const dap=distance(points[a],points[p]);
    let negatives=points.map((point,i)=>({i,d:distance(points[a],point)})).filter(({i})=>points[i].label!==points[a].label);
    if (method==='semi') negatives=negatives.filter(({d})=>d>dap && d<dap+margin);
    if (!negatives.length) {omitted++;continue;}
    let n:number;
    if (method==='random') n=negatives[rng(seed+step*101+a*13).int(0,negatives.length-1)].i;
    else {
      negatives.sort((left,right)=>left.d-right.d || left.i-right.i);
      n=negatives[0].i;
    }
    const dan=distance(points[a],points[n]);
    selected.push({a,p,n,dap,dan,loss:Math.max(0,dap-dan+margin)});
  }
  return {selected,omitted};
}

function trajectory(method:Method,margin:number,seed:number,scenario:Scenario='ordinary'):Frame[] {
  let points=(scenario==='ordinary'?initial:symmetric).map(p=>({...p}));
  const frames:Frame[]=[];
  for (let step=0;step<=totalSteps;step++) {
    const {selected,omitted}=choices(points,method,margin,seed,step);
    const loss=selected.length ? selected.reduce((sum,item)=>sum+item.loss,0)/selected.length : 0;
    const mx=points.reduce((sum,p)=>sum+p.x,0)/points.length;
    const my=points.reduce((sum,p)=>sum+p.y,0)/points.length;
    const dispersion=points.reduce((sum,p)=>sum+(p.x-mx)**2+(p.y-my)**2,0)/points.length;
    frames.push({points:points.map(p=>({...p})),choices:selected,loss,omitted,dispersion});
    if (step===totalSteps || !selected.length) continue;
    const grad=points.map(()=>({x:0,y:0}));
    for (const item of selected) {
      if (item.loss<=0) continue;
      const a=points[item.a],p=points[item.p],n=points[item.n],f=2/selected.length;
      grad[item.a].x+=f*(n.x-p.x); grad[item.a].y+=f*(n.y-p.y);
      grad[item.p].x+=f*(p.x-a.x); grad[item.p].y+=f*(p.y-a.y);
      grad[item.n].x+=f*(a.x-n.x); grad[item.n].y+=f*(a.y-n.y);
    }
    points=points.map((p,i)=>({...p,x:p.x-rate*grad[i].x,y:p.y-rate*grad[i].y}));
  }
  return frames;
}

const sx=(value:number)=>r2(180+75*value), sy=(value:number)=>r2(125-75*value);
const tx=(step:number)=>r2(40+step/totalSteps*280);
function labelPositions(points:Point[]) {
  const centers=points.map(point=>({x:sx(point.x),y:sy(point.y)}));
  const offsets=[[-20,22],[20,-20],[-20,-20],[20,22],[0,-27],[0,27],[-28,0],[28,0]];
  const placed:{x:number;y:number}[]=[];
  for (const center of centers) {
    const candidates=offsets.map(([dx,dy])=>({x:r2(center.x+dx),y:r2(center.y+dy)}));
    const fit=candidates.find(p=>p.x>9 && p.x<351 && p.y>12 && p.y<238
      && centers.every(c=>Math.hypot(p.x-c.x,p.y-c.y)>16)
      && placed.every(q=>Math.abs(p.x-q.x)>15 || Math.abs(p.y-q.y)>16));
    placed.push(fit ?? candidates[0]);
  }
  return placed;
}

export default function TripletMiningViewer({locale='es'}:{locale?:'es'|'en'}) {
  const en=locale==='en';
  const [method,setMethod]=useState<Method>('semi');
  const [scenario,setScenario]=useState<Scenario>('ordinary');
  const [margin,setMargin]=useState(.8), [step,setStep]=useState(0), [anchor,setAnchor]=useState(0), [seed,setSeed]=useState(19);
  const frames=useMemo(()=>trajectory(method,margin,seed,scenario),[method,margin,seed,scenario]);
  const frame=frames[step], current=frame.choices.find(item=>item.a===anchor);
  const labelPos=labelPositions(frame.points);
  const scale=Math.max(1,...frames.map(item=>item.loss))*1.1;
  const ly=(loss:number)=>r2(155-125*loss/scale);
  const reset=()=>{setScenario('ordinary');setMethod('semi');setMargin(.8);setStep(0);setAnchor(0);setSeed(19);};
  return <Widget layout="bottom" hint={en?"Change mining and move through steps calculated from the same initial points.":"Cambia la minería y avanza por los pasos calculados desde los mismos puntos iniciales."} onReset={reset}
    controls={<>
      <Segmented<Scenario> label={en?"Initial points":"Puntos iniciales"} value={scenario} onChange={value=>{setScenario(value);setStep(0);setAnchor(0);}} options={[{value:'ordinary',label:(en?"Ordinary":"Ordinarios")},{value:'symmetric',label:(en?"Adverse symmetry":"Simetría adversa")}]}/>
      <Segmented<Method> label={en?"Mining":"Minería"} value={method} onChange={setMethod} options={[{value:'random',label:(en?"Random":"Aleatoria")},{value:'semi',label:(en?"Semi-hard":"Semidifícil")},{value:'hard',label:(en?"Hardest":"Más difícil")}]}/>
      <Slider label={en?"Descent step":"Paso de descenso"} value={step} min={0} max={totalSteps} step={1} onChange={setStep}/>
      <Slider label={en?"Anchor, zero-indexed":"Ancla, desde cero"} value={anchor} min={0} max={initial.length-1} step={1} onChange={setAnchor}/>
      <Slider label={en?"Margin on squared distances":"Margen sobre distancias cuadradas"} value={margin} min={.2} max={1.4} step={.1} onChange={setMargin}/>
      <Segmented<'19'|'42'> label={en?"Random sampling seed":"Semilla del muestreo aleatorio"} value={String(seed) as '19'|'42'} onChange={v=>setSeed(Number(v))} options={[{value:'19',label:'19'},{value:'42',label:'42'}]}/>
    </>}
    readouts={<>
      <Readout label={en?"Mean batch loss":"Pérdida media del lote"} value={num(frame.loss,4)} emphasis/>
      <Readout label={en?"Selected triplet loss":"Pérdida del triplete elegido"} value={current ? num(current.loss,4) : (en?"None":"No existe")}/>
      <Readout label={en?"Triplets used":"Tripletes usados"} value={`${frame.choices.length} ${en ? "of" : "de"} ${frame.points.length}`}/>
      <Readout label={en?"Squared dispersion":"Dispersión cuadrática"} value={num(frame.dispersion,4)}/>
      <Readout label={en?"Dispersion / initial":"Dispersión / inicial"} value={pct(frame.dispersion/frames[0].dispersion,2)}/>
    </>}>
    <p style={{fontSize:'var(--text-sm)',color:'var(--ink-2)'}}>{en ? <>Each point is a directly optimized 2D representation; it is not a network trained on images. The double circle marks the anchor. The solid line connects its positive and the dashed line its selected negative. {scenario === "symmetric" ? "The adverse initialization places all three classes at exactly the same two positions; concentric circles indicate coincident points." : "The ordinary scenario starts from six distinct positions."}</> : <>Cada punto es una representación 2D optimizada directamente; no es una red entrenada con imágenes. El círculo doble marca el ancla. La línea continua une su positivo y la discontinua su negativo seleccionado. {scenario==='symmetric'?'La inicialización adversa sitúa las tres clases exactamente en las mismas dos posiciones; los círculos concéntricos indican puntos coincidentes.':'El escenario ordinario parte de seis posiciones distintas.'}</>}</p>
    <svg viewBox="0 0 360 250" role="img" aria-label={en ? `2D batch at step ${step}, anchor ${anchor}` : `Lote 2D en el paso ${step}, ancla ${anchor}`} style={{display:'block',width:'100%',height:'auto',maxWidth:480,margin:'0 auto'}}>
      <line x1="15" x2="345" y1={sy(0)} y2={sy(0)} stroke="var(--line)"/><line x1={sx(0)} x2={sx(0)} y1="8" y2="242" stroke="var(--line)"/>
      {current && <><line x1={sx(frame.points[current.a].x)} y1={sy(frame.points[current.a].y)} x2={sx(frame.points[current.p].x)} y2={sy(frame.points[current.p].y)} stroke="var(--viz-3)" strokeWidth="2.5"/><line x1={sx(frame.points[current.a].x)} y1={sy(frame.points[current.a].y)} x2={sx(frame.points[current.n].x)} y2={sy(frame.points[current.n].y)} stroke="var(--ink)" strokeWidth="2" strokeDasharray="5 4"/></>}
      {frame.points.map((point,i)=>{const overlap=frame.points.slice(0,i).filter(other=>Math.abs(other.x-point.x)<1e-10 && Math.abs(other.y-point.y)<1e-10).length;const radius=8+overlap*3;return <g key={i}><circle cx={sx(point.x)} cy={sy(point.y)} r={radius} fill="none" stroke={palette[point.label]} strokeWidth="2.5"/>{i===anchor && <circle cx={sx(point.x)} cy={sy(point.y)} r={radius+3} fill="none" stroke={palette[point.label]} strokeWidth="1.5"/>}<text x={labelPos[i].x} y={r2(labelPos[i].y+5)} textAnchor="middle" fontSize="14" fill="var(--ink)" stroke="var(--surface)" strokeWidth="3" paintOrder="stroke">{i}</text></g>;})}
    </svg>
    <Legend items={[{label:(en?"Class 0":"Clase 0"),color:palette[0]},{label:(en?"Class 1":"Clase 1"),color:palette[1]},{label:(en?"Class 2":"Clase 2"),color:palette[2]},{label:(en?"Positive pair":"Par positivo"),color:'var(--viz-3)'},{label:(en?"Negative":"Negativo"),color:'var(--ink)'}]}/>
    <p style={{fontSize:'var(--text-xs)',color:'var(--ink-2)'}}>{en ? <>{current ? `Anchor ${current.a}, positive ${current.p}, negative ${current.n}: d²(a,p) = ${num(current.dap,4)}, d²(a,n) = ${num(current.dan,4)}.` : `There is no valid negative for anchor ${anchor}; its pair is omitted at this step.`} The loss is max(0, d²(a,p) − d²(a,n) + margin).</> : <>{current ? `Ancla ${current.a}, positivo ${current.p}, negativo ${current.n}: d²(a,p) = ${num(current.dap,4)}, d²(a,n) = ${num(current.dan,4)}.` : `No hay negativo válido para el ancla ${anchor}; se omite su par en este paso.`} La pérdida es máx(0, d²(a,p) − d²(a,n) + margen).</>}</p>
    <strong style={{fontSize:'var(--text-sm)'}}>{en?"Loss over descent":"Pérdida a lo largo del descenso"}</strong>
    <svg viewBox="0 0 340 185" role="img" aria-label={en?"Mean loss over training steps":"Pérdida media en los pasos de entrenamiento"} style={{display:'block',width:'100%',height:'auto',maxWidth:480}}>
      <line x1="40" x2="320" y1="155" y2="155" stroke="var(--line)"/><line x1="40" x2="40" y1="20" y2="155" stroke="var(--line)"/>
      <path d={frames.map((item,i)=>`${i?'L':'M'} ${tx(i)} ${ly(item.loss)}`).join(' ')} fill="none" stroke="var(--viz-1)" strokeWidth="2"/>
      <circle cx={tx(step)} cy={ly(frame.loss)} r="5" fill="var(--viz-2)"/>
      <text x="34" y="159" textAnchor="end" fontSize="12" fill="var(--ink-2)">0</text><text x="34" y="34" textAnchor="end" fontSize="12" fill="var(--ink-2)">{num(scale,1)}</text>
      <text x="40" y="177" textAnchor="middle" fontSize="12" fill="var(--ink-2)">0</text><text x="320" y="177" textAnchor="middle" fontSize="12" fill="var(--ink-2)">30</text><text x="180" y="177" textAnchor="middle" fontSize="12" fill="var(--ink-2)">{en?"Step":"Paso"}</text>
    </svg>
    <p style={{fontSize:'var(--text-xs)',color:'var(--ink-2)'}}>{en ? <>Thirty full-batch gradient descent steps are calculated with rate {rate}. Each class has two points, so each anchor has one positive. Random picks a negative from another class with the specified seed; hardest picks the nearest; semi-hard picks the nearest satisfying d²(a,p) &lt; d²(a,n) &lt; d²(a,p) + margin. Ties favor the lowest index.</> : <>Se calculan 30 pasos de descenso de lote completo con tasa {rate}. Cada clase tiene dos puntos, así que cada ancla tiene un solo positivo. Aleatoria elige un negativo de otra clase con la semilla indicada; más difícil toma el más cercano; semidifícil elige el más cercano que cumple d²(a,p) &lt; d²(a,n) &lt; d²(a,p) + margen. En empates se prioriza el menor índice.</>}</p>
    <p style={{fontSize:'var(--text-xs)',color:'var(--ink-2)'}}>{en ? <>The mean includes all selected triplets, even those with zero loss. In semi-hard mining, if there is no candidate the anchor is omitted; if all six are omitted, loss and gradient are zero, which does not prove the margin is satisfied. At this step {frame.omitted} were omitted. Dispersion is the mean of ||zᵢ − mean(z)||², not a measure of retrieval quality. {scenario === "symmetric" ? "With this deliberate symmetry and hardest mining, classes may approach the same point even if loss remains positive." : ""} The result depends on selection and margin: this example does not show that a method always collapses.</> : <>La media incluye todos los tripletes seleccionados, incluso los de pérdida cero. En semidifícil, si no hay candidato se omite el ancla; si se omiten las seis, la pérdida y el gradiente son cero, lo que no prueba que se satisfaga el margen. En este paso se han omitido {frame.omitted}. La dispersión es la media de ||zᵢ − media(z)||², no una medida de calidad de recuperación. {scenario==='symmetric'?'Con esta simetría deliberada y minería más difícil, las clases pueden aproximarse al mismo punto aunque la pérdida siga positiva.':''} El resultado depende de la selección y el margen: este ejemplo no demuestra que un método colapse siempre.</>}</p>
  </Widget>;
}
