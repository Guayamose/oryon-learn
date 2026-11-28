import type { Locale } from '@/lib/i18n';
import { useMemo, useState } from 'react';
import { Widget, Plot, Segment, Curve, PointMark, Slider, Readout, Legend, Player, useStepper, pct, num, type Vec2 } from '@/widgets/kit';

type Node={i:number;j:number;s:number;value:number;continuation:number;exercise:boolean;rank:number};
/** Árbol de cinco pasos; revela un nodo de inducción hacia atrás en cada paso. */
export default function AmericanTree({ locale = 'es' }: { locale?: Locale }) {
  const en = locale === 'en';
  const [r,setR]=useState(.05),[q,setQ]=useState(0); const n=5, total=n*(n+1)/2, player=useStepper(total+1,{interval:450,startAtEnd:true});
  const tree=useMemo(()=>{
    const S=100,K=100,sigma=.25,dt=1/n,u=Math.exp(sigma*Math.sqrt(dt)),d=1/u,p=(Math.exp((r-q)*dt)-d)/(u-d),disc=Math.exp(-r*dt);
    const levels:Node[][]=Array.from({length:n+1},(_,i)=>Array.from({length:i+1},(_,j)=>({i,j,s:S*Math.pow(u,2*j-i),value:0,continuation:0,exercise:false,rank:-1})));
    levels[n].forEach(v=>{v.value=Math.max(K-v.s,0);}); let rank=0; const order:Node[]=[];
    for(let i=n-1;i>=0;i--)for(let j=0;j<=i;j++){
      const node=levels[i][j], cont=disc*(p*levels[i+1][j+1].value+(1-p)*levels[i+1][j].value),intrinsic=Math.max(K-node.s,0);
      node.continuation=cont; node.exercise=intrinsic>cont+1e-10; node.value=Math.max(intrinsic,cont); node.rank=rank++; order.push(node);
    }
    return {levels,order,p};
  },[r,q]);
  const current=player.step?tree.order[player.step-1]:null;
  const boundary:Vec2[]=tree.levels.slice(0,n).flatMap((level,i)=>{const nodes=level.filter(v=>v.exercise&&v.rank<player.step); if(!nodes.length)return []; const x=nodes[nodes.length-1];return [[i,x.j-i/2] as Vec2];});
  return <Widget locale={locale} layout="bottom" hint={en ? "The horizontal axis shows time steps. The vertical axis orders nodes by the number of up moves. Each advance solves one node by working back from maturity." : "El eje horizontal es el paso temporal; el vertical ordena los nodos por número de subidas. Cada avance resuelve un nodo desde el vencimiento."} onReset={()=>{setR(.05);setQ(0);player.setPlaying(false);player.setStep(total);}}
    controls={<><Player locale={locale} stepper={player} label={i=>`${en ? 'Nodes solved' : 'Nodos resueltos'} ${i} / ${total}`}/><Slider label={en ? "Continuously compounded rate r" : "Tipo continuo r"} value={r} min={0} max={.12} step={.01} onChange={setR} format={pct}/><Slider label={en ? "Continuous dividend yield q" : "Dividendo continuo q"} value={q} min={0} max={.08} step={.01} onChange={setQ} format={pct}/></>}
    readouts={<><Readout label={en ? "Risk-neutral probability" : "Probabilidad neutral"} value={pct(tree.p)}/><Readout label={en ? "Current node" : "Nodo actual"} value={current?`t=${current.i}, ${en ? 'up moves' : 'subidas'}=${current.j}`:(en ? "Maturity" : "Vencimiento")}/><Readout label={en ? "Asset price" : "Precio del activo"} value={current?num(current.s,2):(en ? "Several" : "Varios")}/><Readout label={en ? "Continuation value" : "Continuación"} value={current?num(current.continuation,2):(en ? "Maturity" : "Vencimiento")}/><Readout label={en ? "Put value" : "Valor de la put"} value={current?num(current.value,2):(en ? "Terminal payoffs" : "Pagos finales")}/><Readout label={en ? "Decision" : "Decisión"} value={current?(current.exercise?(en ? "Exercise" : "Ejercer"):(en ? "Continue or tie" : "Continuar o empate")):(en ? "Maturity" : "Vencimiento")}/></>}>
    <Legend items={[{label:(en ? "Strict exercise" : "Ejercicio estricto"),color:'var(--viz-2)',kind:'dot'},{label:(en ? "Continuation" : "Continuación"),color:'var(--viz-1)',kind:'dot'},{label:(en ? "Unsolved" : "Aún sin resolver"),color:'var(--ink-3)',kind:'dot'},{label:(en ? "Visible boundary" : "Frontera visible"),color:'var(--viz-5)',kind:'line'}]}/>
    <Plot x={[-.5,5.5]} y={[-3,3]} equal={false} height={300} axes={false} ariaLabel={en ? "American put tree and exercise boundary" : "Árbol de put americana y frontera de ejercicio"}>
      {tree.levels.slice(0,n).flatMap((level,i)=>level.flatMap(v=>[<Segment key={`${i}-${v.j}-d`} from={[i,v.j-i/2]} to={[i+1,v.j-(i+1)/2]} color="var(--ink-3)" opacity={.35}/>,<Segment key={`${i}-${v.j}-u`} from={[i,v.j-i/2]} to={[i+1,v.j+1-(i+1)/2]} color="var(--ink-3)" opacity={.35}/>]))}
      <Curve points={boundary} color="var(--viz-5)" width={2}/>
      {tree.levels.flatMap((level,i)=>level.map(v=><PointMark key={`${i}-${v.j}`} at={[i,v.j-i/2]} color={i===n?'var(--ink-2)':v.rank>=player.step?'var(--ink-3)':v.exercise?'var(--viz-2)':'var(--viz-1)'} r={4}/>))}
      {current&&<PointMark at={[current.i,current.j-current.i/2]} color="var(--viz-5)" r={6} hollow/>}
    </Plot>
  </Widget>;
}
