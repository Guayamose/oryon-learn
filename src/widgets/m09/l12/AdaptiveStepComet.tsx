import type { Locale } from '@/lib/i18n';
import { useEffect, useMemo, useState } from 'react';
import { Widget, Plot, Curve, Parametric, PointMark, Segment, Slider, Readout, Callout, RichText, Legend, Player, useStepper, useNarrow, num } from '@/widgets/kit';
import { dopri5, keplerInit, Dots, PlotText, sci, pow10, type RHS } from './lib';

/*
  Interactivo 4 de m09-l12: paso adaptativo en un cometa.
  Pregunta: ¿dónde pone los pasos un integrador adaptativo y por qué?
  Dormand-Prince 5(4) (dopri5 de lib.ts, el mismo algoritmo y controlador que RK45 de scipy) integra una vuelta
  de una órbita de Kepler muy excéntrica (μ = 1, semieje 1, periodo 2π) con rtol = atol = tol. Cada paso aceptado
  es un punto azul; cada intento rechazado, un círculo rojo en el punto al que habría llegado. Abajo, h frente a
  la distancia r al Sol en escala log-log, con la recta de pendiente 3/2 que predice el tiempo dinámico local.
*/

const kepler: RHS = (_t, y) => {
  const r = Math.hypot(y[0], y[1]);
  const k = 1 / (r * r * r);
  return [y[2], y[3], -y[0] * k, -y[1] * k];
};
const TWO_PI = 2 * Math.PI;

function fitSlope(xs: number[], ys: number[]) {
  const n = xs.length;
  if (n < 3) return NaN;
  const mx = xs.reduce((a, b) => a + b, 0) / n;
  const my = ys.reduce((a, b) => a + b, 0) / n;
  let sxy = 0;
  let sxx = 0;
  for (let i = 0; i < n; i++) {
    sxy += (xs[i] - mx) * (ys[i] - my);
    sxx += (xs[i] - mx) ** 2;
  }
  return sxy / sxx;
}

export default function AdaptiveStepComet({ locale = 'es' }: { locale?: Locale }) {
  const tr = (es: string, en: string) => locale === 'en' ? en : es;
  const narrow = useNarrow();
  const [e, setE] = useState(0.9);
  const [logTol, setLogTol] = useState(-6);
  const tol = 10 ** logTol;

  const run = useMemo(() => dopri5(kepler, 0, keplerInit(e), TWO_PI, tol, tol), [e, tol]);
  const acc = run.accepted;
  const stepper = useStepper(acc.length + 1, { interval: 120 });
  useEffect(() => stepper.setStep(acc.length), [acc.length]); // eslint-disable-line react-hooks/exhaustive-deps
  const k = Math.min(stepper.step, acc.length);
  const tNow = k === 0 ? 0 : acc[k - 1].t;

  const y0 = keplerInit(e);
  const shown = acc.slice(0, k).map((s) => [s.y[0], s.y[1]] as [number, number]);
  const rej = run.rejected.filter((s) => s.t < tNow || (k === acc.length && s.t <= TWO_PI)).map((s) => [s.y[0], s.y[1]] as [number, number]);
  const cur = k === 0 ? [y0[0], y0[1]] : [acc[k - 1].y[0], acc[k - 1].y[1]];

  // h frente a r (r al inicio de cada paso aceptado), sin los dos primeros pasos (los marca el arranque)
  const hr = useMemo(() => {
    const pts: { lr: number; lh: number }[] = [];
    let prev = keplerInit(e);
    for (let i = 0; i < acc.length; i++) {
      const r = Math.hypot(prev[0], prev[1]);
      if (i >= 2 && i < acc.length - 1) pts.push({ lr: Math.log10(r), lh: Math.log10(acc[i].h) });
      prev = acc[i].y as [number, number, number, number];
    }
    return pts;
  }, [acc, e]);
  const slope = fitSlope(
    hr.map((p) => p.lr),
    hr.map((p) => p.lh),
  );
  const hs = acc.slice(1, -1).map((s) => s.h);
  const hMaxMin = hs.length ? Math.max(...hs) / Math.min(...hs) : NaN;
  const last = acc[acc.length - 1];
  const posErr = last ? Math.hypot(last.y[0] - y0[0], last.y[1] - y0[1]) : NaN;

  // ventana del plano log r - log h
  // el Plot recorta lo que cae fuera del área interior: las etiquetas de los ejes van dentro, en una
  // franja libre a la izquierda (lrMin..lrData) y abajo (lhMin..lhData)
  const lrData = Math.log10(1 - e) - 0.1;
  const lrMax = Math.log10(1 + e) + 0.1;
  const lrMin = lrData - 0.13 * (lrMax - lrData);
  const lhs = hr.map((p) => p.lh);
  const lhData = Math.min(...lhs, -1) - 0.2;
  const lhMax = Math.max(...lhs, -1) + 0.3;
  const lhMin = lhData - 0.16 * (lhMax - lhData);
  const mx = hr.reduce((a, p) => a + p.lr, 0) / Math.max(1, hr.length);
  const my = hr.reduce((a, p) => a + p.lh, 0) / Math.max(1, hr.length);
  const curIdx = Math.max(0, Math.min(hr.length - 1, k - 3));
  const b = Math.sqrt(1 - e * e);
  // marcas de r en 0.01, 0.02, 0.05, 0.1, 0.2, 0.5, 1, 2 dentro del rango de los datos
  const xTicks = [0.01, 0.02, 0.05, 0.1, 0.2, 0.5, 1, 2].map(Math.log10).filter((p) => p >= lrData && p <= lrMax - 0.05);
  const yTicks: number[] = [];
  for (let p = Math.ceil(lhData); p <= lhMax - 0.2; p++) yTicks.push(p);

  return (
    <Widget locale={locale}
      onReset={() => {
        setE(0.9);
        setLogTol(-6);
        stepper.setPlaying(false);
        stepper.setStep(acc.length);
      }}
      hint={tr("Reproduce la vuelta paso a paso y cambia la tolerancia: los pasos se apiñan en el perihelio, donde el cometa va más deprisa y la trayectoria se curva más, y se estiran lejos del Sol.", "Play one orbit step by step and change the tolerance: steps cluster near perihelion, where the comet moves faster and the path curves more, and lengthen far from the Sun.")}
      controls={
        <>
          <Slider label={tr("Excentricidad $e$", "Eccentricity $e$")} value={e} min={0.3} max={0.98} step={0.01} onChange={setE} format={(v) => num(v, 2)} />
          <Slider label={tr("Tolerancia (rtol = atol)", "Tolerance (rtol = atol)")} value={logTol} min={-10} max={-3} step={0.1} onChange={setLogTol} format={(v) => sci(10 ** v, 2)} />
          <Player stepper={stepper} label={(s) => `${tr('paso', 'step')} ${Math.min(s, acc.length)} ${tr('de', 'of')} ${acc.length}`} />
        </>
      }
      readouts={
        <>
          <Readout label={tr("Pasos aceptados / rechazados", "Accepted / rejected steps")} value={`${acc.length} / ${run.rejected.length}`} />
          <Readout label={tr("Evaluaciones de f", "f evaluations")} value={run.nfev.toLocaleString(locale === 'en' ? 'en-US' : 'es-ES')} />
          <Readout label="$h_{\max} / h_{\min}$" value={num(hMaxMin, 0)} />
          <Readout label={tr("Pendiente de $\\log h$ frente a $\\log r$", "Slope of $\\log h$ versus $\\log r$")} value={num(slope, 2)} emphasis />
          <Readout label={tr("Error de posición tras una vuelta", "Position error after one orbit")} value={sci(posErr, 2)} />
          <Callout tone="info">
            <RichText text={locale === 'en' ? `With $e = ${num(e, 2)}$ the comet moves ${num((1 + e) / (1 - e), 0)} times faster at perihelion than at aphelion. The step follows this pace: $h \\propto r^{3/2}$, the orbit’s local timescale.` : `Con $e = ${num(e, 2)}$ el cometa va ${num((1 + e) / (1 - e), 0)} veces más deprisa en el perihelio que en el afelio. El paso sigue a ese ritmo: $h \\propto r^{3/2}$, la escala de tiempo local de la órbita.`} />
          </Callout>
        </>
      }
    >
      <Plot x={[-2.1, 0.45]} y={[-0.95, 0.95]} height={narrow ? 220 : 300} grid={false} axes={false} ticks={false} ariaLabel={tr("Órbita del cometa con los pasos del integrador adaptativo", "Comet orbit with adaptive integrator steps")}>
        <Parametric f={(t) => [Math.cos(t) - e, b * Math.sin(t)]} t={[0, TWO_PI]} color="var(--ink-3)" width={1.2} dashed />
        <PointMark at={[0, 0]} color="var(--viz-4)" r={7} />
        <Curve points={[[y0[0], y0[1]], ...shown]} color="var(--viz-1)" width={1} opacity={0.35} />
        <Dots points={shown} r={2.6} color="var(--viz-1)" />
        <Dots points={rej} r={4.2} color="var(--viz-8)" hollow />
        <PointMark at={cur as [number, number]} color="var(--viz-5)" r={5.5} />
      </Plot>
      <div style={{ marginTop: '0.25rem' }}>
        <Legend
          items={[
            { label: tr("paso aceptado", "accepted step"), color: 'var(--viz-1)', kind: 'dot' },
            { label: tr("intento rechazado (punto propuesto)", "rejected attempt (proposed point)"), color: 'var(--viz-8)', kind: 'dot' },
            { label: tr("órbita exacta", "exact orbit"), color: 'var(--ink-3)', kind: 'dash' },
            { label: tr("Sol", "Sun"), color: 'var(--viz-4)', kind: 'dot' },
          ]}
        />
      </div>
      <div style={{ font: '600 0.78rem var(--font-sans)', color: 'var(--ink-2)', margin: '0.6rem 0 0.1rem 0.25rem' }}>
        <RichText text={tr("Tamaño del paso $h$ frente a la distancia $r$ al Sol (escala log-log)", "Step size $h$ versus distance $r$ to the Sun (log-log scale)")} />
      </div>
      <Plot x={[lrMin, lrMax]} y={[lhMin, lhMax]} equal={false} height={narrow ? 200 : 220} grid={false} axes={false} ticks={false} ariaLabel={tr("Tamaño del paso frente a la distancia al Sol", "Step size versus distance to the Sun")}>
        {yTicks.map((p) => (
          <g key={`y${p}`}>
            <Segment from={[lrData, p]} to={[lrMax, p]} color="var(--viz-grid)" width={1} />
            <PlotText at={[lrMin, p]} anchor="start" offset={[2, 4]} size={11} weight={400}>
              {pow10(10 ** p)}
            </PlotText>
          </g>
        ))}
        {xTicks.map((p) => (
          <g key={`x${p}`}>
            <Segment from={[p, lhData]} to={[p, lhMax]} color="var(--viz-grid)" width={1} />
            <PlotText at={[p, lhMin]} offset={[0, -4]} size={11} weight={400}>
              {String(10 ** p >= 1 ? Math.round(10 ** p) : Number((10 ** p).toPrecision(1)))}
            </PlotText>
          </g>
        ))}
        <PlotText at={[lrMax, lhData]} anchor="end" offset={[-4, -6]} size={11} weight={600} color="var(--ink-2)">
          r
        </PlotText>
        {/* recta de pendiente 3/2 por el centro de masas de los puntos */}
        <Segment from={[lrMin, my + 1.5 * (lrMin - mx)]} to={[lrMax, my + 1.5 * (lrMax - mx)]} color="var(--ink-2)" width={1.4} dashed />
        <Dots points={hr.map((p) => [p.lr, p.lh] as [number, number])} r={2.4} color="var(--viz-1)" opacity={0.85} />
        {hr.length > 0 && k > 2 && k < acc.length && <PointMark at={[hr[curIdx].lr, hr[curIdx].lh]} color="var(--viz-5)" r={5} />}
        <PlotText at={[lrData, lhMax]} anchor="start" offset={[8, 14]} size={11} weight={500} color="var(--ink-2)">
          {tr("- - pendiente 3/2", "- - slope 3/2")}
        </PlotText>
      </Plot>
    </Widget>
  );
}
