import { useMemo, useState } from 'react';
import { Widget, Plot, Segment, PointMark, Curve, FunctionGraph, Slider, Readout, Legend, Draggable, useNarrow, num, clamp, type Vec2 } from '@/widgets/kit';
import { lognormalAbsDev, PlotText } from './lib';

/*
  Interactivo 5 de m11-l07: ¿qué premia cada métrica de regresión?
  Modelo explícito: Y ~ LogNormal(0, σ²) (asimétrica a la derecha, positiva) y una predicción constante c.
  RMSE(c) = √(Var Y + (E Y − c)²); MAE(c) = E|Y − c|; MAPE(c) = E|Y − c|/Y = c · E|Z − 1/c| con Z = 1/Y ~ LogNormal(0, σ²).
  Minimizadores exactos: media e^{σ²/2}, mediana 1 y, para el MAPE, la mediana de la densidad ∝ f(y)/y, que es e^{−σ²}.
  Arriba, la densidad con los tres minimizadores; abajo, el exceso relativo de cada métrica sobre su mínimo frente a c.
  Descubre: tres métricas razonables eligen tres predicciones distintas, y el MAPE premia quedarse corto.
*/

const C0 = 0.1;
const C1 = 3;

export default function RegressionMinimizers({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const narrow = useNarrow();
  const [s, setS] = useState(0.75);
  const [c, setC] = useState(1.6);

  const mean = Math.exp((s * s) / 2);
  const varY = (Math.exp(s * s) - 1) * Math.exp(s * s);
  const med = 1;
  const mapeMin = Math.exp(-s * s);

  const rmse = (x: number) => Math.sqrt(varY + (mean - x) ** 2);
  const mae = (x: number) => lognormalAbsDev(x, 0, s);
  const mape = (x: number) => x * lognormalAbsDev(1 / x, 0, s);

  const mins = useMemo(() => ({ rmse: Math.sqrt(varY), mae: lognormalAbsDev(1, 0, s), mape: mapeMin * lognormalAbsDev(1 / mapeMin, 0, s) }), [s, varY, mapeMin]);
  const curves = useMemo(() => {
    const n = 300;
    const mk = (f: (x: number) => number, m: number): Vec2[] =>
      Array.from({ length: n + 1 }, (_, k) => {
        const x = C0 + ((C1 - C0) * k) / n;
        return [x, f(x) / m - 1] as Vec2;
      });
    return { rmse: mk(rmse, mins.rmse), mae: mk(mae, mins.mae), mape: mk(mape, mins.mape) };
  }, [s, mins]); // eslint-disable-line react-hooks/exhaustive-deps

  const dens = (y: number) => (y <= 0 ? 0 : Math.exp(-((Math.log(y) / s) ** 2) / 2) / (y * s * Math.sqrt(2 * Math.PI)));
  const dMax = useMemo(() => {
    let m = 0;
    for (let k = 1; k <= 300; k++) m = Math.max(m, dens((C1 * k) / 300));
    return m * 1.18;
  }, [s]); // eslint-disable-line react-hooks/exhaustive-deps

  const rsq = -((mean - c) ** 2) / varY; // R² de una constante: 1 − MSE/Var Y = −(E Y − c)²/Var Y
  const COLS = { rmse: 'var(--viz-1)', mae: 'var(--viz-3)', mape: 'var(--viz-2)' };
  const lbl = { fontWeight: 400, fontSize: narrow ? 9.5 : 11, fill: 'var(--viz-text)' } as const;
  const xt = [0.5, 1, 1.5, 2, 2.5, 3];

  return (
    <Widget
      layout="bottom"
      onReset={() => {
        setS(0.75);
        setC(1.6);
      }}
      hint={en ? "Drag constant prediction $c$ and change skew $\\sigma$. Each metric is minimized at a different point of the distribution." : "Arrastra la predicción constante $c$ y cambia la asimetría $\\sigma$. Cada métrica tiene su mínimo en un punto distinto de la distribución."}
      controls={
        <>
          <Slider label={en ? "Constant prediction $c$" : "Predicción constante $c$"} value={c} min={C0} max={C1} step={0.01} onChange={setC} format={(v) => num(v, 2)} />
          <Slider label={en ? "Skew $\\sigma$ of $\\log Y$" : "Asimetría $\\sigma$ de $\\log Y$"} value={s} min={0.2} max={1.2} step={0.01} onChange={setS} format={(v) => num(v, 2)} />
        </>
      }
      readouts={
        <>
          <Readout label="RMSE(c)" value={num(rmse(c), 3)} color={COLS.rmse} />
          <Readout label="MAE(c)" value={num(mae(c), 3)} color={COLS.mae} />
          <Readout label="MAPE(c)" value={`${num(100 * mape(c), 1)} %`} color={COLS.mape} />
          <Readout label="R²(c)" value={num(rsq, 3)} />
          <Readout label={en ? "RMSE minimum: mean $e^{\\sigma^2/2}$" : "Mínimo del RMSE: media $e^{\\sigma^2/2}$"} value={num(mean, 3)} color={COLS.rmse} emphasis />
          <Readout label={en ? "MAE minimum: median" : "Mínimo del MAE: mediana"} value={num(med, 3)} color={COLS.mae} emphasis />
          <Readout label={en ? "MAPE minimum: $e^{-\\sigma^2}$" : "Mínimo del MAPE: $e^{-\\sigma^2}$"} value={num(mapeMin, 3)} color={COLS.mape} emphasis />
        </>
      }
    >
      <div style={{ fontFamily: 'var(--font-sans)', fontSize: '0.78rem', fontWeight: 600, color: 'var(--ink-2)', margin: '0 0 0.1rem 0.2rem' }}>{en ? "Density of Y and the three “best” constants" : "Densidad de Y y las tres «mejores» constantes"}</div>
      <Plot x={[0, C1 + 0.12]} y={[-dMax * 0.16, dMax]} equal={false} height={narrow ? 130 : 150} grid={false} axes={false} ticks={false} margin={{ left: 12, right: 12, top: 6, bottom: 2 }} ariaLabel={en ? "Lognormal density with mean, median and MAPE minimizer" : "Densidad lognormal con media, mediana y minimizador del MAPE"}>
        <Segment from={[0, 0]} to={[C1, 0]} color="var(--viz-axis)" width={1} />
        <FunctionGraph f={dens} domain={[0.005, C1]} color="var(--ink-2)" width={2} />
        <Segment from={[mean, 0]} to={[mean, dMax * 0.9]} color={COLS.rmse} width={2} />
        <Segment from={[med, 0]} to={[med, dMax * 0.9]} color={COLS.mae} width={2} />
        <Segment from={[mapeMin, 0]} to={[mapeMin, dMax * 0.9]} color={COLS.mape} width={2} />
        <Segment from={[c, 0]} to={[c, dMax]} color="var(--ink)" width={1.5} dashed />
        {xt.map((v) => (
          <PlotText key={v} at={[v, 0]} offset={[0, 10]} style={lbl}>
            {num(v, 1)}
          </PlotText>
        ))}
      </Plot>
      <div style={{ fontFamily: 'var(--font-sans)', fontSize: '0.78rem', fontWeight: 600, color: 'var(--ink-2)', margin: '0.4rem 0 0.1rem 0.2rem' }}>{en ? "Each metric’s excess above its own minimum (0 = optimum)" : "Exceso de cada métrica sobre su propio mínimo (0 = óptimo)"}</div>
      <Plot x={[-(narrow ? 0.6 : 0.3), C1 + 0.12]} y={[-0.1, 1.08]} equal={false} height={narrow ? 200 : 240} grid={false} axes={false} ticks={false} margin={{ left: 2, right: 12, top: 6, bottom: 2 }} ariaLabel={en ? "Relative excess of RMSE, MAE and MAPE versus constant prediction" : "Exceso relativo de RMSE, MAE y MAPE frente a la predicción constante"}>
        {[0.25, 0.5, 0.75, 1].map((v) => (
          <g key={v}>
            <Segment from={[0, v]} to={[C1, v]} color="var(--viz-grid)" width={1} />
            <PlotText at={[0, v]} anchor="end" offset={[-5, 0]} style={lbl}>
              {`+${num(100 * v, 0)} %`}
            </PlotText>
          </g>
        ))}
        <Segment from={[0, 0]} to={[C1, 0]} color="var(--viz-axis)" width={1} />
        {xt.map((v) => (
          <PlotText key={v} at={[v, 0]} offset={[0, 11]} style={lbl}>
            {num(v, 1)}
          </PlotText>
        ))}
        <Curve points={curves.rmse} color={COLS.rmse} width={2.25} />
        <Curve points={curves.mae} color={COLS.mae} width={2.25} />
        <Curve points={curves.mape} color={COLS.mape} width={2.25} />
        <PointMark at={[mean, 0]} color={COLS.rmse} r={5} />
        <PointMark at={[med, 0]} color={COLS.mae} r={5} />
        <PointMark at={[mapeMin, 0]} color={COLS.mape} r={5} />
        <Segment from={[c, 0]} to={[c, 1.08]} color="var(--ink)" width={1.5} dashed />
        <Draggable value={[c, 0.98]} onChange={(p) => setC(clamp(Math.round(p[0] * 100) / 100, C0, C1))} constrain={(p) => [clamp(p[0], C0, C1), 0.98]} color="var(--ink)" r={7} name={en ? "constant prediction c" : "predicción constante c"} />
      </Plot>
      <div style={{ marginTop: '0.35rem' }}>
        <Legend
          items={[
            { label: en ? 'RMSE (minimum at mean)' : 'RMSE (mínimo en la media)', color: COLS.rmse, kind: 'line' },
            { label: en ? 'MAE (minimum at median)' : 'MAE (mínimo en la mediana)', color: COLS.mae, kind: 'line' },
            { label: en ? 'MAPE (minimum below median)' : 'MAPE (mínimo por debajo de la mediana)', color: COLS.mape, kind: 'line' },
            { label: en ? 'your prediction $c$' : 'tu predicción $c$', color: 'var(--ink)', kind: 'dash' },
          ]}
        />
      </div>
    </Widget>
  );
}
