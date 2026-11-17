import { useMemo, useState } from 'react';
import { Widget, Plot, Segment, PointMark, Histogram, Legend, Player, Button, Readout, useStepper, rng, num, pct } from '@/widgets/kit';

/** Cargas conocidas; cada mes estima intercepto y prima mediante MCO transversal. */
export default function FamaMacBeth() {
  const [seed,setSeed]=useState(28071), player=useStepper(36,{interval:700});
  const data=useMemo(()=>{
    const g=rng(seed), betas=Array.from({length:24},(_,i)=>.5+i*1.1/23);
    const bbar=betas.reduce((a,b)=>a+b,0)/betas.length;
    const denom=betas.reduce((s,b)=>s+(b-bbar)**2,0);
    const months=Array.from({length:36},()=>{
      const factor=.006+.04*g.normal();
      const r=betas.map(b=>b*factor+.05*g.normal()), mean=r.reduce((a,b)=>a+b,0)/r.length;
      const slope=r.reduce((s,v,i)=>s+(betas[i]-bbar)*(v-mean),0)/denom;
      return {r,slope,intercept:mean-slope*bbar};
    });
    return {betas,months};
  },[seed]);
  const now=data.months[player.step], slopes=data.months.slice(0,player.step+1).map(m=>m.slope), n=slopes.length;
  const mean=slopes.reduce((a,b)=>a+b,0)/n;
  const se=n>1?Math.sqrt(slopes.reduce((s,x)=>s+(x-mean)**2,0)/(n-1)/n):null;
  const h=Math.max(.12,...data.months.map(m=>Math.abs(m.slope)))*1.05;
  const y=Math.max(.20,...data.months.flatMap(m=>m.r.map(Math.abs)))*1.05;
  return <Widget layout="bottom" hint="Reproduce los meses y observa cómo se acumulan las pendientes. El intervalo normal supone meses independientes y es ilustrativo." onReset={()=>{setSeed(28071);player.reset();}}
    controls={<><Player stepper={player} label={i=>`Mes ${i+1} / 36`}/><Button onClick={()=>{setSeed(seed+1);player.reset();}}>Nueva muestra</Button></>}
    readouts={<><Readout label="Pendiente del mes" value={pct(now.slope)}/><Readout label="Prima media acumulada" value={pct(mean)}/><Readout label="Error estándar i.i.d." value={se===null?'Necesita 2 meses':pct(se)}/><Readout label="Intervalo normal 95 %" value={se===null?'No disponible':`${pct(mean-1.96*se)} a ${pct(mean+1.96*se)}`}/></>}>
    <Legend items={[{label:'Activos',color:'var(--viz-1)',kind:'dot'},{label:'Recta del mes',color:'var(--viz-2)',kind:'line'}]}/>
    <Plot x={[-.15,1.8]} y={[-y,y]} equal={false} height={250} xLabel="Beta conocida" yLabel="Exceso del mes" ariaLabel="Regresión transversal mensual">
      <Segment from={[.3,now.intercept+.3*now.slope]} to={[1.8,now.intercept+1.8*now.slope]} color="var(--viz-2)" width={2}/>
      {now.r.map((r,i)=><PointMark key={i} at={[data.betas[i],r]} color="var(--viz-1)" r={3}/>)}
    </Plot>
    <Histogram values={slopes} bins={10} domain={[-h,h]} height={190} x={{label:'Pendientes acumuladas'}}/>
  </Widget>;
}
