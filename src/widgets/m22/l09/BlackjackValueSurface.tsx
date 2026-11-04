import {useEffect,useMemo,useRef,useState} from 'react';
import {Segmented,Slider,Widget,num,useNarrow} from '@/widgets/kit';

type Mode='prediction'|'control';
type Report={mode:Mode;episodes:number;seed:number;done:number;values:(number|null)[];visits:number[];actions:(number|null)[];actionCounts:number[];complete:boolean};
type Vertex={x:number;y:number;depth:number;value:number;index:number};
const index=(sum:number,dealer:number,usable:boolean)=>(usable?100:0)+(sum-12)*10+dealer-1;

function Ready(){
 const narrow=useNarrow();const [mode,setMode]=useState<Mode>('prediction'),[budget,setBudget]=useState('100'),[seed,setSeed]=useState(22901),[usable,setUsable]=useState(false);
 const [angle,setAngle]=useState(40),[sum,setSum]=useState(18),[dealer,setDealer]=useState(10),[report,setReport]=useState<Report|null>(null),[busy,setBusy]=useState(false),[error,setError]=useState('');
 const worker=useRef<Worker|null>(null);
 const start=(selectedMode:Mode,episodes:number,selectedSeed:number)=>{
  worker.current?.terminate();setReport(null);setError('');setBusy(true);
  try{
   const instance=new Worker(new URL('./blackjack-worker.ts',import.meta.url),{type:'module'});worker.current=instance;
   instance.onmessage=(event:MessageEvent<Report>)=>{if(worker.current!==instance)return;setReport(event.data);if(event.data.complete){setBusy(false);instance.terminate();if(worker.current===instance)worker.current=null;}};
   instance.onerror=()=>{if(worker.current!==instance)return;setBusy(false);setError('No se pudo ejecutar el simulador en este navegador.');instance.terminate();if(worker.current===instance)worker.current=null;};
   instance.postMessage({mode:selectedMode,episodes,seed:selectedSeed});
  }catch{setBusy(false);setError('Este navegador no pudo iniciar el proceso de simulación.');}
 };
 useEffect(()=>{start('prediction',100,22901);return()=>{worker.current?.terminate();worker.current=null;};},[]);
 const chooseMode=(value:Mode)=>{worker.current?.terminate();worker.current=null;setBusy(false);setReport(null);setError('');setMode(value);};
 const reset=()=>{worker.current?.terminate();worker.current=null;setMode('prediction');setBudget('100');setSeed(22901);setUsable(false);setAngle(40);setSum(18);setDealer(10);start('prediction',100,22901);};
 const scene=useMemo(()=>{
  if(!report)return {vertices:[] as Vertex[],faces:[] as {points:string;depth:number}[]};
  const theta=angle*Math.PI/180,byIndex=new Map<number,Vertex>(),vertices:Vertex[]=[];
  for(let s=12;s<=21;s++)for(let d=1;d<=10;d++){
   const i=index(s,d,usable),v=report.values[i];if(v===null)continue;
   const u=(s-16.5)/4.5,w=(d-5.5)/4.5,depth=u*Math.sin(theta)+w*Math.cos(theta);
   const vertex={x:285+130*(u*Math.cos(theta)-w*Math.sin(theta)),y:155+48*depth-65*v,depth,value:v,index:i};
   byIndex.set(i,vertex);vertices.push(vertex);
  }
  const faces:{points:string;depth:number}[]=[];
  for(let s=12;s<21;s++)for(let d=1;d<10;d++)for(const corners of [[[s,d],[s+1,d],[s,d+1]],[[s+1,d],[s+1,d+1],[s,d+1]]]){
   const vs=corners.map(([ss,dd])=>byIndex.get(index(ss,dd,usable)));if(vs.some(v=>!v))continue;
   const points=vs as Vertex[];faces.push({points:points.map(v=>`${v.x},${v.y}`).join(' '),depth:points.reduce((a,v)=>a+v.depth,0)/3});
  }
  faces.sort((a,b)=>a.depth-b.depth);vertices.sort((a,b)=>a.depth-b.depth);return {vertices,faces};
 },[report,angle,usable]);
 const selected=index(sum,dealer,usable),v=report?.values[selected],count=report?.visits[selected]??0,observed=report?.values.filter((x,i)=>x!==null&&(usable?i>=100:i<100)).length??0;
 return <Widget layout="bottom" hint="Selecciona un presupuesto y simula; gira la superficie y examina una celda." onReset={reset}
  controls={<><Segmented label="Experimento" value={mode} onChange={v=>chooseMode(v as Mode)} options={[{value:'prediction',label:'Evaluación MC'},{value:'control',label:'Control MC'}]}/><Segmented label="Episodios" value={budget} onChange={setBudget} options={[{value:'100',label:'100'},{value:'10000',label:'10.000'},{value:'1000000',label:'1.000.000'}]}/><Segmented label="As usable" value={usable?'yes':'no'} onChange={v=>setUsable(v==='yes')} options={[{value:'no',label:'Sin as'},{value:'yes',label:'Con as'}]}/><Slider label="Giro de la vista" value={angle} min={20} max={70} step={5} onChange={setAngle}/><Slider label="Suma del jugador" value={sum} min={12} max={21} step={1} onChange={setSum}/><Slider label="Carta visible del crupier (1 = as)" value={dealer} min={1} max={10} step={1} onChange={setDealer}/><div style={{display:'flex',gap:8,flexWrap:'wrap'}}><button type="button" onClick={()=>start(mode,Number(budget),seed)}>Simular</button><button type="button" onClick={()=>{const next=seed+1;setSeed(next);start(mode,Number(budget),next);}}>Nueva semilla</button>{busy&&<button type="button" onClick={()=>{worker.current?.terminate();worker.current=null;setBusy(false);}}>Cancelar</button>}</div></>}
  readouts={<><div>Progreso<br/><strong>{report?`${report.done.toLocaleString('es-ES')} / ${report.episodes.toLocaleString('es-ES')}`:busy?'Preparando':'Sin ejecución'}</strong></div><div>Celdas visibles<br/><strong>{observed} / 100</strong></div><div>Celda seleccionada<br/><strong>{v===null||v===undefined?'Sin datos':num(v,3)}</strong></div><div>Visitas de la celda<br/><strong>{count}</strong></div></>}>
  <div style={{fontSize:'var(--text-sm)',color:'var(--ink-2)'}}>Superficie de {report?.mode==='control'?'máximo Q estimado':'valor de la política fija'} · altura entre −1 y 1</div>
  <svg viewBox="0 0 570 285" role="img" aria-label="Superficie proyectada de estimaciones Monte Carlo para suma del jugador y carta visible del crupier" style={{display:'block',width:'100%',height:'auto'}}>
   <path d="M 65 276 L 500 276" stroke="var(--viz-grid)"/>
   {scene.faces.map((face,i)=><polygon key={i} points={face.points} fill="var(--viz-1)" fillOpacity=".3" stroke="var(--viz-1)" strokeOpacity=".5" strokeWidth="1"/>)}
   {scene.vertices.map(point=><circle key={point.index} cx={point.x} cy={point.y} r={point.index===selected?6:3.5} fill={point.index===selected?'var(--viz-2)':'var(--viz-1)'} stroke="var(--surface)" strokeWidth="1"><title>{`Valor ${num(point.value,3)}; visitas ${report?.visits[point.index]}`}</title></circle>)}
   {[{u:-1,w:0,label:'Suma 12'},{u:1,w:0,label:'Suma 21'},{u:0,w:-1,label:'Crupier A'},{u:0,w:1,label:'Crupier 10'}].map(mark=>{const theta=angle*Math.PI/180,px=285+130*(mark.u*Math.cos(theta)-mark.w*Math.sin(theta)),py=230+48*(mark.u*Math.sin(theta)+mark.w*Math.cos(theta));return <text key={mark.label} x={px} y={py} textAnchor="middle" fill="var(--ink)" stroke="var(--surface)" strokeWidth={narrow?6:3} paintOrder="stroke" fontSize={narrow?19:13}>{mark.label}</text>;})}
  </svg>
  <p style={{fontSize:'var(--text-xs)',color:'var(--ink-2)'}}>Suma del jugador: 12 a 21; carta visible: as a 10. La altura representa el retorno estimado.</p>
  {error&&<p role="alert" style={{color:'var(--ink)'}}>{error}</p>}
  {!report&&<p style={{fontSize:'var(--text-sm)',color:'var(--ink-2)'}}>{busy?'Simulación en curso.':'No hay resultados para este experimento. Pulsa Simular.'}</p>}
  {report&&<p style={{fontSize:'var(--text-sm)',color:'var(--ink)'}}>Suma {sum}, crupier {dealer===1?'as':dealer}, {usable?'con':'sin'} as usable: {v===null||v===undefined?'sin estimación suficiente':`${num(v,4)} en ${count} visitas`}{report.mode==='control'&&<>; visitas por acción: plantarse {report.actionCounts[2*selected]}, pedir {report.actionCounts[2*selected+1]}{report.actions[selected]===null?'':`, acción estimada: ${report.actions[selected]===0?'plantarse':'pedir'}`}</>}. {busy?'Cálculo en curso.':report.complete?'Ejecución terminada.':'Ejecución cancelada: resultados parciales.'}</p>}
  <p style={{fontSize:'var(--text-xs)',color:'var(--ink-2)'}}>Cada punto usa una celda observada; solo se unen triángulos con sus tres vértices disponibles. En evaluación MC se promedian retornos de primera visita de la política que se planta en 20 o 21. En control MC se usan arranques exploratorios uniformes en estados y acciones, retornos de primera visita por par y mejora voraz. Se dibuja el máximo Q solo si ambas acciones tienen visitas: es una estimación con datos de políticas cambiantes, no una certificación de optimalidad. Seleccionar otro presupuesto no cambia los resultados hasta pulsar Simular.</p>
  <p style={{fontSize:'var(--text-xs)',color:'var(--ink-2)'}}>Mazo infinito con reposición: as y 2 a 9 tienen probabilidad 1/13 y diez 4/13. El crupier se planta con 17, incluido 17 blando. El natural inicial del jugador termina y gana salvo empate con otro natural; un 21 posterior se compara por suma. Sin natural inicial se juega aunque el crupier tenga 21. Premios +1, 0 o −1; γ=1. Los arranques abstractos del control son estados de decisión, no naturales iniciales. El cálculo se ejecuta por lotes en un proceso del navegador; el millón queda disponible sin iniciarse hasta elegirlo. Fuente: <a href="https://www.andrew.cmu.edu/course/10-703/textbook/BartoSutton.pdf">Sutton y Barto, capítulo 5</a>.</p>
 </Widget>;
}
export default function BlackjackValueSurface(){const [mounted,setMounted]=useState(false);useEffect(()=>setMounted(true),[]);return mounted?<Ready/>:<p>Preparando el simulador de blackjack.</p>}
