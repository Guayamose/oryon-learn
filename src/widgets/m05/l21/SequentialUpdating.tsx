import { useEffect, useMemo, useState } from 'react';
import { Widget, Slider, Button, Legend, RichText, Callout, useStepper, Player } from '@/widgets/kit';
import { Frame, ReadRow, SvgText, useWidth, panelTitle, scaleOf, linearTicks, linePath, areaPath, f2, pctf, betaPdf, betaInv, rng } from './lib';

/*
  Interactivo 6 de m05-l21: el posterior de hoy es el prior de mañana.
  Pregunta: ¿cuenta el orden en que llegan los datos, y cuánto tarda en olvidarse un prior equivocado?
  Un flujo de ensayos de Bernoulli con éxito θ verdadero (ajustable; la secuencia es fija para cada semilla) alimenta tres
  analistas con priors distintos: uniforme, escéptico débil y «creyente equivocado» (media 0.8, 30 pseudo-observaciones).
  Arriba, sus posteriores tras n datos; abajo, la media y el intervalo de colas iguales del 95 % de cada uno frente a n,
  con la proporción observada. Se ve la fusión de opiniones, con el prior fuerte equivocado como el más lento.
  Y una comprobación en vivo de la propiedad secuencial: el posterior calculado dato a dato sobre una rejilla, renormalizando
  en cada paso, coincide con el beta(α + x, β + n − x) de golpe, hasta el error de redondeo.
*/

const N_MAX = 200;
const START_N = 40;
const PRIORS = [
  { key: 'u', name: 'Uniforme', a: 1, b: 1, color: 'var(--viz-1)' },
  { key: 'e', name: 'Escéptico débil', a: 2, b: 6, color: 'var(--viz-3)' },
  { key: 'w', name: 'Creyente equivocado', a: 24, b: 6, color: 'var(--viz-2)' },
] as const;

export default function SequentialUpdating({ locale = 'es' }: { locale?: 'es' | 'en' } = {}) {
  const en = locale === 'en';
  const names: Record<string, string> = { u: 'Uniform', e: 'Weak skeptic', w: 'Wrong believer' };
  const [theta, setTheta] = useState(0.3);
  const [seed, setSeed] = useState(5);
  const stepper = useStepper(N_MAX + 1, { interval: 110 });
  const n = stepper.step;
  const { setStep } = stepper;
  useEffect(() => {
    setStep(START_N);
  }, [setStep]);
  const [ref, w] = useWidth<HTMLDivElement>(620, 280);

  // la secuencia: mismos uniformes para cada θ, de modo que subir θ solo cambia fracasos por éxitos
  const xsAll = useMemo(() => {
    const r = rng(seed);
    const cum = new Int32Array(N_MAX + 1);
    for (let i = 1; i <= N_MAX; i++) cum[i] = cum[i - 1] + (r.uniform() < theta ? 1 : 0);
    return cum;
  }, [seed, theta]);
  const x = xsAll[n];

  // trayectorias de media e intervalo para los tres priors
  const traj = useMemo(
    () =>
      PRIORS.map((p) => {
        const mean = new Float64Array(N_MAX + 1);
        const lo = new Float64Array(N_MAX + 1);
        const hi = new Float64Array(N_MAX + 1);
        for (let i = 0; i <= N_MAX; i++) {
          const a = p.a + xsAll[i];
          const b = p.b + i - xsAll[i];
          mean[i] = a / (a + b);
          lo[i] = betaInv(0.025, a, b);
          hi[i] = betaInv(0.975, a, b);
        }
        return { mean, lo, hi };
      }),
    [xsAll],
  );
  // cobertura persistente: primer n desde el cual el intervalo contiene θ en todos los pasos siguientes
  const stay = traj.map((t) => {
    let first = -1;
    for (let i = N_MAX; i >= 0; i--) {
      if (t.lo[i] <= theta && theta <= t.hi[i]) first = i;
      else break;
    }
    return first;
  });

  // comprobación secuencial con la rejilla (prior uniforme)
  const seqCheck = useMemo(() => {
    const G = 400;
    const g = Array.from({ length: G }, (_, i) => (i + 0.5) / G);
    let d = g.map(() => 1 / G);
    for (let i = 1; i <= n; i++) {
      const succ = xsAll[i] - xsAll[i - 1] === 1;
      let z = 0;
      d = d.map((v, k) => {
        const nv = v * (succ ? g[k] : 1 - g[k]);
        z += nv;
        return nv;
      });
      d = d.map((v) => v / z);
    }
    const closed = g.map((t) => betaPdf(t, 1 + x, 1 + n - x));
    const zc = closed.reduce((s2, v) => s2 + v, 0);
    let maxd = 0;
    for (let k = 0; k < G; k++) maxd = Math.max(maxd, Math.abs(d[k] - closed[k] / zc));
    return maxd * G; // diferencia máxima de densidad entre las dos rutas, normalizadas sobre la misma rejilla
  }, [n, xsAll, x]);
  const seqDensDiff = seqCheck;

  // panel 1: posteriores en n
  const K = 300;
  const gx = useMemo(() => Array.from({ length: K + 1 }, (_, i) => 0.002 + (0.996 * i) / K), []);
  const curves = PRIORS.map((p) => gx.map((t) => betaPdf(t, p.a + x, p.b + n - x)));
  const ymax = Math.min(30, Math.max(...curves.flat().filter(Number.isFinite))) * 1.1;
  const h1 = w < 420 ? 230 : 260;
  const m1 = { l: 40, r: 14, t: 14, b: 34 };
  const sx = scaleOf(0, 1, m1.l, w - m1.r);
  const sy = scaleOf(0, ymax, h1 - m1.b, m1.t);

  // panel 2: trayectorias
  const h2 = w < 420 ? 240 : 270;
  const m2 = { l: 40, r: 14, t: 14, b: 38 };
  const sx2 = scaleOf(0, N_MAX, m2.l, w - m2.r);
  const sy2 = scaleOf(0, 1, h2 - m2.b, m2.t);
  const ns = useMemo(() => Array.from({ length: N_MAX + 1 }, (_, i) => i), []);
  const upto = (arr: Float64Array) => Array.from(arr.slice(0, n + 1));
  const nsUpto = ns.slice(0, n + 1);
  const mleUpto = ns.slice(1, n + 1).map((i) => xsAll[i] / i);

  const reset = () => {
    setTheta(0.3);
    setSeed(5);
    stepper.reset();
    setStep(START_N);
  };

  const wrong = stay[2];
  const coversNow = traj[2].lo[n] <= theta && theta <= traj[2].hi[n];
  const status =
    n === 0
      ? { tone: 'info' as const, text: 'Con $n = 0$ los tres posteriores son sus priors. Pulsa reproducir: cada dato actualiza a los tres con la misma regla.' }
      : wrong >= 0 && n >= wrong
        ? { tone: 'good' as const, text: wrong === 0 ? `El intervalo del creyente contiene a $\\theta = ${f2(theta, 2)}$ desde el principio: su prior no estaba equivocado, y los datos solo lo estrechan.` : `A partir de $n = ${wrong}$ el intervalo del creyente equivocado contiene a $\\theta = ${f2(theta, 2)}$ y ya no lo suelta: los datos han ganado al prior.` }
        : coversNow
          ? { tone: 'info' as const, text: `Con $n = ${n}$ el intervalo del creyente contiene a $\\theta = ${f2(theta, 2)}$, pero su media (${f2(traj[2].mean[n], 2)}) sigue tirada hacia 0.8 y aún no lo contiene de forma estable.` }
          : { tone: 'warn' as const, text: `Con $n = ${n}$ el creyente equivocado sigue en ${f2(traj[2].mean[n], 2)}, lejos de $\\theta = ${f2(theta, 2)}$, y su intervalo no lo contiene: 30 pseudo-observaciones tardan en olvidarse.` };
  const statusEn = n === 0
    ? 'With $n = 0$, the three posteriors are their priors. Press play: each observation updates all three by the same rule.'
    : wrong >= 0 && n >= wrong
      ? wrong === 0 ? `The believer's interval contains $\\theta = ${f2(theta, 2)}$ from the start: its prior was not wrong, and the data only narrow it.` : `From $n = ${wrong}$ onward, the wrong believer's interval contains $\\theta = ${f2(theta, 2)}$ and keeps it: the data have overcome the prior.`
      : coversNow ? `With $n = ${n}$, the believer's interval contains $\\theta = ${f2(theta, 2)}$, but its mean (${f2(traj[2].mean[n], 2)}) is still pulled toward 0.8 and coverage is not yet stable.`
        : `With $n = ${n}$, the wrong believer remains at ${f2(traj[2].mean[n], 2)}, far from $\\theta = ${f2(theta, 2)}$, and its interval does not contain it: 30 pseudo-observations take time to overcome.`;

  return (
    <Widget
      locale={locale}
      layout="bottom"
      onReset={reset}
      hint={en ? 'Play the stream and watch all three converge. Increase $\\theta$ to 0.8 (matching the believer) and lower it to 0.1 (maximum disagreement). “Another sequence” changes the data, not the mechanism.' : 'Reproduce el flujo y mira cómo convergen los tres. Sube $\\theta$ a 0.8 (coincide con el creyente) y baja a 0.1 (el desacuerdo es máximo). «Otra secuencia» cambia los datos, no el mecanismo.'}
      controls={
        <>
          <Player locale={locale} stepper={stepper} label={(s) => `n = ${s}`} />
          <Slider label={en ? 'True $\\theta$ (generates the data)' : '$\\theta$ verdadero (genera los datos)'} value={theta} min={0.05} max={0.95} step={0.05} onChange={setTheta} format={(v) => f2(v, 2)} />
          <div style={{ display: 'flex', gap: '0.4rem', flexWrap: 'wrap' }}>
            <Button onClick={() => setSeed((s) => s + 1)}>{en ? 'Another sequence' : 'Otra secuencia'}</Button>
          </div>
        </>
      }
      readouts={
        <>
          <ReadRow label={en ? 'Data seen' : 'Datos vistos'} value={`n = ${n} · ${en ? 'successes' : 'éxitos'} x = ${x} · ${en ? 'MLE' : 'EMV'} ${n > 0 ? f2(x / n, 3) : en ? 'undefined' : 'no definido'}`} />
          {PRIORS.map((p, i) => (
            <ReadRow key={p.key} label={`${en ? names[p.key] : p.name}: Beta(${p.a}, ${p.b}) → ${en ? 'mean and 95% interval' : 'media e intervalo 95 %'}`} value={`${f2(traj[i].mean[n], 3)} · [${f2(traj[i].lo[n], 3)}, ${f2(traj[i].hi[n], 3)}]${stay[i] >= 0 && stay[i] <= n ? (en ? ` · covers θ since n = ${stay[i]}` : ` · cubre θ desde n = ${stay[i]}`) : traj[i].lo[n] <= theta && theta <= traj[i].hi[n] ? (en ? ' · covers θ, not yet stably' : ' · cubre θ, aún no de forma estable') : (en ? ' · does not cover θ' : ' · no cubre θ')}`} color={p.color} emphasis={i === 2} />
          ))}
          <ReadRow label={en ? 'Sequential grid update (uniform prior) versus beta in one step: max |Δ density|' : 'Dato a dato sobre la rejilla (prior uniforme) frente a la beta de golpe: máx |Δ densidad|'} value={seqDensDiff < 1e-9 ? `${seqDensDiff.toExponential(1)} (${en ? 'rounding' : 'redondeo'})` : seqDensDiff.toExponential(1)} />
          <Callout tone={status.tone}>
            <RichText text={en ? statusEn : status.text} />
          </Callout>
        </>
      }
    >
      <div style={panelTitle}>
        <RichText text={en ? `The three posteriors of $\\theta$ after $n = ${n}$ observations (vertical line: true $\\theta$)` : `Los tres posteriores de $\\theta$ tras $n = ${n}$ datos (línea vertical: el $\\theta$ verdadero)`} />
      </div>
      <div ref={ref} style={{ minWidth: 0 }}>
        <Frame width={w} height={h1} m={m1} sx={sx} sy={sy} xTicks={[0, 0.2, 0.4, 0.6, 0.8, 1].map((v) => ({ v, label: String(v) }))} yTicks={linearTicks(0, ymax, 4).map((t) => ({ ...t, label: f2(t.v, 0) }))} xLabel="θ" ariaLabel={en ? 'Posteriors of the three analysts after n observations' : 'Posteriores de los tres analistas tras n datos'}>
          {PRIORS.map((p, i) => (
            <path key={p.key} d={areaPath(gx, curves[i], 0, sx, sy)} fill={p.color} opacity={0.1} />
          ))}
          <line x1={sx(theta)} x2={sx(theta)} y1={m1.t} y2={h1 - m1.b} stroke="var(--ink-2)" strokeWidth={1.5} strokeDasharray="5 3" />
          {PRIORS.map((p, i) => (
            <path key={p.key} d={linePath(gx, curves[i], sx, sy)} fill="none" stroke={p.color} strokeWidth={2.4} />
          ))}
        </Frame>
      </div>
      <div style={{ ...panelTitle, marginTop: '0.3rem' }}>
        <RichText text={en ? 'Posterior mean and 95% equal-tailed interval of each analyst, and observed proportion (gray), versus $n$' : 'Media posterior e intervalo de colas iguales del 95 % de cada analista, y proporción observada (gris), frente a $n$'} />
      </div>
      <Frame width={w} height={h2} m={m2} sx={sx2} sy={sy2} xTicks={linearTicks(0, N_MAX, 5)} yTicks={[0, 0.25, 0.5, 0.75, 1].map((v) => ({ v, label: String(v) }))} xLabel={en ? 'n observations' : 'n observaciones'} ariaLabel={en ? 'Mean and credible interval of each analyst versus number of observations' : 'Media e intervalo de credibilidad de cada analista frente al número de datos'}
        overlay={
          <g>
            <SvgText x={w - m2.r - 2} y={sy2(theta) - 5} anchor="end" color="var(--ink-2)">{en ? 'true θ' : 'θ verdadero'}</SvgText>
          </g>
        }
      >
        {PRIORS.map((p, i) => (
          <g key={p.key}>
            <path d={`${linePath(nsUpto, upto(traj[i].hi), sx2, sy2)}${[...nsUpto].reverse().map((k) => `L${sx2(k)},${sy2(traj[i].lo[k])}`).join('')}Z`} fill={p.color} opacity={0.14} />
            <path d={linePath(nsUpto, upto(traj[i].mean), sx2, sy2)} fill="none" stroke={p.color} strokeWidth={2.4} />
          </g>
        ))}
        <path d={linePath(ns.slice(1, n + 1), mleUpto, sx2, sy2)} fill="none" stroke="var(--ink-3)" strokeWidth={1.2} />
        <line x1={m2.l} x2={w - m2.r} y1={sy2(theta)} y2={sy2(theta)} stroke="var(--ink-2)" strokeWidth={1.4} strokeDasharray="5 3" />
        <line x1={sx2(n)} x2={sx2(n)} y1={m2.t} y2={h2 - m2.b} stroke="var(--ink)" strokeWidth={1} opacity={0.6} />
      </Frame>
      <div style={{ marginTop: '0.3rem' }}>
        <Legend items={[...PRIORS.map((p) => ({ label: en ? names[p.key] : p.name, color: p.color, kind: 'line' as const })), { label: en ? 'observed proportion' : 'proporción observada', color: 'var(--ink-3)', kind: 'line' as const }]} />
      </div>
    </Widget>
  );
}
