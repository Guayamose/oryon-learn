import type { Locale } from '@/lib/i18n';
import { useState } from 'react';
import { Widget, Slider, Readout, Plot, Polygon, PointMark, Segment, Legend, num } from '@/widgets/kit';

/** Solución explícita de un problema separable con costes lineales y cuadráticos. */
export default function Costes({ locale = 'es' }: { locale?: Locale }) {
  const en = locale === 'en';
  const [a,setA]=useState(.35),[b,setB]=useState(.2),[c,setC]=useState(.25),[k,setK]=useState(.5),[rho,setRho]=useState(.3);
  const factor=1/(1-.8*rho),aim:[number,number]=[a*factor,b*factor];
  const soft=(x:number)=>Math.sign(x)*Math.max(Math.abs(x)-c,0)/(1+k);
  const chosen:[number,number]=[soft(aim[0]),soft(aim[1])];
  return <Widget locale={locale} layout="bottom" hint={en ? "Change the signals and trading costs. Inside the square the solution places no trades. Outside it, quadratic costs reduce the adjustment." : "Mueve las señales y los costes. Dentro del cuadrado la solución no negocia; fuera, el coste cuadrático reduce el ajuste."} onReset={()=>{setA(.35);setB(.2);setC(.25);setK(.5);setRho(.3)}}
    controls={<><Slider label={en ? "Signal A" : "Señal A"} value={a} min={-.6} max={.6} step={.05} onChange={setA} /><Slider label={en ? "Signal B" : "Señal B"} value={b} min={-.6} max={.6} step={.05} onChange={setB} /><Slider label={en ? "Linear cost c" : "Coste lineal c"} value={c} min={0} max={.6} step={.05} onChange={setC} /><Slider label={en ? "Quadratic cost κ" : "Coste cuadrático κ"} value={k} min={0} max={3} step={.1} onChange={setK} /><Slider label={en ? "Persistence ρ" : "Persistencia ρ"} value={rho} min={0} max={.7} step={.05} onChange={setRho} /></>}
    readouts={<><Readout label={en ? "Approximate target A / B" : "Objetivo aproximado A / B"} value={`${num(aim[0],2)} / ${num(aim[1],2)}`} /><Readout label={en ? "Selected position A / B" : "Posición elegida A / B"} value={`${num(chosen[0],2)} / ${num(chosen[1],2)}`} /></>}>
    <p>{en ? "This dimensionless example starts from a zero position and minimizes ½‖w−a‖² + c‖w‖₁ + κ‖w‖²/2. The target a is a discounted sum with persistence ρ and discount factor 0.8, so a = signal/(1−0.8ρ). The rule illustrates the direction of dynamic trading in this simplified example." : "Ejemplo adimensional con posición actual cero: se minimiza ½‖w−a‖² + c‖w‖₁ + κ‖w‖²/2. El objetivo a es la suma descontada de una señal que persiste con razón ρ y descuento 0.8: a = señal/(1−0.8ρ). Esta regla ilustra una dirección dinámica, pero no es la solución general de Gârleanu-Pedersen."}</p>
    <Legend items={[{label:(en ? "No-trade region" : "Zona sin negociación"),color:'var(--viz-1)',kind:'area'},{label:(en ? "Target a" : "Objetivo a"),color:'var(--viz-2)',kind:'dot'},{label:(en ? "Selected position" : "Posición elegida"),color:'var(--viz-3)',kind:'dot'}]} />
    <div style={{maxWidth:500,margin:'0 auto'}}>
      <Plot x={[-2,2]} y={[-2,2]} height={260} xLabel="A" yLabel="B" ariaLabel={en ? "No-trade region and selected position" : "Zona sin negociación y posición elegida"}>
        <Polygon points={[[-c,-c],[c,-c],[c,c],[-c,c]]} fill="var(--viz-1)" fillOpacity={.15} stroke="var(--viz-1)" />
        <Segment from={[0,0]} to={aim} color="var(--ink-2)" dashed />
        <PointMark at={aim} color="var(--viz-2)" r={5} /><PointMark at={chosen} color="var(--viz-3)" r={5} />
      </Plot>
    </div>
  </Widget>;
}
