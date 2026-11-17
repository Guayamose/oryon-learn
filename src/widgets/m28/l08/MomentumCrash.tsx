import { Widget, Plot, Curve, PointMark, Legend, Player, Readout, useStepper, pct, num, type Vec2 } from '@/widgets/kit';

/** Ejemplo hipotético: betas de ganadores y perdedores cambian durante caída y rebote. */
export default function MomentumCrash() {
  const player=useStepper(10,{interval:700,startAtEnd:true});
  const market=[.02,-.04,-.10,-.12,-.08,-.03,.12,.15,.08,.03];
  const bw=[1.1,1,.9,.8,.7,.6,.6,.5,.7,.8], bl=[1.1,1.15,1.3,1.45,1.6,1.8,2,2.1,1.7,1.4];
  const ew=[.01,.01,.005,0,.005,.004,.005,.005,.004,.003], el=[-.01,-.005,-.003,-.002,0,.002,.003,.004,.003,.002];
  let w=0,l=0; const W:Vec2[]=[],L:Vec2[]=[],D:Vec2[]=[];
  market.forEach((m,i)=>{w+=bw[i]*m+ew[i];l+=bl[i]*m+el[i];W.push([i+1,w]);L.push([i+1,l]);D.push([i+1,w-l]);});
  const bound=Math.max(...[...W,...L,...D].map(p=>Math.abs(p[1])))*1.1, n=player.step+1;
  return <Widget layout="bottom" hint="Reproduce la caída y el rebote. La suma larga menos corta muestra el papel de la beta, no una rentabilidad compuesta ni un episodio histórico." onReset={()=>{player.setPlaying(false);player.setStep(9);}}
    controls={<Player stepper={player} label={i=>`Mes ${i+1} / 10`}/>}
    readouts={<><Readout label="Mercado del mes" value={pct(market[player.step])}/><Readout label="Beta de ganadores" value={num(bw[player.step],2)}/><Readout label="Beta de perdedores" value={num(bl[player.step],2)}/><Readout label="Beta larga menos corta" value={num(bw[player.step]-bl[player.step],2)}/><Readout label="Spread acumulado aditivo" value={pct(D[player.step][1])}/></>}>
    <Legend items={[{label:'Ganadores',color:'var(--viz-1)',kind:'line'},{label:'Perdedores',color:'var(--viz-2)',kind:'line'},{label:'Largo menos corto',color:'var(--viz-5)',kind:'line'}]}/>
    <Plot x={[-.9,10.5]} y={[-bound,bound]} equal={false} height={270} xLabel="Mes" yLabel="Suma de retornos" ariaLabel="Caída y rebote de momentum hipotético">
      <Curve points={W.slice(0,n)} color="var(--viz-1)" width={2}/><Curve points={L.slice(0,n)} color="var(--viz-2)" width={2}/><Curve points={D.slice(0,n)} color="var(--viz-5)" width={2}/>
      <PointMark at={W[player.step]} color="var(--viz-1)" r={4}/><PointMark at={L[player.step]} color="var(--viz-2)" r={4}/><PointMark at={D[player.step]} color="var(--viz-5)" r={4}/>
    </Plot>
  </Widget>;
}
