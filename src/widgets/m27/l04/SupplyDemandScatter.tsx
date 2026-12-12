import { useMemo, useState } from 'react';
import { Button, Plot, Readout, Slider, Widget, num, r2, rng, usePlot } from '@/widgets/kit';

const N = 300, DEMAND_INTERCEPT = 10, SUPPLY_INTERCEPT = 2, DEMAND_SLOPE = -1, SUPPLY_SLOPE = .7;
type Point = { price: number; quantity: number };

export function equilibriumSample(seed: number, varianceDemand: number, varianceSupply: number) {
  const random = rng(seed), points: Point[] = [];
  for (let i = 0; i < N; i++) {
    const demandShock = Math.sqrt(varianceDemand) * random.normal();
    const supplyShock = Math.sqrt(varianceSupply) * random.normal();
    const price = (DEMAND_INTERCEPT - SUPPLY_INTERCEPT + demandShock - supplyShock) / (SUPPLY_SLOPE - DEMAND_SLOPE);
    const quantity = DEMAND_INTERCEPT + DEMAND_SLOPE * price + demandShock;
    points.push({ price, quantity });
  }
  const meanPrice = points.reduce((s, p) => s + p.price, 0) / N;
  const meanQuantity = points.reduce((s, p) => s + p.quantity, 0) / N;
  const sxx = points.reduce((s, p) => s + (p.price - meanPrice) ** 2, 0);
  const slope = sxx > 1e-18 ? points.reduce((s, p) => s + (p.price - meanPrice) * (p.quantity - meanQuantity), 0) / sxx : null;
  const varianceTotal = varianceDemand + varianceSupply;
  const theory = varianceTotal > 0 ? (SUPPLY_SLOPE * varianceDemand + DEMAND_SLOPE * varianceSupply) / varianceTotal : null;
  return { points, meanPrice, meanQuantity, slope, theory };
}
type Data = ReturnType<typeof equilibriumSample>;

function Graph({ data }: { data: Data }) {
  const { sx, sy, xDomain, clipId } = usePlot();
  const line = (f: (x: number) => number, color: string, dash?: string) => <line x1={r2(sx(xDomain[0]))} y1={r2(sy(f(xDomain[0])))} x2={r2(sx(xDomain[1]))} y2={r2(sy(f(xDomain[1])))} stroke={color} strokeWidth="2.2" strokeDasharray={dash} />;
  return <g clipPath={`url(#${clipId})`}>
    {line(price => DEMAND_INTERCEPT + DEMAND_SLOPE * price, 'var(--viz-2)', '8 4')}
    {line(price => SUPPLY_INTERCEPT + SUPPLY_SLOPE * price, 'var(--viz-3)', '2 4')}
    {data.points.map((p, i) => <circle key={i} cx={r2(sx(p.price))} cy={r2(sy(p.quantity))} r="2.7" fill="var(--viz-1)" opacity="0.58" />)}
    {data.slope !== null && line(price => data.meanQuantity + data.slope! * (price - data.meanPrice), 'var(--viz-5)')}
  </g>;
}

export default function SupplyDemandScatter({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const english = locale === 'en';
  const [varianceDemand, setVarianceDemand] = useState(1);
  const [varianceSupply, setVarianceSupply] = useState(2);
  const [seed, setSeed] = useState(270404);
  const data = useMemo(() => equilibriumSample(seed, varianceDemand, varianceSupply), [seed, varianceDemand, varianceSupply]);
  const xmin = Math.min(0, ...data.points.map(p => p.price)) - .5;
  const xmax = Math.max(9, ...data.points.map(p => p.price)) + .5;
  const ymin = Math.min(0, ...data.points.map(p => p.quantity), DEMAND_INTERCEPT + DEMAND_SLOPE * xmax, SUPPLY_INTERCEPT + SUPPLY_SLOPE * xmin) - .5;
  const ymax = Math.max(11, ...data.points.map(p => p.quantity), DEMAND_INTERCEPT + DEMAND_SLOPE * xmin, SUPPLY_INTERCEPT + SUPPLY_SLOPE * xmax) + .5;
  const text = { color: 'var(--ink-2)', fontSize: 'var(--text-sm)', margin: '0.55rem 0' };
  return <Widget layout="bottom" hint={english ? "Change the variances of both shocks and compare slopes." : "Cambia las varianzas de ambos shocks y compara las pendientes."}
    onReset={() => { setVarianceDemand(1); setVarianceSupply(2); setSeed(270404); }}
    controls={<>
      <Slider label={english ? "Demand shock variance" : "Varianza del shock de demanda"} value={varianceDemand} min={0} max={4} step={.1} onChange={setVarianceDemand} format={v => num(v, 1)} />
      <Slider label={english ? "Supply shock variance" : "Varianza del shock de oferta"} value={varianceSupply} min={0} max={4} step={.1} onChange={setVarianceSupply} format={v => num(v, 1)} />
      <Button onClick={() => setSeed(s => s + 1)}>{english ? 'New shocks' : 'Nuevos shocks'}</Button>
    </>}
    readouts={<>
      <Readout label={english ? "OLS slope of scatter" : "Pendiente OLS de la nube"} value={data.slope === null ? (english ? 'Undefined' : 'No definida') : num(data.slope, 3)} emphasis />
      <Readout label={english ? "OLS population limit" : "Límite poblacional OLS"} value={data.theory === null ? (english ? 'Undefined' : 'No definido') : num(data.theory, 3)} />
      <Readout label={english ? "Demand slope" : "Pendiente de demanda"} value={num(DEMAND_SLOPE, 2)} />
      <Readout label={english ? "Supply slope" : "Pendiente de oferta"} value={num(SUPPLY_SLOPE, 2)} />
      <Readout label={english ? "Equilibria" : "Equilibrios"} value={String(N)} />
      <Readout label={english ? "Seed" : "Semilla"} value={String(seed)} />
    </>}>
    <p style={text}>{english ? "Each point is an equilibrium calculated by equating supply and demand after two independent shocks. The long-dashed demand and short-dashed supply lines show structural functions without shocks; the solid line fits the equilibrium cloud." : <> Cada punto es un equilibrio calculado igualando oferta y demanda tras dos shocks independientes. La demanda de trazos largos y la oferta de trazos cortos muestran las funciones estructurales sin shocks; la recta continua ajusta la nube de equilibrios.</>}</p>
    <Plot x={[xmin, xmax]} y={[ymin, ymax]} equal={false} height={300} xLabel={english ? "Price P" : "Precio P"} yLabel={english ? "Quantity Q" : "Cantidad Q"} margin={{ left: 52, bottom: 42, right: 14, top: 12 }} ariaLabel={english ? "Simulated supply and demand equilibria, structural curves and OLS regression of quantity on price" : "Equilibrios de oferta y demanda simulados, curvas estructurales y regresión OLS de cantidad sobre precio"}>
      <Graph data={data} />
    </Plot>
    <div style={{display:'flex',flexWrap:'wrap',gap:'0.5rem 1rem',fontSize:'var(--text-sm)'}}>
      {[
        {label: english ? 'Equilibria' : 'Equilibrios', color:'var(--viz-1)', kind:'dot'},
        {label: english ? 'Demand without shock' : 'Demanda sin shock', color:'var(--viz-2)', dash:'8 4'},
        {label: english ? 'Supply without shock' : 'Oferta sin shock', color:'var(--viz-3)', dash:'2 4'},
        {label: english ? 'OLS on equilibria' : 'OLS en equilibrios', color:'var(--viz-5)'}
      ].map(item => <span key={item.label} style={{display:'inline-flex',alignItems:'center',gap:'0.35rem'}}>
        <svg aria-hidden="true" width="28" height="12" viewBox="0 0 28 12">{item.kind === 'dot' ? <circle cx="14" cy="6" r="3" fill={item.color} /> : <line x1="1" y1="6" x2="27" y2="6" stroke={item.color} strokeWidth="2.2" strokeDasharray={item.dash} />}</svg>{item.label}
      </span>)}
    </div>
    <p style={text}>{english ? "Synthetic linear model: Qᵈ = 10 − P + uᵈ and Qˢ = 2 + 0.7P + uˢ, with centered independent normal shocks. Every point satisfies Qᵈ = Qˢ. This approximation has no positivity constraints, so large shocks may produce negative prices or quantities." : <> Modelo sintético lineal: Qᵈ = 10 − P + uᵈ y Qˢ = 2 + 0,7P + uˢ, con shocks normales centrados e independientes. Cada punto satisface Qᵈ = Qˢ. El modelo es una aproximación sin restricciones de positividad, por lo que con shocks grandes puede producir precios o cantidades negativas.</>}</p>
    <p style={text}>{english ? "If only supply varies, points trace demand; if only demand varies, they trace supply. When both vary, the population slope of Q on P is [0.7 Var(uᵈ) − Var(uˢ)] / [Var(uᵈ) + Var(uˢ)]. The sample slope fluctuates around that limit and can coincide with a curve by chance. If both variances are zero, all points coincide and the OLS slope is undefined." : <> Si solo varía la oferta, los puntos recorren la demanda; si solo varía la demanda, recorren la oferta. Cuando varían ambas, la pendiente poblacional de Q sobre P es [0,7 Var(uᵈ) − Var(uˢ)] / [Var(uᵈ) + Var(uˢ)]. La pendiente muestral oscila alrededor de ese límite y puede coincidir por azar con una curva. Si ambas varianzas son cero, todos los puntos coinciden y no existe pendiente OLS.</>}</p>
    <p style={text}>{english ? "Variation is simulated with a fixed seed, not from an observed market. The variances change the spread of the same normalized shocks until you select “New shocks”." : <> La variación es simulada con una semilla fija, no procede de un mercado observado. Las varianzas cambian la dispersión de los mismos shocks normalizados hasta que pulses «Nuevos shocks».</>}</p>
  </Widget>;
}
