import { useState } from 'react';
import { Widget, Plot, Segment, PointMark, FunctionGraph, Draggable, Slider, Toggle, Readout, Legend, Callout, RichText, useNarrow, num, clamp } from '@/widgets/kit';
import { PlotText, C_LOG, C_BRIER, C_ABS, C_01, C_SPH } from './lib';

/*
  Interactivo 2 de m11-l21: por qué mentir no compensa.
  Pregunta: si la probabilidad verdadera de Y = 1 es p, ¿qué probabilidad q conviene reportar con cada regla?
  Se dibuja la pérdida esperada E_{Y ~ Bern(p)}[S(q, Y)] en función de q para:
    log-loss −p log q − (1 − p) log(1 − q), Brier (q − p)² + p(1 − p), absoluta p(1 − q) + (1 − p) q,
    y opcionalmente la 0-1 con umbral 0.5 y la esférica 1 − q_y / ‖(q, 1 − q)‖ (desplazada para que sea ≥ 0).
  Todas son fórmulas cerradas; el lector mueve p y arrastra q y ve dónde está el mínimo de cada curva.
*/

const logE = (q: number, p: number) => -(p * Math.log(q) + (1 - p) * Math.log(1 - q));
const brierE = (q: number, p: number) => (q - p) ** 2 + p * (1 - p);
const absE = (q: number, p: number) => p * (1 - q) + (1 - p) * q;
const zeroOneE = (q: number, p: number) => (q >= 0.5 ? 1 - p : p);
const sphE = (q: number, p: number) => {
  const nq = Math.hypot(q, 1 - q);
  return 1 - (p * q + (1 - p) * (1 - q)) / nq;
};
const YMAX = 1.2;

export default function ProperScoreExplorer({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const english = locale === 'en';
  const narrow = useNarrow();
  const [p, setP] = useState(0.7);
  const [q, setQ] = useState(0.9);
  const [more, setMore] = useState(false);

  const vals = { log: logE(q, p), brier: brierE(q, p), abs: absE(q, p), zo: zeroOneE(q, p), sph: sphE(q, p) };
  const regret = { log: logE(q, p) - logE(p, p), brier: (q - p) ** 2, abs: absE(q, p) - absE(p, p) };
  const absArg = p > 0.5 ? 1 : p < 0.5 ? 0 : NaN;

  const tick = { fontWeight: 400, fontSize: 10.5, fill: 'var(--viz-text)' } as const;
  const clampY = (f: (x: number) => number) => (x: number) => Math.min(YMAX + 0.5, f(x));

  return (
    <Widget
      onReset={() => {
        setP(0.7);
        setQ(0.9);
        setMore(false);
      }}
      hint={english ? "Set the true probability $p$ and drag the point to choose the $q$ you report. Find the minimum of each curve." : "Fija la probabilidad verdadera $p$ y arrastra el punto para elegir la $q$ que reportas. Busca el mínimo de cada curva."}
      controls={
        <>
          <Slider label={english ? "True probability $p$" : "Probabilidad verdadera $p$"} value={p} min={0.02} max={0.98} step={0.01} onChange={setP} format={(v) => num(v, 2)} />
          <Slider label={english ? "Reported probability $q$" : "Probabilidad reportada $q$"} value={q} min={0.01} max={0.99} step={0.01} onChange={setQ} format={(v) => num(v, 2)} />
          <Toggle label={english ? "Show 0-1 and spherical" : "Mostrar 0-1 y esférica"} checked={more} onChange={setMore} />
        </>
      }
      readouts={
        <>
          <Readout label={english ? "Expected log-loss" : "Log-loss esperada"} value={num(vals.log, 3)} color={C_LOG} />
          <Readout label={english ? "Excess over $q = p$ (the $\\KL$)" : "Exceso sobre $q = p$ (es $\\KL$)"} value={num(regret.log, 4)} color={C_LOG} />
          <Readout label={english ? "Expected Brier" : "Brier esperado"} value={num(vals.brier, 3)} color={C_BRIER} />
          <Readout label={english ? "Excess over $q = p$: $(q - p)^2$" : "Exceso sobre $q = p$: $(q - p)^2$"} value={num(regret.brier, 4)} color={C_BRIER} />
          <Readout label={english ? "Expected absolute loss" : "Absoluta esperada"} value={num(vals.abs, 3)} color={C_ABS} />
          <Readout label={english ? "Excess over $q = p$" : "Exceso sobre $q = p$"} value={num(regret.abs, 4)} color={C_ABS} emphasis={regret.abs < -1e-9} />
          {more && <Readout label={english ? "Expected 0-1, expected spherical" : "0-1 esperada, esférica esperada"} value={`${num(vals.zo, 3)}, ${num(vals.sph, 3)}`} />}
          <Callout tone={regret.abs < -1e-9 ? 'warn' : 'info'}>
            <RichText
              text={
                Number.isNaN(absArg)
                  ? (english ? 'For $p = 0.5$, absolute loss is $0.5$ for every $q$: it makes no distinction.' : 'Con $p = 0.5$ la absoluta vale $0.5$ para cualquier $q$: no distingue nada.')
                  : english ? `Log-loss and Brier are minimized at $q = p = ${num(p, 2)}$. Absolute loss is minimized at $q = ${absArg}$: reporting the truth costs ${num(absE(p, p) - absE(absArg, p), 3)} compared with fully misreporting.` : `Log-loss y Brier tienen su mínimo en $q = p = ${num(p, 2)}$. La absoluta lo tiene en $q = ${absArg}$: reportar la verdad le cuesta ${num(absE(p, p) - absE(absArg, p), 3)} frente a mentir del todo.`
              }
            />
          </Callout>
        </>
      }
    >
      <Plot x={[-0.1, 1.03]} y={[-0.12, YMAX]} equal={false} height={narrow ? 300 : 360} grid={false} axes={false} ticks={false} margin={{ left: 4, right: 6, top: 6, bottom: 4 }} ariaLabel={english ? "Expected loss versus reported probability" : "Pérdida esperada en función de la probabilidad reportada"}>
        {[0, 0.2, 0.4, 0.6, 0.8, 1].map((v) => (
          <g key={v}>
            <Segment from={[v, 0]} to={[v, YMAX]} color="var(--viz-grid)" width={1} />
            <PlotText at={[v, -0.06]} style={tick}>
              {num(v, 1)}
            </PlotText>
          </g>
        ))}
        {[0.2, 0.4, 0.6, 0.8, 1].map((v) => (
          <g key={`y${v}`}>
            <Segment from={[0, v]} to={[1, v]} color="var(--viz-grid)" width={1} />
            <PlotText at={[-0.05, v]} style={tick}>
              {num(v, 1)}
            </PlotText>
          </g>
        ))}
        <Segment from={[0, 0]} to={[1, 0]} color="var(--viz-axis)" width={1} />
        <Segment from={[p, 0]} to={[p, YMAX]} color="var(--ink-2)" width={1.25} dashed />
        <PlotText at={[p, YMAX - 0.05]} anchor={p > 0.85 ? 'end' : 'start'} offset={[p > 0.85 ? -5 : 5, 0]}>
          {`p = ${num(p, 2)}`}
        </PlotText>
        <FunctionGraph f={clampY((x) => logE(x, p))} domain={[0.002, 0.998]} color={C_LOG} width={2.5} />
        <FunctionGraph f={(x) => brierE(x, p)} domain={[0, 1]} color={C_BRIER} width={2.5} />
        <FunctionGraph f={(x) => absE(x, p)} domain={[0, 1]} color={C_ABS} width={2.5} />
        {more && <FunctionGraph f={(x) => zeroOneE(x, p)} domain={[0, 1]} samples={1001} color={C_01} width={2} dashed />}
        {more && <FunctionGraph f={(x) => sphE(x, p)} domain={[0, 1]} color={C_SPH} width={2} dashed />}
        <PointMark at={[p, logE(p, p)]} color={C_LOG} r={4} hollow />
        <PointMark at={[p, brierE(p, p)]} color={C_BRIER} r={4} hollow />
        {!Number.isNaN(absArg) && <PointMark at={[absArg, absE(absArg, p)]} color={C_ABS} r={5} hollow />}
        <Segment from={[q, 0]} to={[q, Math.min(YMAX, Math.max(vals.log, vals.abs, vals.brier))]} color="var(--ink-3)" width={1} />
        <PointMark at={[q, Math.min(YMAX, vals.log)]} color={C_LOG} r={4.5} />
        <PointMark at={[q, vals.brier]} color={C_BRIER} r={4.5} />
        <PointMark at={[q, vals.abs]} color={C_ABS} r={4.5} />
        <Draggable value={[q, -0.0]} onChange={(v) => setQ(Math.round(clamp(v[0], 0.01, 0.99) * 100) / 100)} constrain={(v) => [clamp(v[0], 0.01, 0.99), 0]} color="var(--ink)" r={7} label="q" labelOffset={[10, -10]} name={english ? "reported probability q" : "probabilidad reportada q"} />
      </Plot>
      <div style={{ marginTop: '0.3rem' }}>
        <Legend
          items={[
            { label: 'log-loss', color: C_LOG, kind: 'line' },
            { label: 'Brier', color: C_BRIER, kind: 'line' },
            { label: english ? 'absolute $\\abs{y - q}$' : 'absoluta $\\abs{y - q}$', color: C_ABS, kind: 'line' },
            ...(more
              ? [
                  { label: english ? '0-1 at threshold 0.5' : '0-1 con umbral 0.5', color: C_01, kind: 'dash' as const },
                  { label: english ? 'spherical (shifted)' : 'esférica (desplazada)', color: C_SPH, kind: 'dash' as const },
                ]
              : []),
            { label: english ? 'minimum of each curve' : 'mínimo de cada curva', color: 'var(--ink-2)', kind: 'dot' },
          ]}
        />
      </div>
    </Widget>
  );
}
