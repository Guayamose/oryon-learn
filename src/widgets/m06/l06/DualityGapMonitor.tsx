import { useEffect, useMemo, useState } from 'react';
import {
  Widget,
  LineChart,
  Segmented,
  Slider,
  Player,
  useStepper,
  Readout,
  Callout,
  RichText,
  ROLE,
  useNarrow,
} from '@/widgets/kit';
import { makeLasso, runLasso, nf, sci, texSci } from './lib';

/*
  Interactivo 4 de m06-l06: primal y dual convergiendo.
  Pregunta: ¿cuándo puedo parar un solver con garantías, sin conocer el óptimo?
  Se ejecuta descenso proximal sobre un lasso. En cada iteración, el valor primal P(xₖ) y una cota dual D(νₖ),
  construida escalando el residuo hasta hacerlo factible, encierran el óptimo: D ≤ p* ≤ P. El gap P − D es un
  certificado: el subóptimo real, que se calcula a posteriori con un p* muy preciso, nunca lo supera. Con el punto
  dual sin escalar (no factible) la «cota» deja de serlo y el solver pararía en falso.
*/

type Mode = 'scaled' | 'best' | 'raw';
const K = 800;
const STEPS = 201;
const iterOf = (s: number) => Math.round(K * (s / (STEPS - 1)) ** 2);
const FLOOR = 1e-7;

export default function DualityGapMonitor({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const [mode, setMode] = useState<Mode>('scaled');
  const [logTol, setLogTol] = useState(-1.5);
  const narrow = useNarrow();
  const stepper = useStepper(STEPS, { interval: 55 });

  const run = useMemo(() => runLasso(makeLasso(), K), []);
  const D = mode === 'scaled' ? run.Dscaled : mode === 'best' ? run.Dbest : run.Dunscaled;
  const tol = 10 ** logTol;
  const gaps = useMemo(() => run.P.map((p, k) => p - D[k]), [run, D]);
  const kStop = gaps.findIndex((g) => g <= tol);
  const sStop = kStop < 0 ? -1 : Array.from({ length: STEPS }, (_, s) => s).find((s) => iterOf(s) >= kStop) ?? -1;

  // al cambiar la tolerancia o la cota, se muestra directamente dónde pararía el solver
  useEffect(() => {
    stepper.setPlaying(false);
    stepper.setStep(sStop >= 0 ? sStop : STEPS - 1);
  }, [sStop, mode]); // eslint-disable-line react-hooks/exhaustive-deps

  // durante la reproducción, el solver se detiene al cumplir el criterio
  useEffect(() => {
    if (stepper.playing && sStop >= 0 && stepper.step === sStop) stepper.setPlaying(false);
  }, [stepper.playing, stepper.step, sStop]); // eslint-disable-line react-hooks/exhaustive-deps

  const s = stepper.step;
  const k = sStop >= 0 && s === sStop ? kStop : iterOf(s);
  const ks = useMemo(() => Array.from({ length: s + 1 }, (_, i) => (i === s ? k : iterOf(i))), [s, k]);

  const pk = run.P[k];
  const dk = D[k];
  const gap = pk - dk;
  const sub = pk - run.pStar;
  const valid = dk <= run.pStar + 1e-9;
  const stopped = sStop >= 0 && k >= kStop;

  const clamp = (v: number) => Math.max(v, FLOOR);
  const valuesSeries = [
    { name: '$P(\\vb{x}_k)$ primal', color: ROLE.u, points: ks.map((i): [number, number] => [i + 1, run.P[i]]) },
    { name: en ? '$D$ dual bound' : '$D$ cota dual', color: 'var(--viz-3)', points: ks.map((i): [number, number] => [i + 1, D[i]]) },
    { name: '$p^\\star$', color: 'var(--ink-2)', dashed: true, points: [[1, run.pStar], [K + 1, run.pStar]] as [number, number][] },
  ];
  const gapSeries = [
    { name: 'gap $P - D$', color: 'var(--viz-5)', points: ks.map((i): [number, number] => [i + 1, clamp(run.P[i] - D[i])]) },
    { name: en ? 'true suboptimality $P - p^\\star$' : 'subóptimo real $P - p^\\star$', color: ROLE.u, points: ks.map((i): [number, number] => [i + 1, clamp(run.P[i] - run.pStar)]) },
    { name: en ? 'tolerance $\\varepsilon$' : 'tolerancia $\\varepsilon$', color: 'var(--ink-2)', dashed: true, points: [[1, tol], [K + 1, tol]] as [number, number][] },
  ];

  const tolTex = texSci(tol, 1);

  const callout =
    kStop < 0 ? (
      <Callout tone="warn">
        <RichText text={en ? `With $\\varepsilon = ${tolTex}$ the gap does not fall below tolerance in ${K} iterations: the certificate does not yet permit stopping.` : `Con $\\varepsilon = ${tolTex}$ el gap no baja de la tolerancia en ${K} iteraciones: el certificado todavía no autoriza a parar.`} />
      </Callout>
    ) : mode === 'raw' ? (
      <Callout tone="warn">
        <RichText text={en ? `False stop at $k = ${kStop}$: the “gap” is $${texSci(run.P[kStop] - D[kStop], 1)}$, already within tolerance, but true suboptimality is $${texSci(run.P[kStop] - run.pStar, 1)}$. Without scaling, the dual point is infeasible and $D$ is not a bound.` : `Parada falsa en $k = ${kStop}$: el «gap» vale $${texSci(run.P[kStop] - D[kStop], 1)}$, que ya cumple la tolerancia, pero el subóptimo real es $${texSci(run.P[kStop] - run.pStar, 1)}$. Sin escalar, el punto dual no es factible y $D$ no es una cota.`} />
      </Callout>
    ) : (
      <Callout tone="good">
        <RichText
          text={en ? `A solver with $\\varepsilon = ${tolTex}$ stops at $k = ${kStop}$: gap $= ${texSci(run.P[kStop] - D[kStop], 1)} \\le \\varepsilon$, and true suboptimality, $${texSci(run.P[kStop] - run.pStar, 1)}$, is no greater. The certificate is conservative but never lies.` : `Un solver con $\\varepsilon = ${tolTex}$ se detiene en $k = ${kStop}$: gap $= ${texSci(run.P[kStop] - D[kStop], 1)} \\le \\varepsilon$, y el subóptimo real, $${texSci(run.P[kStop] - run.pStar, 1)}$, no lo supera. El certificado es conservador pero nunca miente.`}
        />
      </Callout>
    );

  const reset = () => {
    setMode('scaled');
    setLogTol(-1.5);
  };

  return (
    <Widget
      onReset={reset}
      hint={en ? 'Adjust the tolerance: the cursor jumps to the iteration where the gap satisfies it. Replay from the start and switch to “Unscaled” to see a false bound.' : 'Mueve la tolerancia: el cursor salta a la iteración donde el gap la cumple. Reproduce la ejecución desde el principio y cambia a «Sin escalar» para ver una cota falsa.'}
      controls={
        <>
          <Slider label={en ? String.raw`Tolerance $\varepsilon = 10^{x}$` : String.raw`Tolerancia $\varepsilon = 10^{x}$`} value={logTol} min={-2.5} max={0.5} step={0.05} onChange={setLogTol} format={(v) => nf(v, 2)} />
          <Segmented
            label={en ? 'Dual point' : 'Punto dual'}
            value={mode}
            options={[
              { value: 'scaled', label: en ? 'Scaled' : 'Escalado' },
              { value: 'best', label: en ? 'Best so far' : 'Mejor hasta ahora' },
              { value: 'raw', label: en ? 'Unscaled' : 'Sin escalar' },
            ]}
            onChange={setMode}
          />
        </>
      }
      readouts={
        <>
          <Readout label={en ? 'iteration $k$' : 'iteración $k$'} value={String(k)} />
          <Readout label="primal $P(\vb{x}_k)$" value={nf(pk, 4)} color={ROLE.u} />
          <Readout label={en ? 'dual bound $D$' : 'cota dual $D$'} value={nf(dk, 4)} color="var(--viz-3)" />
          <Readout label="gap $P - D$" value={sci(gap, 2)} color="var(--viz-5)" emphasis />
          <Readout label={en ? String.raw`true suboptimality $P - p^\star$` : String.raw`subóptimo real $P - p^\star$`} value={sci(sub, 2)} color={ROLE.u} />
          <Readout label={en ? String.raw`$D \le p^\star$?` : String.raw`¿$D \le p^\star$?`} value={valid ? (en ? 'yes, a bound' : 'sí, es cota') : (en ? 'no: false bound' : 'no: cota falsa')} emphasis={!valid} />
          {callout}
          {stopped && kStop >= 0 && mode !== 'raw' && (
            <Callout tone="info">
              <RichText text={en ? `At the cursor: $P - p^\\star = ${texSci(sub, 1)} \\le \\text{gap} = ${texSci(gap, 1)}$.` : `En el cursor: $P - p^\\star = ${texSci(sub, 1)} \\le \\text{gap} = ${texSci(gap, 1)}$.`} />
            </Callout>
          )}
        </>
      }
    >
      <LineChart
        series={valuesSeries}
        x={{ domain: [1, K + 1], log: true, label: en ? 'iteration k + 1' : 'iteración k + 1' }}
        y={{ domain: [Math.min(run.pStar, ...run.Dscaled) - 0.5, Math.max(...run.P, ...(mode === 'raw' ? run.Dunscaled : [0])) + 0.4], label: en ? 'value' : 'valor' }}
        height={narrow ? 190 : 215}
        marker={k + 1}
        hover={false}
      />
      <div style={{ height: 8 }} />
      <LineChart
        series={gapSeries}
        x={{ domain: [1, K + 1], log: true, label: en ? 'iteration k + 1' : 'iteración k + 1' }}
        y={{ domain: [1e-7, 10], log: true }}
        height={narrow ? 200 : 225}
        marker={k + 1}
        hover={false}
      />
      <div style={{ margin: '0.5rem 0 0.2rem' }}>
        <Player stepper={stepper} label={(st) => `k = ${sStop >= 0 && st === sStop ? kStop : iterOf(st)}`} />
      </div>
    </Widget>
  );
}
