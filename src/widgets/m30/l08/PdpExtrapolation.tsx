import { useMemo, useState } from 'react';
import { Widget, Plot, PointMark, FunctionGraph, Slider, Readout, Legend, rng, num } from '@/widgets/kit';

/** Compara combinaciones PDP con la nube observada y dos efectos del modelo conocido. */
export default function PdpExtrapolation({locale='es'}:{locale?:'es'|'en'}) {
  const en=locale==='en';
  const [rho, setRho] = useState(0.9);
  const [at, setAt] = useState(1.5);
  const base = useMemo(() => {
    const random = rng(314);
    return Array.from({ length: 60 }, () => [random.normal(), random.normal()] as const);
  }, []);
  const data = base.map(([a, b]) => [a, rho * a + Math.sqrt(1 - rho * rho) * b] as const);
  // f(x,z)=x+(x-z)^2/2, normal bivariante estandarizada.
  // PDP centrado: x + x²/2 - 1/2; ALE centrado: x + (1-rho)(x²-1)/2.
  const pdp = (x: number) => x + (x * x - 1) / 2;
  const ale = (x: number) => x + (1 - rho) * (x * x - 1) / 2;
  return <Widget layout="bottom" hint={en?"Increase correlation and move the cut. Red marks combine the same x with each observed z.":"Aumenta la correlación y mueve el corte. Las marcas rojas combinan el mismo x con cada z observado."}
    onReset={() => { setRho(0.9); setAt(1.5); }}
    controls={<><Slider label={en?"Correlation":"Correlación"} value={rho} min={0} max={0.98} step={0.02} onChange={setRho} /><Slider label={en?"x cut":"Corte de x"} value={at} min={-2} max={2} step={0.1} onChange={setAt} /></>}
    readouts={<><Readout label={en?"Centered PDP":"PDP centrado"} value={num(pdp(at), 2)} /><Readout label={en?"Centered ALE":"ALE centrado"} value={num(ale(at), 2)} /></>}>
    <Legend items={[{label:en?'Observed':'Observado',color:'var(--viz-1)',kind:'dot'},{label:en?'Evaluated by PDP':'Evaluado por PDP',color:'var(--viz-8)',kind:'dot'},{label:'PDP',color:'var(--viz-2)',kind:'line'},{label:'ALE',color:'var(--viz-3)',kind:'line'}]} />
    <div style={{display:'grid',gridTemplateColumns:'repeat(auto-fit, minmax(min(100%, 260px), 1fr))',gap:'1rem'}}>
      <Plot x={[-3,3]} y={[-3,3]} height={230} equal={false} ariaLabel={en?"Data and combinations evaluated by PDP":"Datos y combinaciones evaluadas por PDP"} xLabel="x" yLabel="z">
        {data.map(([x,z],i)=><PointMark key={`a${i}`} at={[x,z]} color="var(--viz-1)" r={2.5} />)}
        {data.map(([,z],i)=><PointMark key={`b${i}`} at={[at,z]} color="var(--viz-8)" r={2.5} />)}
      </Plot>
      <Plot x={[-2.5,2.5]} y={[-3,5]} height={230} equal={false} ariaLabel={en?"Centered PDP and ALE effects":"Efectos centrados PDP y ALE"} xLabel="x" yLabel={en?"effect":"efecto"}>
        <FunctionGraph f={pdp} color="var(--viz-2)" width={2.5}/><FunctionGraph f={ale} color="var(--viz-3)" width={2.5}/>
        <PointMark at={[at,pdp(at)]} color="var(--viz-2)"/><PointMark at={[at,ale(at)]} color="var(--viz-3)"/>
      </Plot>
    </div>
  </Widget>;
}
