import { useMemo, useRef, useState } from 'react';
import { Widget, Plot, Curve, FunctionGraph, Region, Segment, PointMark, Slider, Select, Button, Readout, Legend, Callout, RichText, useAnimationFrame, useNarrow, type Vec2 } from '@/widgets/kit';
import { LN2, Phi, fmt, simpson, softplus, PlotText, panelTitle, prefersReducedMotion } from './lib';

/*
  Interactivo 2 de m07-l12: por qué la GAN original deja de aprender.
  Pregunta: si el generador está lejos de los datos, ¿le dice algo la JSD hacia dónde moverse?
  P (azul) está fija; Q_θ (naranja) es la misma forma desplazada θ. Arriba, las densidades y el discriminador
  óptimo D*(x) = p/(p + q). Abajo, la JSD (en bits) y la TV frente a θ, que se aplanan en 1 en cuanto los
  soportes dejan de solaparse, y la distancia de Wasserstein W₁ = θ, que sigue creciendo con pendiente 1.
  «Entrenar» baja θ por gradiente con las dos pérdidas a la vez: con W₁ el generador llega a los datos; con la
  JSD se queda donde estaba (gradiente exactamente 0 con soportes compactos, del orden de 10⁻⁶ con gaussianas a θ = 5 y a = 1).
*/

type Shape = 'unif' | 'tri' | 'gauss';
const SHAPES: Record<Shape, string> = { unif: 'Uniforme', tri: 'Triangular', gauss: 'Gaussiana' };
const TMAX = 6;
const ETA = 0.06;
const FRAMES = 200;

const C_P = 'var(--viz-1)';
const C_Q = 'var(--viz-2)';
const C_JS = 'var(--viz-7)';
const C_W = 'var(--viz-3)';
const C_TV = 'var(--ink-3)';

/** log-densidad de la forma base centrada en 0 con semianchura a */
function lpdf(shape: Shape, a: number, x: number): number {
  if (shape === 'unif') return Math.abs(x) <= a ? -Math.log(2 * a) : -Infinity;
  if (shape === 'tri') return Math.abs(x) < a ? Math.log((a - Math.abs(x)) / (a * a)) : -Infinity;
  const s = a / 2;
  return -0.5 * (x / s) ** 2 - Math.log(s * Math.sqrt(2 * Math.PI));
}
/** derivada de la densidad base */
function dpdf(shape: Shape, a: number, x: number): number {
  if (shape === 'unif') return 0;
  if (shape === 'tri') return Math.abs(x) < a ? -Math.sign(x) / (a * a) : 0;
  const s = a / 2;
  return (-x / (s * s)) * Math.exp(lpdf(shape, a, x));
}
function support(shape: Shape, a: number, th: number): [number, number] {
  const r = shape === 'gauss' ? 5 * a : a;
  return [-r, th + r];
}

/** JSD en nats, en forma estable: log 2 − ½∫p·softplus(lq − lp) − ½∫q·softplus(lp − lq) */
function jsd(shape: Shape, a: number, th: number): number {
  if (shape === 'unif') return Math.min(th / (2 * a), 1) * LN2;
  const [lo, hi] = support(shape, a, th);
  const deficit = simpson(
    (x) => {
      const lp = lpdf(shape, a, x);
      const lq = lpdf(shape, a, x - th);
      const t1 = lp === -Infinity ? 0 : Math.exp(lp) * softplus(lq - lp);
      const t2 = lq === -Infinity ? 0 : Math.exp(lq) * softplus(lp - lq);
      return 0.5 * (t1 + t2);
    },
    lo,
    hi,
    1400,
  );
  return Math.max(0, LN2 - deficit);
}
/** dJSD/dθ = ½∫ p'(x − θ)·softplus(lp − lq) dx */
function djsd(shape: Shape, a: number, th: number): number {
  if (shape === 'unif') return th < 2 * a ? LN2 / (2 * a) : 0;
  const [lo, hi] = support(shape, a, th);
  return simpson(
    (x) => {
      const d = dpdf(shape, a, x - th);
      if (d === 0) return 0;
      return 0.5 * d * softplus(lpdf(shape, a, x) - lpdf(shape, a, x - th));
    },
    lo,
    hi,
    1400,
  );
}
function tvd(shape: Shape, a: number, th: number): number {
  if (shape === 'unif') return Math.min(th / (2 * a), 1);
  if (shape === 'gauss') return 2 * Phi(th / a) - 1;
  const [lo, hi] = support(shape, a, th);
  return Math.min(1, simpson((x) => 0.5 * Math.abs(Math.exp(lpdf(shape, a, x)) - Math.exp(lpdf(shape, a, x - th))), lo, hi, 1400));
}

export default function GanSaturation({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const [shape, setShape] = useState<Shape>('unif');
  const [a, setA] = useState(1);
  const [th, setTh] = useState(3);
  const [train, setTrain] = useState<{ j: number; w: number; k: number } | null>(null);
  const [running, setRunning] = useState(false);
  const frame = useRef(0);
  const narrow = useNarrow();

  const curves = useMemo(() => {
    const J: Vec2[] = [];
    const T: Vec2[] = [];
    for (let i = 0; i <= 120; i++) {
      const t = (TMAX * i) / 120;
      J.push([t, jsd(shape, a, t) / LN2]);
      T.push([t, tvd(shape, a, t)]);
    }
    return { J, T };
  }, [shape, a]);

  const J = jsd(shape, a, th);
  const dJ = djsd(shape, a, th);
  const TV = tvd(shape, a, th);

  const step = () => {
    setTrain((s) => {
      if (!s) return s;
      const j = Math.max(0, s.j - ETA * djsd(shape, a, s.j) * 4);
      const w = s.w <= ETA ? 0 : s.w - ETA;
      return { j, w, k: s.k + 1 };
    });
  };
  useAnimationFrame(() => {
    step();
    frame.current += 1;
    if (frame.current >= FRAMES) setRunning(false);
  }, running);

  const start = () => {
    frame.current = 0;
    if (prefersReducedMotion()) {
      let j = th;
      let w = th;
      for (let k = 0; k < FRAMES; k++) {
        j = Math.max(0, j - ETA * djsd(shape, a, j) * 4);
        w = w <= ETA ? 0 : w - ETA;
      }
      setTrain({ j, w, k: FRAMES });
      return;
    }
    setTrain({ j: th, w: th, k: 0 });
    setRunning(true);
  };

  const reset = () => {
    setShape('unif');
    setA(1);
    setTh(3);
    setTrain(null);
    setRunning(false);
  };

  const p = (x: number) => Math.exp(lpdf(shape, a, x));
  const q = (x: number, t = th) => Math.exp(lpdf(shape, a, x - t));
  const peak = Math.exp(lpdf(shape, a, 0));
  const yTop = peak * 1.18;
  const X0 = -2.5;
  const X1 = 8.5;

  const dstar = useMemo(() => {
    const pts: Vec2[] = [];
    for (let i = 0; i <= 440; i++) {
      const x = X0 + ((X1 - X0) * i) / 440;
      const pp = p(x);
      const qq = q(x);
      pts.push([x, pp + qq > 1e-300 ? pp / (pp + qq) : NaN]);
    }
    return pts;
  }, [shape, a, th]); // eslint-disable-line react-hooks/exhaustive-deps

  const overlapGone = TV > 0.999;
  // posiciones de θ: decimales fijos (un θ de 10⁻⁸ es, a efectos de la figura, 0)
  const fth = (v: number, d = 2) => (Math.abs(v) < 0.5 * 10 ** -d ? (0).toFixed(d) : v.toFixed(d));
  const status = (() => {
    if (train && train.k >= FRAMES) {
      if (train.j > th - 0.05 && th > 0.1)
        return { tone: 'warn' as const, text: en ? `With JSD the generator has not moved (θ = ${fth(train.j)}): its gradient is ${shape === 'gauss' ? 'tiny' : 'exactly 0'}. With $W_1$ it reached the data.` : `Con la JSD el generador no se ha movido (θ = ${fth(train.j)}): su gradiente es ${shape === 'gauss' ? 'minúsculo' : 'exactamente 0'}. Con $W_1$ ha llegado a los datos.` };
      return { tone: 'good' as const, text: en ? `Supports overlapped: JSD gives a gradient and the generator advances (θ = ${fth(train.j)}). Move it farther away and repeat.` : `Los soportes se solapaban: la JSD sí da gradiente y el generador avanza (θ = ${fth(train.j)}). Aléjalo más y repite.` };
    }
    if (overlapGone)
      return { tone: 'warn' as const, text: en ? `Without overlap the optimal discriminator separates perfectly, with $D^* = 1$ on $P$ and $D^* = 0$ on $Q$, and JSD equals $\\log 2$ for any θ: there is no slope to follow.` : `Sin solape, el discriminador óptimo separa perfectamente, con $D^* = 1$ en $P$ y $D^* = 0$ en $Q$, y la JSD vale $\\log 2$ sea cual sea θ: no hay pendiente que seguir.` };
    return { tone: 'info' as const, text: en ? 'While supports overlap, JSD grows with θ and its gradient pushes the generator toward the data.' : 'Mientras los soportes se solapan, la JSD crece con θ y su gradiente empuja al generador hacia los datos.' };
  })();

  const tanJ: [Vec2, Vec2] = [
    [Math.max(0, th - 0.6), (J - 0.6 * dJ) / LN2],
    [Math.min(TMAX, th + 0.6), (J + 0.6 * dJ) / LN2],
  ];

  return (
    <Widget
      onReset={reset}
      hint={en ? "Move Q away from P using θ and observe each curve's slope. Select “Train” to reduce θ by gradient using JSD and W₁ simultaneously." : "Aleja Q de P con θ y observa la pendiente de cada curva. Pulsa «Entrenar» para bajar θ por gradiente con la JSD y con W₁ a la vez."}
      controls={
        <>
          <Select label={en ? "Density shape" : "Forma de las densidades"} value={shape} options={(Object.keys(SHAPES) as Shape[]).map((k) => ({ value: k, label: en ? ({unif:'Uniform',tri:'Triangular',gauss:'Gaussian'} as Record<Shape,string>)[k] : SHAPES[k] }))} onChange={(k) => { setShape(k); setTrain(null); }} />
          <Slider label={en ? "Generator displacement θ" : "Desplazamiento θ del generador"} value={th} min={0} max={TMAX} step={0.05} onChange={(v) => { setTh(v); setTrain(null); setRunning(false); }} color={C_Q} />
          <Slider label={en ? "Half-width a" : "Semianchura a"} value={a} min={0.4} max={2} step={0.05} onChange={(v) => { setA(v); setTrain(null); }} />
          <Button variant="primary" onClick={start} disabled={running}>
            {en ? 'Train generator' : 'Entrenar el generador'}
          </Button>
        </>
      }
      readouts={
        <>
          <Readout label="JSD (bits)" value={fmt(J / LN2)} color={C_JS} emphasis />
          <Readout label="$\log 2 - \mathrm{JSD}$ (nats)" value={fmt(LN2 - J)} />
          <Readout label="$\partial\,\mathrm{JSD}/\partial\theta$ (nats)" value={fmt(dJ)} color={C_JS} />
          <Readout label={en ? "Total variation" : "Variación total"} value={fmt(TV)} />
          <Readout label="$W_1(P, Q_\theta)$" value={fmt(th, 2)} color={C_W} emphasis />
          <Readout label="$\partial W_1/\partial\theta$" value={th > 0 ? '1.000' : '0'} color={C_W} />
          {train && <Readout label={en ? "θ training with JSD" : "θ entrenando con JSD"} value={fth(train.j, 3)} color={C_JS} />}
          {train && <Readout label={en ? "θ training with $W_1$" : "θ entrenando con $W_1$"} value={fth(train.w, 3)} color={C_W} />}
          <Callout tone={status.tone}>
            <RichText text={status.text} />
          </Callout>
        </>
      }
    >
      <div style={panelTitle}>
        <RichText text={en ? "Data $p$ (solid) and generator $q_\\theta$ (dashed); training positions appear in separate panels below" : "Datos $p$ (continuo) y generador $q_\\theta$ (discontinuo); las posiciones durante el entrenamiento aparecen en paneles separados"} />
      </div>
      <Plot x={[X0, X1]} y={[0, yTop]} equal={false} height={narrow ? 165 : 185} xStep={1} grid="major" margin={{ bottom: 22, left: 30 }} ariaLabel={en ? "Data and generator densities" : "Densidades de los datos y del generador"}>
        <Region f={p} a={X0} b={X1} color={C_P} opacity={0.18} samples={440} />
        <Region f={(x) => q(x)} a={X0} b={X1} color={C_Q} opacity={0.18} samples={440} />
        <FunctionGraph f={p} color={C_P} width={2.25} samples={440} />
        <FunctionGraph f={(x) => q(x)} color={C_Q} width={2.25} dashed samples={440} />
      </Plot>
      {train && [{name:'JSD',theta:train.j,color:C_JS},{name:'W₁',theta:train.w,color:C_W}].map(item=><div key={item.name}>
        <div style={panelTitle}>{en ? `Generator during ${item.name} training` : `Generador durante el entrenamiento con ${item.name}`}</div>
        <Plot x={[X0, X1]} y={[0, yTop]} equal={false} height={narrow ? 145 : 165} xStep={1} grid="major" margin={{ bottom: 22, left: 30 }} ariaLabel={`${item.name}: ${en ? 'training density' : 'densidad durante entrenamiento'}`}>
          <FunctionGraph f={p} color={C_P} width={2.25} samples={440} />
          <FunctionGraph f={(x) => q(x,item.theta)} color={item.color} width={2} dashed samples={440} />
        </Plot>
      </div>)}
      <div style={panelTitle}>
        <RichText text={en ? "Optimal discriminator $D^*(x) = p/(p + q_\\theta)$" : "Discriminador óptimo $D^*(x) = p/(p + q_\\theta)$"} />
      </div>
      <Plot x={[X0, X1]} y={[-0.15, 1.2]} equal={false} height={narrow ? 84 : 92} grid={false} ticks={false} axes={false} margin={{ left: 30 }} ariaLabel={en ? "Optimal discriminator (1, ½ and 0 marked on left)" : "Discriminador óptimo (1, ½ y 0 marcados a la izquierda)"}>
        <Segment from={[X0, 0]} to={[X1, 0]} color="var(--viz-axis)" width={1} />
        <Segment from={[X0, 1]} to={[X1, 1]} color="var(--viz-grid)" width={1} dashed />
        <Segment from={[X0, 0.5]} to={[X1, 0.5]} color="var(--viz-grid)" width={1} dashed />
        <Curve points={dstar} color="var(--ink)" width={2.5} />
        <PlotText at={[X0, 1]} anchor="start" offset={[3, -7]} style={{ fontWeight: 400, fontSize: 10.5 }}>
          1
        </PlotText>
        <PlotText at={[X0, 0.5]} anchor="start" offset={[3, -7]} style={{ fontWeight: 400, fontSize: 10.5 }}>
          ½
        </PlotText>
        <PlotText at={[X0, 0]} anchor="start" offset={[3, -7]} style={{ fontWeight: 400, fontSize: 10.5 }}>
          0
        </PlotText>
      </Plot>
      <div style={{ display: 'grid', gridTemplateColumns: narrow ? 'minmax(0, 1fr)' : 'minmax(0, 1fr) minmax(0, 1fr)', gap: '0.5rem', marginTop: '0.35rem' }}>
        <div style={{ minWidth: 0 }}>
          <div style={panelTitle}>{en ? 'JSD (bits) and TV versus θ' : 'JSD (bits) y TV frente a θ'}</div>
          <Plot x={[0, TMAX]} y={[0, 1.15]} equal={false} height={narrow ? 170 : 190} xStep={1} yStep={0.25} grid="major" margin={{ left: 34, bottom: 20 }} ariaLabel={en ? "JSD and TV versus displacement" : "JSD y TV frente al desplazamiento"}>
            {/* la TV va encima y discontinua: con la forma uniforme coincide con la JSD en bits */}
            <Curve points={curves.J} color={C_JS} width={2.75} />
            <Curve points={curves.T} color={C_TV} width={1.5} dashed />
            <Segment from={tanJ[0]} to={tanJ[1]} color="var(--ink)" width={1.5} opacity={0.7} />
            <PointMark at={[th, J / LN2]} color={C_JS} r={5.5} />
            {train && <PointMark at={[train.j, jsd(shape, a, train.j) / LN2]} color={C_JS} r={5} hollow />}
          </Plot>
        </div>
        <div style={{ minWidth: 0 }}>
          <div style={panelTitle}>
            <RichText text={en ? "Wasserstein $W_1$ versus θ" : "Wasserstein $W_1$ frente a θ"} />
          </div>
          <Plot x={[0, TMAX]} y={[0, TMAX * 1.1]} equal={false} height={narrow ? 170 : 190} xStep={1} yStep={1} grid="major" margin={{ left: 24, bottom: 20 }} ariaLabel={en ? "Wasserstein distance versus displacement" : "Distancia de Wasserstein frente al desplazamiento"}>
            <FunctionGraph f={(t) => t} color={C_W} width={2.75} />
            <Segment from={[Math.max(0, th - 1), Math.max(0, th - 1)]} to={[Math.min(TMAX, th + 1), Math.min(TMAX, th + 1)]} color="var(--ink)" width={1.5} opacity={0.7} />
            <PointMark at={[th, th]} color={C_W} r={5.5} />
            {train && <PointMark at={[train.w, train.w]} color={C_W} r={5} hollow />}
          </Plot>
        </div>
      </div>
      <div style={{ marginTop: '0.35rem' }}>
        <Legend
          items={[
            { label: en ? 'data $p$ (solid)' : 'datos $p$ (continuo)', color: C_P, kind: 'line' },
            { label: en ? 'generator density (dashed)' : 'densidad del generador (discontinua)', color: C_Q, kind: 'dash' },
            { label: 'JSD', color: C_JS },
            { label: en ? 'total variation' : 'variación total', color: C_TV, kind: 'dash' },
            { label: '$W_1$', color: C_W },
          ]}
        />
      </div>
    </Widget>
  );
}
