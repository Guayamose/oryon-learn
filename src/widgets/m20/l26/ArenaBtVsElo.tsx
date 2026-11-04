import { useMemo, useState } from 'react';
import { Legend, Plot, Segmented, Slider, Widget, num, usePlot } from '@/widgets/kit';
import { bootstrap, components, elo, fit, names, simulate, strengths } from './arenaMath';

const scale=400/Math.log(10), toElo=(x:number)=>1500+scale*x;
function Ratings({bt,eloRatings,intervals}:{bt:number[];eloRatings:number[];intervals:[number,number][]}) {
  const {sx,sy}=usePlot();
  return <>{bt.map((value,i)=><g key={i}>
    <line x1={sx(toElo(intervals[i][0]))} x2={sx(toElo(intervals[i][1]))} y1={sy(4-i)} y2={sy(4-i)} stroke="var(--viz-1)" strokeWidth="3" />
    <circle cx={sx(toElo(value))} cy={sy(4-i)} r="4.5" fill="var(--viz-1)" />
    <rect x={sx(eloRatings[i])-4} y={sy(4-i)-4} width="8" height="8" fill="var(--viz-2)" />
    <path d={`M ${sx(toElo(strengths[i]))-4} ${sy(4-i)-4} l 8 8 m -8 0 l 8 -8`} stroke="var(--viz-3)" strokeWidth="2" />
  </g>)}</>;
}
export default function ArenaBtVsElo() {
  const [seed,setSeed]=useState(7),[k,setK]=useState(24),[order,setOrder]=useState('normal'),[mode,setMode]=useState('conectado'),[tieRate,setTieRate]=useState(0);
  const result=useMemo(()=>{
    const battles=simulate(seed,mode==='separado',tieRate), bt=fit(battles,4), groups=components(battles,4);
    return {battles,bt,groups,boot:bootstrap(battles,seed+10000)};
  },[seed,mode,tieRate]);
  const eloRatings=useMemo(()=>elo(result.battles,k,order==='inverso'),[result.battles,k,order]);
  const values=[...eloRatings,...result.bt.map(toElo),...strengths.map(toElo),...result.boot.intervals.flat().map(toElo)];
  const xMin=Math.floor((Math.min(...values)-50)/100)*100, xMax=Math.ceil((Math.max(...values)+50)/100)*100;
  return <Widget layout="bottom" hint="Invierte el mismo historial y modifica K; después separa el grafo y observa qué comparación deja de estar identificada." onReset={()=>{setSeed(7);setK(24);setOrder('normal');setMode('conectado');setTieRate(0);}}
    controls={<><Slider label="K de Elo" value={k} min={2} max={64} step={2} onChange={setK} /><Segmented label="Orden de batallas" value={order} onChange={setOrder} options={[{value:'normal',label:'original'},{value:'inverso',label:'inverso'}]} /><Segmented label="Pares permitidos" value={mode} onChange={setMode} options={[{value:'conectado',label:'todos'},{value:'separado',label:'dos grupos'}]} /><Slider label="Probabilidad de empate" value={tieRate} min={0} max={.3} step={.05} onChange={setTieRate} /><Slider label="Semilla" value={seed} min={1} max={30} step={1} onChange={setSeed} /></>}
    readouts={<><div><span>Batallas</span><br/><strong>{result.battles.length}</strong></div><div><span>Empates</span><br/><strong>{result.battles.filter(b=>b.score===.5).length}</strong></div><div><span>Componentes del grafo</span><br/><strong>{result.groups.length}</strong></div><div><span>Remuestras conectadas</span><br/><strong>{result.boot.connected} / 80</strong></div></>}>
    <Plot x={[xMin,xMax]} y={[.5,4.5]} equal={false} height={260} margin={{left:45,right:20,top:20,bottom:35}} yStep={1} ariaLabel="Elo en línea y Bradley Terry con intervalos bootstrap"><Ratings bt={result.bt} eloRatings={eloRatings} intervals={result.boot.intervals}/></Plot>
    <p style={{color:'var(--ink-2)',fontSize:'var(--text-sm)'}}>Eje horizontal: rating en escala Elo centrada en 1500. Eje vertical: A = 4, B = 3, C = 2 y D = 1.</p>
    <Legend items={[{label:'Bradley-Terry regularizado y bootstrap',color:'var(--viz-1)'},{label:'Elo en línea',color:'var(--viz-2)'},{label:'fuerza verdadera simulada',color:'var(--viz-3)'}]} />
    <p style={{color:'var(--ink-2)',fontSize:'var(--text-sm)'}}>En esta secuencia Elo produce {names.map((name,i)=>`${name}: ${num(eloRatings[i],1)}`).join(' · ')}. Bradley-Terry usa las mismas batallas, pero minimiza una pérdida global regularizada y no cambia al invertir el orden.</p>
    <p style={{color:'var(--ink-2)',fontSize:'var(--text-xs)'}}>Fuerzas latentes (−1,1; −0,3; 0,4; 1), diez enfrentamientos por pareja y probabilidad de victoria σ(sᵢ−sⱼ) si no hay empate. Los empates se generan con probabilidad independiente del control y se tratan como media victoria; es una convención de pérdida fraccionaria, no un modelo probabilístico de empates. Bradley-Terry usa L2 = 0,02 sobre la pérdida media y 80 remuestras de batallas con reemplazo. Si el grafo tiene varios componentes, los datos no identifican la diferencia entre grupos: L2 fija una referencia, no crea comparaciones. Los intervalos de bootstrap son descriptivos y no corrigen ese problema.</p>
  </Widget>;
}
