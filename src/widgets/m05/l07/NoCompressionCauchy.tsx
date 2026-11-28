import { useMemo, useRef, useState, type PointerEvent as RPointerEvent } from 'react';
import { Widget, Button, Readout, Legend, RichText, Callout } from '@/widgets/kit';
import { Frame, SvgText, useNarrow, useWidth, panelTitle, scaleOf, linePath, linearTicks, f2, grid, clamp } from './lib';

/*
  Interactivo 4 de m05-l07: cuando no se puede comprimir.
  Pregunta: ¿por qué la normal se resume en x̄ y la Cauchy no se resume en nada más pequeño que la muestra entera?
  El lector arrastra los datos sobre una recta. Arriba, las log-verosimilitudes relativas ℓ(μ) − máx ℓ del modelo
  normal (σ = 1) y del de Cauchy (escala 1) para la localización μ. La curva normal es siempre la misma parábola
  centrada en x̄: mover dos puntos en sentidos opuestos no la cambia. La de Cauchy cambia con cualquier movimiento
  y puede tener varios máximos locales: su suficiente minimal son los estadísticos de orden (n números).
*/

const XR: [number, number] = [-8, 8];
const MU = grid(XR[0], XR[1], 641);
const X0 = [-4.4, -3.7, 0.3, 4.0, 4.7];
const COL_N = 'var(--viz-1)';
const COL_C = 'var(--viz-8)';
const COL_PT = 'var(--ink)';
const YLO = -9;

function cauchyLL(x: number[], mu: number) {
  let l = 0;
  for (const v of x) l -= Math.log(1 + (v - mu) ** 2);
  return l;
}

export default function NoCompressionCauchy({ locale = 'es' }: { locale?: 'es' | 'en' } = {}) {
  const en = locale === 'en';
  const narrow = useNarrow();
  const [xs, setXs] = useState<number[]>(X0);
  const [drag, setDrag] = useState<number | null>(null);
  const svgWrap = useRef<HTMLDivElement>(null);
  const [ref, w] = useWidth<HTMLDivElement>(620, 260);

  const res = useMemo(() => {
    const n = xs.length;
    const xbar = xs.reduce((s, v) => s + v, 0) / n;
    const ln = MU.map((m) => (-n * (m - xbar) ** 2) / 2);
    const lc0 = MU.map((m) => cauchyLL(xs, m));
    const mc = Math.max(...lc0);
    const lc = lc0.map((v) => v - mc);
    const muC = MU[lc0.indexOf(mc)];
    const peaks: number[] = [];
    for (let i = 1; i < MU.length - 1; i++) if (lc[i] > lc[i - 1] && lc[i] >= lc[i + 1]) peaks.push(MU[i]);
    return { xbar, ln, lc, muC, peaks };
  }, [xs]);

  /* ---------- geometría ---------- */
  const H1 = narrow ? 230 : 270;
  const m1 = { l: 40, r: 12, t: 14, b: 28 };
  const sx = scaleOf(XR[0], XR[1], m1.l, w - m1.r);
  const sy = scaleOf(YLO, 0.6, H1 - m1.b, m1.t);
  const H2 = 64;
  const m2 = { l: 40, r: 12, t: 8, b: 28 };
  const syD = scaleOf(0, 1, H2 - m2.b, m2.t);

  const toData = (e: RPointerEvent) => {
    const box = svgWrap.current?.getBoundingClientRect();
    if (!box) return 0;
    const px = e.clientX - box.left;
    return clamp(XR[0] + ((px - m1.l) / (w - m1.l - m1.r)) * (XR[1] - XR[0]), XR[0] + 0.2, XR[1] - 0.2);
  };
  const onMove = (e: RPointerEvent) => {
    if (drag === null) return;
    const v = Math.round(toData(e) * 20) / 20;
    setXs((s) => s.map((x, i) => (i === drag ? v : x)));
  };

  const spread = () => {
    // aleja el menor y el mayor la misma distancia: x̄ no cambia
    const lo = xs.indexOf(Math.min(...xs));
    const hi = xs.indexOf(Math.max(...xs));
    const d = Math.min(0.8, XR[1] - 0.2 - xs[hi], xs[lo] - (XR[0] + 0.2));
    setXs((s) => s.map((x, i) => (i === lo ? x - d : i === hi ? x + d : x)));
  };
  const squeeze = () => {
    const lo = xs.indexOf(Math.min(...xs));
    const hi = xs.indexOf(Math.max(...xs));
    const d = Math.min(0.8, (xs[hi] - xs[lo]) / 2);
    setXs((s) => s.map((x, i) => (i === lo ? x + d : i === hi ? x - d : x)));
  };

  const multi = res.peaks.length > 1;

  return (
    <Widget locale={locale}
      onReset={() => setXs(X0)}
      hint={en ? 'Drag points in the lower strip. The normal curve depends only on their mean; the Cauchy curve depends on every location.' : 'Arrastra los puntos de la franja inferior. La curva normal solo depende de su media; la de Cauchy, de dónde está cada uno.'}
      controls={
        <>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.4rem' }}>
            <Button variant="primary" onClick={spread}>
              {en ? 'Separate extremes' : 'Separar extremos'}
            </Button>
            <Button onClick={squeeze}>{en ? 'Bring extremes together' : 'Juntar extremos'}</Button>
          </div>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.4rem' }}>
            <Button onClick={() => setXs((s) => (s.length < 9 ? [...s, Math.round((res.xbar + 1.3) * 20) / 20] : s))} disabled={xs.length >= 9}>
              {en ? 'Add observation' : 'Añadir dato'}
            </Button>
            <Button onClick={() => setXs((s) => (s.length > 2 ? s.slice(0, -1) : s))} disabled={xs.length <= 2}>
              {en ? 'Remove observation' : 'Quitar dato'}
            </Button>
          </div>
        </>
      }
      readouts={
        <>
          <Readout label={en ? '$n$ | $\\bar x$ (normal MLE)' : '$n$ | $\\bar x$ (EMV normal)'} value={`${xs.length} | ${f2(res.xbar, 2)}`} color={COL_N} />
          <Readout label={en ? 'Cauchy MLE' : 'EMV de Cauchy'} value={f2(res.muC, 2)} color={COL_C} />
          <Readout label={en ? 'Local maxima of Cauchy $\\ell$' : 'Máximos locales de $\\ell$ de Cauchy'} value={String(res.peaks.length)} emphasis={multi} />
          <Readout label={en ? 'Minimal sufficient dimension: normal | Cauchy' : 'Dimensión del suficiente minimal: normal | Cauchy'} value={`1 | ${xs.length}`} emphasis />
          {multi && (
            <Callout tone="warn">
              <RichText text={en ? `Cauchy log likelihood has ${res.peaks.length} local maxima: a local optimizer can get stuck at the wrong one.` : `La log-verosimilitud de Cauchy tiene ${res.peaks.length} máximos locales: un optimizador local puede quedarse en el equivocado.`} />
            </Callout>
          )}
        </>
      }
    >
      <div ref={ref} style={{ minWidth: 0 }}>
        <div style={panelTitle}>
          <RichText text={en ? 'Relative log likelihood $\\ell(\\mu) - \\max_\\mu \\ell$ of location $\\mu$' : 'Log-verosimilitud relativa $\\ell(\\mu) - \\max_\\mu \\ell$ de la localización $\\mu$'} />
        </div>
        <Frame width={w} height={H1} m={m1} sx={sx} sy={sy} xTicks={linearTicks(XR[0], XR[1], 8)} yTicks={linearTicks(-8, 0, 4)} ariaLabel={en ? 'Relative normal and Cauchy log likelihoods versus location' : 'Log-verosimilitudes relativas normal y de Cauchy en función de la localización'}>
          <path d={linePath(MU, res.ln, sx, sy)} fill="none" stroke={COL_N} strokeWidth={2.4} />
          <path d={linePath(MU, res.lc, sx, sy)} fill="none" stroke={COL_C} strokeWidth={2.4} />
          {res.peaks.map((p) => (
            <circle key={p} cx={sx(p)} cy={sy(res.lc[MU.indexOf(p)])} r={4} fill="var(--viz-surface)" stroke={COL_C} strokeWidth={2} />
          ))}
          <line x1={sx(res.xbar)} x2={sx(res.xbar)} y1={sy(0)} y2={sy(YLO)} stroke={COL_N} strokeDasharray="2 3" />
          <SvgText x={sx(res.xbar) + 5} y={sy(YLO + 0.5)} color={COL_N} size={11}>
            x̄
          </SvgText>
        </Frame>
        <div style={{ ...panelTitle, marginTop: '0.2rem' }}>{en ? 'Data (drag)' : 'Los datos (arrastra)'}</div>
        <div ref={svgWrap} style={{ touchAction: 'none' }} onPointerMove={onMove} onPointerUp={() => setDrag(null)} onPointerLeave={() => setDrag(null)}>
          <Frame width={w} height={H2} m={m2} sx={sx} sy={syD} xTicks={linearTicks(XR[0], XR[1], 8)} yTicks={[]} ariaLabel={en ? 'Draggable observations on the real line' : 'Datos arrastrables sobre la recta real'}>
            <line x1={sx(XR[0])} x2={sx(XR[1])} y1={syD(0.5)} y2={syD(0.5)} stroke="var(--viz-axis)" />
            {xs.map((x, i) => (
              <circle
                key={i}
                cx={sx(x)}
                cy={syD(0.5)}
                r={drag === i ? 9 : 7.5}
                fill={COL_PT}
                fillOpacity={0.85}
                stroke="var(--viz-surface)"
                strokeWidth={2}
                style={{ cursor: 'grab' }}
                role="slider"
                aria-label={`${en ? 'observation' : 'dato'} ${i + 1}`}
                aria-valuenow={x}
                aria-valuemin={XR[0]}
                aria-valuemax={XR[1]}
                tabIndex={0}
                onKeyDown={(e) => {
                  const d = e.key === 'ArrowRight' ? 0.1 : e.key === 'ArrowLeft' ? -0.1 : 0;
                  if (d) {
                    e.preventDefault();
                    setXs((s) => s.map((v, j) => (j === i ? clamp(Math.round((v + d) * 20) / 20, XR[0] + 0.2, XR[1] - 0.2) : v)));
                  }
                }}
                onPointerDown={(e) => {
                  (e.currentTarget as Element).setPointerCapture?.(e.pointerId);
                  setDrag(i);
                }}
              />
            ))}
          </Frame>
        </div>
        <div style={{ marginTop: '0.3rem' }}>
          <Legend
            items={[
              { label: en ? 'normal model: $-\\tfrac{n}{2}(\\mu - \\bar x)^2$' : 'modelo normal: $-\\tfrac{n}{2}(\\mu - \\bar x)^2$', color: COL_N, kind: 'line' },
              { label: en ? 'Cauchy model: $-\\sum_i \\log(1 + (x_i - \\mu)^2)$' : 'modelo de Cauchy: $-\\sum_i \\log(1 + (x_i - \\mu)^2)$', color: COL_C, kind: 'line' },
              { label: en ? 'local maximum' : 'máximo local', color: COL_C, kind: 'dot' },
            ]}
          />
        </div>
      </div>
    </Widget>
  );
}
