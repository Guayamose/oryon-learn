import { useMemo, useState } from 'react';
import type { Locale } from '@/lib/i18n';
import { Widget, Segmented, Slider, Readout, Callout, LineChart, RichText, useNarrow } from '@/widgets/kit';
import { lse, rosenbrock, logistic, sqrt1, runMethod, refMinimum, digits, fnum, type Method, type Problem, type Vec } from './lib';

/*
  Interactivo 2 de m06-l13: dígitos correctos por iteración.
  Pregunta: ¿cuántas iteraciones necesita cada método para ganar cifras, y qué se ve en la fase cuadrática?
  Se comparan descenso por gradiente con Armijo, Newton puro y Newton amortiguado. Se mide -log10 ‖x_k − x*‖.
  En la fase cuadrática las cifras se duplican; el lector aleja la salida y ve cómo se alarga la fase amortiguada
  y cómo Newton puro deja de converger (en una variable, √(1+x²), para |x0| > 1).
*/

type Key = 'rosen' | 'lse' | 'logit' | 'sqrt1';
// las últimas cifras dependen del motor de JavaScript (servidor frente a navegador): se redondea a 0.1 cifras
const q1 = (d: number) => Math.round(d * 10) / 10;
const PROBS: Record<Key, Problem> = { rosen: rosenbrock, lse: lse, logit: logistic, sqrt1 };
const LABEL: Record<Key, string> = { rosen: 'Rosenbrock', lse: 'Log-sum-exp', logit: 'Logística', sqrt1: '√(1+x²)' };
const START0: Record<Key, Vec> = { rosen: [-1.2, 1], lse: [-1.4, 1.1], logit: [0, 0], sqrt1: [0.8] };
const SCALE0: Record<Key, number> = { rosen: 1, lse: 0.5, logit: 1, sqrt1: 1 };
const SCALE_MAX: Record<Key, number> = { rosen: 2.5, lse: 3, logit: 4, sqrt1: 2.5 };

const COLORS: Record<'gd' | 'pure' | 'damped', string> = { gd: 'var(--viz-2)', pure: 'var(--viz-7)', damped: 'var(--viz-1)' };
const NAMES: Record<'gd' | 'pure' | 'damped', string> = { gd: 'Gradiente (Armijo)', pure: 'Newton puro', damped: 'Newton amortiguado' };

export default function NewtonDigits({ locale = 'es' }: { locale?: Locale }) {
  const en = locale === 'en';
  const [key, setKey] = useState<Key>('rosen');
  const [scale, setScale] = useState(SCALE0.rosen);
  const [iters, setIters] = useState(25);
  const narrow = useNarrow();
  const prob = PROBS[key];

  const xStar = useMemo(() => refMinimum(prob, START0[key]), [prob, key]);
  const x0 = useMemo(() => START0[key].map((v, i) => xStar[i] + scale * (v - xStar[i])), [key, xStar, scale]);

  const runs = useMemo(() => {
    const o = { maxIter: iters, tol: 1e-15, alpha: 1e-4, beta: 0.5 };
    return {
      gd: runMethod(prob, 'gd' as Method, x0, o),
      pure: runMethod(prob, 'pure' as Method, x0, o),
      damped: runMethod(prob, 'damped' as Method, x0, o),
    };
  }, [prob, x0, iters]);

  const series = (['gd', 'pure', 'damped'] as const).map((m) => {
    const r = runs[m];
    const pts: [number, number][] = r.steps.map((s, i) => [i, q1(digits(s.x, xStar))]);
    // si el método terminó antes de tiempo por converger, la serie sigue plana; si divergió, se corta
    if (r.status === 'converged') {
      const last = pts[pts.length - 1][1];
      for (let i = pts.length; i <= iters; i++) pts.push([i, last]);
    }
    return { name: en ? ({ gd: 'Gradient (Armijo)', pure: 'Pure Newton', damped: 'Damped Newton' } as const)[m] : NAMES[m], points: pts, color: COLORS[m] };
  });

  const itTo = (m: 'gd' | 'pure' | 'damped', d: number): string => {
    const r = runs[m];
    for (let i = 0; i < r.steps.length; i++) if (digits(r.steps[i].x, xStar) >= d) return String(i);
    return en ? `more than ${iters}` : `más de ${iters}`;
  };

  const dmp = runs.damped.steps;
  let lastShort = -1;
  dmp.forEach((s, i) => {
    if (i < dmp.length - 1 && s.t < 1) lastShort = i;
  });
  const phase1 = lastShort + 1; // longitud de la fase amortiguada
  const nShort = dmp.filter((q, i) => i < dmp.length - 1 && q.t < 1).length; // pasos acortados
  const pure = runs.pure;
  const pureBad = pure.status === 'diverged' || pure.status === 'stalled' || (pure.status === 'maxiter' && digits(pure.steps[pure.steps.length - 1].x, xStar) < 3);

  // la tabla llega hasta que el amortiguado converge (máximo 24 filas): así se ve la fase cuadrática y su «×»
  const rows = Math.min(iters, Math.max(12, Math.min(dmp.length, 24)));
  const dg = (m: 'gd' | 'pure' | 'damped', i: number): number | null => {
    const r = runs[m];
    if (i < r.steps.length) return digits(r.steps[i].x, xStar);
    return r.status === 'converged' ? 16 : null;
  };
  const f1 = (v: number | null) => (v === null ? '·' : v >= 15.95 ? '≥16' : v.toFixed(1));

  let tone: 'info' | 'good' | 'warn' = 'info';
  let msg = '';
  if (key === 'sqrt1') {
    const x0v = x0[0];
    if (Math.abs(Math.abs(x0v) - 1) < 1e-9) {
      tone = 'warn';
      msg = en ? 'With $\\abs{x_0} = 1$, pure Newton obeys $x_{k+1} = -x_k^3$ and oscillates between $1$ and $-1$ forever: the exact boundary between convergence and divergence. Damped Newton shortens the step and converges.' : 'Con $\\abs{x_0} = 1$, Newton puro cumple $x_{k+1} = -x_k^3$ y oscila entre $1$ y $-1$ para siempre: es la frontera exacta entre converger y divergir. El amortiguado recorta el paso y converge.';
    } else if (Math.abs(x0v) > 1) {
      tone = 'warn';
      msg = en ? `With $\\abs{x_0} = ${fnum(Math.abs(x0v), 3)} > 1$, pure Newton obeys $x_{k+1} = -x_k^3$ and moves away: each iterate is worse than the last. Damping shortens the step and converges.` : `Con $\\abs{x_0} = ${fnum(Math.abs(x0v), 3)} > 1$, Newton puro cumple $x_{k+1} = -x_k^3$ y se aleja: cada iterado es peor que el anterior. El amortiguado recorta el paso y converge.`;
    } else {
      msg = en ? `With $\\abs{x_0} = ${fnum(Math.abs(x0v), 3)} < 1$, pure Newton obeys $x_{k+1} = -x_k^3$: cubic convergence triples the digits. At $\\abs{x_0} = 1$ (factor 1.25) it stops converging.` : `Con $\\abs{x_0} = ${fnum(Math.abs(x0v), 3)} < 1$, Newton puro cumple $x_{k+1} = -x_k^3$: convergencia cúbica, las cifras se triplican. A partir de $\\abs{x_0} = 1$ (factor 1.25) deja de converger.`;
    }
  } else if (pureBad) {
    tone = 'warn';
    msg = en ? 'Pure Newton does not converge from this start: a full step jumps to a point where the model no longer applies. Damped Newton checks Armijo and shortens the step until it improves.' : 'Newton puro no converge desde esta salida: el paso completo salta a un punto donde el modelo ya no vale. El amortiguado comprueba Armijo y recorta el paso hasta que mejora.';
  } else if (phase1 > 0) {
    tone = 'info';
    msg = en ? `Newton’s damped phase lasts ${phase1} iterations (${nShort} with shortened steps, $t < 1$). It then accepts $t = 1$ and digits double: the quadratic phase.` : `La fase amortiguada de Newton dura ${phase1} iteraciones (${nShort} de ellas con el paso acortado, $t < 1$). Desde ahí acepta $t = 1$ y las cifras se duplican: fase cuadrática.`;
  } else {
    tone = 'good';
    msg = en ? 'From this start Newton is already in its quadratic phase: all steps are full and digits double.' : 'Desde esta salida Newton ya está en su fase cuadrática: todos los pasos son completos y las cifras se duplican.';
  }

  const reset = () => {
    setKey('rosen');
    setScale(SCALE0.rosen);
    setIters(25);
  };
  const changeKey = (k: Key) => {
    setKey(k);
    setScale(SCALE0[k]);
  };

  const cell: React.CSSProperties = { padding: '0.18rem 0.4rem', textAlign: 'right', fontVariantNumeric: 'tabular-nums', whiteSpace: 'nowrap' };

  return (
    <Widget
      locale={locale}
      onReset={reset}
      hint={en ? "Move the starting point farther away: the damped phase lengthens and pure Newton may stop converging. Then see the digits double in the table." : "Aleja la salida con el control de distancia: la fase amortiguada se alarga y Newton puro puede dejar de converger. Luego mira cómo se duplican las cifras en la tabla."}
      layout="bottom"
      controls={
        <>
          <Segmented<Key> label={en ? "Problem" : "Problema"} value={key} onChange={changeKey} options={(Object.keys(PROBS) as Key[]).map((k) => ({ value: k, label: en && k === 'logit' ? 'Logistic' : LABEL[k] }))} />
          <Slider label={en ? "Starting distance to $\\vb{x}^\\star$ (factor)" : "Distancia de la salida a $\\vb{x}^\\star$ (factor)"} value={scale} min={0.1} max={SCALE_MAX[key]} step={0.05} onChange={setScale} format={(v) => fnum(v, 3)} color="var(--viz-1)" />
          <Slider label={en ? "Iterations" : "Iteraciones"} value={iters} min={5} max={40} step={1} onChange={setIters} format={(v) => String(v)} />
        </>
      }
      readouts={
        <>
          <Readout label={en ? "Iterations to 10 digits: gradient" : "Iteraciones hasta 10 cifras: gradiente"} value={itTo('gd', 10)} />
          <Readout label={en ? "Iterations to 10 digits: pure Newton" : "Iteraciones hasta 10 cifras: Newton puro"} value={itTo('pure', 10)} />
          <Readout label={en ? "Iterations to 10 digits: damped" : "Iteraciones hasta 10 cifras: amortiguado"} value={itTo('damped', 10)} emphasis />
          <Readout label={en ? "Length of damped phase" : "Duración de la fase amortiguada"} value={String(phase1)} />
          <Callout tone={tone}>
            <RichText text={msg} />
          </Callout>
        </>
      }
    >
      <div style={{ display: 'grid', gridTemplateColumns: narrow ? 'minmax(0, 1fr)' : 'minmax(0, 1.25fr) minmax(0, 1fr)', gap: '0.8rem', alignItems: 'start' }}>
        <div style={{ minWidth: 0 }}>
          <LineChart series={series} x={{ label: en ? 'iteration k' : 'iteración k', domain: [0, iters] }} y={{ label: en ? 'correct digits' : 'cifras correctas', domain: [0, 16] }} height={narrow ? 230 : 280} endDots={false} />
        </div>
        <div style={{ minWidth: 0, overflowX: 'auto' }}>
          <table style={{ borderCollapse: 'collapse', fontSize: '0.8rem', width: '100%' }}>
            <thead>
              <tr style={{ color: 'var(--ink-2)', borderBottom: '1px solid var(--line, var(--ink-3))' }}>
                <th style={cell}><i>k</i></th>
                <th style={{ ...cell, color: COLORS.gd }}>Grad.</th>
                <th style={{ ...cell, color: COLORS.pure }}>{en ? 'Pure' : 'Puro'}</th>
                <th style={{ ...cell, color: COLORS.damped }}>{en ? 'Damped' : 'Amort.'}</th>
                <th style={cell}><i>t</i></th>
                <th style={cell}>×</th>
              </tr>
            </thead>
            <tbody>
              {Array.from({ length: rows + 1 }, (_, i) => {
                const a = dg('damped', i);
                const b = dg('damped', i + 1);
                const ratio = a !== null && b !== null && a > 0.5 && a < 8 && b < 15.95 ? b / a : null;
                const t = i < dmp.length - 1 ? dmp[i].t : null;
                return (
                  <tr key={i} style={{ background: t !== null && t < 1 ? 'color-mix(in srgb, var(--viz-4) 14%, transparent)' : undefined }}>
                    <td style={cell}>{i}</td>
                    <td style={cell}>{f1(dg('gd', i))}</td>
                    <td style={cell}>{f1(dg('pure', i))}</td>
                    <td style={cell}>{f1(a)}</td>
                    <td style={cell}>{t === null ? '·' : t < 1 ? fnum(t, 2) : '1'}</td>
                    <td style={cell}>{ratio === null ? '' : ratio.toFixed(2)}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
          <div style={{ fontSize: '0.74rem', color: 'var(--ink-2)', marginTop: '0.3rem' }}>
            <RichText text={en ? "Digits $= -\\log_{10}\\norm{\\vb{x}_k - \\vb{x}^\\star}$. Shading: iterations with $t < 1$. “×”: digits at $k+1$ divided by digits at $k$ (damped Newton)." : "Cifras $= -\\log_{10}\\norm{\\vb{x}_k - \\vb{x}^\\star}$. Sombreado: iteraciones con $t < 1$. «×»: cifras en $k+1$ entre cifras en $k$ (Newton amortiguado)."} />
          </div>
        </div>
      </div>
    </Widget>
  );
}
