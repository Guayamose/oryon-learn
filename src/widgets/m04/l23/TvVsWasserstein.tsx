import type { Locale } from '@/lib/i18n';
import { useWidgetLocale } from '@/widgets/kit/locale';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Widget, Slider, Segmented, Button, Readout, Callout, RichText, Legend } from '@/widgets/kit';
import { useNarrow, useWidth, Frame, SvgText, linePath, areaPath, linearTicks, scaleOf, fx, p2, panelTitle, normCdf, normPdf, simpson } from './lib';

/*
  Interactivo 2 de m04-l23: variación total frente a Wasserstein.
  Pregunta: ¿qué distancia le dice a un generador hacia dónde moverse cuando su distribución no se solapa con la de
  los datos?
  P (datos) está centrada en 0; el modelo Q_θ es la misma forma trasladada θ. Arriba, las dos densidades con su
  solapamiento min(p, q) sombreado y la flecha de transporte de longitud |θ|. Abajo, TV(θ), JS(θ) (en bits) y
  W₁(θ) = |θ| con sus tangentes en el θ actual. Con cajas estrechas, TV y JS valen 1 y tienen derivada nula en
  cuanto los soportes se separan; W₁ crece linealmente. El botón «Entrenar» hace descenso por gradiente sobre θ
  con la pérdida elegida: con TV o JS el modelo se queda quieto, con W₁ llega a los datos.
*/

type Shape = 'box' | 'gauss';
type Loss = 'w1' | 'js' | 'tv';

const C_P = 'var(--viz-1)';
const C_Q = 'var(--viz-2)';
const C_TV = 'var(--viz-8)';
const C_JS = 'var(--viz-7)';
const C_W = 'var(--viz-3)';
const TH = 3;
const ETA0 = 0.15;

/** JS en bits entre N(0, σ²) y N(θ, σ²): 1 − E[log₂(1 + e^{uZ − u²/2})], u = θ/σ. */
function jsGauss(theta: number, s: number): number {
  const u = Math.abs(theta) / s;
  if (u < 1e-9) return 0;
  const f = (z: number) => {
    const a = u * z - (u * u) / 2;
    const l = a > 30 ? a / Math.LN2 : Math.log1p(Math.exp(a)) / Math.LN2;
    return normPdf(z) * l;
  };
  return Math.max(0, Math.min(1, 1 - simpson(f, -9, 9, 360)));
}

function metrics(shape: Shape, w: number, theta: number) {
  const d = Math.abs(theta);
  if (shape === 'box') {
    const r = Math.min(1, d / w);
    return { tv: r, js: r, kl: d < 1e-12 ? 0 : Infinity, w1: d };
  }
  return { tv: 2 * normCdf(d / (2 * w)) - 1, js: jsGauss(theta, w), kl: (theta * theta) / (2 * w * w), w1: d };
}

function grads(shape: Shape, w: number, theta: number) {
  const s = Math.sign(theta);
  const d = Math.abs(theta);
  if (shape === 'box') {
    const g = d < w ? s / w : 0;
    return { tv: g, js: g, w1: s };
  }
  const h = 1e-4;
  return { tv: (s * normPdf(d / (2 * w))) / w, js: (jsGauss(theta + h, w) - jsGauss(theta - h, w)) / (2 * h), w1: s };
}

export default function TvVsWasserstein({ locale: localeOverride }: { locale?: Locale } = {}) {
  const en = useWidgetLocale(localeOverride) === 'en';
  const [theta, setTheta] = useState(2);
  const [shape, setShape] = useState<Shape>('box');
  const [w, setW] = useState(0.3);
  const [loss, setLoss] = useState<Loss>('w1');
  const [training, setTraining] = useState(false);
  const [steps, setSteps] = useState(0);
  const [stuck, setStuck] = useState(false);
  const eta = useRef(ETA0);
  const narrow = useNarrow();
  const [ref, W] = useWidth<HTMLDivElement>(560);

  const m = metrics(shape, w, theta);
  const g = grads(shape, w, theta);

  // descenso por gradiente: θ ← θ − η ∂L/∂θ; η se reduce a la mitad cuando θ cambia de signo
  useEffect(() => {
    if (!training) return;
    const id = window.setInterval(() => {
      setTheta((t) => {
        const gg = grads(shape, w, t)[loss];
        if (Math.abs(gg) < 1e-6 || Math.abs(t) < 0.01) {
          setTraining(false);
          setStuck(Math.abs(t) >= 0.01);
          return t;
        }
        const nt = Math.max(-TH, Math.min(TH, t - eta.current * gg));
        if (Math.sign(nt) !== Math.sign(t)) eta.current /= 2;
        setSteps((k) => k + 1);
        return nt;
      });
    }, 140);
    return () => window.clearInterval(id);
  }, [training, shape, w, loss]);

  const startTrain = () => {
    eta.current = ETA0;
    setSteps(0);
    setStuck(false);
    setTraining(true);
  };

  const reset = () => {
    setTraining(false);
    setTheta(2);
    setShape('box');
    setW(0.3);
    setLoss('w1');
    setSteps(0);
    setStuck(false);
  };

  /* ---------- curvas frente a θ ---------- */
  const curves = useMemo(() => {
    const ts: number[] = [];
    const tv: number[] = [];
    const js: number[] = [];
    const wd: number[] = [];
    const N = 241;
    const grid: number[] = [];
    for (let i = 0; i < N; i++) grid.push(-TH + (2 * TH * i) / (N - 1));
    // añade los vértices exactos de las cajas (−w, 0, w) para que las esquinas no se redondeen
    if (shape === 'box') grid.push(-w, 0, w);
    grid.sort((a, b) => a - b);
    for (const t of grid) {
      const mm = metrics(shape, w, t);
      ts.push(t);
      tv.push(mm.tv);
      js.push(mm.js);
      wd.push(mm.w1);
    }
    return { ts, tv, js, wd };
  }, [shape, w]);

  /* ---------- densidades ---------- */
  const dens = (x: number, c: number) => (shape === 'box' ? (Math.abs(x - c) <= w / 2 ? 1 / w : 0) : normPdf((x - c) / w) / w);
  const peak = shape === 'box' ? 1 / w : normPdf(0) / w;
  const xs = useMemo(() => {
    const out: number[] = [];
    const N = 600;
    for (let i = 0; i <= N; i++) out.push(-3.4 + (6.8 * i) / N);
    if (shape === 'box') {
      for (const c of [0, theta]) for (const e of [-w / 2, w / 2]) out.push(c + e - 1e-6, c + e + 1e-6);
      out.sort((a, b) => a - b);
    }
    return out;
  }, [shape, w, theta]);

  const H1 = narrow ? 150 : 170;
  const H2 = narrow ? 200 : 220;
  const m1 = { l: 34, r: 12, t: 16, b: 24 };
  const m2 = { l: 34, r: 12, t: 18, b: 32 };
  const sx1 = scaleOf(-3.4, 3.4, m1.l, W - m1.r);
  const sy1 = scaleOf(0, peak * 1.22, H1 - m1.b, m1.t);
  const sx2 = scaleOf(-TH, TH, m2.l, W - m2.r);
  const sy2 = scaleOf(0, 3.15, H2 - m2.b, m2.t);
  const pY = xs.map((x) => dens(x, 0));
  const qY = xs.map((x) => dens(x, theta));
  const oY = xs.map((x, i) => Math.min(pY[i], qY[i]));
  const xT = linearTicks(-3, 3, 6);

  const tangent = (val: number, slope: number, color: string, key: string) => {
    const L = 0.45;
    const a: [number, number] = [theta - L, val - slope * L];
    const b: [number, number] = [theta + L, val + slope * L];
    return <path key={key} d={`M${sx2(a[0])},${p2(sy2(a[1]))}L${sx2(b[0])},${p2(sy2(b[1]))}`} stroke={color} strokeWidth={1.5} strokeDasharray="4 3" fill="none" />;
  };

  const arrowY = sy1(peak * 1.08);
  const disjoint = shape === 'box' ? Math.abs(theta) >= w : false;
  const status = (() => {
    if (training) return null;
    if (stuck) return { tone: 'warn' as const, text: en ? `${shape === 'gauss' ? 'Practically zero' : 'Zero'} gradient: with ${loss === 'tv' ? 'TV' : 'JS'} the model does not move from $\\theta = ${fx(theta, 2)}$. The loss cannot tell which direction the data lie in.` : `Gradiente ${shape === 'gauss' ? 'prácticamente ' : ''}nulo: con ${loss === 'tv' ? 'TV' : 'JS'} el modelo no se mueve de $\\theta = ${fx(theta, 2)}$. La pérdida no sabe hacia dónde están los datos.` };
    if (steps > 0 && Math.abs(theta) < 0.01) return { tone: 'good' as const, text: en ? `The model reached the data in ${steps} steps.` : `El modelo ha llegado a los datos en ${steps} pasos.` };
    if (disjoint) return { tone: 'warn' as const, text: (en ? "Disjoint supports: TV = JS = 1 and KL = ∞ for any $\\theta$ this far away. Only $W_1$ distinguishes “far” from “very far”." : 'Soportes disjuntos: TV = JS = 1 y KL = ∞ para cualquier $\\theta$ así de lejos. Solo $W_1$ distingue «lejos» de «muy lejos».') };
    if (shape === 'gauss' && Math.abs(theta) > 4 * w) return { tone: 'info' as const, text: (en ? "With Gaussians the TV and JS gradient is not exactly zero but decays as $e^{-\\theta^2/(8\\sigma^2)}$: in practice it is just as unhelpful." : 'Con gaussianas el gradiente de TV y JS no es exactamente cero, pero decae como $e^{-\\theta^2/(8\\sigma^2)}$: en la práctica, igual de inútil.') };
    return null;
  })();

  return (
    <Widget locale={localeOverride}
      onReset={reset}
      hint={en ? "Move $\\theta$ and narrow the distributions. Press “Train” for each loss: the step is $\\eta = 0.15$ and halves each time $\\theta$ changes sign." : "Desliza $\\theta$ y estrecha las distribuciones. Pulsa «Entrenar» con cada pérdida: el paso es $\\eta = 0.15$ y se reduce a la mitad cada vez que $\\theta$ cambia de signo."}
      controls={
        <>
          <Slider label={en ? "Model position $\\theta$" : "Posición del modelo $\\theta$"} value={theta} min={-TH} max={TH} step={0.01} onChange={(v) => { setTraining(false); setStuck(false); setSteps(0); setTheta(v); }} format={(v) => fx(v, 2)} color={C_Q} />
          <Segmented
            label={en ? "Shape" : "Forma"}
            value={shape}
            options={[
              { value: 'box', label: (en ? "box" : 'caja') },
              { value: 'gauss', label: (en ? "Gaussian" : 'gaussiana') },
            ]}
            onChange={(v) => { setTraining(false); setShape(v); }}
          />
          <Slider label={shape === 'box' ? (en ? "Box width $w$" : 'Anchura $w$ de la caja') : (en ? "Standard deviation $\\sigma$" : 'Desviación típica $\\sigma$')} value={w} min={0.05} max={1.5} step={0.01} onChange={(v) => { setTraining(false); setW(v); }} format={(v) => fx(v, 2)} />
          <Segmented
            label={en ? "Training loss" : "Pérdida para entrenar"}
            value={loss}
            options={[
              { value: 'w1', label: '$W_1$' },
              { value: 'js', label: 'JS' },
              { value: 'tv', label: 'TV' },
            ]}
            onChange={(v) => { setTraining(false); setStuck(false); setLoss(v); }}
          />
          <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
            <Button variant="primary" onClick={startTrain} disabled={training}>{en ? "Train" : "\n              Entrenar\n            "}</Button>
            <Button onClick={() => setTraining(false)} disabled={!training}>{en ? "Stop" : "\n              Parar\n            "}</Button>
          </div>
        </>
      }
      readouts={
        <>
          <Readout label="$\mathrm{TV}(P, Q_\theta)$" value={fx(m.tv, 3)} color={C_TV} />
          <Readout label={en ? "$\\mathrm{JS}(P, Q_\\theta)$ in bits" : "$\\mathrm{JS}(P, Q_\\theta)$ en bits"} value={fx(m.js, 3)} color={C_JS} />
          <Readout label="$\KL(Q_\theta \,\|\, P)$" value={Number.isFinite(m.kl) ? fx(m.kl, 2) : '∞'} />
          <Readout label="$W_1(P, Q_\theta)$" value={fx(m.w1, 3)} color={C_W} emphasis />
          <Readout label={en ? "$\\partial/\\partial\\theta$ of TV, JS, $W_1$" : "$\\partial/\\partial\\theta$ de TV, JS, $W_1$"} value={`${fx(g.tv, 2)}, ${fx(g.js, 2)}, ${fx(g.w1, 0)}`} />
          {steps > 0 && <Readout label={en ? "Training steps" : "Pasos de entrenamiento"} value={String(steps)} />}
          {status && (
            <Callout tone={status.tone}>
              <RichText text={status.text} />
            </Callout>
          )}
        </>
      }
    >
      <div ref={ref} style={{ minWidth: 0 }}>
        <div style={panelTitle}>
          <RichText text={en ? "Data $P$ and model $Q_\\theta$ (gray is the overlap $\\min(p, q)$, with mass $1 - \\mathrm{TV}$)" : "Datos $P$ y modelo $Q_\\theta$ (la zona gris es el solapamiento $\\min(p, q)$, cuya masa es $1 - \\mathrm{TV}$)"} />
        </div>
        <Frame width={W} height={H1} m={m1} sx={sx1} sy={sy1} xTicks={xT} yTicks={[]} ariaLabel={en ? "Densities of the data and translated model" : "Densidades de los datos y del modelo trasladado"}
          overlay={
            Math.abs(theta) > 0.12 ? (
              <SvgText x={Math.min(W - 70, Math.max(m1.l + 50, sx1(theta / 2)))} y={arrowY - 7} anchor="middle" color={C_W}>
                {`W₁ = |θ| = ${fx(Math.abs(theta), 2)}`}
              </SvgText>
            ) : null
          }
        >
          <path d={areaPath(xs, pY, sx1, sy1)} fill={C_P} opacity={0.18} />
          <path d={areaPath(xs, qY, sx1, sy1)} fill={C_Q} opacity={0.18} />
          <path d={areaPath(xs, oY, sx1, sy1)} fill="var(--ink-3)" opacity={0.55} />
          <path d={linePath(xs, pY, sx1, sy1)} stroke={C_P} strokeWidth={2} fill="none" />
          <path d={linePath(xs, qY, sx1, sy1)} stroke={C_Q} strokeWidth={2} fill="none" />
          {Math.abs(theta) > 0.12 && (
            <g>
              <path d={`M${sx1(theta)},${p2(arrowY)}L${sx1(0)},${p2(arrowY)}`} stroke={C_W} strokeWidth={2} fill="none" />
              <path d={`M${sx1(0)},${p2(arrowY)}l${theta > 0 ? 7 : -7},-4l0,8Z`} fill={C_W} />
            </g>
          )}
        </Frame>
        <div style={{ ...panelTitle, marginTop: '0.5rem' }}>
          <RichText text={en ? "Three distances versus $\\theta$, with their tangent at the current $\\theta$" : "Las tres distancias en función de $\\theta$, con su tangente en el $\\theta$ actual"} />
        </div>
        <Frame
          width={W}
          height={H2}
          m={m2}
          sx={sx2}
          sy={sy2}
          xTicks={xT}
          yTicks={linearTicks(0, 3, 3)}
          xLabel={en ? "θ (model position)" : "θ (posición del modelo)"}
          ariaLabel={en ? "Total variation, Jensen–Shannon and Wasserstein versus translation" : "Variación total, Jensen-Shannon y Wasserstein en función de la traslación"}
          overlay={
            <g>
              <SvgText x={sx2(-2.6)} y={sy2(2.6) - 6} color={C_W}>
                W₁ = |θ|
              </SvgText>
              <SvgText x={sx2(2.95)} y={sy2(1) - 7} anchor="end" color={C_TV}>
                TV
              </SvgText>
              <SvgText x={sx2(2.95)} y={sy2(1) + 15} anchor="end" color={C_JS}>
                JS (bits)
              </SvgText>
            </g>
          }
        >
          <path d={linePath(curves.ts, curves.wd, sx2, sy2)} stroke={C_W} strokeWidth={2.25} fill="none" />
          <path d={linePath(curves.ts, curves.js, sx2, sy2)} stroke={C_JS} strokeWidth={2} fill="none" />
          <path d={linePath(curves.ts, curves.tv, sx2, sy2)} stroke={C_TV} strokeWidth={2} fill="none" strokeDasharray={shape === 'box' ? '6 4' : undefined} />
          <path d={`M${sx2(theta)},${sy2(0)}L${sx2(theta)},${sy2(3.15)}`} stroke="var(--ink-3)" strokeWidth={1} />
          {tangent(m.w1, g.w1, C_W, 'tw')}
          {tangent(m.tv, g.tv, C_TV, 'ttv')}
          {tangent(m.js, g.js, C_JS, 'tjs')}
          <circle cx={sx2(theta)} cy={p2(sy2(m.w1))} r={4.5} fill={C_W} stroke="var(--viz-surface)" strokeWidth={1.5} />
          <circle cx={sx2(theta)} cy={p2(sy2(m.js))} r={4.5} fill={C_JS} stroke="var(--viz-surface)" strokeWidth={1.5} />
          <circle cx={sx2(theta)} cy={p2(sy2(m.tv))} r={4.5} fill={C_TV} stroke="var(--viz-surface)" strokeWidth={1.5} />
        </Frame>
        <div style={{ marginTop: '0.35rem' }}>
          <Legend
            items={[
              { label: (en ? "data $P$" : 'datos $P$'), color: C_P, kind: 'area' },
              { label: (en ? "model $Q_\\theta$" : 'modelo $Q_\\theta$'), color: C_Q, kind: 'area' },
              { label: '$W_1$', color: C_W, kind: 'line' },
              { label: shape === 'box' ? (en ? "TV (equals JS in bits)" : 'TV (coincide con JS en bits)') : 'TV', color: C_TV, kind: shape === 'box' ? 'dash' : 'line' },
              { label: 'JS', color: C_JS, kind: 'line' },
            ]}
          />
        </div>
      </div>
    </Widget>
  );
}
