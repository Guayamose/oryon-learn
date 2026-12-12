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
  certificado: el subóptimo real nunca lo supera. La referencia FISTA es un valor primal aproximado, no el óptimo
  certificado. Sin escalar el residuo no se garantiza la factibilidad dual y el criterio puede parar en falso.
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
  const stopped = sStop >= 0 && k >= kStop;

  const clamp = (v: number) => Math.max(v, FLOOR);
  const valuesSeries = [
    { name: '$P(\\vb{x}_k)$ primal', color: ROLE.u, points: ks.map((i): [number, number] => [i + 1, run.P[i]]) },
    { name: mode === 'raw' ? (en ? '$D$ unscaled (uncertified)' : '$D$ sin escalar (sin certificar)') : (en ? '$D$ dual bound' : '$D$ cota dual'), color: 'var(--viz-3)', dashed: true, points: ks.map((i): [number, number] => [i + 1, D[i]]) },
    { name: en ? 'FISTA reference $P_{\\rm ref}$' : 'referencia FISTA $P_{\\rm ref}$', color: 'var(--ink-2)', dashed: true, points: [[1, run.pStar], [K + 1, run.pStar]] as [number, number][] },
  ];
  const gapSeries = [
    { name: 'gap $P - D$', color: 'var(--viz-5)', points: ks.map((i): [number, number] => [i + 1, clamp(run.P[i] - D[i])]) },
    { name: en ? 'difference from reference $P - P_{\\rm ref}$' : 'diferencia con referencia $P - P_{\\rm ref}$', color: ROLE.u, dashed: true, points: ks.map((i): [number, number] => [i + 1, clamp(run.P[i] - run.pStar)]) },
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
        <RichText text={en ? `Uncertified stop at $k = ${kStop}$: the “gap” is $${texSci(run.P[kStop] - D[kStop], 1)}$, while the difference from the FISTA reference is $${texSci(run.P[kStop] - run.pStar, 1)}$. Without scaling, dual feasibility is not guaranteed, so this value is not a certificate.` : `Parada sin certificado en $k = ${kStop}$: el «gap» vale $${texSci(run.P[kStop] - D[kStop], 1)}$, mientras que la diferencia con la referencia FISTA es $${texSci(run.P[kStop] - run.pStar, 1)}$. Sin escalar no se garantiza la factibilidad dual, por lo que este valor no certifica el error.`} />
      </Callout>
    ) : (
      <Callout tone="good">
        <RichText
          text={en ? `With $\\varepsilon = ${tolTex}$ the solver stops at $k = ${kStop}$: gap $= ${texSci(run.P[kStop] - D[kStop], 1)} \\le \\varepsilon$. The feasible dual bound certifies true suboptimality; the difference from the approximate FISTA reference is $${texSci(run.P[kStop] - run.pStar, 1)}$.` : `Con $\\varepsilon = ${tolTex}$ el solver se detiene en $k = ${kStop}$: gap $= ${texSci(run.P[kStop] - D[kStop], 1)} \\le \\varepsilon$. La cota dual factible certifica el subóptimo real; la diferencia con la referencia FISTA aproximada es $${texSci(run.P[kStop] - run.pStar, 1)}$.`}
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
          <Readout label={mode === 'raw' ? (en ? '$D$ unscaled' : '$D$ sin escalar') : (en ? 'dual bound $D$' : 'cota dual $D$')} value={nf(dk, 4)} color="var(--viz-3)" />
          <Readout label="gap $P - D$" value={sci(gap, 2)} color="var(--viz-5)" emphasis />
          <Readout label={en ? 'difference from FISTA $P - P_{\\rm ref}$' : 'diferencia con FISTA $P - P_{\\rm ref}$'} value={sci(sub, 2)} color={ROLE.u} />
          <Readout label={en ? 'dual construction' : 'construcción dual'} value={mode === 'raw' ? (en ? 'unscaled; feasibility not guaranteed' : 'sin escalar; factibilidad no garantizada') : (en ? 'scaled to feasibility' : 'escalada para ser factible')} emphasis={mode === 'raw'} />
          {callout}
          {stopped && kStop >= 0 && mode !== 'raw' && (
            <Callout tone="info">
              <RichText text={en ? `At the cursor, $P - P_{\\rm ref} = ${texSci(sub, 1)}$; the reference is an approximate feasible primal value, not the exact optimum.` : `En el cursor, $P - P_{\\rm ref} = ${texSci(sub, 1)}$; la referencia es un valor primal factible aproximado, no el óptimo exacto.`} />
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
