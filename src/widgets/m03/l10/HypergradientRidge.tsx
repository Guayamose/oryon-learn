import { useMemo, useRef, useState } from 'react';
import { Widget, Plot, Curve, Arrow, PointMark, Contours, Readout, Slider, Button, Callout, Legend, RichText, LineChart, useAnimationFrame, useNarrow, num, ROLE, type Vec2 } from '@/widgets/kit';
import { RIDGE, wStar, dwStar, lossVal, gradVal, hypergrad, sci } from './lib';

/*
  Interactivo 3 de m03-l10: hipergradiente de la regularización.
  Pregunta: ¿cómo cambia la solución de ridge al mover λ y cómo se deriva la pérdida de validación respecto de λ
  sin volver a entrenar?
  Datos sintéticos con dos parámetros (lib.ts). A la izquierda, el plano de los pesos: el camino w*(λ) desde
  mínimos cuadrados (λ → 0) hasta el origen (λ → ∞), las curvas de nivel de la pérdida de validación y, en el punto
  actual, la velocidad del camino ∂w* / ∂log₁₀λ obtenida por diferenciación implícita. A la derecha, L_val(w*(λ)) con
  la recta tangente de pendiente igual al hipergradiente. En el óptimo, el camino es tangente a una curva de nivel:
  el hipergradiente es el producto escalar de ∇L_val con la velocidad del camino. El botón ejecuta descenso por
  gradiente sobre log₁₀λ guiado por el hipergradiente.
*/

const T0 = -1.3;
const TMIN = -2;
const TMAX = 2;
const ETA = 4;
const LN10 = Math.log(10);

const lossAt = (t: number) => lossVal(wStar(10 ** t));

export default function HypergradientRidge({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const [t, setT] = useState(T0);
  const [running, setRunning] = useState(false);
  const [hist, setHist] = useState<number[]>([]);
  const acc = useRef(0);
  const narrow = useNarrow();

  const lam = 10 ** t;
  const { w, g } = hypergrad(lam);
  const dw = dwStar(lam);
  // diferencias finitas centradas en λ (paso relativo)
  const hFD = 1e-4 * lam;
  const wp = wStar(lam + hFD);
  const wm = wStar(lam - hFD);
  const dwFD: Vec2 = [(wp[0] - wm[0]) / (2 * hFD), (wp[1] - wm[1]) / (2 * hFD)];
  const gFD = (lossVal(wp) - lossVal(wm)) / (2 * hFD);
  const L = lossVal(w);
  const gv = gradVal(w);
  const gt = lam * LN10 * g; // dL/d log₁₀ λ
  const cosAng = (gv[0] * dw[0] + gv[1] * dw[1]) / (Math.hypot(...gv) * Math.hypot(...dw) || 1);
  const ang = (Math.acos(Math.max(-1, Math.min(1, cosAng))) * 180) / Math.PI;

  const path = useMemo(() => {
    const pts: Vec2[] = [];
    for (let i = 0; i <= 300; i++) pts.push(wStar(10 ** (-3 + (6.5 * i) / 300)));
    pts.push([0, 0]);
    return pts;
  }, []);
  const curvePts = useMemo(() => {
    const pts: [number, number][] = [];
    for (let i = 0; i <= 200; i++) {
      const tt = TMIN + ((TMAX - TMIN) * i) / 200;
      pts.push([tt, lossAt(tt)]);
    }
    return pts;
  }, []);
  const vmin = useMemo<Vec2>(() => {
    const { C, d } = RIDGE;
    const D = C[0][0] * C[1][1] - C[0][1] * C[1][0];
    return [(d[0] * C[1][1] - C[0][1] * d[1]) / D, (C[0][0] * d[1] - d[0] * C[1][0]) / D];
  }, []);
  const Lmin = lossVal(vmin);
  const levels = useMemo(() => [0.02, 0.06, 0.12, 0.2, 0.3, 0.45, 0.65, 0.9].map((k) => Lmin + k), [Lmin]);
  const fVal = useMemo(() => (x: number, y: number) => lossVal([x, y]), []);
  const current = useMemo(() => [L], [L]);

  const ols = wStar(0);
  const tanLen = 0.6;
  const tangent: [number, number][] = [
    [Math.max(TMIN, t - tanLen), L - gt * Math.min(tanLen, t - TMIN)],
    [Math.min(TMAX, t + tanLen), L + gt * Math.min(tanLen, TMAX - t)],
  ];

  const stepOnce = () => {
    const step = Math.max(-0.25, Math.min(0.25, ETA * gt));
    const nt = Math.max(TMIN, Math.min(TMAX, t - step));
    setHist((h) => [...h, t].slice(-40));
    setT(nt);
    if (Math.abs(nt - t) < 2e-4) setRunning(false);
  };

  useAnimationFrame((_now, dt) => {
    acc.current += dt;
    if (acc.current > 0.35) {
      acc.current = 0;
      stepOnce();
    }
  }, running);

  const scaleArrow = 0.5; // flecha = medio decenio de cambio en λ
  const vel: Vec2 = [dw[0] * lam * LN10 * scaleArrow, dw[1] * lam * LN10 * scaleArrow];
  const gArrow: Vec2 = [-gv[0] * 0.6, -gv[1] * 0.6];

  const atOpt = Math.abs(ang - 90) < 1.5;
  const H = narrow ? 260 : 320;

  return (
    <Widget
      locale={locale}
      layout="bottom"
      onReset={() => {
        setT(T0);
        setRunning(false);
        setHist([]);
      }}
      hint={en ? "Move $\\log_{10}\\lambda$ or press “Descent in log λ”. At the optimum, the path $\\vb{w}^*(\\lambda)$ is tangent to a validation contour." : "Mueve $\\log_{10}\\lambda$ o pulsa «Descenso en log λ». En el óptimo, el camino $\\vb{w}^*(\\lambda)$ es tangente a una curva de nivel de la validación."}
      controls={
        <>
          <Slider
            label="$\log_{10}\lambda$"
            value={t}
            min={TMIN}
            max={TMAX}
            step={0.01}
            onChange={(v) => {
              setRunning(false);
              setT(v);
            }}
            format={(v) => `${num(v, 2)}  (λ = ${10 ** v < 10 ? num(10 ** v, 3) : num(10 ** v, 1)})`}
          />
          <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
            <Button variant="primary" onClick={() => setRunning((r) => !r)}>
              {running ? (en ? 'Stop' : 'Parar') : (en ? 'Descent in log λ' : 'Descenso en log λ')}
            </Button>
            <Button onClick={stepOnce} disabled={running}>
              {en ? 'One step' : 'Un paso'}
            </Button>
          </div>
        </>
      }
      readouts={
        <>
          <Readout label="$\vb{w}^*(\lambda)$" value={`(${num(w[0], 3)}, ${num(w[1], 3)})`} />
          <Readout label={en ? "Implicit $d\\vb{w}^*/d\\lambda$" : "$d\\vb{w}^*/d\\lambda$ implícita"} value={`(${num(dw[0], 4)}, ${num(dw[1], 4)})`} />
          <Readout label={en ? "$d\\vb{w}^*/d\\lambda$ by finite differences" : "$d\\vb{w}^*/d\\lambda$ por diferencias finitas"} value={`(${num(dwFD[0], 4)}, ${num(dwFD[1], 4)})`} />
          <Readout label="$L_{\text{val}}(\vb{w}^*(\lambda))$" value={num(L, 4)} />
          <Readout label={en ? "Hypergradient $dL_{\\text{val}}/d\\lambda$ (adjoint)" : "Hipergradiente $dL_{\\text{val}}/d\\lambda$ (adjunto)"} value={num(g, 5)} emphasis />
          <Readout label={en ? "By finite differences" : "Por diferencias finitas"} value={num(gFD, 5)} />
          <Readout label={en ? "Relative difference" : "Diferencia relativa"} value={sci(Math.abs(g - gFD) / Math.max(1e-12, Math.abs(g)), 1)} />
          <Readout label={en ? "Angle between $\\nabla L_{\\text{val}}$ and the path" : "Ángulo entre $\\nabla L_{\\text{val}}$ y el camino"} value={`${num(ang, 1)}°`} emphasis={atOpt} />
          {atOpt && (
            <Callout tone="good">
              <RichText text={en ? "Angle $90°$: $\\nabla L_{\\text{val}} \\perp d\\vb{w}^*/d\\lambda$, the hypergradient vanishes and $\\lambda$ is optimal." : "Ángulo de $90°$: $\\nabla L_{\\text{val}} \\perp d\\vb{w}^*/d\\lambda$, el hipergradiente se anula y $\\lambda$ es óptimo."} />
            </Callout>
          )}
        </>
      }
    >
      <div style={{ display: 'grid', gridTemplateColumns: narrow ? 'minmax(0, 1fr)' : 'minmax(0, 1.05fr) minmax(0, 0.95fr)', gap: '0.75rem', alignItems: 'start' }}>
        <div style={{ minWidth: 0 }}>
          <div style={{ font: '600 0.78rem var(--font-sans)', color: 'var(--ink-2)', margin: '0 0 0.2rem 0.25rem' }}>
            <RichText text={en ? "Weight plane $(w_1, w_2)$" : "Plano de los pesos $(w_1, w_2)$"} />
          </div>
          <Plot x={[-0.3, 2.3]} y={[-1.2, 1.1]} height={H} grid="major" xStep={0.5} yStep={0.5} ticks={!narrow} ariaLabel={en ? "Ridge path and validation contours" : "Camino de ridge y curvas de nivel de validación"}>
            <Contours f={fVal} levels={levels} color="var(--ink-3)" width={1} resolution={110} />
            <Contours f={fVal} levels={current} color={ROLE.w} width={1.6} resolution={110} />
            <Curve points={path} color={ROLE.u} width={2.5} />
            <PointMark at={ols} color={ROLE.u} r={4} hollow label="\lambda \to 0" labelOffset={[-4, 24]} />
            <PointMark at={[0, 0]} color={ROLE.u} r={4} hollow label="\lambda \to \infty" labelOffset={[-30, -18]} />
            <PointMark at={vmin} color="var(--ink-2)" r={4} hollow />
            <Arrow from={w} to={[w[0] + gArrow[0], w[1] + gArrow[1]]} color={ROLE.w} width={2} />
            <Arrow from={w} to={[w[0] + vel[0], w[1] + vel[1]]} color={ROLE.e1} width={2.75} />
            <PointMark at={w} color={ROLE.e1} r={6} label="\vb{w}^*(\lambda)" labelOffset={[34, 2]} />
          </Plot>
        </div>
        <div style={{ minWidth: 0 }}>
          <div style={{ font: '600 0.78rem var(--font-sans)', color: 'var(--ink-2)', margin: '0 0 0.2rem 0.25rem' }}>
            <RichText text={en ? "Validation loss versus $\\log_{10}\\lambda$" : "Pérdida de validación frente a $\\log_{10}\\lambda$"} />
          </div>
          <LineChart
            height={H - 10}
            marker={t}
            endDots={false}
            series={[
              { name: en ? 'validation loss' : 'pérdida de validación', points: curvePts, color: ROLE.u },
              { name: en ? 'tangent (hypergradient)' : 'tangente (hipergradiente)', points: tangent, color: ROLE.e1, dashed: true },
              ...(hist.length ? [{ name: en ? 'descent steps' : 'pasos de descenso', points: [...hist, t].map((h) => [h, lossAt(h)] as [number, number]), color: ROLE.w }] : []),
            ]}
            x={{ label: 'log₁₀ λ', domain: [TMIN, TMAX] }}
            y={{ label: 'L val', domain: [0.6, 1.4] }}
          />
        </div>
      </div>
      <div style={{ marginTop: '0.4rem' }}>
        <Legend
          items={[
            { label: en ? 'path $\\vb{w}^*(\\lambda)$' : 'camino $\\vb{w}^*(\\lambda)$', color: ROLE.u, kind: 'line' },
            { label: en ? 'velocity $\\partial\\vb{w}^*/\\partial\\log_{10}\\lambda$ (×0.5)' : 'velocidad $\\partial\\vb{w}^*/\\partial\\log_{10}\\lambda$ (×0.5)', color: ROLE.e1, kind: 'arrow' },
            { label: en ? '$-\\nabla L_{\\text{val}}$ and current contour' : '$-\\nabla L_{\\text{val}}$ y curva de nivel actual', color: ROLE.w, kind: 'arrow' },
            { label: en ? 'validation minimum' : 'mínimo de la validación', color: 'var(--ink-2)', kind: 'dot' },
          ]}
        />
      </div>
    </Widget>
  );
}
