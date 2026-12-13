import { useMemo, useState } from 'react';
import { Widget, Slider, Segmented, Button, RichText, Callout } from '@/widgets/kit';
import { Frame, ReadRow, SvgText, useWidth, panelTitle, scaleOf, linearTicks, linePath, areaPath, f2, pctf, ivl, betaPdf, betaI, betaBinomPmf, binomPmf, equalTail, hpdCells, betaMode, rng } from './lib';

/*
  Interactivo 1 de m05-l21: actualización beta-binomial en directo.
  Pregunta: ¿cómo se reparte el peso entre el prior y los datos a medida que llegan?
  El lector fija un prior beta(α, β) (deslizadores o preajustes) y añade éxitos y fracasos de uno en uno (o diez
  simulados con un θ verdadero ajustable). En el panel superior se ven el prior (naranja), la verosimilitud normalizada
  (azul, que es la beta(x + 1, n − x + 1)) y el posterior beta(α + x, β + n − x) (magenta) con su HPD del 95 %. En el
  inferior, la predictiva de los próximos 10 ensayos frente a la binomial «enchufando» el EMV: el prior domina con pocos
  datos y el posterior se concentra en el EMV con muchos; y la predictiva siempre es más ancha que el enchufe.
  Todo es exacto: densidades y cuantiles por la beta incompleta, HPD por celdas.
*/

const C_PRIOR = 'var(--viz-2)';
const C_LIK = 'var(--viz-1)';
const C_POST = 'var(--viz-5)';
const M_NEXT = 10;
const PRESETS = [
  { value: 'u', label: 'Uniforme', a: 1, b: 1 },
  { value: 'j', label: 'Jeffreys', a: 0.5, b: 0.5 },
  { value: 'd', label: 'Débil', a: 2, b: 2 },
  { value: 'i', label: 'Informado', a: 18, b: 6 },
] as const;
type PresetKey = (typeof PRESETS)[number]['value'] | 'x';

export default function BetaBinomialUpdating({ locale = 'es' }: { locale?: 'es' | 'en' } = {}) {
  const en = locale === 'en';
  const [a0, setA0] = useState(2);
  const [b0, setB0] = useState(2);
  const [x, setX] = useState(3);
  const [f, setF] = useState(0);
  const [thetaTrue, setThetaTrue] = useState(0.7);
  const [seed, setSeed] = useState(11);
  const [preset, setPreset] = useState<PresetKey>('d');
  const [ref, w] = useWidth<HTMLDivElement>(620, 280);

  const n = x + f;
  const a = a0 + x;
  const b = b0 + f;
  const level = 0.95;

  const post = useMemo(() => {
    const cdf = (t: number) => betaI(t, a, b);
    return { hpd: hpdCells(cdf, 0, 1, level), et: equalTail(cdf, 0, 1, level), cdf };
  }, [a, b]);

  const mean = a / (a + b);
  const map = betaMode(a, b);
  const mle = n > 0 ? x / n : NaN;
  const wPrior = (a0 + b0) / (a0 + b0 + n);
  const probHalf = 1 - post.cdf(0.5);

  // curvas
  const K = 360;
  const xs = useMemo(() => Array.from({ length: K + 1 }, (_, i) => 0.0025 + (0.9950 * i) / K), []);
  const prior = xs.map((t) => betaPdf(t, a0, b0));
  const lik = xs.map((t) => betaPdf(t, x + 1, f + 1));
  const posty = xs.map((t) => betaPdf(t, a, b));
  const peak = Math.max(...posty, ...lik);
  const ymax = Math.max(1.2, Math.min(Math.max(...prior), 1.3 * peak, 16), peak) * 1.12;

  const narrowH = w < 420;
  const h1 = narrowH ? 250 : 290;
  const m1 = { l: 40, r: 14, t: 14, b: 34 };
  const sx = scaleOf(0, 1, m1.l, w - m1.r);
  const sy = scaleOf(0, ymax, h1 - m1.b, m1.t);
  const xt = [0, 0.2, 0.4, 0.6, 0.8, 1].map((v) => ({ v, label: String(v) }));
  const yt = linearTicks(0, ymax, 4);

  // predictiva
  const pred = Array.from({ length: M_NEXT + 1 }, (_, k) => betaBinomPmf(k, M_NEXT, a, b));
  const plug = Array.from({ length: M_NEXT + 1 }, (_, k) => (n > 0 ? binomPmf(k, M_NEXT, mle) : NaN));
  const h2 = 170;
  const m2 = { l: 40, r: 14, t: 12, b: 34 };
  const pmax = Math.max(0.3, ...pred, ...plug.filter(Number.isFinite)) * 1.08;
  const sx2 = scaleOf(-0.5, M_NEXT + 0.5, m2.l, w - m2.r);
  const sy2 = scaleOf(0, pmax, h2 - m2.b, m2.t);
  const bw = Math.max(6, (sx2(1) - sx2(0)) * 0.62);
  const xt2 = Array.from({ length: M_NEXT + 1 }, (_, k) => ({ v: k, label: String(k) }));
  const yt2 = linearTicks(0, pmax, 3).map((t) => ({ ...t, label: f2(t.v, 1) }));

  const applyPreset = (key: PresetKey) => {
    setPreset(key);
    const p = PRESETS.find((q) => q.value === key);
    if (p) {
      setA0(p.a);
      setB0(p.b);
    }
  };
  const simulate = () => {
    const r = rng(seed);
    let s = 0;
    for (let i = 0; i < 10; i++) if (r.uniform() < thetaTrue) s++;
    setX((v) => v + s);
    setF((v) => v + 10 - s);
    setSeed((v) => v + 1);
  };
  const reset = () => {
    setA0(2);
    setB0(2);
    setX(3);
    setF(0);
    setThetaTrue(0.7);
    setSeed(11);
    setPreset('d');
  };

  const status =
    n === 0
      ? { tone: 'info' as const, text: 'Sin datos el posterior es el prior. Añade éxitos y fracasos y mira cómo se desplaza la curva magenta.' }
      : wPrior > 0.5
        ? { tone: 'info' as const, text: `Con $n = ${n}$ el prior pesa el ${pctf(wPrior, 0)} en la media posterior (${f2(mean, 3)}); el EMV es ${f2(mle, 3)}.` }
        : { tone: 'info' as const, text: `Con $n = ${n}$ el prior pesa el ${pctf(wPrior, 0)} en la media posterior (${f2(mean, 3)}); el EMV es ${f2(mle, 3)}.` };
  const statusEn = n === 0
    ? 'Without data the posterior is the prior. Add successes and failures and watch the magenta curve move.'
    : wPrior > 0.5
      ? `With $n = ${n}$ the prior has weight ${pctf(wPrior, 0)} in the posterior mean (${f2(mean, 3)}); the MLE is ${f2(mle, 3)}.`
      : `With $n = ${n}$ the prior has weight ${pctf(wPrior, 0)} in the posterior mean (${f2(mean, 3)}); the MLE is ${f2(mle, 3)}.`;

  return (
    <Widget
      locale={locale}
      layout="bottom"
      onReset={reset}
      hint={en ? 'Start with $x = 3$, $n = 3$: the MLE is 1, but the posterior is not. Add failures and observe how the posterior and MLE change. Compare a uniform prior with the informed one: how much data makes them similar?' : 'Empieza con $x = 3$, $n = 3$: el EMV es 1, pero el posterior no. Añade fracasos y observa cómo cambian el posterior y el EMV. Compara un prior uniforme con el informado: ¿cuántos datos hacen falta para que se parezcan?'}
      controls={
        <>
          <Segmented<PresetKey> label="Prior" value={preset} options={[...PRESETS.map((p) => ({ value: p.value as PresetKey, label: en ? ({ u: 'Uniform', j: 'Jeffreys', d: 'Weak', i: 'Informed' } as Record<string, string>)[p.value] : p.label })), { value: 'x', label: en ? 'Custom' : 'Libre' }]} onChange={applyPreset} />
          <Slider label={en ? 'Prior: $\\alpha$ (pseudo-successes)' : 'Prior: $\\alpha$ (pseudo-éxitos)'} value={a0} min={0.5} max={30} step={0.5} color={C_PRIOR} onChange={(v) => { setA0(v); setPreset('x'); }} format={(v) => f2(v, 1)} />
          <Slider label={en ? 'Prior: $\\beta$ (pseudo-failures)' : 'Prior: $\\beta$ (pseudo-fracasos)'} value={b0} min={0.5} max={30} step={0.5} color={C_PRIOR} onChange={(v) => { setB0(v); setPreset('x'); }} format={(v) => f2(v, 1)} />
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.4rem' }}>
            <Button variant="primary" onClick={() => setX((v) => v + 1)}>{en ? '+1 success' : '+1 éxito'}</Button>
            <Button onClick={() => setF((v) => v + 1)}>{en ? '+1 failure' : '+1 fracaso'}</Button>
            <Button onClick={simulate}>{en ? '+10 simulated' : '+10 simulados'}</Button>
            <Button onClick={() => { setX(0); setF(0); }} disabled={n === 0}>{en ? 'Clear data' : 'Borrar datos'}</Button>
          </div>
          <Slider label={en ? 'True $\\theta$ for the simulator' : '$\\theta$ verdadero del simulador'} value={thetaTrue} min={0.05} max={0.95} step={0.05} onChange={setThetaTrue} format={(v) => f2(v, 2)} />
        </>
      }
      readouts={
        <>
          <ReadRow label="Posterior" value={`Beta(${f2(a, 1)}, ${f2(b, 1)}) ${en ? 'with' : 'con'} x = ${x}, n = ${n}`} color={C_POST} emphasis />
          <ReadRow label={en ? 'Posterior mean · mode (MAP) · MLE' : 'Media posterior · moda (MAP) · EMV'} value={`${f2(mean, 3)} · ${Number.isFinite(map) ? f2(map, 3) : en ? 'at boundary' : 'en el borde'} · ${Number.isFinite(mle) ? f2(mle, 3) : en ? 'undefined' : 'no definido'}`} />
          <ReadRow label={en ? '95% HPD · 95% equal tails' : 'HPD 95 % · colas iguales 95 %'} value={`${hpdLabel(post.hpd.parts)} · ${ivl(post.et[0], post.et[1])}`} />
          <ReadRow label={en ? 'Prior weight $(\\alpha+\\beta)/(\\alpha+\\beta+n)$ · $\\Pr(\\theta>0.5 \\mid x)$' : 'Peso del prior $(\\alpha+\\beta)/(\\alpha+\\beta+n)$ · $\\Pr(\\theta>0.5 \\mid x)$'} value={`${pctf(wPrior, 0)} · ${pctf(probHalf, 1)}`} />
          <Callout tone={status.tone}>
            <RichText text={en ? statusEn : status.text} />
          </Callout>
        </>
      }
    >
      <div style={panelTitle}>
        <RichText text={en ? 'Prior, normalized likelihood, and posterior of $\\theta$ (the success rate)' : 'Prior, verosimilitud normalizada y posterior de $\\theta$ (la tasa de éxito)'} />
      </div>
      <div ref={ref} style={{ minWidth: 0 }}>
        <Frame
          width={w}
          height={h1}
          m={m1}
          sx={sx}
          sy={sy}
          xTicks={xt}
          yTicks={yt}
          xLabel="θ"
          ariaLabel={en ? 'Beta prior, normalized likelihood and beta posterior of the success rate with the 95 percent HPD interval' : 'Prior beta, verosimilitud normalizada y posterior beta de la tasa de éxito, con el intervalo HPD del 95 por ciento'}
          overlay={
            <g>
              {Number.isFinite(mle) && (
                <SvgText x={Math.min(w - m1.r - 2, Math.max(m1.l + 2, sx(mle) + 4))} y={m1.t + 10} anchor={mle > 0.8 ? 'end' : 'start'} color={C_LIK}>{`${en ? 'MLE' : 'EMV'} ${f2(mle, 2)}`}</SvgText>
              )}
            </g>
          }
        >
          {post.hpd.parts.map(([lo, hi], i) => (
            <rect key={i} x={sx(lo)} y={sy(0) - 11} width={Math.max(1, sx(hi) - sx(lo))} height={6} rx={3} fill={C_POST} opacity={0.85} />
          ))}
          <path d={areaPath(xs, posty, 0, sx, sy)} fill={C_POST} opacity={0.16} />
          <path d={linePath(xs, prior, sx, sy)} fill="none" stroke={C_PRIOR} strokeWidth={2} strokeDasharray="6 4" />
          <path d={linePath(xs, lik, sx, sy)} fill="none" stroke={C_LIK} strokeWidth={2} strokeDasharray="2 4" strokeLinecap="round" />
          <path d={linePath(xs, posty, sx, sy)} fill="none" stroke={C_POST} strokeWidth={2.8} />
          {Number.isFinite(mle) && <line x1={sx(mle)} x2={sx(mle)} y1={m1.t} y2={h1 - m1.b} stroke={C_LIK} strokeWidth={1.2} strokeDasharray="2 3" />}
          <circle cx={sx(mean)} cy={sy(betaPdf(Math.min(0.9975, Math.max(0.0025, mean)), a, b))} r={5} fill={C_POST} stroke="var(--viz-surface)" strokeWidth={1.6} />
        </Frame>
      </div>
      <div style={{ ...panelTitle, marginTop: '0.35rem' }}>
        <RichText text={en ? `Predictive distribution for the next ${M_NEXT} trials: how many successes` : `Predictiva de los próximos ${M_NEXT} ensayos: cuántos éxitos habrá`} />
      </div>
      <Frame width={w} height={h2} m={m2} sx={sx2} sy={sy2} xTicks={xt2} yTicks={yt2} xLabel={en ? 'successes in the next 10 trials' : 'éxitos en los próximos 10 ensayos'} ariaLabel={en ? 'Beta-binomial predictive distribution of successes in the next ten trials versus binomial with the MLE' : 'Distribución predictiva beta-binomial de los éxitos en los próximos diez ensayos frente a la binomial con el EMV'}>
        {pred.map((p, k) => (
          <rect key={k} x={sx2(k) - bw / 2} y={sy2(p)} width={bw} height={Math.max(0, sy2(0) - sy2(p))} fill={C_POST} opacity={0.5} />
        ))}
        {plug.map((p, k) =>
          Number.isFinite(p) ? <rect key={k} x={sx2(k) - bw / 2} y={sy2(p)} width={bw} height={Math.max(0, sy2(0) - sy2(p))} fill="none" stroke={C_LIK} strokeWidth={1.8} /> : null,
        )}
      </Frame>
      <div style={{ marginTop: '0.3rem' }}>
        <ul style={{ display: 'flex', flexWrap: 'wrap', gap: '0.4rem 1rem', padding: 0, margin: 0, listStyle: 'none' }}>
          <li style={{ display: 'flex', alignItems: 'center', gap: '0.35rem' }}>
            <svg width="26" height="12" aria-hidden="true"><line x1="1" y1="6" x2="25" y2="6" stroke={C_PRIOR} strokeWidth="2" strokeDasharray="6 4" /></svg>prior
          </li>
          <li style={{ display: 'flex', alignItems: 'center', gap: '0.35rem' }}>
            <svg width="26" height="12" aria-hidden="true"><line x1="1" y1="6" x2="25" y2="6" stroke={C_LIK} strokeWidth="2" strokeDasharray="2 4" strokeLinecap="round" /></svg>{en ? 'normalized likelihood' : 'verosimilitud normalizada'}
          </li>
          <li style={{ display: 'flex', alignItems: 'center', gap: '0.35rem' }}>
            <svg width="26" height="12" aria-hidden="true"><rect x="2" y="2" width="8" height="8" fill={C_POST} opacity="0.5" /><line x1="12" y1="6" x2="25" y2="6" stroke={C_POST} strokeWidth="2.8" /></svg>{en ? 'posterior and predictive' : 'posterior y predictiva'}
          </li>
          <li style={{ display: 'flex', alignItems: 'center', gap: '0.35rem' }}>
            <svg width="26" height="12" aria-hidden="true"><rect x="8" y="1.5" width="10" height="9" fill="none" stroke={C_LIK} strokeWidth="1.8" /></svg>{en ? 'binomial with MLE (plug-in)' : 'binomial con el EMV (enchufe)'}
          </li>
        </ul>
      </div>
    </Widget>
  );
}

function hpdLabel(parts: [number, number][]) {
  return parts.map(([lo, hi]) => ivl(lo, hi)).join(' ∪ ');
}
