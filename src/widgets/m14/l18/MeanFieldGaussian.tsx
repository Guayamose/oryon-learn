import type { Locale } from '@/lib/i18n';
import { useState } from 'react';
import { Widget, Plot, Curve, Slider, Readout, Legend, num, r2, type Vec2 } from '@/widgets/kit';
import {useWidgetLocale} from '@/widgets/kit/locale';

/** Comparación analítica entre una gaussiana correlacionada y su q de campo medio óptima. */
export default function MeanFieldGaussian({ locale: localeOverride }: { locale?: Locale } = {}) {
  const en=useWidgetLocale(localeOverride)==='en';
  const [rho,setRho] = useState(0.8);
  const variance = 1-rho*rho;
  const angles = Array.from({length:121},(_,i) => 2*Math.PI*i/120);
  const target: Vec2[] = angles.map(t => [r2(2*Math.cos(t)),r2(2*(rho*Math.cos(t)+Math.sqrt(variance)*Math.sin(t)))]);
  const approx: Vec2[] = angles.map(t => [r2(2*Math.sqrt(variance)*Math.cos(t)),r2(2*Math.sqrt(variance)*Math.sin(t))]);
  return <Widget locale={localeOverride} hint={en?'Move correlation. The true marginal retains variance 1; each optimal factor variance falls to 1 − ρ².':'Mueve la correlación. La marginal verdadera mantiene varianza 1; la varianza de cada factor óptimo cae a 1 − ρ².'} onReset={() => setRho(0.8)}
    controls={<Slider label={en?'Correlation ρ':'Correlación ρ'} min={-0.95} max={0.95} step={0.05} value={rho} onChange={setRho} />}
    readouts={<><Readout label={en?'True marginal variance':'Varianza marginal verdadera'} value="1.00" /><Readout label={en?'Variance of each q factor':'Varianza de cada factor q'} value={num(variance,3)} /><Readout label="KL(q ‖ p)" value={num(-0.5*Math.log(variance),3)} /></>}>
    <Legend items={[{label:en?'True posterior':'Posterior verdadera',color:'var(--ink-2)',kind:'line'},{label:en?'Optimal mean field':'Campo medio óptimo',color:'var(--viz-5)',kind:'line'}]} />
    <div style={{maxWidth:400,margin:'0 auto'}}><Plot x={[-2.5,2.5]} y={[-2.5,2.5]} equal ariaLabel={en?'Correlated posterior and mean-field ellipses':'Elipses de posterior correlacionada y campo medio'}>
      <Curve points={target} color="var(--ink-2)" width={2} /><Curve points={approx} color="var(--viz-5)" width={2.5} />
    </Plot></div>
  </Widget>;
}
