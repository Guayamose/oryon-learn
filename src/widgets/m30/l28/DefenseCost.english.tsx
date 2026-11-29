import { useMemo, useState } from 'react';
import { Widget, Slider, Segmented, Readout, LineChart, num } from '@/widgets/kit';
import { D, attackLabels, attackProbabilities, legitMAE } from './lib';

type Mode = 'exact' | 'round' | 'label';
const NS = [11, 14, 18, 25, 35, 50, 70, 100, 160, 250, 400];
const BITS = [4, 6, 8, 10, 12, 14, 16, 20, 24, 30];
const LOG_FLOOR = 1e-12;
const clamp = (e: number) => Math.max(e, LOG_FLOOR);
const sci = (e: number) => (e < LOG_FLOOR ? '< 1e-12' : e.toExponential(1));

/**
 * Robar una logística de d = 10 variables a través de una API con la salida degradada. Un ataque por ecuaciones sobre
 * probabilidades exactas o redondeadas y un ataque por bisección con solo la etiqueta; el error mide la distancia
 * entre las direcciones unitarias de w y de su estimación.
 */
export default function DefenseCost() {
  const [mode, setMode] = useState<Mode>('round');
  const [n, setN] = useState(100);
  const [k, setK] = useState(3);
  const [bits, setBits] = useState(16);

  const curves = useMemo(() => {
    const exact = NS.map((q) => [q, clamp(attackProbabilities(q, null).error)] as [number, number]);
    const rounded = (kk: number) => NS.map((q) => [q, clamp(attackProbabilities(q, kk).error)] as [number, number]);
    const label = BITS.map((b) => {
      const r = attackLabels(20, b);
      return [r.queries, clamp(r.error)] as [number, number];
    });
    return { exact, rounded, label };
  }, []);
  const roundedK = useMemo(() => NS.map((q) => [q, clamp(attackProbabilities(q, k).error)] as [number, number]), [k]);

  const now = useMemo(() => {
    if (mode === 'exact') return { queries: n, error: attackProbabilities(n, null).error };
    if (mode === 'round') return { queries: n, error: attackProbabilities(n, k).error };
    const r = attackLabels(20, bits);
    return { queries: r.queries, error: r.error };
  }, [mode, n, k, bits]);
  const mae = useMemo(() => (mode === 'round' ? legitMAE(k) : 0), [mode, k]);

  const series = [
    { name: "exact probability", points: curves.exact, color: 'var(--viz-1)' },
    { name: `rounded to ${k} decimals`, points: roundedK, color: 'var(--viz-2)' },
    { name: "label only (20 boundary points, b bits)", points: curves.label, color: 'var(--viz-3)' },
  ];
  const reset = () => {
    setMode('round');
    setN(100);
    setK(3);
    setBits(16);
  };
  return (
    <Widget locale="en"
      layout="bottom"
      hint="Try rounding: the attacker's error rises, but more queries reduce it again. Then switch to label-only output and compare the queries needed for the same error."
      onReset={reset}
      controls={
        <>
          <Segmented
            label="API output"
            value={mode}
            onChange={setMode}
            options={[
              { value: 'exact', label: "exact probability" },
              { value: 'round', label: 'rounded' },
              { value: 'label', label: "label only" },
            ]}
          />
          <Slider label="Queries n (equation attack)" min={11} max={400} step={1} value={n} onChange={setN} format={(v) => String(Math.round(v))} disabled={mode === 'label'} />
          <Slider label="Decimals k of the probability" min={1} max={8} step={1} value={k} onChange={setK} format={(v) => String(Math.round(v))} disabled={mode !== 'round'} />
          <Slider label="Bisection steps b" min={4} max={30} step={1} value={bits} onChange={setBits} format={(v) => String(Math.round(v))} disabled={mode !== 'label'} />
        </>
      }
      readouts={
        <>
          <Readout label="Attacker queries" value={String(now.queries)} />
          <Readout label="Directional error of w" value={sci(now.error)} emphasis color={mode === 'exact' ? 'var(--viz-1)' : mode === 'round' ? 'var(--viz-2)' : 'var(--viz-3)'} />
          <Readout label="Correct digits" value={now.error < LOG_FLOOR ? "12 or more" : num(Math.max(0, -Math.log10(now.error)), 1)} />
          <Readout label="Legitimate user cost (mean error of p)" value={mode === 'round' ? sci(mae) : mode === 'exact' ? '0' : "loses the probabilities"} />
        </>
      }
    >
      <LineChart
        height={270}
        series={series}
        endDots={false}
        marker={now.queries}
        x={{ label: "attacker's queries", log: true, domain: [10, 800], ticks: 5 }}
        y={{ log: true, domain: [LOG_FLOOR, 2], ticks: 6, format: (v) => v.toExponential(0) }}
      />
      <p style={{ margin: '8px 0 0', fontSize: '0.9em' }}>
        Victim: logistic regression with d = {D} variables and ‖w‖ = 3. The attacker queries x ~ N(0, 0.25 I), calculates the log-odds of the returned probability and fits by least squares; with the label it searches for 20 points of the boundary and fits the hyperplane. Below 10^-12 the error depends on the rounding of each machine and is shown as floor; the queries with saturated probability after rounding are discarded.
      </p>
    </Widget>
  );
}
