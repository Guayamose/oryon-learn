import { useMemo, useState } from 'react';
import { Widget, Slider, Readout, Callout, RichText, LineChart, Player, useStepper, useNarrow, num } from '@/widgets/kit';
import { COL, fmtSig, reddiGrad, reddiThreshold, runReddi } from './lib';

/*
  Interactivo 2 de m06-l21: Adam que no converge (Reddi, Kale y Kumar, 2018).
  Pregunta: ¿puede Adam alejarse del óptimo en un problema convexo de una dimensión? ¿Qué lo arregla?
  f_t(x) = C x una vez de cada tres y −x las otras dos, sobre [−1, 1]. El óptimo es x* = −1, porque cada periodo suma
  (C − 2) x. Con β2 pequeño, v olvida el gradiente grande enseguida: el paso del gradiente C y el de cada −1 miden casi
  lo mismo y el saldo neto empuja hacia +1. AMSGrad usa el máximo histórico de v y recupera el signo correcto.
  El lector mueve β2 y C y localiza el umbral β2* a partir del cual Adam vuelve a converger.
*/

const T = 3000;
const ALPHA = 0.5;
const STRIDE = 20;
const DEF = { C: 3, beta2: 0.1 };

export default function ReddiCounterexample({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const [C, setC] = useState(DEF.C);
  const [beta2, setBeta2] = useState(DEF.beta2);
  const narrow = useNarrow();

  const adam = useMemo(() => runReddi(C, beta2, T, ALPHA, false), [C, beta2]);
  const ams = useMemo(() => runReddi(C, beta2, T, ALPHA, true), [C, beta2]);
  const thr = useMemo(() => reddiThreshold(C), [C]);

  const frames = T / STRIDE + 1;
  const stepper = useStepper(frames, { interval: 35, startAtEnd: true });
  const k = Math.max(1, Math.min(T, stepper.step * STRIDE));

  const reset = () => {
    setC(DEF.C);
    setBeta2(DEF.beta2);
    stepper.setPlaying(false);
    stepper.setStep(frames - 1);
  };

  const pick = (arr: number[]) =>
    arr
      .slice(0, k + 1)
      .map((v, t) => [t, v] as [number, number])
      .filter(([t, v]) => Number.isFinite(v) && (t % 6 === 0 || t === k || t < 30));

  // último periodo completo (t ≡ 1, 2, 0 mód 3) hasta k: pasos propuestos antes de proyectar
  const p1 = Math.max(1, 3 * Math.floor((k - 1) / 3) - 2);
  const stepC = (r: { steps: number[] }) => r.steps[p1];
  const stepSmall = (r: { steps: number[] }) => (r.steps[p1 + 1] + r.steps[p1 + 2]) / 2;
  const net = (r: { steps: number[] }) => r.steps[p1] + r.steps[p1 + 1] + r.steps[p1 + 2];
  const signed = (d: number) => `${d >= 0 ? '+' : '−'}${fmtSig(Math.abs(d), 2)}`;

  const above = beta2 >= thr;
  const statusEn = above
    ? {
        tone: 'good' as const,
        text: `With $\\beta_2 = ${num(beta2, 3)} \\ge \\beta_2^* \\approx ${num(thr, 3)}$, $v_t$ remembers the large gradient throughout the period and the step toward $-1$ wins: Adam converges too. The counterexample requires a $\\beta_2$ small for this $C$.`,
      }
    : {
        tone: 'warn' as const,
        text: `Con $\\beta_2 = ${num(beta2, 3)} < \\beta_2^* \\approx ${num(thr, 3)}$, Adam normalizes each gradient almost by itself: gradient $C$ pushes toward $-1$ by a step of size $\\approx\\alpha_t$ and each $-1$ pushes toward $+1$ by the same amount. Two against one: $x_t \\to +1$, the worst point. AMSGrad converges to $x^* = -1$.`,
      };
  const status = above
    ? {
        tone: 'good' as const,
        text: `Con $\\beta_2 = ${num(beta2, 3)} \\ge \\beta_2^* \\approx ${num(thr, 3)}$, $v_t$ recuerda el gradiente grande durante el periodo y el paso hacia $-1$ gana: Adam también converge. El contraejemplo exige un $\\beta_2$ pequeño para este $C$.`,
      }
    : {
        tone: 'warn' as const,
        text: `Con $\\beta_2 = ${num(beta2, 3)} < \\beta_2^* \\approx ${num(thr, 3)}$, Adam normaliza cada gradiente casi por sí mismo: el gradiente $C$ empuja hacia $-1$ un paso de tamaño $\\approx\\alpha_t$ y cada $-1$ empuja hacia $+1$ otro tanto. Dos contra uno: $x_t \\to +1$, el peor punto. AMSGrad converge a $x^* = -1$.`,
      };

  const chartH = narrow ? 180 : 200;

  return (
    <Widget
      locale={locale}
      onReset={reset}
      hint={en ? "Move $\\beta_2$ until Adam stops escaping toward $+1$; then bring $C$ closer to 2 and watch the threshold rise." : "Mueve $\\beta_2$ hasta que Adam deje de escaparse hacia $+1$; después acerca $C$ a 2 y mira cómo sube el umbral."}
      controls={
        <>
          <Slider label={en ? "$\\beta_2$ (same for Adam and AMSGrad)" : "$\\beta_2$ (el mismo en Adam y AMSGrad)"} value={beta2} min={0} max={0.99} step={0.001} onChange={setBeta2} format={(v) => num(v, 3)} color={COL.adam} />
          <Slider label={en ? "Large gradient $C$" : "Gradiente grande $C$"} value={C} min={2.05} max={10} step={0.01} onChange={setC} format={(v) => num(v, 2)} />
          <div style={{ font: '500 0.8rem var(--font-sans)', color: 'var(--ink-2)', display: 'flex', flexWrap: 'wrap', gap: '0.25rem' }}>
            {Array.from({ length: 9 }, (_, i) => i + 1).map((t) => {
              const g = reddiGrad(C, t);
              const big = g > 0;
              return (
                <span
                  key={t}
                  style={{
                    padding: '0.1rem 0.35rem',
                    borderRadius: 4,
                    border: '1px solid var(--line)',
                    background: big ? 'color-mix(in srgb, var(--viz-8) 16%, transparent)' : 'transparent',
                    fontVariantNumeric: 'tabular-nums',
                  }}
                >
                  {big ? num(C, 2) : '−1'}
                </span>
              );
            })}
            <span style={{ alignSelf: 'center' }}>…</span>
          </div>
          <Player locale={locale} stepper={stepper} label={() => `t = ${k}`} />
        </>
      }
      readouts={
        <>
          <Readout label={en ? "Threshold $\\beta_2^*(C)$" : "Umbral $\\beta_2^*(C)$"} value={num(thr, 3)} emphasis />
          <Readout label="Adam: $x_t$" value={num(adam.xs[k], 3)} color={COL.adam} emphasis />
          <Readout label="AMSGrad: $x_t$" value={num(ams.xs[k], 3)} color={COL.ams} emphasis />
          <Readout label={en ? "Adam: step with $C$" : "Adam: paso con $C$"} value={signed(stepC(adam))} color={COL.adam} />
          <Readout label={en ? "Adam: step with each $-1$" : "Adam: paso con cada $-1$"} value={signed(stepSmall(adam))} color={COL.adam} />
          <Readout label={en ? "Net per period, Adam" : "Saldo del periodo, Adam"} value={signed(net(adam))} color={COL.adam} />
          <Readout label={en ? "Net per period, AMSGrad" : "Saldo del periodo, AMSGrad"} value={signed(net(ams))} color={COL.ams} />
          <Readout label="$R_t/t$, Adam" value={num(adam.regret[k], 3)} color={COL.adam} />
          <Readout label="$R_t/t$, AMSGrad" value={num(ams.regret[k], 3)} color={COL.ams} />
          <Callout tone={(en ? statusEn : status).tone}>
            <RichText text={(en ? statusEn : status).text} />
          </Callout>
        </>
      }
    >
      <div style={{ minWidth: 0 }}>
        <div style={{ font: '600 0.78rem var(--font-sans)', color: 'var(--ink-2)', margin: '0 0 0.2rem 0.25rem' }}>
          <RichText text={en ? "Iterate $x_t$ in $[-1, 1]$ (the optimum is $x^* = -1$)" : "El iterado $x_t$ en $[-1, 1]$ (el óptimo es $x^* = -1$)"} />
        </div>
        <LineChart
          height={chartH + 20}
          marker={k}
          series={[
            { name: 'Adam', color: COL.adam, points: pick(adam.xs) },
            { name: 'AMSGrad', color: COL.ams, points: pick(ams.xs) },
            { name: en ? 'optimum $x^* = -1$' : 'óptimo $x^* = -1$', color: COL.truth, dashed: true, points: [[0, -1], [T, -1]] },
          ]}
          x={{ label: 't', domain: [0, T] }}
          y={{ label: 'x_t', domain: [-1.05, 1.05] }}
        />
      </div>
      <div style={{ minWidth: 0, marginTop: '0.5rem' }}>
        <div style={{ font: '600 0.78rem var(--font-sans)', color: 'var(--ink-2)', margin: '0 0 0.2rem 0.25rem' }}>
          <RichText text={en ? "Average regret $R_t/t$: it tends to 0 only if the method learns" : "Arrepentimiento medio $R_t/t$: tiende a 0 solo si el método aprende"} />
        </div>
        <LineChart
          height={chartH}
          marker={k}
          series={[
            { name: 'Adam', color: COL.adam, points: pick(adam.regret).filter(([t]) => t >= 3) },
            { name: 'AMSGrad', color: COL.ams, points: pick(ams.regret).filter(([t]) => t >= 3) },
          ]}
          x={{ label: 't', domain: [0, T] }}
          y={{ label: 'R_t / t' }}
        />
      </div>
    </Widget>
  );
}
