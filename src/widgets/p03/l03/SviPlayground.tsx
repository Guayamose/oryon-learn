import { useMemo, useState } from 'react';
import { Widget, Slider, Plot, Curve, Readout, Callout, num, type Vec2 } from '@/widgets/kit';
import type { Locale } from '@/lib/i18n';

function domain(points: Vec2[], lo: number, hi: number): [number, number] {
  const values = points.map(p => p[1]).filter(Number.isFinite);
  const low = Math.min(lo, ...values), high = Math.max(hi, ...values), margin = (high-low)*.05;
  return [low-margin,high+margin];
}

/** SVI y su densidad analítica: muestra solo una malla, no certifica las colas. */
export default function SviPlayground({ locale = 'es' }: { locale?: Locale }) {
  const english = locale === 'en';
  const [a, setA] = useState(.02), [b, setB] = useState(.15), [rho, setRho] = useState(-.4);
  const [m, setM] = useState(0), [s, setS] = useState(.15);
  const out = useMemo(() => {
    const variance: Vec2[] = [], vol: Vec2[] = [], density: Vec2[] = [];
    let minG = Infinity, valid = true;
    for (let i = 0; i <= 240; i++) {
      const k = -1.2 + i / 100, x = k - m, z = Math.sqrt(x*x+s*s);
      const w = a + b*(rho*x+z), dw = b*(rho+x/z), d2w = b*s*s/(z*z*z);
      variance.push([k,w]);
      if (w <= 0) { valid = false; vol.push([k,NaN]); density.push([k,NaN]); continue; }
      const g = (1-k*dw/(2*w))**2-dw*dw*(1/w+.25)/4+d2w/2;
      const d2 = -k/Math.sqrt(w)-Math.sqrt(w)/2, K = 100*Math.exp(k);
      minG = Math.min(minG,g); vol.push([k,Math.sqrt(w)]);
      density.push([k,Math.exp(-d2*d2/2)/Math.sqrt(2*Math.PI)/K/Math.sqrt(w)*g]);
    }
    return { variance, vol, density, minG, valid, minW: a+b*s*Math.sqrt(1-rho*rho) };
  },[a,b,rho,m,s]);
  const reset = () => {setA(.02);setB(.15);setRho(-.4);setM(0);setS(.15);};
  return <Widget layout="bottom" onReset={reset} hint={english ? 'Move one parameter at a time. Minimum variance and slopes are calculated over the whole axis; minimum g is checked only on the displayed grid.' : 'Mueve un parámetro cada vez. El mínimo de varianza y las pendientes se calculan en todo el eje; el mínimo de g solo se comprueba en la malla dibujada.'}
    controls={<>
      <Slider label={english?'Level a':'Nivel a'} min={-.04} max={.12} step={.005} value={a} onChange={setA} format={v=>num(v,3)} />
      <Slider label={english?'Scale b':'Escala b'} min={.01} max={.8} step={.01} value={b} onChange={setB} format={v=>num(v,2)} />
      <Slider label={english?'Asymmetry ρ':'Asimetría ρ'} min={-.9} max={.9} step={.05} value={rho} onChange={setRho} format={v=>num(v,2)} />
      <Slider label={english?'Shift m':'Desplazamiento m'} min={-.5} max={.5} step={.05} value={m} onChange={setM} format={v=>num(v,2)} />
      <Slider label={english?'Curvature σ':'Curvatura σ'} min={.05} max={.5} step={.05} value={s} onChange={setS} format={v=>num(v,2)} />
    </>}
    readouts={<>
      <Readout label={english?'Global minimum w':'Mínimo global de w'} value={num(out.minW,4)} />
      <Readout label={english?'Left slope':'Pendiente izquierda'} value={num(b*(1-rho),3)} />
      <Readout label={english?'Right slope':'Pendiente derecha'} value={num(b*(1+rho),3)} />
      <Readout label={english?'Minimum g on grid':'Mínimo g en malla'} value={out.valid ? num(out.minG,3) : english?'undefined':'no definido'} />
      {out.minW<=0 ? <Callout tone="warn">{english?'Variance is not positive over the whole axis.':'La varianza no es positiva en todo el eje.'}</Callout> : out.minG<0 ? <Callout tone="warn">{english?'Density is negative on the grid.':'Hay densidad negativa en la malla.'}</Callout> : <Callout tone="info">{english?'The grid does not certify global absence of arbitrage.':'La malla no certifica ausencia global de arbitraje.'}</Callout>}
    </>}>
    <strong>{english?'Total variance':'Varianza total'}</strong>
    <Plot x={[-1.2,1.2]} y={domain(out.variance,-.02,.15)} equal={false} height={180} xLabel="k" yLabel="w" ariaLabel={english?'SVI total variance':'Varianza total SVI'}><Curve points={out.variance}/></Plot>
    <strong>{english?'Implied volatility, T = 1':'Volatilidad implícita, T = 1'}</strong>
    <Plot x={[-1.2,1.2]} y={domain(out.vol,0,.4)} equal={false} height={180} xLabel="k" yLabel="σ imp" ariaLabel={english?'Implied volatility':'Volatilidad implícita'}><Curve points={out.vol}/></Plot>
    <strong>{english?'Risk-neutral density, F = 100':'Densidad neutral al riesgo, F = 100'}</strong>
    <Plot x={[-1.2,1.2]} y={domain(out.density,-.005,.03)} equal={false} height={180} xLabel="k" yLabel="q(K)" ariaLabel={english?'Density by strike':'Densidad por strike'}><Curve points={out.density}/></Plot>
  </Widget>;
}
