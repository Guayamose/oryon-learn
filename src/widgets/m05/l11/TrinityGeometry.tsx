import { useMemo, useRef, useState } from 'react';
import { Widget, Select, Slider, Readout, Legend, RichText, Toggle, Callout } from '@/widgets/kit';
import { Frame, SvgText, useNarrow, useWidth, panelTitle, scaleOf, invScaleOf, linearTicks, linePath, f2, chi2sf, MODELS, trinity, clamp, type ModelKey } from './lib';

/*
  Interactivo 2 de m05-l11: la trinidad sobre una curva.
  Pregunta: ¿qué miden exactamente los tests de Wald, score y razón de verosimilitudes, y por qué discrepan?
  Se dibuja ℓ(θ) − ℓ(θ̂) para un modelo de un parámetro con n observaciones. Las tres mitades de estadístico son
  tres alturas: la caída real de la curva en θ₀ (razón de verosimilitudes), la caída en θ₀ de la parábola con la
  curvatura del EMV (Wald) y la subida de la parábola tangente en θ₀, con la pendiente y la curvatura esperada en θ₀,
  hasta su máximo (score). Con la normal la curva es una parábola y las tres coinciden; con n pequeño se separan.
  El interruptor cambia a la escala logarítmica (o logit): la razón de verosimilitudes y el score no cambian, Wald sí.
*/

const C_LR = 'var(--viz-1)';
const C_W = 'var(--viz-2)';
const C_S = 'var(--viz-3)';
const CRIT = 3.841459;
const DROP = 6.5;

const T0_RANGE: Record<ModelKey, [number, number]> = {
  normal: [-2.5, 2.5],
  poisson: [0.1, 8],
  bernoulli: [0.02, 0.98],
  exponential: [0.1, 6],
};

export default function TrinityGeometry({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const narrow = useNarrow();
  const [mk, setMk] = useState<ModelKey>('poisson');
  const [n, setN] = useState(10);
  const [mle, setMle] = useState(MODELS.poisson.mle0);
  const [t0, setT0] = useState(MODELS.poisson.theta00);
  const [logScale, setLogScale] = useState(false);
  const [ref, w] = useWidth<HTMLDivElement>(640, 260);
  const drag = useRef(false);

  const M = MODELS[mk];
  const useLog = logScale && M.g !== null;
  const toX = (t: number) => (useLog ? M.g!(t) : t);
  const toT = (x: number) => (useLog ? M.gInv!(x) : x);
  const s = M.sOfMle(mle);
  const rel = (t: number) => n * (M.ll(t, s) - M.ll(mle, s));

  const st = trinity(M, n, mle, t0, useLog);
  const pv = { lr: chi2sf(st.lr, 1), wald: chi2sf(st.wald, 1), score: chi2sf(st.score, 1) };

  /* información en la escala de la figura */
  const gp = (t: number) => (useLog ? M.gPrime!(t) : 1);
  const xHat = toX(mle);
  const x0 = toX(t0);
  const Ihat = (n * M.info(mle)) / gp(mle) ** 2;
  const I0 = (n * M.info(t0)) / gp(t0) ** 2;
  const U0 = (n * M.score(t0, s)) / gp(t0);
  const r0 = rel(t0);
  const xPeak = x0 + U0 / I0;
  const peak = r0 + (U0 * U0) / (2 * I0);

  /* ventana: el intervalo donde la curva cae DROP, ampliado para contener θ₀ y el máximo de la parábola score */
  const win = useMemo(() => {
    const dom: [number, number] = [toX(Math.max(M.lo, T0_RANGE[mk][0] * 0.5)), toX(Math.min(M.hi, T0_RANGE[mk][1] * 1.25))];
    if (mk === 'normal') {
      dom[0] = -4;
      dom[1] = 4;
    }
    if (mk === 'bernoulli') {
      dom[0] = toX(0.005);
      dom[1] = toX(0.995);
    }
    const find = (dir: -1 | 1) => {
      let a = xHat;
      let b = dir < 0 ? dom[0] : dom[1];
      if (rel(toT(b)) > -DROP) return b;
      for (let i = 0; i < 60; i++) {
        const m = 0.5 * (a + b);
        if (rel(toT(m)) > -DROP) a = m;
        else b = m;
      }
      return b;
    };
    let lo = find(-1);
    let hi = find(1);
    lo = Math.min(lo, x0, xPeak);
    hi = Math.max(hi, x0, xPeak);
    const pad = 0.08 * (hi - lo);
    return [Math.max(dom[0], lo - pad), Math.min(dom[1], hi + pad)] as [number, number];
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mk, n, mle, t0, useLog]);

  /* ejes */
  const h = narrow ? 300 : 360;
  const m = { l: 40, r: 14, t: 16, b: 38 };
  const yTop = Math.min(4, Math.max(0.8, peak + 0.5));
  const yBot = Math.max(-12, Math.min(-4, r0 - 0.6, -0.5 * st.wald - 0.4));
  const sx = scaleOf(win[0], win[1], m.l, w - m.r);
  const sy = scaleOf(yBot, yTop, h - m.b, m.t);
  const ix = invScaleOf(win[0], win[1], m.l, w - m.r);

  const curves = useMemo(() => {
    const N = 220;
    const xs: number[] = [];
    const yl: number[] = [];
    const yw: number[] = [];
    const ys: number[] = [];
    for (let i = 0; i <= N; i++) {
      const x = win[0] + ((win[1] - win[0]) * i) / N;
      xs.push(x);
      const t = toT(x);
      yl.push(t > M.lo && t < M.hi ? rel(t) : NaN);
      yw.push(-0.5 * Ihat * (x - xHat) ** 2);
      ys.push(r0 + U0 * (x - x0) - 0.5 * I0 * (x - x0) ** 2);
    }
    return { xs, yl, yw, ys };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [win, mk, n, mle, t0, useLog]);

  const t0Range = T0_RANGE[mk];
  const setFromPointer = (e: React.PointerEvent<SVGSVGElement>) => {
    const box = (e.currentTarget as SVGSVGElement).getBoundingClientRect();
    const px = ((e.clientX - box.left) / box.width) * w;
    const t = toT(ix(px));
    setT0(clamp(Math.round(t * 1000) / 1000, t0Range[0], t0Range[1]));
  };

  const reset = () => {
    setMk('poisson');
    setN(10);
    setMle(MODELS.poisson.mle0);
    setT0(MODELS.poisson.theta00);
    setLogScale(false);
  };

  const wv = -0.5 * Ihat * (x0 - xHat) ** 2;
  const off = Math.max(7, (w - m.l - m.r) * 0.012);
  const maxStat = Math.max(CRIT * 1.6, st.lr, st.wald, st.score) * 1.08;
  const symX = useLog ? M.symLog : M.sym;
  const spread = Math.max(st.lr, st.wald, st.score) - Math.min(st.lr, st.wald, st.score);
  const decisions = [st.lr, st.wald, st.score].map((v) => v > CRIT);
  const disagree = decisions.some((d) => d !== decisions[0]);

  const bar = (label: string, v: number, color: string, p: number) => {
    const pct = Math.min(100, (100 * v) / maxStat);
    return (
      <div key={label} style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 5.6rem) minmax(0, 1fr) minmax(0, 8.2rem)', alignItems: 'center', gap: '0.5rem', margin: '0.18rem 0' }}>
        <span style={{ font: '600 0.78rem var(--font-sans)', color }}>{label}</span>
        <div style={{ position: 'relative', height: '0.8rem', background: 'var(--viz-grid)', borderRadius: 3, minWidth: 0 }}>
          <div style={{ position: 'absolute', left: 0, top: 0, bottom: 0, width: `${pct}%`, background: color, borderRadius: 3, opacity: 0.85 }} />
          <div style={{ position: 'absolute', left: `${(100 * CRIT) / maxStat}%`, top: '-0.2rem', bottom: '-0.2rem', width: 2, background: 'var(--ink)' }} />
        </div>
        <span style={{ font: '0.78rem var(--font-sans)', color: 'var(--ink-2)', fontVariantNumeric: 'tabular-nums' }}>{`${f2(v, 2)}  p ${p < 0.001 ? '< 0.001' : `= ${p.toFixed(3)}`}`}</span>
      </div>
    );
  };

  return (
    <Widget
      layout="bottom"
      onReset={reset}
      hint={en ? "Drag on the graph (or use the slider) to move $\\theta_0$. Increase $n$ and watch the three heights converge." : "Arrastra sobre la gráfica (o usa el deslizador) para mover $\\theta_0$. Sube $n$ y mira cómo las tres alturas se igualan."}
      controls={
        <>
          <Select
            label={en ? "Model" : "Modelo"}
            value={mk}
            options={(Object.keys(MODELS) as ModelKey[]).map((k) => ({ value: k, label: en && k === 'exponential' ? 'Exponential' : MODELS[k].label }))}
            onChange={(k) => {
              setMk(k);
              setMle(MODELS[k].mle0);
              setT0(MODELS[k].theta00);
            }}
          />
          <Slider label={en ? "Sample size $n$" : "Tamaño muestral $n$"} value={n} min={1} max={100} step={1} onChange={(v) => setN(Math.round(v))} format={(v) => String(Math.round(v))} />
          <Slider label={en ? `Observed MLE $\\hat{${M.sym}}$` : `EMV observado $\\hat{${M.sym}}$`} value={mle} min={M.mleLo} max={M.mleHi} step={0.01} onChange={setMle} format={(v) => f2(v, 2)} color={C_LR} />
          <Slider label={en ? `Null value $${M.sym}_0$` : `Valor nulo $${M.sym}_0$`} value={t0} min={t0Range[0]} max={t0Range[1]} step={0.01} onChange={setT0} format={(v) => f2(v, 2)} />
          <Toggle label={M.g ? (en ? `Parameterize by $${M.symLog}$` : `Parametrizar por $${M.symLog}$`) : (en ? 'No reparameterization (the normal is already quadratic)' : 'Sin reparametrización (la normal ya es cuadrática)')} checked={useLog} onChange={setLogScale} disabled={!M.g} color={C_W} />
        </>
      }
      readouts={
        <>
          <Readout label={en ? "Likelihood ratio" : "Razón de verosimilitudes"} value={`${f2(st.lr, 3)}`} color={C_LR} emphasis />
          <Readout label="Wald" value={`${f2(st.wald, 3)}`} color={C_W} emphasis />
          <Readout label="Score" value={`${f2(st.score, 3)}`} color={C_S} emphasis />
          <Readout label={en ? "Information $n I(\\hat\\theta)$ | $n I(\\theta_0)$" : "Información $n I(\\hat\\theta)$ | $n I(\\theta_0)$"} value={`${f2(n * M.info(mle), 2)} | ${f2(n * M.info(t0), 2)}`} />
          <Callout tone={disagree ? 'warn' : spread < 0.05 * Math.max(1, st.lr) ? 'good' : 'info'}>
            <RichText
              text={
                mk === 'normal'
                  ? (en ? 'The log-likelihood is exactly a parabola: all three measures agree for any $n$.' : 'La log-verosimilitud es exactamente una parábola: las tres medidas coinciden para cualquier $n$.')
                  : disagree
                    ? (en ? 'At 5% the three tests disagree: the result depends on your choice. Increase $n$ or move $\\theta_0$ closer.' : 'Al 5 % los tres tests no se ponen de acuerdo: depende de cuál elijas. Sube $n$ o acerca $\\theta_0$.')
                    : spread < 0.05 * Math.max(1, st.lr)
                      ? (en ? 'The three heights nearly agree: the curve is nearly quadratic here.' : 'Las tres alturas casi coinciden: la curva es casi cuadrática en esta zona.')
                      : (en ? 'Same verdict, different values: the curve is not a parabola.' : 'Mismo veredicto, distintos valores: la curva no es una parábola.')
              }
            />
          </Callout>
        </>
      }
    >
      <div style={panelTitle}>
        <RichText text={en ? `Relative log-likelihood $\\ell - \\ell_{\\max}$ versus $${symX}$, with $n = ${n}$: each statistic is twice a height` : `Log-verosimilitud relativa $\\ell - \\ell_{\\max}$ frente a $${symX}$, con $n = ${n}$: cada estadístico es el doble de una altura`} />
      </div>
      <div ref={ref} style={{ minWidth: 0 }}>
        <Frame
          width={w}
          height={h}
          m={m}
          sx={sx}
          sy={sy}
          xTicks={linearTicks(win[0], win[1], narrow ? 4 : 7)}
          yTicks={linearTicks(yBot, yTop, 5)}
          xLabel={useLog ? (M.sym === 'p' ? 'logit p' : 'log λ') : M.sym === '\\mu' ? 'μ' : M.sym === 'p' ? 'p' : 'λ'}
          ariaLabel={en ? "Relative log-likelihood with Wald and score parabolas and the three heights defining the statistics" : "Log-verosimilitud relativa con las parábolas de Wald y score y las tres alturas que definen los estadísticos"}
          svgProps={{
            style: { display: 'block', maxWidth: '100%', touchAction: 'pan-y', cursor: 'ew-resize' },
            onPointerDown: (e: React.PointerEvent<SVGSVGElement>) => {
              drag.current = true;
              (e.currentTarget as SVGSVGElement).setPointerCapture(e.pointerId);
              setFromPointer(e);
            },
            onPointerMove: (e: React.PointerEvent<SVGSVGElement>) => {
              if (drag.current) setFromPointer(e);
            },
            onPointerUp: () => (drag.current = false),
            onPointerCancel: () => (drag.current = false),
          }}
          overlay={
            <g>
              <SvgText x={w - m.r - 4} y={sy(-CRIT / 2) + 13} anchor="end" color="var(--ink-2)" size={10.5} weight={500}>
                {en ? '−1.92: 5% boundary (LR)' : '−1.92: frontera del 5 % (RV)'}
              </SvgText>
            </g>
          }
        >
          <line x1={sx(win[0])} x2={sx(win[1])} y1={sy(-CRIT / 2)} y2={sy(-CRIT / 2)} stroke="var(--ink-3)" strokeDasharray="5 4" />
          <line x1={sx(win[0])} x2={sx(win[1])} y1={sy(0)} y2={sy(0)} stroke="var(--ink-3)" strokeWidth={1} />
          {/* parábolas */}
          <path d={linePath(curves.xs, curves.yw, sx, sy)} fill="none" stroke={C_W} strokeWidth={1.8} strokeDasharray="7 4" />
          <path d={linePath(curves.xs, curves.ys, sx, sy)} fill="none" stroke={C_S} strokeWidth={1.8} strokeDasharray="7 4" />
          {/* log-verosimilitud */}
          <path d={linePath(curves.xs, curves.yl, sx, sy)} fill="none" stroke={C_LR} strokeWidth={2.8} />
          {/* altura de Wald: caída de su parábola en θ₀ */}
          <line x1={sx(x0) - off} x2={sx(x0) - off} y1={sy(0)} y2={sy(wv)} stroke={C_W} strokeWidth={4} strokeLinecap="round" opacity={0.9} />
          {/* altura de la razón de verosimilitudes: caída real en θ₀ */}
          <line x1={sx(x0)} x2={sx(x0)} y1={sy(0)} y2={sy(r0)} stroke={C_LR} strokeWidth={4} strokeLinecap="round" opacity={0.9} />
          {/* score: tangente en θ₀ y subida de su parábola hasta el máximo */}
          <line x1={sx(x0)} x2={sx(xPeak)} y1={sy(r0)} y2={sy(r0)} stroke={C_S} strokeWidth={1.2} strokeDasharray="2 3" />
          <line x1={sx(xPeak)} x2={sx(xPeak)} y1={sy(r0)} y2={sy(peak)} stroke={C_S} strokeWidth={4} strokeLinecap="round" opacity={0.9} />
          {(() => {
            // tangente en θ₀ con una longitud fija en píxeles, sea cual sea la pendiente
            const dxp = sx(x0 + 1) - sx(x0);
            const dyp = sy(r0 + U0) - sy(r0);
            const L = Math.hypot(dxp, dyp) || 1;
            const ux = (46 * dxp) / L;
            const uy = (46 * dyp) / L;
            const X = sx(x0);
            const Y = sy(r0);
            return <line x1={Math.round((X - ux) * 100) / 100} y1={Math.round((Y - uy) * 100) / 100} x2={Math.round((X + ux) * 100) / 100} y2={Math.round((Y + uy) * 100) / 100} stroke={C_S} strokeWidth={2} />;
          })()}
          {/* puntos */}
          <circle cx={sx(xHat)} cy={sy(0)} r={5} fill={C_LR} stroke="var(--viz-surface)" strokeWidth={1.5} />
          <circle cx={sx(x0)} cy={sy(r0)} r={7} fill="var(--ink)" stroke="var(--viz-surface)" strokeWidth={2} />
          <SvgText x={sx(xHat)} y={sy(0) - 9} anchor="middle" color={C_LR}>
            {en ? 'MLE' : 'EMV'}
          </SvgText>
          <SvgText x={sx(x0) + (x0 < xHat ? -10 : 10)} y={sy(r0) + 16} anchor={x0 < xHat ? 'end' : 'start'} color="var(--ink)">
            θ₀
          </SvgText>
        </Frame>
      </div>
      <div style={{ marginTop: '0.35rem' }}>
        <Legend
          items={[
            { label: en ? 'log-likelihood; height = LR/2' : 'log-verosimilitud; altura = RV/2', color: C_LR, kind: 'line' },
            { label: en ? 'Wald parabola (curvature at MLE); height = W/2' : 'parábola de Wald (curvatura en el EMV); altura = W/2', color: C_W, kind: 'dash' },
            { label: en ? 'score parabola (slope and curvature at θ₀); height = S/2' : 'parábola score (pendiente y curvatura en θ₀); altura = S/2', color: C_S, kind: 'dash' },
          ]}
        />
      </div>
      <div style={{ marginTop: '0.4rem', minWidth: 0 }}>
        <div style={{ ...panelTitle, marginBottom: '0.15rem' }}>
          <RichText text={en ? "The three statistics against critical value $\\chi^2_{1;\\,0.95} = 3.84$ (vertical line)" : "Los tres estadísticos frente al valor crítico $\\chi^2_{1;\\,0.95} = 3.84$ (raya vertical)"} />
        </div>
        {bar(en ? 'Likelihood ratio' : 'Razón de ver.', st.lr, C_LR, pv.lr)}
        {bar('Wald', st.wald, C_W, pv.wald)}
        {bar('Score', st.score, C_S, pv.score)}
      </div>
    </Widget>
  );
}
