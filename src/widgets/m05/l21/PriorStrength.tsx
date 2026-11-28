import { useState } from 'react';
import { Widget, Slider, Legend, RichText, Callout } from '@/widgets/kit';
import { Frame, ReadRow, SvgText, useWidth, panelTitle, scaleOf, linePath, f2, pctf, ivl, betaInv } from './lib';

/*
  Interactivo 2 de m05-l21: cuánto pesa un prior.
  Pregunta: ¿cómo se combinan la media del prior y la proporción observada?
  El lector fija la media del prior m0 y su fuerza s = α + β (pseudo-observaciones), y los datos (n, p̂). La media
  posterior es (s·m0 + n·p̂)/(s + n) = w·m0 + (1 − w)·p̂ con w = s/(s + n): una combinación convexa. Arriba, la
  combinación como un punto que se desliza entre m0 y p̂ y la barra de pesos; abajo, la media posterior frente a n (eje
  log(n + 1)) para la fuerza elegida y, atenuadas, para otras: con s mayor se tarda más en olvidar el prior, y el punto
  n = s es donde datos y prior pesan lo mismo.
*/

const C_PRIOR = 'var(--viz-2)';
const C_DATA = 'var(--viz-1)';
const C_POST = 'var(--viz-5)';
const S_OTHERS = [2, 10, 50, 200];

const nOf = (u: number) => Math.round(10 ** u - 1);
const sOf = (v: number) => Math.round(10 ** v * 10) / 10;

export default function PriorStrength({ locale = 'es' }: { locale?: 'es' | 'en' } = {}) {
  const en = locale === 'en';
  const [m0, setM0] = useState(0.9);
  const [vS, setVS] = useState(1);
  const [uN, setUN] = useState(1.32);
  const [phat, setPhat] = useState(0.6);
  const [ref, w] = useWidth<HTMLDivElement>(620, 280);

  const s = sOf(vS);
  const n = nOf(uN);
  const a0 = s * m0;
  const b0 = s * (1 - m0);
  const wp = s / (s + n);
  const mean = wp * m0 + (1 - wp) * phat;
  const a = a0 + n * phat;
  const b = b0 + n * (1 - phat);
  const sd = Math.sqrt((a * b) / ((a + b) ** 2 * (a + b + 1)));
  const lo = betaInv(0.025, a, b);
  const hi = betaInv(0.975, a, b);

  // panel superior: el punto que se desliza entre m0 y p̂
  const h1 = 128;
  const m1 = { l: 24, r: 24, t: 6, b: 6 };
  const sx1 = scaleOf(0, 1, m1.l, w - m1.r);
  const yLine = 46;
  const yBar = 98;

  // panel inferior: media posterior frente a n
  const h2 = w < 420 ? 240 : 270;
  const m2 = { l: 44, r: 14, t: 14, b: 38 };
  const U = 3;
  const sx2 = scaleOf(0, U, m2.l, w - m2.r);
  const yLo = Math.max(0, Math.min(m0, phat) - 0.15);
  const yHi = Math.min(1, Math.max(m0, phat) + 0.15);
  const sy2 = scaleOf(yLo, yHi, h2 - m2.b, m2.t);
  const us = Array.from({ length: 121 }, (_, i) => (U * i) / 120);
  const curve = (ss: number) => us.map((u) => (ss * m0 + (10 ** u - 1) * phat) / (ss + (10 ** u - 1)));
  const xt2 = [0, 1, 3, 10, 30, 100, 300, 1000].map((nn) => ({ v: Math.log10(nn + 1), label: String(nn) }));
  const yt2 = [0, 0.1, 0.2, 0.3, 0.4, 0.5, 0.6, 0.7, 0.8, 0.9, 1].filter((v) => v >= yLo - 1e-9 && v <= yHi + 1e-9).map((v) => ({ v, label: v.toFixed(1) }));

  const reset = () => {
    setM0(0.9);
    setVS(1);
    setUN(1.32);
    setPhat(0.6);
  };

  const status =
    Math.abs(n - s) <= Math.max(1, 0.12 * s)
      ? { tone: 'info' as const, text: `Con $n \\approx s$ el prior y los datos pesan casi igual (${pctf(wp, 0)} frente a ${pctf(1 - wp, 0)}): la media posterior queda a mitad de camino.` }
      : wp > 0.5
        ? { tone: 'warn' as const, text: `El prior pesa el ${pctf(wp, 0)}: ${s} pseudo-observaciones valen más que ${n} observaciones reales, y la media posterior (${f2(mean, 3)}) sigue más cerca de $m_0$ que de $\\hat p$.` }
        : wp > 0.1
          ? { tone: 'good' as const, text: `Los datos pesan el ${pctf(1 - wp, 0)}: con $n = ${n} > s$ ya mandan los datos, pero el prior aún aparta la media posterior (${f2(mean, 3)}) de $\\hat p$ en ${f2(Math.abs(mean - phat), 3)}.` }
          : { tone: 'good' as const, text: `Los datos pesan el ${pctf(1 - wp, 0)}: con $n = ${n}$, diez veces o más que $s$, el prior ya es un detalle y la media posterior (${f2(mean, 3)}) está pegada a $\\hat p$.` };
  const statusEn = Math.abs(n - s) <= Math.max(1, 0.12 * s)
    ? `With $n \\approx s$, prior and data have almost equal weight (${pctf(wp, 0)} versus ${pctf(1 - wp, 0)}): the posterior mean is halfway between them.`
    : wp > 0.5
      ? `The prior weighs ${pctf(wp, 0)}: ${s} pseudo-observations outweigh ${n} real observations, and the posterior mean (${f2(mean, 3)}) remains closer to $m_0$ than to $\\hat p$.`
      : wp > 0.1
        ? `The data weigh ${pctf(1 - wp, 0)}: with $n = ${n} > s$ they now dominate, but the prior still moves the posterior mean (${f2(mean, 3)}) away from $\\hat p$ by ${f2(Math.abs(mean - phat), 3)}.`
        : `The data weigh ${pctf(1 - wp, 0)}: with $n = ${n}$, at least ten times $s$, the prior has little effect and the posterior mean (${f2(mean, 3)}) is close to $\\hat p$.`;

  return (
    <Widget
      locale={locale}
      layout="bottom"
      onReset={reset}
      hint={en ? 'Increase the strength $s$ without changing the prior mean: the magenta curve stays close to $m_0$ longer. The vertical dotted line marks $n = s$, where the prior weight is exactly 50%.' : 'Sube la fuerza $s$ sin cambiar la media del prior: la curva magenta se pega a $m_0$ durante más tiempo. La línea vertical punteada marca $n = s$, donde el prior pesa exactamente el 50 %.'}
      controls={
        <>
          <Slider label={en ? 'Prior mean $m_0 = \\alpha/(\\alpha+\\beta)$' : 'Media del prior $m_0 = \\alpha/(\\alpha+\\beta)$'} value={m0} min={0.05} max={0.95} step={0.05} color={C_PRIOR} onChange={setM0} format={(v) => f2(v, 2)} />
          <Slider label={en ? 'Prior strength $s = \\alpha + \\beta$ (pseudo-observations)' : 'Fuerza del prior $s = \\alpha + \\beta$ (pseudo-observaciones)'} value={vS} min={0.3} max={2.7} step={0.02} color={C_PRIOR} onChange={setVS} format={(v) => String(sOf(v))} />
          <Slider label={en ? 'Real observations $n$' : 'Observaciones reales $n$'} value={uN} min={0} max={3} step={0.02} color={C_DATA} onChange={setUN} format={(v) => String(nOf(v))} />
          <Slider label={en ? 'Observed proportion $\\hat p = x/n$' : 'Proporción observada $\\hat p = x/n$'} value={phat} min={0} max={1} step={0.05} color={C_DATA} onChange={setPhat} format={(v) => f2(v, 2)} />
        </>
      }
      readouts={
        <>
          <ReadRow label={en ? 'Posterior mean $= w\\,m_0 + (1-w)\\,\\hat p$' : 'Media posterior $= w\\,m_0 + (1-w)\\,\\hat p$'} value={`${f2(mean, 3)} = ${f2(wp, 3)}·${f2(m0, 2)} + ${f2(1 - wp, 3)}·${f2(phat, 2)}`} color={C_POST} emphasis />
          <ReadRow label="Posterior" value={`Beta(${f2(a, 1)}, ${f2(b, 1)}) · ${en ? 'standard deviation' : 'desviación típica'} ${f2(sd, 3)}`} />
          <ReadRow label={en ? '95% equal-tailed interval' : 'Intervalo de colas iguales 95 %'} value={ivl(lo, hi)} />
          <Callout tone={status.tone}>
            <RichText text={en ? statusEn : status.text} />
          </Callout>
        </>
      }
    >
      <div style={panelTitle}>
        <RichText text={en ? 'The posterior mean is a convex combination: a point between $m_0$ and $\\hat p$ positioned by the weight $w = s/(s+n)$' : 'La media posterior es una combinación convexa: un punto entre $m_0$ y $\\hat p$ cuya posición la fija el peso $w = s/(s+n)$'} />
      </div>
      <div ref={ref} style={{ minWidth: 0 }}>
        <svg viewBox={`0 0 ${w} ${h1}`} width={w} height={h1} role="img" aria-label={en ? 'Line between the prior mean and observed proportion with the posterior mean and weight bar' : 'Segmento entre la media del prior y la proporción observada con la media posterior y la barra de pesos'} style={{ display: 'block', maxWidth: '100%' }}>
          <line x1={sx1(0)} x2={sx1(1)} y1={yLine} y2={yLine} stroke="var(--viz-axis)" strokeWidth={1.25} />
          {[0, 0.25, 0.5, 0.75, 1].map((v) => (
            <g key={v}>
              <line x1={sx1(v)} x2={sx1(v)} y1={yLine - 3} y2={yLine + 3} stroke="var(--viz-axis)" />
              <text x={sx1(v)} y={yLine + 17} textAnchor="middle" style={{ fontSize: 10.5, fill: 'var(--viz-text)', fontFamily: 'var(--font-sans)' }}>{v}</text>
            </g>
          ))}
          <line x1={sx1(m0)} x2={sx1(phat)} y1={yLine} y2={yLine} stroke="var(--ink-3)" strokeWidth={3} strokeLinecap="round" opacity={0.5} />
          <circle cx={sx1(m0)} cy={yLine} r={7} fill={C_PRIOR} stroke="var(--viz-surface)" strokeWidth={1.6} />
          <circle cx={sx1(phat)} cy={yLine} r={7} fill={C_DATA} stroke="var(--viz-surface)" strokeWidth={1.6} />
          <circle cx={sx1(mean)} cy={yLine} r={8} fill={C_POST} stroke="var(--viz-surface)" strokeWidth={2} />
          <SvgText x={sx1(m0)} y={yLine - 14} anchor={m0 <= phat ? 'end' : 'start'} color={C_PRIOR}>{`m₀ = ${f2(m0, 2)}`}</SvgText>
          <SvgText x={sx1(phat)} y={yLine - 14} anchor={m0 <= phat ? 'start' : 'end'} color={C_DATA}>{`p̂ = ${f2(phat, 2)}`}</SvgText>
          <SvgText x={sx1(mean)} y={yLine + 33} anchor="middle" color={C_POST}>{`${en ? 'posterior mean' : 'media posterior'} ${f2(mean, 3)}`}</SvgText>
          <rect x={sx1(0)} y={yBar} width={sx1(1) - sx1(0)} height={14} rx={3} fill="var(--viz-grid)" />
          <rect x={sx1(0)} y={yBar} width={Math.max(0, (sx1(1) - sx1(0)) * wp)} height={14} rx={3} fill={C_PRIOR} opacity={0.85} />
          <rect x={sx1(wp)} y={yBar} width={Math.max(0, (sx1(1) - sx1(0)) * (1 - wp))} height={14} rx={3} fill={C_DATA} opacity={0.85} />
          <text x={sx1(0) + 6} y={yBar + 10.5} style={{ fontSize: 10.5, fontWeight: 600, fill: 'var(--ink-inverse)', fontFamily: 'var(--font-sans)' }}>{`prior ${pctf(wp, 0)}`}</text>
          <text x={sx1(1) - 6} y={yBar + 10.5} textAnchor="end" style={{ fontSize: 10.5, fontWeight: 600, fill: 'var(--ink-inverse)', fontFamily: 'var(--font-sans)' }}>{`${en ? 'data' : 'datos'} ${pctf(1 - wp, 0)}`}</text>
        </svg>
      </div>
      <div style={{ ...panelTitle, marginTop: '0.2rem' }}>
        <RichText text={en ? 'Posterior mean versus number of observations $n$ ($\\log(n+1)$ axis), with constant $\\hat p$' : 'Media posterior frente al número de observaciones $n$ (eje de $\\log(n+1)$), con $\\hat p$ constante'} />
      </div>
      <Frame width={w} height={h2} m={m2} sx={sx2} sy={sy2} xTicks={xt2} yTicks={yt2} xLabel={en ? 'n observations' : 'n observaciones'} ariaLabel={en ? 'Posterior mean versus number of observations for several prior strengths' : 'Media posterior frente al número de observaciones para varias fuerzas del prior'} overlay={
        <g>
          <SvgText x={w - m2.r - 2} y={sy2(m0) - 5} anchor="end" color={C_PRIOR}>{en ? 'prior mean' : 'media del prior'}</SvgText>
          <SvgText x={w - m2.r - 2} y={sy2(phat) - 5} anchor="end" color={C_DATA}>{en ? 'observed proportion' : 'proporción observada'}</SvgText>
        </g>
      }>
        <line x1={m2.l} x2={w - m2.r} y1={sy2(m0)} y2={sy2(m0)} stroke={C_PRIOR} strokeWidth={1.2} strokeDasharray="3 3" />
        <line x1={m2.l} x2={w - m2.r} y1={sy2(phat)} y2={sy2(phat)} stroke={C_DATA} strokeWidth={1.2} strokeDasharray="3 3" />
        {S_OTHERS.map((ss) => (
          <path key={ss} d={linePath(us, curve(ss), sx2, sy2)} fill="none" stroke="var(--ink-3)" strokeWidth={1.2} opacity={0.5} />
        ))}
        <line x1={sx2(Math.log10(s + 1))} x2={sx2(Math.log10(s + 1))} y1={m2.t} y2={h2 - m2.b} stroke={C_POST} strokeWidth={1.2} strokeDasharray="2 3" />
        <path d={linePath(us, curve(s), sx2, sy2)} fill="none" stroke={C_POST} strokeWidth={2.8} />
        <line x1={sx2(Math.log10(n + 1))} x2={sx2(Math.log10(n + 1))} y1={m2.t} y2={h2 - m2.b} stroke="var(--ink)" strokeWidth={1.2} />
        <circle cx={sx2(Math.log10(n + 1))} cy={sy2(mean)} r={5.5} fill={C_POST} stroke="var(--viz-surface)" strokeWidth={1.8} />
      </Frame>
      <div style={{ marginTop: '0.3rem' }}>
        <Legend
          items={[
            { label: en ? `chosen strength $s = ${s}$` : `fuerza elegida $s = ${s}$`, color: C_POST, kind: 'line' },
            { label: en ? 'other strengths ($s$ = 2, 10, 50, 200)' : 'otras fuerzas ($s$ = 2, 10, 50, 200)', color: 'var(--ink-3)', kind: 'line' },
            { label: en ? 'vertical dotted line: $n = s$ (50% weight)' : 'punteada vertical: $n = s$ (peso 50 %)', color: C_POST, kind: 'dash' },
          ]}
        />
      </div>
    </Widget>
  );
}
