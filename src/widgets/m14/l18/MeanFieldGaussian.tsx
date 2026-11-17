import { useState } from 'react';
import { Widget, Plot, Curve, Slider, Readout, Legend, num, r2, type Vec2 } from '@/widgets/kit';

/** Comparación analítica entre una gaussiana correlacionada y su q de campo medio óptima. */
export default function MeanFieldGaussian() {
  const [rho,setRho] = useState(0.8);
  const variance = 1-rho*rho;
  const angles = Array.from({length:121},(_,i) => 2*Math.PI*i/120);
  const target: Vec2[] = angles.map(t => [r2(2*Math.cos(t)),r2(2*(rho*Math.cos(t)+Math.sqrt(variance)*Math.sin(t)))]);
  const approx: Vec2[] = angles.map(t => [r2(2*Math.sqrt(variance)*Math.cos(t)),r2(2*Math.sqrt(variance)*Math.sin(t))]);
  return <Widget hint="Mueve la correlación. La marginal verdadera mantiene varianza 1; la varianza de cada factor óptimo cae a 1 − ρ²." onReset={() => setRho(0.8)}
    controls={<Slider label="Correlación ρ" min={-0.95} max={0.95} step={0.05} value={rho} onChange={setRho} />}
    readouts={<><Readout label="Varianza marginal verdadera" value="1.00" /><Readout label="Varianza de cada factor q" value={num(variance,3)} /><Readout label="KL(q ‖ p)" value={num(-0.5*Math.log(variance),3)} /></>}>
    <Legend items={[{label:'Posterior verdadera',color:'var(--ink-2)',kind:'line'},{label:'Campo medio óptimo',color:'var(--viz-5)',kind:'line'}]} />
    <div style={{maxWidth:400,margin:'0 auto'}}><Plot x={[-2.5,2.5]} y={[-2.5,2.5]} equal ariaLabel="Elipses de posterior correlacionada y campo medio">
      <Curve points={target} color="var(--ink-2)" width={2} /><Curve points={approx} color="var(--viz-5)" width={2.5} />
    </Plot></div>
  </Widget>;
}
