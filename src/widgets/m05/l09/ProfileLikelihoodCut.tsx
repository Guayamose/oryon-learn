import { useMemo, useRef, useState, type PointerEvent } from 'react';
import { Widget, Segmented, Slider, Legend, RichText, Callout } from '@/widgets/kit';
import { Frame, ReadRow, SvgText, useNarrow, useWidth, panelTitle, scaleOf, linearTicks, linePath, f2, pctf, ivl, zOf, chi2Inv, chi2Cdf, expoRelLL, expoLRInterval, expoTCdf } from './lib';

/*
  Interactivo 3 de m05-l09: cortar la verosimilitud.
  Pregunta: ¿qué intervalo sale de bajar una línea horizontal sobre la log-verosimilitud, y qué cambia si se
  reparametriza?
  Modelo: n datos exponenciales con tasa λ; en la escala t = λ/λ̂ la log-verosimilitud relativa es n(log t − t + 1), que
  no depende de los datos salvo por λ̂. El lector arrastra el asa de la línea (o usa el deslizador de nivel): el corte
  está a −χ²₁(nivel)/2 y el intervalo de verosimilitud es donde la curva queda por encima. En discontinuo, la parábola
  del intervalo de Wald en la parametrización elegida (λ o log λ). Cambiar el eje a log λ deforma la curva pero no
  mueve los extremos del intervalo de verosimilitud (en unidades de λ); la parábola de Wald sí cambia. Todas las
  coberturas se calculan EXACTAMENTE: T = λ/λ̂ sigue una gamma(n, escala 1/n) y cada intervalo es una condición sobre T.
*/

const NS = [3, 5, 8, 10, 15, 20, 30, 50, 100];
const C_LR = 'var(--viz-5)';
const C_WL = 'var(--viz-7)';
const C_WG = 'var(--viz-2)';
const C_EX = 'var(--ink-2)';

type Axis = 'lam' | 'log';

export default function ProfileLikelihoodCut({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const narrow = useNarrow();
  const [nIdx, setNIdx] = useState(1);
  const [level, setLevel] = useState(0.95);
  const [axis, setAxis] = useState<Axis>('lam');
  const [ref, w] = useWidth<HTMLDivElement>(620, 280);
  const dragging = useRef(false);

  const n = NS[nIdx];
  const cut = chi2Inv(level, 1) / 2; // altura de la línea: −cut
  const z = zOf(level);

  const iv = useMemo(() => {
    const lr = expoLRInterval(n, cut);
    const wl: [number, number] = [1 - z / Math.sqrt(n), 1 + z / Math.sqrt(n)];
    const wg: [number, number] = [Math.exp(-z / Math.sqrt(n)), Math.exp(z / Math.sqrt(n))];
    const a = (1 - level) / 2;
    const ex: [number, number] = [chi2Inv(a, 2 * n) / (2 * n), chi2Inv(1 - a, 2 * n) / (2 * n)];
    const mk = (r: [number, number]) => {
      const lo = Math.max(r[0], 0);
      const above = 1 - expoTCdf(r[1], n);
      const below = expoTCdf(lo, n);
      return { lo: r[0], hi: r[1], cov: 1 - above - below, above, below };
    };
    return { lr: mk(lr), wl: mk(wl), wg: mk(wg), ex: mk(ex) };
  }, [n, cut, z, level]);

  // geometría
  const isLog = axis === 'log';
  const tx = (t: number) => (isLog ? Math.log(Math.max(t, 1e-12)) : t); // de t = λ/λ̂ al eje
  const ends = [iv.lr, iv.wl, iv.wg, iv.ex].flatMap((v) => [v.lo, v.hi]).filter((v) => v > 0);
  const tMax = Math.min(12, Math.max(2.4, Math.max(...ends) * 1.1));
  const tMin = Math.min(...ends);
  const d0 = isLog ? Math.log(Math.max(1e-3, tMin)) - 0.3 : 0;
  const d1 = isLog ? Math.log(tMax) + 0.15 : tMax;
  const yLo = -Math.max(4, cut * 1.35);

  const h1 = narrow ? 250 : 300;
  const m1 = { l: 46, r: 14, t: 16, b: 36 };
  const sx = scaleOf(d0, d1, m1.l, w - m1.r);
  const sy = scaleOf(yLo, 0.35, h1 - m1.b, m1.t);

  const xs = useMemo(() => Array.from({ length: 321 }, (_, i) => d0 + ((d1 - d0) * i) / 320), [d0, d1]);
  const trueY = xs.map((u) => expoRelLL(isLog ? Math.exp(u) : u, n));
  const x0 = isLog ? 0 : 1;
  const parY = xs.map((u) => (-n * (u - x0) ** 2) / 2);

  const ticksX = isLog
    ? [0.1, 0.2, 0.5, 1, 2, 5, 10].filter((t) => tx(t) > d0 && tx(t) < d1).map((t) => ({ v: Math.log(t), label: String(t) }))
    : linearTicks(0, tMax, narrow ? 4 : 6);
  const ticksY = linearTicks(yLo, 0, 4).map((t) => ({ ...t, label: f2(t.v, 0) }));

  // asa de la línea de corte
  const handleX = w - m1.r - 16;
  const onDrag = (e: PointerEvent<SVGCircleElement>) => {
    if (!dragging.current) return;
    const svg = e.currentTarget.ownerSVGElement;
    if (!svg) return;
    const r = svg.getBoundingClientRect();
    const py = ((e.clientY - r.top) / r.height) * h1;
    const yv = 0.35 - ((py - m1.t) / (h1 - m1.b - m1.t)) * (0.35 - yLo);
    const c = Math.min(6, Math.max(0.12, -yv));
    setLevel(Math.min(0.995, Math.max(0.3, chi2Cdf(2 * c, 1))));
  };

  // barras de intervalos
  const h2 = 128;
  const m2 = { l: 46, r: 14, t: 8, b: 34 };
  const sx2 = scaleOf(d0, d1, m2.l, w - m2.r);
  const bars: { key: string; lo: number; hi: number; color: string; fade: boolean }[] = [
    { key: 'lr', lo: iv.lr.lo, hi: iv.lr.hi, color: C_LR, fade: false },
    { key: 'wl', lo: iv.wl.lo, hi: iv.wl.hi, color: C_WL, fade: isLog },
    { key: 'wg', lo: iv.wg.lo, hi: iv.wg.hi, color: C_WG, fade: !isLog },
    { key: 'ex', lo: iv.ex.lo, hi: iv.ex.hi, color: C_EX, fade: false },
  ];
  const rowY = (i: number) => m2.t + 10 + i * 20;

  const reset = () => {
    setNIdx(1);
    setLevel(0.95);
    setAxis('lam');
  };

  const fmtCov = (v: { cov: number; above: number; below: number }) => en ? `${pctf(v.cov)} (misses: λ above ${pctf(v.above)} | λ below ${pctf(v.below)})` : `${pctf(v.cov)} (fallos: λ por encima ${pctf(v.above)} | λ por debajo ${pctf(v.below)})`;
  const lopsided = iv.wl.above > 2 * iv.wl.below + 0.01 || iv.wl.below > 2 * iv.wl.above + 0.01;
  const status = Math.abs(iv.lr.cov - level) < 0.012
    ? { tone: 'good' as const, text: en ? `The likelihood interval covers ${pctf(iv.lr.cov)} (nominal ${pctf(level, 1)}) and the Wald interval in $\\lambda$ covers ${pctf(iv.wl.cov)}${lopsided ? ', but almost all its misses are on the same side' : ''}.` : `El intervalo de verosimilitud cubre el ${pctf(iv.lr.cov)} (nominal ${pctf(level, 1)}) y el de Wald en $\\lambda$, el ${pctf(iv.wl.cov)}${lopsided ? ', pero casi todos sus fallos caen del mismo lado' : ''}.` }
    : { tone: 'warn' as const, text: en ? `With $n = ${n}$, the likelihood interval covers ${pctf(iv.lr.cov)} and the Wald interval in $\\lambda$ covers ${pctf(iv.wl.cov)}, compared with the nominal ${pctf(level, 1)}.` : `Con $n = ${n}$ el intervalo de verosimilitud cubre el ${pctf(iv.lr.cov)} y el de Wald en $\\lambda$, el ${pctf(iv.wl.cov)}, frente al ${pctf(level, 1)} nominal.` };

  return (
    <Widget
      layout="bottom"
      onReset={reset}
      hint={en ? "Drag the circle on the cutoff line up and down. With small $n$, change the axis to $\\log\\lambda$: the curve changes shape, the likelihood interval endpoints (in $\\lambda$) stay put, and the Wald parabola changes." : "Arrastra el círculo de la línea de corte hacia abajo y hacia arriba. Con $n$ pequeño, cambia el eje a $\\log\\lambda$: la curva se deforma, los extremos del intervalo de verosimilitud (en $\\lambda$) no se mueven y la parábola de Wald sí."}
      controls={
        <>
          <Slider label={en ? "Number of observations $n$" : "Número de datos $n$"} value={nIdx} min={0} max={NS.length - 1} step={1} onChange={(v) => setNIdx(Math.round(v))} format={(v) => String(NS[Math.round(v)])} />
          <Slider label={en ? "Confidence level (cutoff line)" : "Nivel de confianza (línea de corte)"} value={level} min={0.3} max={0.995} step={0.005} onChange={setLevel} format={(v) => `${pctf(v, 1)}`} />
          <Segmented label={en ? "Horizontal axis and Wald parabola" : "Eje horizontal y parábola de Wald"} value={axis} options={[{ value: 'lam', label: 'λ' }, { value: 'log', label: 'log λ' }]} onChange={setAxis} />
        </>
      }
      readouts={
        <>
          <ReadRow label={en ? "Likelihood (endpoints in units of $\\hat\\lambda$)" : "Verosimilitud (extremos en unidades de $\\hat\\lambda$)"} value={`${ivl(iv.lr.lo, iv.lr.hi)} · ${en ? 'coverage' : 'cobertura'} ${fmtCov(iv.lr)}`} color={C_LR} emphasis />
          <ReadRow label={en ? "Wald in $\\lambda$" : "Wald en $\\lambda$"} value={`${ivl(iv.wl.lo, iv.wl.hi)} · ${en ? 'coverage' : 'cobertura'} ${fmtCov(iv.wl)}`} color={C_WL} />
          <ReadRow label={en ? "Wald in $\\log\\lambda$" : "Wald en $\\log\\lambda$"} value={`${ivl(iv.wg.lo, iv.wg.hi)} · ${en ? 'coverage' : 'cobertura'} ${fmtCov(iv.wg)}`} color={C_WG} />
          <ReadRow label={en ? "Exact ($\\chi^2_{2n}$ pivot)" : "Exacto (pivote $\\chi^2_{2n}$)"} value={`${ivl(iv.ex.lo, iv.ex.hi)} · ${en ? 'coverage' : 'cobertura'} ${fmtCov(iv.ex)}`} color={C_EX} />
          <Callout tone={status.tone}>
            <RichText text={status.text} />
          </Callout>
        </>
      }
    >
      <div style={panelTitle}>
        <RichText text={en ? `Relative log-likelihood $\\ell(\\lambda) - \\ell(\\hat\\lambda)$ of an exponential rate with $n = ${n}$ observations, with axis ${isLog ? '$\\log(\\lambda/\\hat\\lambda)$' : '$\\lambda/\\hat\\lambda$'}` : `Log-verosimilitud relativa $\\ell(\\lambda) - \\ell(\\hat\\lambda)$ de una tasa exponencial con $n = ${n}$ datos, con el eje en ${isLog ? '$\\log(\\lambda/\\hat\\lambda)$' : '$\\lambda/\\hat\\lambda$'}`} />
      </div>
      <div ref={ref} style={{ minWidth: 0 }}>
        <Frame
          width={w}
          height={h1}
          m={m1}
          sx={sx}
          sy={sy}
          xTicks={ticksX}
          yTicks={ticksY}
          xLabel={isLog ? (en ? 'λ / λ̂ (log scale)' : 'λ / λ̂ (escala logarítmica)') : 'λ / λ̂'}
          ariaLabel={en ? "Relative log-likelihood of the exponential rate, cutoff line and Wald parabola" : "Log-verosimilitud relativa de la tasa exponencial, la línea de corte y la parábola de Wald"}
          overlay={
            <g>
              <circle
                cx={handleX}
                cy={sy(-cut)}
                r={7}
                fill="var(--viz-surface)"
                stroke="var(--ink)"
                strokeWidth={2}
                style={{ cursor: 'ns-resize', touchAction: 'none' }}
                onPointerDown={(e) => {
                  dragging.current = true;
                  e.currentTarget.setPointerCapture(e.pointerId);
                }}
                onPointerMove={onDrag}
                onPointerUp={() => {
                  dragging.current = false;
                }}
                onPointerCancel={() => {
                  dragging.current = false;
                }}
              />
              <SvgText x={handleX} y={sy(-cut) - 12} anchor="middle" color="var(--ink)">{`−${f2(cut, 2)}`}</SvgText>
            </g>
          }
        >
          <line x1={sx(x0)} x2={sx(x0)} y1={m1.t} y2={h1 - m1.b} stroke="var(--ink-3)" strokeDasharray="3 3" />
          <path d={linePath(xs, parY, sx, sy)} fill="none" stroke={isLog ? C_WG : C_WL} strokeWidth={2} strokeDasharray="6 4" />
          <path d={linePath(xs, trueY, sx, sy)} fill="none" stroke={C_LR} strokeWidth={2.6} />
          <line x1={m1.l} x2={w - m1.r} y1={sy(-cut)} y2={sy(-cut)} stroke="var(--ink)" strokeWidth={1.4} />
          {[iv.lr.lo, iv.lr.hi].map((t, i) => (
            <g key={i}>
              <line x1={sx(tx(t))} x2={sx(tx(t))} y1={sy(-cut)} y2={h1 - m1.b} stroke={C_LR} strokeWidth={1.2} strokeDasharray="2 3" />
              <circle cx={sx(tx(t))} cy={sy(-cut)} r={4} fill={C_LR} stroke="var(--viz-surface)" strokeWidth={1.2} />
            </g>
          ))}
        </Frame>
      </div>
      <div style={{ ...panelTitle, marginTop: '0.3rem' }}>
        <RichText text={en ? `The four ${pctf(level, 1)} intervals on the same axis. Dimmed: the Wald interval in the other parameterization.` : `Los cuatro intervalos al ${pctf(level, 1)} sobre el mismo eje. Atenuado: el de Wald de la otra parametrización.`} />
      </div>
      <Frame width={w} height={h2} m={m2} sx={sx2} sy={(v) => v} xTicks={ticksX} yTicks={[]} xLabel={isLog ? (en ? 'λ / λ̂ (log scale)' : 'λ / λ̂ (escala logarítmica)') : 'λ / λ̂'} ariaLabel={en ? "Likelihood, Wald in lambda, Wald in log lambda and exact intervals" : "Intervalos de verosimilitud, de Wald en lambda, de Wald en log lambda y exacto"}>
        <line x1={sx2(x0)} x2={sx2(x0)} y1={m2.t} y2={h2 - m2.b} stroke="var(--ink-3)" strokeDasharray="3 3" />
        {bars.map((b, i) => (
          <g key={b.key} opacity={b.fade ? 0.32 : 1}>
            <line x1={sx2(tx(Math.max(b.lo, 1e-3)))} x2={sx2(tx(b.hi))} y1={rowY(i)} y2={rowY(i)} stroke={b.color} strokeWidth={7} strokeLinecap="round" />
          </g>
        ))}
      </Frame>
      <div style={{ marginTop: '0.3rem' }}>
        <Legend
          items={[
            { label: en ? 'likelihood (cutoff)' : 'verosimilitud (corte)', color: C_LR, kind: 'line' },
            { label: en ? 'Wald in $\\lambda$' : 'Wald en $\\lambda$', color: C_WL, kind: 'line' },
            { label: en ? 'Wald in $\\log\\lambda$' : 'Wald en $\\log\\lambda$', color: C_WG, kind: 'line' },
            { label: en ? 'exact (reference)' : 'exacto (referencia)', color: C_EX, kind: 'line' },
          ]}
        />
      </div>
    </Widget>
  );
}
