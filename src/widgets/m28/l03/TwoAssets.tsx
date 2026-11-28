import type { Locale } from '@/lib/i18n';
import { useState } from 'react';
import { Widget, Plot, Curve, Draggable, PointMark, Slider, Readout, Legend, pct, type Vec2 } from '@/widgets/kit';

/** La curva de carteras de dos activos muestra cómo la correlación modifica la diversificación. */
export default function TwoAssets({ locale = 'es' }: { locale?: Locale }) {
  const en = locale === 'en';
  const [a, setA] = useState<Vec2>([0.2, 0.08]);
  const [b, setB] = useState<Vec2>([0.3, 0.12]);
  const [rho, setRho] = useState(0.2);
  const [weight, setWeight] = useState(0.5);
  const portfolio = (w: number): Vec2 => {
    const v = w * w * a[0] ** 2 + (1 - w) ** 2 * b[0] ** 2 + 2 * w * (1 - w) * rho * a[0] * b[0];
    return [Math.sqrt(Math.max(0, v)), w * a[1] + (1 - w) * b[1]];
  };
  const path = Array.from({ length: 101 }, (_, i) => portfolio(i / 100));
  const selected = portfolio(weight);
  const constrain = (v: Vec2): Vec2 => [Math.max(0.03, Math.min(0.4, v[0])), Math.max(0, Math.min(0.2, v[1]))];
  return <Widget locale={locale} hint={en ? "Drag the assets and vary correlation. At −1, find the weight that eliminates variance." : "Arrastra los activos y cambia la correlación. En −1, busca el peso que anula el riesgo."} onReset={() => { setA([0.2, 0.08]); setB([0.3, 0.12]); setRho(0.2); setWeight(0.5); }}
    controls={<><Slider label={en ? "Correlation ρ" : "Correlación ρ"} value={rho} min={-1} max={1} step={0.05} onChange={setRho} /><Slider label={en ? "Weight of asset 1" : "Peso del activo 1"} value={weight} min={0} max={1} step={0.01} onChange={setWeight} format={pct} /></>}
    readouts={<><Readout label={en ? "Portfolio volatility" : "Volatilidad de cartera"} value={pct(selected[0])} /><Readout label={en ? "Portfolio mean" : "Media de cartera"} value={pct(selected[1])} /></>}>
    <Legend items={[{label:(en ? "Long-only combinations" : "Combinaciones sin cortos"),color:'var(--viz-1)',kind:'line'},{label:(en ? "Selected portfolio" : "Cartera seleccionada"),color:'var(--viz-5)',kind:'dot'}]} />
    <Plot x={[-0.04,0.42]} y={[-0.02,0.21]} equal={false} height={290} xLabel={en ? "Volatility σ" : "Volatilidad σ"} yLabel={en ? "Mean μ" : "Media μ"} ariaLabel={en ? "Two-asset portfolios in volatility and mean coordinates" : "Combinaciones de dos activos en el plano volatilidad y media"}>
      <Curve points={path} color="var(--viz-1)" width={2.5} />
      <PointMark at={selected} color="var(--viz-5)" r={5} />
      <Draggable value={a} onChange={v => setA(constrain(v))} constrain={constrain} color="var(--viz-2)" label="1" name={en ? "Asset 1" : "Activo 1"} />
      <Draggable value={b} onChange={v => setB(constrain(v))} constrain={constrain} color="var(--viz-3)" label="2" name={en ? "Asset 2" : "Activo 2"} />
    </Plot>
  </Widget>;
}
