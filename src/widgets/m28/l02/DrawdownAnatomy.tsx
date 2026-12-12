import type { Locale } from '@/lib/i18n';
import { useEffect, useMemo, useState } from 'react';
import { Button, Curve, Legend, Plot, Readout, Segmented, Slider, Widget, num, pct, r2, usePlot } from '@/widgets/kit';
import { DRAW_DAYS,DRAW_MU,DRAW_N,DRAW_R,DRAW_SEED,DRAW_SIGMA,
  drawdownHorizonMeans,drawdownPaths,drawdownSnapshots } from './DrawdownModel';

function DrawPoint({x,y,color}:{x:number;y:number;color:string}) {
  const {sx,sy}=usePlot();
  return <circle cx={r2(sx(x))} cy={r2(sy(y))} r="4" fill={color} stroke="var(--viz-surface)" strokeWidth="2" />;
}

/** Sigue una trayectoria y compara la caída máxima de prefijos emparejados. */
export default function DrawdownAnatomy({ locale = 'es' }: { locale?: Locale }) {
  const en = locale === 'en';
  const [horizon,setHorizon]=useState('3'),[day,setDay]=useState(3*DRAW_DAYS),[seed,setSeed]=useState(DRAW_SEED);
  const maxDay=Number(horizon)*DRAW_DAYS;
  useEffect(()=>setDay(value=>Math.min(value,maxDay)),[maxDay]);
  const currentDay=Math.min(day,maxDay);
  const paths=useMemo(()=>drawdownPaths(seed),[seed]);
  const snapshots=useMemo(()=>drawdownSnapshots(paths[0]),[paths]);
  const summaries=useMemo(()=>drawdownHorizonMeans(paths),[paths]);
  const current=snapshots[currentDay];
  const visible=snapshots.slice(0,currentDay+1);
  const range=snapshots.slice(0,maxDay+1);
  const top=Math.ceil(Math.max(...range.map(v=>v.peak))*5)/5+.2;
  const worst=Math.max(.05,...range.map(v=>v.drawdown));
  const low=-Math.ceil((worst+.04)*10)/10;
  const desc={color:'var(--ink-2)',fontSize:'var(--text-sm)',lineHeight:1.5};
  return <Widget locale={locale} layout="bottom" onReset={()=>{setHorizon('3');setDay(3*DRAW_DAYS);setSeed(DRAW_SEED);}}
    hint={en ? "Move through time to track the peak, drawdown, and recovery time." : "Recorre el tiempo para seguir el máximo anterior, la caída y el tiempo de recuperación."}
    controls={<>
      <Segmented label={en ? "Path horizon" : "Horizonte de la trayectoria"} value={horizon} onChange={setHorizon} options={['1','3','5'].map(value=>({value,label:(en ? `${value} ${value === '1' ? 'year' : 'years'}` : `${value} años`)}))} />
      <Slider label={en ? "Observed time (sessions)" : "Tiempo observado (sesiones)"} min={0} max={maxDay} step={1} value={currentDay} onChange={setDay} />
      <Button onClick={()=>setSeed(s=>s+1)}>{en ? "New paths" : "Nuevas trayectorias"}</Button>
    </>}
    readouts={<>
      <Readout label={en ? "Current wealth" : "Riqueza actual"} value={num(current.wealth,3)} />
      <Readout label={en ? "Current drawdown" : "Caída actual"} value={pct(current.drawdown,2)} />
      <Readout label={en ? "Maximum drawdown so far" : "Máxima caída hasta ahora"} value={pct(current.maximum,2)} emphasis />
      <Readout label={en ? "Open drawdown duration" : "Duración de la caída abierta"} value={current.open?`${current.age} ${en ? 'sessions' : 'sesiones'}`:(en ? "None" : "Ninguna")} />
      <Readout label={en ? "Longest observed duration" : "Mayor duración observada"} value={`${current.longest} ${en ? 'sessions' : 'sesiones'}`} />
    </>}>
    <p style={desc}>{en ? "Start at wealth 1 and follow a GBM path. The running peak includes initial wealth. The plot shows the path up to the selected session and keeps the scale fixed within each horizon." : "Parte de riqueza 1 y sigue una trayectoria de un GBM. El máximo acumulado incluye la riqueza inicial. Solo se dibuja la parte transcurrida hasta la sesión elegida; la escala se conserva dentro de cada horizonte."}</p>
    <Legend items={[{label:(en ? "Wealth" : "Riqueza"),color:'var(--viz-1)',kind:'line'},{label:(en ? "Running peak" : "Máximo acumulado"),color:'var(--viz-2)',kind:'line'},{label:(en ? "Selected session" : "Momento elegido"),color:'var(--viz-3)',kind:'dot'}]} />
    <Plot x={[0,Number(horizon)]} y={[0,top]} height={205} equal={false} margin={{left:45,right:16,bottom:34,top:10}} xLabel={en ? "Time in years" : "Tiempo en años"} ariaLabel={en ? "Observed wealth and its running peak" : "Riqueza observada y su máximo acumulado"}>
      <Curve points={visible.map((v,i)=>[i/DRAW_DAYS,v.wealth])} color="var(--viz-1)" width={2} />
      <Curve points={visible.map((v,i)=>[i/DRAW_DAYS,v.peak])} color="var(--viz-2)" width={2} dashed />
      <DrawPoint x={currentDay/DRAW_DAYS} y={current.wealth} color="var(--viz-3)" />
    </Plot>
    <p style={{...desc,fontWeight:600}}>{en ? "Drawdown from the previous peak" : "Caída respecto al máximo anterior"}</p>
    <Plot x={[0,Number(horizon)]} y={[low,.04]} height={180} equal={false} margin={{left:45,right:16,bottom:10,top:10}} axes={false} ariaLabel={en ? "Wealth divided by running peak, minus one" : "Riqueza relativa al máximo acumulado menos uno"}>
      <Curve points={visible.map((v,i)=>[i/DRAW_DAYS,-v.drawdown])} color="var(--viz-1)" width={2} />
      <Curve points={[[0,0],[Number(horizon),0]]} color="var(--ink-2)" width={1} dashed />
      <DrawPoint x={currentDay/DRAW_DAYS} y={-current.drawdown} color="var(--viz-3)" />
    </Plot>
    <p style={desc}>{en ? <>Time goes from 0 to {horizon} years. The plotted drawdown axis runs from {num(low,1)} to 0.04.</> : <>Tiempo: de 0 a {horizon} años. Caída mostrada: de {num(low,1)} a 0,04.</>}</p>
    <p style={desc}>{en ? <>Drawdown D=1−W/peak is nonnegative. The lower chart plots −D in decimals. {current.open ? `The current drawdown has lasted ${current.age} sessions so far.` : 'Wealth is currently at its peak.'} Recovery occurs when wealth reaches or exceeds the previous peak. Duration counts periods strictly below the peak. An open drawdown shows the elapsed time.</> : <>La caída D=1−W/máximo es no negativa; el gráfico inferior dibuja −D, en decimales. La caída actual {current.open?`lleva ${current.age} sesiones sin recuperar el máximo: su duración final aún es desconocida`:'no está abierta porque la riqueza está en un máximo'}. Una recuperación ocurre al alcanzar o superar el máximo previo. La duración cuenta los períodos estrictamente por debajo del máximo; si sigue abierta se registra solo el tiempo transcurrido.</>}</p>
    <p style={{...desc,fontWeight:600}}>{en ? <>Mean maximum drawdown across the same {DRAW_N} paths</> : <>Caída máxima media de las mismas {DRAW_N} trayectorias</>}</p>
    <div style={{display:'grid',gridTemplateColumns:'repeat(auto-fit,minmax(140px,1fr))',gap:'.5rem'}}>
      {summaries.map(row=><div key={row.horizon} style={{background:'var(--surface-2)',borderRadius:8,padding:'.65rem'}}>
        <div style={desc}>{row.horizon} {row.horizon===1?(en?'year':'año'):(en?'years':'años')}</div>
        <strong style={{color:'var(--ink)'}}>{pct(row.mean,2)}</strong>
        <div style={desc}>{en ? "Monte Carlo SE" : "EE Monte Carlo"} {pct(row.se,2)}</div>
      </div>)}
    </div>
    <p style={desc}>{en ? <>Each horizon extends the same path prefix, so maximum drawdown can stay flat or increase even if wealth recovers. The means describe these {DRAW_N} simulations. Monte Carlo error measures variation from simulation sampling.</> : <>Cada horizonte usa el prefijo de la misma trayectoria: su caída máxima no puede disminuir al ampliarlo, aunque la riqueza se recupere. Las medias describen estas {DRAW_N} simulaciones; su error Monte Carlo no mide la incertidumbre sobre los parámetros de mercado.</>}</p>
    <p style={desc}>{en ? <>The model uses dW/W=μdt+σdB with annual μ=8%, σ=20%, zero costs, seed {seed}, and 252 sessions per year. The annualized instantaneous population Sharpe ratio at r=2% is (μ−r)/σ={num((DRAW_MU-DRAW_R)/DRAW_SIGMA,2)} at every horizon. Sample Sharpe estimates can differ.</> : <>Modelo: dW/W=μdt+σdB con μ=8 % y σ=20 % anuales, sin costes, semilla {seed} y 252 sesiones al año. El Sharpe instantáneo poblacional anualizado frente a r=2 % es (μ−r)/σ={num((DRAW_MU-DRAW_R)/DRAW_SIGMA,2)} en todos los horizontes; los Sharpe calculados sobre muestras finitas no tienen por qué coincidir.</>}</p>
  </Widget>;
}
