import { useEffect, useMemo, useState } from 'react';
import { Curve, Legend, Plot, Readout, Slider, Widget, num, pct, r2, usePlot } from '@/widgets/kit';
import { LEVERAGE_PATHS, LEVERAGE_R, LEVERAGE_SEED, LEVERAGE_STEPS, LEVERAGE_YEARS,
  leverageBrownian, leverageGrowth, leverageKelly, leverageLogWealth, leverageZero } from './LeverageGrowthModel';

function LeverageDot({ x,y,color }: {x:number;y:number;color:string}) {
  const {sx,sy}=usePlot();
  return <circle cx={r2(sx(x))} cy={r2(sy(y))} r="4.5" fill={color} stroke="var(--viz-surface)" strokeWidth="2" />;
}

/** Crecimiento logarítmico bajo GBM de cartera y fracción arriesgada constante. */
export default function LeverageGrowth() {
  const [mu,setMu]=useState(.08), [sigma,setSigma]=useState(.18), [allocation,setAllocation]=useState(1);
  const paths=useMemo(()=>leverageBrownian(),[]);
  const kelly=leverageKelly(mu,sigma), half=kelly/2, crossing=leverageZero(mu,sigma);
  const maxL=Math.max(2,Math.ceil(1.1*crossing));
  useEffect(()=>setAllocation(value=>Math.min(value,maxL)),[maxL]);
  const L=Math.min(allocation,maxL);
  const selected=leverageGrowth(L,mu,sigma), maximum=leverageGrowth(kelly,mu,sigma);
  const curve:[number,number][]=Array.from({length:101},(_,i)=>{
    const x=maxL*i/100; return [x,leverageGrowth(x,mu,sigma)];
  });
  const allG=curve.map(p=>p[1]);
  const lowG=Math.floor((Math.min(0,...allG)-.02)*20)/20;
  const highG=Math.ceil((Math.max(...allG)+.02)*20)/20;
  const trajectories=useMemo(()=>paths.map(path=>path.map((w,i):[number,number]=>{
    const t=i/LEVERAGE_STEPS;
    return [t,leverageLogWealth(t,w,L,mu,sigma)];
  })),[paths,L,mu,sigma]);
  let minPath=0,maxPath=0;
  for(const path of trajectories) for(const [,y] of path) { minPath=Math.min(minPath,y);maxPath=Math.max(maxPath,y); }
  const yPath:[number,number]=[Math.floor((minPath-.1)*2)/2,Math.ceil((maxPath+.1)*2)/2];
  const desc={color:'var(--ink-2)',fontSize:'var(--text-sm)',lineHeight:1.5};
  return <Widget layout="bottom" onReset={()=>{setMu(.08);setSigma(.18);setAllocation(1);}}
    hint="Cambia el apalancamiento y compara el crecimiento de la mediana con Kelly y medio Kelly."
    controls={<>
      <Slider label="Deriva instantánea del activo μ (% anual)" min={3} max={12} step={1} value={mu*100} onChange={v=>setMu(v/100)} />
      <Slider label="Volatilidad anual σ (%)" min={10} max={40} step={1} value={sigma*100} onChange={v=>setSigma(v/100)} />
      <Slider label="Fracción de riqueza en el activo L" min={0} max={maxL} step={.05} value={L} onChange={setAllocation} format={v=>`${num(v,2)}×`} />
    </>}
    readouts={<>
      <Readout label="Crecimiento logarítmico g(L)" value={pct(selected,2)} emphasis />
      <Readout label="Fracción Kelly" value={`${num(kelly,2)}×`} />
      <Readout label="Medio Kelly" value={`${num(half,2)}×`} />
      <Readout label="Cruce g(L) = 0" value={`${num(crossing,2)}×`} />
    </>}>
    <p style={desc}>Un activo riesgoso tiene deriva instantánea μ y volatilidad σ; la parte restante de la riqueza se financia o invierte al tipo continuo r=2 % anual. La fracción L se reajusta continuamente. La curva muestra la tasa de crecimiento logarítmico en decimales: 0,05 equivale al 5 % anual.</p>
    <Legend items={[
      {label:'g(L)',color:'var(--viz-1)',kind:'line'},
      {label:'Kelly',color:'var(--viz-2)',kind:'dot'},
      {label:'Medio Kelly',color:'var(--viz-3)',kind:'dot'},
      {label:'L elegido',color:'var(--viz-4)',kind:'dot'},
    ]} />
    <Plot x={[0,maxL]} y={[lowG,highG]} height={225} equal={false} margin={{left:48,right:16,bottom:10,top:10}} axes={false} ariaLabel="Tasa logarítmica de crecimiento frente a la fracción invertida">
      <Curve points={curve} color="var(--viz-1)" width={2.5} />
      <Curve points={[[0,0],[maxL,0]]} color="var(--ink-2)" width={1} dashed />
      <LeverageDot x={kelly} y={maximum} color="var(--viz-2)" />
      <LeverageDot x={half} y={leverageGrowth(half,mu,sigma)} color="var(--viz-3)" />
      <LeverageDot x={L} y={selected} color="var(--viz-4)" />
    </Plot>
    <p style={desc}>Fracción L: de 0 a {num(maxL,1)}. Crecimiento: de {num(lowG,2)} a {num(highG,2)} anual.</p>
    <p style={desc}>Para este modelo, g(L)=r+L(μ−r)−L²σ²/2. El máximo es Kelly: L*=(μ−r)/σ². Medio Kelly invierte la mitad de esa fracción, no la mitad de la riqueza total salvo que L*=1.</p>
    <p style={{...desc,fontWeight:600}}>Riqueza simulada: log(Wₜ/W₀)</p>
    <Legend items={[{label:`${LEVERAGE_PATHS} trayectorias`,color:'var(--viz-1)',kind:'line'},{label:'Mediana logarítmica teórica',color:'var(--viz-3)',kind:'dash'}]} />
    <Plot x={[0,LEVERAGE_YEARS]} y={yPath} height={200} equal={false} margin={{left:48,right:16,bottom:10,top:10}} axes={false} ariaLabel="Logaritmo de la riqueza bajo la fracción seleccionada">
      {trajectories.map((path,i)=><Curve key={i} points={path} color="var(--viz-1)" opacity={.09} width={1} />)}
      <Curve points={[[0,0],[LEVERAGE_YEARS,selected*LEVERAGE_YEARS]]} color="var(--viz-3)" width={2.5} dashed />
    </Plot>
    <p style={desc}>Tiempo: de 0 a {LEVERAGE_YEARS} años. Logaritmo de riqueza: de {num(yPath[0],1)} a {num(yPath[1],1)}.</p>
    <p style={desc}>El eje es log(Wₜ/W₀). Se mantienen las mismas {LEVERAGE_PATHS} trayectorias brownianas al mover los controles; hay {LEVERAGE_STEPS} incrementos exactos por año y semilla {LEVERAGE_SEED}. La mediana de la riqueza al cabo de tres años es {num(Math.exp(selected*LEVERAGE_YEARS),3)} veces la inicial.</p>
    <p style={desc}>Si g(L)&lt;0, la mediana disminuye con el tiempo. No es ruina en tiempo finito: en este GBM continuo la riqueza es estrictamente positiva para L finita. El óptimo depende de μ y σ conocidos, sin costes, restricciones de crédito ni saltos; en una estrategia real esos supuestos pueden fallar.</p>
  </Widget>;
}
