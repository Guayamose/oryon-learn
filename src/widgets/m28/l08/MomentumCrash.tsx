import type { Locale } from '@/lib/i18n';
import { Widget, Plot, Curve, PointMark, Legend, Player, Readout, useStepper, pct, num, type Vec2 } from '@/widgets/kit';

/** Ejemplo hipotético: betas de ganadores y perdedores cambian durante caída y rebote. */
export default function MomentumCrash({ locale = 'es' }: { locale?: Locale }) {
  const en = locale === 'en';
  const player=useStepper(10,{interval:700,startAtEnd:true});
  const market=[.02,-.04,-.10,-.12,-.08,-.03,.12,.15,.08,.03];
  const bw=[1.1,1,.9,.8,.7,.6,.6,.5,.7,.8], bl=[1.1,1.15,1.3,1.45,1.6,1.8,2,2.1,1.7,1.4];
  const ew=[.01,.01,.005,0,.005,.004,.005,.005,.004,.003], el=[-.01,-.005,-.003,-.002,0,.002,.003,.004,.003,.002];
  let w=0,l=0; const W:Vec2[]=[],L:Vec2[]=[],D:Vec2[]=[];
  market.forEach((m,i)=>{w+=bw[i]*m+ew[i];l+=bl[i]*m+el[i];W.push([i+1,w]);L.push([i+1,l]);D.push([i+1,w-l]);});
  const bound=Math.max(...[...W,...L,...D].map(p=>Math.abs(p[1])))*1.1, n=player.step+1;
  return <Widget locale={locale} layout="bottom" hint={en ? "Play through the crash and rebound. The hypothetical long–short return is a running sum that illustrates the effect of beta." : "Reproduce la caída y el rebote. La suma larga menos corta muestra el papel de la beta, no una rentabilidad compuesta ni un episodio histórico."} onReset={()=>{player.setPlaying(false);player.setStep(9);}}
    controls={<Player locale={locale} stepper={player} label={i=>`${en ? 'Month' : 'Mes'} ${i+1} / 10`}/>}
    readouts={<><Readout label={en ? "Monthly market return" : "Mercado del mes"} value={pct(market[player.step])}/><Readout label={en ? "Winner beta" : "Beta de ganadores"} value={num(bw[player.step],2)}/><Readout label={en ? "Loser beta" : "Beta de perdedores"} value={num(bl[player.step],2)}/><Readout label={en ? "Long–short beta" : "Beta larga menos corta"} value={num(bw[player.step]-bl[player.step],2)}/><Readout label={en ? "Running sum of the spread" : "Spread acumulado aditivo"} value={pct(D[player.step][1])}/></>}>
    <Legend items={[{label:(en ? "Winners" : "Ganadores"),color:'var(--viz-1)',kind:'line'},{label:(en ? "Losers" : "Perdedores"),color:'var(--viz-2)',kind:'line'},{label:(en ? "Long minus short" : "Largo menos corto"),color:'var(--viz-5)',kind:'line'}]}/>
    <Plot x={[-.9,10.5]} y={[-bound,bound]} equal={false} height={270} xLabel={en ? "Month" : "Mes"} yLabel={en ? "Sum of returns" : "Suma de retornos"} ariaLabel={en ? "Hypothetical momentum crash and rebound" : "Caída y rebote de momentum hipotético"}>
      <Curve points={W.slice(0,n)} color="var(--viz-1)" width={2}/><Curve points={L.slice(0,n)} color="var(--viz-2)" width={2}/><Curve points={D.slice(0,n)} color="var(--viz-5)" width={2}/>
      <PointMark at={W[player.step]} color="var(--viz-1)" r={4}/><PointMark at={L[player.step]} color="var(--viz-2)" r={4}/><PointMark at={D[player.step]} color="var(--viz-5)" r={4}/>
    </Plot>
  </Widget>;
}
