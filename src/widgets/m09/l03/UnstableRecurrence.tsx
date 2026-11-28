import { useMemo, useState } from 'react';
import { Widget, Plot, Curve, PointMark, Segment, Slider, Segmented, Readout, Legend, Callout, RichText, Player, useStepper, ROLE, useNarrow, type Vec2 } from '@/widgets/kit';
import { PlotText, sci, pow10, recurrenceForward, recurrenceBackward, recurrenceTruthDD, ddErr, useMounted } from './lib';

/*
  Interactivo 4 de m09-l03: una recurrencia que explota.
  I_n = ∫₀¹ xⁿ e^{x−1} dx cumple I_n = 1 − n I_{n−1} con I_0 = 1 − 1/e. Todo se calcula en float64 en el navegador,
  con las mismas operaciones que la celda de la lección (por eso los números coinciden bit a bit):
  - hacia delante desde fl(1 − 1/e) + δ: el error se multiplica por −n en cada paso, e_n = (−1)ⁿ n! e_0;
  - hacia atrás desde I_N = 0 o I_N = 1/(N + 1): el error se divide por n en cada paso.
  Valores de referencia: recurrencia hacia atrás desde N = 60 en aritmética doble-doble (comprobada con mpmath).
  El reproductor avanza n paso a paso; arriba los valores (con 0 < I_n < 1/(n + 1)), abajo log₁₀ del error.
*/

const NMAX = 25;
const TRUTH_DD = recurrenceTruthDD(NMAX);
const TRUTH = TRUTH_DD.map((t) => t[0]);

function factorial(n: number) {
  let f = 1;
  for (let k = 2; k <= n; k++) f *= k;
  return f;
}

export default function UnstableRecurrence({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const english = locale === 'en';
  const narrow = useNarrow();
  const mounted = useMounted();
  const [logDelta, setLogDelta] = useState(-18); // −18 significa δ = 0 (solo el redondeo de fl(1 − 1/e))
  const [N, setN] = useState(30);
  const [startMode, setStartMode] = useState<'zero' | 'bound'>('zero');
  const stepper = useStepper(NMAX + 1, { interval: 550, startAtEnd: true });
  const n = stepper.step;

  const delta = logDelta <= -17.99 ? 0 : 10 ** logDelta;
  const fwd = useMemo(() => recurrenceForward(NMAX, delta), [delta]);
  const bwd = useMemo(() => recurrenceBackward(NMAX, N, startMode === 'zero' ? 0 : 1 / (N + 1)), [N, startMode]);
  const e0 = ddErr(fwd[0], TRUTH_DD[0]);

  const errF = fwd.map((v, i) => Math.abs(ddErr(v, TRUTH_DD[i])));
  const errB = bwd.map((v, i) => Math.abs(ddErr(v, TRUTH_DD[i])));
  const lg = (e: number) => (e === 0 ? -18 : Math.max(-18, Math.min(10, Math.log10(e))));

  // panel superior: valores, recortados a la ventana [−0.15, 0.75]
  const yLo = -0.15;
  const yHi = 0.75;
  const clipV = (v: number) => Math.max(yLo - 0.05, Math.min(yHi + 0.05, v));
  const shown = (arr: number[]) => arr.slice(0, n + 1).map((v, i) => [i, clipV(v)] as Vec2);

  const firstNeg = fwd.findIndex((v) => v < 0);
  const lastOk = (() => {
    let k = 0;
    while (k <= NMAX && errF[k] < 0.01 * TRUTH[k]) k++;
    return k - 1;
  })();

  const reset = () => {
    setLogDelta(-18);
    setN(30);
    setStartMode('zero');
    stepper.setPlaying(false);
    stepper.setStep(NMAX);
  };

  if (!mounted) return <div style={{ minHeight: 620 }} aria-hidden="true" />;

  return (
    <Widget
      locale={locale}
      onReset={reset}
      hint={english ? 'Press play and follow $n$ step by step. Then perturb $I_0$ or move the backward recurrence starting point $N$ closer.' : 'Pulsa reproducir y sigue $n$ paso a paso. Después perturba $I_0$ o acerca el punto de partida $N$ de la recurrencia hacia atrás.'}
      controls={
        <>
          <Player locale={locale} stepper={stepper} label={(s) => `n = ${s}`} />
          <Slider label={english ? 'Perturbation added to $I_0$' : 'Perturbación añadida a $I_0$'} value={logDelta} min={-18} max={-6} step={0.25} onChange={setLogDelta} format={(v) => (v <= -17.99 ? (english ? 'none' : 'ninguna') : sci(10 ** v, 2))} color={ROLE.v} />
          <Slider label={english ? 'Backward starting point $N$' : 'Punto de partida $N$ hacia atrás'} value={N} min={NMAX} max={45} step={1} onChange={(v) => setN(Math.round(v))} format={(v) => String(Math.round(v))} color={ROLE.e2} />
          <Segmented
            label={english ? 'Initial value $I_N$' : 'Valor inicial $I_N$'}
            value={startMode}
            options={[
              { value: 'zero', label: '$0$' },
              { value: 'bound', label: '$1/(N+1)$' },
            ]}
            onChange={setStartMode}
          />
        </>
      }
      readouts={
        <>
          <Readout label="$n$" value={String(n)} />
          <Readout label={english ? 'Reference $I_n$' : '$I_n$ de referencia'} value={TRUTH[n].toPrecision(6)} />
          <Readout label={english ? 'Forward' : 'Hacia delante'} value={Math.abs(fwd[n]) < 1e4 ? fwd[n].toPrecision(6).replace('-', '−') : sci(fwd[n], 3)} color={ROLE.v} emphasis />
          <Readout label={english ? 'Backward' : 'Hacia atrás'} value={bwd[n].toPrecision(6)} color={ROLE.e2} emphasis />
          <Readout label={english ? 'Initial error $e_0$' : 'Error inicial $e_0$'} value={sci(e0, 3)} />
          <Readout label={english ? 'Forward error' : 'Error hacia delante'} value={sci(errF[n], 2)} color={ROLE.v} />
          <Readout label={english ? 'Prediction $n!\\,\\abs{e_0}$' : 'Predicción $n!\\,\\abs{e_0}$'} value={sci(factorial(n) * Math.abs(e0), 2)} />
          <Readout label={english ? 'Backward error' : 'Error hacia atrás'} value={sci(errB[n], 2)} color={ROLE.e2} />
          {firstNeg >= 0 && n >= firstNeg && (
            <Callout tone="warn">
              <RichText text={english ? `Forward, $I_{${firstNeg}}$ becomes negative, but the integrand is positive. With 1% error as threshold, the recurrence is useful only up to $n = ${lastOk}$.` : `Hacia delante, $I_{${firstNeg}}$ sale negativo, pero el integrando es positivo. Con 1 % de error como umbral, la recurrencia es útil solo hasta $n = ${lastOk}$.`} />
            </Callout>
          )}
        </>
      }
    >
      <div style={{ font: '600 0.78rem var(--font-sans)', color: 'var(--ink-2)', margin: '0 0 0.1rem 0.25rem' }}>
        <RichText text={english ? 'Computed values of $I_n$ (values outside the window are marked at its edge)' : 'Valores calculados de $I_n$ (los que se salen de la ventana se marcan en el borde)'} />
      </div>
      <Plot x={[narrow ? -5 : -2.2, NMAX + 0.6]} y={[yLo - 0.08, yHi + 0.08]} equal={false} height={narrow ? 170 : 200} grid={false} axes={false} ticks={false} margin={{ left: 26, right: 8, top: 6, bottom: 4 }} ariaLabel={english ? 'Forward and backward computed values of I_n' : 'Valores de I_n calculados hacia delante y hacia atrás'}>
        {[0, 0.25, 0.5].map((v) => (
          <g key={v}>
            <Segment from={[0, v]} to={[NMAX, v]} color={v === 0 ? 'var(--viz-axis)' : 'var(--viz-grid)'} width={1} />
            <PlotText at={[0, v]} anchor="end" offset={[-6, 0]} style={{ fontWeight: 400, fontSize: 10.5, fill: 'var(--viz-text)' }}>
              {String(v)}
            </PlotText>
          </g>
        ))}
        {[0, 5, 10, 15, 20, 25].map((k) => (
          <PlotText key={k} at={[k, yLo - 0.04]} style={{ fontWeight: 400, fontSize: 10.5, fill: 'var(--viz-text)' }}>
            {String(k)}
          </PlotText>
        ))}
        <Curve points={TRUTH.map((v, i) => [i, v] as Vec2)} color="var(--ink-2)" width={1.25} dashed />
        <Curve points={shown(bwd)} color={ROLE.e2} width={2} />
        <Curve points={shown(fwd)} color={ROLE.v} width={2} />
        {shown(fwd).map((p, i) => (
          <PointMark key={`f${i}`} at={p} color={ROLE.v} r={i === n ? 5 : 3} hollow={Math.abs(fwd[i]) > yHi + 0.05} />
        ))}
        {shown(bwd).map((p, i) => (
          <PointMark key={`b${i}`} at={p} color={ROLE.e2} r={i === n ? 4.5 : 2.5} />
        ))}
      </Plot>
      <div style={{ font: '600 0.78rem var(--font-sans)', color: 'var(--ink-2)', margin: '0.5rem 0 0.1rem 0.25rem' }}>
        <RichText text={english ? 'Absolute error $\\abs{\\hat I_n - I_n}$ on a logarithmic scale' : 'Error absoluto $\\abs{\\hat I_n - I_n}$ en escala logarítmica'} />
      </div>
      <Plot x={[narrow ? -5 : -2.2, NMAX + 0.6]} y={[-19, 11]} equal={false} height={narrow ? 170 : 200} grid={false} axes={false} ticks={false} margin={{ left: 26, right: 8, top: 6, bottom: 4 }} ariaLabel={english ? 'Absolute error of both recurrences on a logarithmic scale' : 'Error absoluto de las dos recurrencias en escala logarítmica'}>
        {[-16, -12, -8, -4, 0, 4, 8].map((e) => (
          <g key={e}>
            <Segment from={[0, e]} to={[NMAX, e]} color="var(--viz-grid)" width={1} />
            <PlotText at={[0, e]} anchor="end" offset={[-6, 0]} style={{ fontWeight: 400, fontSize: 10.5, fill: 'var(--viz-text)' }}>
              {pow10(e)}
            </PlotText>
          </g>
        ))}
        {/* predicción n! |e0| */}
        <Curve points={Array.from({ length: NMAX + 1 }, (_, i) => [i, lg(factorial(i) * Math.abs(e0))] as Vec2)} color={ROLE.v} width={1.25} dashed opacity={0.7} />
        <Curve points={errF.slice(0, n + 1).map((e, i) => [i, lg(e)] as Vec2)} color={ROLE.v} width={2} />
        <Curve points={errB.slice(0, n + 1).map((e, i) => [i, lg(e)] as Vec2)} color={ROLE.e2} width={2} />
        <PointMark at={[n, lg(errF[n])]} color={ROLE.v} r={4.5} />
        <PointMark at={[n, lg(errB[n])]} color={ROLE.e2} r={4.5} />
      </Plot>
      <div style={{ marginTop: '0.35rem' }}>
        <Legend
          items={[
            { label: english ? 'forward, $\\hat I_n = 1 - n\\hat I_{n-1}$' : 'hacia delante, $\\hat I_n = 1 - n\\hat I_{n-1}$', color: ROLE.v, kind: 'line' },
            { label: english ? 'prediction $n!\\,\\abs{e_0}$' : 'predicción $n!\\,\\abs{e_0}$', color: ROLE.v, kind: 'dash' },
            { label: english ? 'backward, $\\hat I_{n-1} = (1 - \\hat I_n)/n$' : 'hacia atrás, $\\hat I_{n-1} = (1 - \\hat I_n)/n$', color: ROLE.e2, kind: 'line' },
            { label: english ? 'reference $I_n$' : '$I_n$ de referencia', color: 'var(--ink-2)', kind: 'dash' },
          ]}
        />
      </div>
    </Widget>
  );
}
