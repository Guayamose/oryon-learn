import type { Locale } from '@/lib/i18n';
import { useState } from 'react';
import { Widget, Plot, Curve, Segment, PointMark, Slider, Readout, Legend, pct, num, type Vec2 } from '@/widgets/kit';

/** Compara la pendiente de una recta escogida con la tangente a una frontera de dos activos. */
export default function Tangency({ locale = 'es' }: { locale?: Locale }) {
  const en = locale === 'en';
  const [rf, setRf] = useState(0.02);
  const [w, setW] = useState(1);
  const portfolio = (v: number): Vec2 => [Math.sqrt(v*v*.04+(1-v)*(1-v)*.09+2*v*(1-v)*.012),v*.08+(1-v)*.12];
  // Sigma = [[.04,.012],[.012,.09]], solve Sigma x = mu − rf 1.
  const x1 = .09*(.08-rf)-.012*(.12-rf);
  const x2 = .04*(.12-rf)-.012*(.08-rf);
  const wt = x1/(x1+x2);
  const p = portfolio(w), t = portfolio(wt);
  const sharpe = (p[1]-rf)/p[0];
  const optimum = (t[1]-rf)/t[0];
  return <Widget locale={locale} hint={en ? "Adjust the weight to rotate the line and compare its slope with the maximum. Vary the risk-free rate." : "Mueve el peso para girar la recta, y compara su pendiente con el máximo. Cambia el tipo sin riesgo."} onReset={() => {setRf(.02); setW(1);}}
    controls={<><Slider label={en ? "Risk-free rate" : "Tipo sin riesgo"} value={rf} min={0} max={0.05} step={0.005} onChange={setRf} format={pct} /><Slider label={en ? "Weight in asset 1" : "Peso en activo 1"} value={w} min={-1} max={2} step={0.01} onChange={setW} format={pct} /></>}
    readouts={<><Readout label={en ? "Selected Sharpe ratio" : "Sharpe seleccionado"} value={num(sharpe,3)} /><Readout label={en ? "Maximum Sharpe ratio" : "Sharpe máximo"} value={num(optimum,3)} /><Readout label={en ? "Tangency weight in asset 1" : "Peso tangente en activo 1"} value={pct(wt)} /></>}>
    <Legend items={[{label:(en ? "Two-asset frontier" : "Frontera de dos activos"),color:'var(--viz-1)',kind:'line'},{label:(en ? "Selected line" : "Recta seleccionada"),color:'var(--viz-2)',kind:'line'},{label:(en ? "Tangent" : "Tangente"),color:'var(--viz-5)',kind:'line'}]} />
    <Plot x={[-0.06,0.65]} y={[-0.05,0.3]} equal={false} height={290} xLabel={en ? "Volatility σ" : "Volatilidad σ"} yLabel={en ? "Mean μ" : "Media μ"} ariaLabel={en ? "Slope from the risk-free rate to the selected portfolio" : "Pendiente desde el tipo libre de riesgo hasta la cartera seleccionada"}>
      <Curve points={Array.from({length:201},(_,i)=>portfolio(-1+i*3/200))} color="var(--viz-1)" width={2} />
      <Segment from={[0,rf]} to={[.65,rf+.65*sharpe]} color="var(--viz-2)" width={2} />
      <Segment from={[0,rf]} to={[.65,rf+.65*optimum]} color="var(--viz-5)" width={2} dashed />
      <PointMark at={p} color="var(--viz-2)" r={5} /><PointMark at={t} color="var(--viz-5)" r={5} />
    </Plot>
  </Widget>;
}
