import type { Locale } from '@/lib/i18n';
import { useCallback, useEffect, useRef, useState, type PointerEvent as RPE } from 'react';
import { Widget, Slider, Button, Readout, Callout, RichText, Legend, useAnimationFrame } from '@/widgets/kit';
import { Mlp, contrastiveGrad, now, p2, num, minus, panelTitle, SvgText, useNarrow, useWidth, scaleOf, linearTicks, rng } from './lib';

/*
  Interactivo «Entrenar sobre la esfera» de m12-l22.
  Pregunta: ¿qué hacen el alineamiento y los negativos con las representaciones sobre S²?
  Modelo (explícito y comprobable): 120 puntos del plano en 6 grupos gaussianos (20 por grupo) sobre un anillo; un codificador
  MLP 2 → 32 (tanh) → 3 con salida normalizada, entrenado con minilotes de 32 instancias (64 vistas). Cada vista es x + σ·ε con ε
  normal. Pérdida desacoplada con peso β sobre los negativos: L_a = −z_a·z_p/τ + β log Σ_negativos e^{z_a·z_k/τ} (β = 0 es solo
  alineamiento; β = 1 es el NT-Xent sin el positivo en el denominador). Optimización por descenso con gradiente exacto (retropropagación a mano).
  Métricas de Wang e Isola con t = 2 sobre los 120 puntos: alineamiento = E‖z(x + σε) − z(x + σε′)‖² con ruidos fijos,
  uniformidad = log E e^{−2‖z − z′‖²} sobre los pares de puntos distintos. Mínimo teórico de la uniformidad sobre S² con t = 2:
  log((1 − e⁻⁸)/8) = −2.080.
*/

const C = 6;
const PER = 20;
const NPTS = C * PER;
const B = 32;
const MAX_STEPS = 9000;
const UNIF_MIN = Math.log((1 - Math.exp(-8)) / 8);
const COLORS = ['var(--viz-1)', 'var(--viz-2)', 'var(--viz-3)', 'var(--viz-5)', 'var(--viz-7)', 'var(--viz-8)'];

function makeData() {
  const g = rng(3);
  const X = new Float64Array(NPTS * 2);
  const lab = new Int32Array(NPTS);
  for (let c = 0; c < C; c++) {
    const a = (2 * Math.PI * c) / C;
    for (let i = 0; i < PER; i++) {
      const k = c * PER + i;
      X[2 * k] = 1.7 * Math.cos(a) + 0.45 * g.normal();
      X[2 * k + 1] = 1.7 * Math.sin(a) + 0.45 * g.normal();
      lab[k] = c;
    }
  }
  const e1 = Float64Array.from({ length: NPTS * 2 }, () => g.normal());
  const e2 = Float64Array.from({ length: NPTS * 2 }, () => g.normal());
  return { X, lab, e1, e2 };
}
const DATA = makeData();

interface Metrics {
  step: number;
  align: number;
  unif: number;
  meanNorm: number;
  knn: number;
}

function measure(net: Mlp, sigma: number, step: number): Metrics {
  const { X, lab, e1, e2 } = DATA;
  const v1 = new Float64Array(NPTS * 2);
  const v2 = new Float64Array(NPTS * 2);
  for (let i = 0; i < NPTS * 2; i++) {
    v1[i] = X[i] + sigma * e1[i];
    v2[i] = X[i] + sigma * e2[i];
  }
  const z1 = net.embed(v1, NPTS);
  const z2 = net.embed(v2, NPTS);
  let align = 0;
  for (let i = 0; i < NPTS; i++) {
    let s = 0;
    for (let o = 0; o < 3; o++) s += (z1[3 * i + o] - z2[3 * i + o]) ** 2;
    align += s / NPTS;
  }
  const Z = net.embed(X, NPTS);
  let ex = 0;
  let cnt = 0;
  const mean = [0, 0, 0];
  for (let i = 0; i < NPTS; i++) {
    for (let o = 0; o < 3; o++) mean[o] += Z[3 * i + o] / NPTS;
    for (let j = i + 1; j < NPTS; j++) {
      let s = 0;
      for (let o = 0; o < 3; o++) s += (Z[3 * i + o] - Z[3 * j + o]) ** 2;
      ex += Math.exp(-2 * s);
      cnt++;
    }
  }
  // exactitud de 5 vecinos más próximos (en la esfera) para recuperar el grupo
  let ok = 0;
  for (let i = 0; i < NPTS; i++) {
    const d: [number, number][] = [];
    for (let j = 0; j < NPTS; j++) {
      if (j === i) continue;
      let s = 0;
      for (let o = 0; o < 3; o++) s += (Z[3 * i + o] - Z[3 * j + o]) ** 2;
      d.push([s, lab[j]]);
    }
    d.sort((p, q) => p[0] - q[0]);
    const votes = new Array(C).fill(0);
    for (let k = 0; k < 5; k++) votes[d[k][1]]++;
    let best = 0;
    for (let c = 1; c < C; c++) if (votes[c] > votes[best]) best = c;
    if (best === lab[i]) ok++;
  }
  return { step, align, unif: Math.log(ex / cnt), meanNorm: Math.hypot(mean[0], mean[1], mean[2]), knn: ok / NPTS };
}

const INIT = { lt: Math.log10(0.3), beta: 1, sigma: 0.25 };

export default function HypersphereTraining({ locale = 'es' }: { locale?: Locale }) {
  const en = locale === 'en';
  const narrow = useNarrow();
  const [ref, w] = useWidth<HTMLDivElement>(520, 260);
  const [lt, setLt] = useState(INIT.lt);
  const [beta, setBeta] = useState(INIT.beta);
  const [sigma, setSigma] = useState(INIT.sigma);
  const [running, setRunning] = useState(false);
  const [yaw, setYaw] = useState(0.6);
  const [, setTick] = useState(0);
  const tau = 10 ** lt;

  const netRef = useRef<Mlp>(new Mlp(2, 32, 3, 7));
  const stepRef = useRef(0);
  const gen = useRef(rng(21));
  const hist = useRef<Metrics[]>([measure(netRef.current, INIT.sigma, 0)]);
  const par = useRef({ tau, beta, sigma });
  par.current = { tau, beta, sigma };
  const drag = useRef<{ x: number; yaw: number } | null>(null);

  const trainSteps = useCallback((budgetMs: number) => {
    const t0 = now();
    const net = netRef.current;
    const { X } = DATA;
    const M = 2 * B;
    while (now() - t0 < budgetMs && stepRef.current < MAX_STEPS) {
      const { tau: ta, beta: be, sigma: sg } = par.current;
      // minilote sin reemplazo (barajado parcial de Fisher-Yates)
      const idx = Array.from({ length: NPTS }, (_, i) => i);
      for (let i = 0; i < B; i++) {
        const j = i + Math.floor(gen.current.uniform() * (NPTS - i));
        [idx[i], idx[j]] = [idx[j], idx[i]];
      }
      const V = new Float64Array(M * 2);
      for (let i = 0; i < B; i++) {
        for (let o = 0; o < 2; o++) {
          const x = X[2 * idx[i] + o];
          V[2 * i + o] = x + sg * gen.current.normal();
          V[2 * (i + B) + o] = x + sg * gen.current.normal();
        }
      }
      const f = net.forward(V, M);
      const { dZ } = contrastiveGrad(f.Z, M, 3, ta, be, true);
      net.backward(V, M, f, dZ, 0.3);
      stepRef.current++;
      if (stepRef.current % 40 === 0) hist.current.push(measure(net, sg, stepRef.current));
    }
    if (stepRef.current >= MAX_STEPS) setRunning(false);
  }, []);

  useAnimationFrame(() => {
    trainSteps(9);
    setTick((t) => t + 1);
  }, running);

  // autoarranque: el estado inicial ya enseña algo (unos cientos de pasos con los valores por defecto)
  useEffect(() => {
    trainSteps(250);
    setTick((t) => t + 1);
    setRunning(true);
  }, [trainSteps]);

  const restart = () => {
    netRef.current = new Mlp(2, 32, 3, 7);
    stepRef.current = 0;
    gen.current = rng(21);
    hist.current = [measure(netRef.current, par.current.sigma, 0)];
    setTick((t) => t + 1);
  };
  const reset = () => {
    setLt(INIT.lt);
    setBeta(INIT.beta);
    setSigma(INIT.sigma);
    par.current = { tau: 10 ** INIT.lt, beta: INIT.beta, sigma: INIT.sigma };
    restart();
    setRunning(true);
  };

  // vista de las incrustaciones (puntos limpios y una vista con ruido fijo)
  const Z = netRef.current.embed(DATA.X, NPTS);
  const V1 = new Float64Array(NPTS * 2);
  for (let i = 0; i < NPTS * 2; i++) V1[i] = DATA.X[i] + sigma * DATA.e1[i];
  const Z1 = netRef.current.embed(V1, NPTS);

  const cur = measure(netRef.current, sigma, stepRef.current);
  const collapsed = cur.meanNorm > 0.9;

  // proyección ortográfica con giro (yaw) e inclinación fija
  const pitch = 0.42;
  const cy_ = Math.cos(yaw);
  const sy_ = Math.sin(yaw);
  const cp = Math.cos(pitch);
  const sp = Math.sin(pitch);
  const proj = (x: number, y: number, z: number) => {
    const px = x * cy_ - y * sy_;
    const dep = x * sy_ + y * cy_;
    const sv = z * cp - dep * sp;
    const sd = z * sp + dep * cp;
    return { px, sv, sd };
  };
  const W = Math.max(240, w);
  const H = narrow ? 300 : 340;
  const R = Math.min(W, H) / 2 - 12;
  const cx = W / 2;
  const cyy = H / 2;
  const items = Array.from({ length: NPTS }, (_, i) => {
    const a = proj(Z[3 * i], Z[3 * i + 1], Z[3 * i + 2]);
    const b = proj(Z1[3 * i], Z1[3 * i + 1], Z1[3 * i + 2]);
    return { i, a, b };
  }).sort((p, q) => p.a.sd - q.a.sd);

  // círculos máximos de referencia
  const ring = (fn: (t: number) => [number, number, number]) => {
    const pts: string[] = [];
    for (let k = 0; k <= 72; k++) {
      const [x, y, z] = fn((2 * Math.PI * k) / 72);
      const q = proj(x, y, z);
      pts.push(`${p2(cx + R * q.px)},${p2(cyy - R * q.sv)}`);
    }
    return pts.join(' ');
  };

  // panel de trayectoria (uniformidad, alineamiento)
  const TW = W;
  const TH = narrow ? 150 : 170;
  const m = { l: 40, r: 14, t: 10, b: 30 };
  const hs = hist.current;
  const aMax = Math.max(0.3, ...hs.map((q) => q.align)) * 1.1;
  const sx = scaleOf(-2.4, 0.1, m.l, TW - m.r);
  const sy = scaleOf(0, aMax, TH - m.b, m.t);
  const path = hs.map((q) => `${sx(q.unif)},${sy(q.align)}`).join(' ');
  const xt = linearTicks(-2.4, 0.1, 5);
  const yt = linearTicks(0, aMax, 3);

  const onDown = (e: RPE<SVGSVGElement>) => {
    drag.current = { x: e.clientX, yaw };
    (e.currentTarget as SVGSVGElement).setPointerCapture(e.pointerId);
  };
  const onMove = (e: RPE<SVGSVGElement>) => {
    if (!drag.current) return;
    setYaw(drag.current.yaw + (e.clientX - drag.current.x) * 0.012);
  };
  const onUp = () => {
    drag.current = null;
  };

  return (
    <Widget locale={locale}
      onReset={reset}
      hint={en ? "Drag to rotate the sphere. While it trains, change $\\tau$, the negative weight, or the augmentation size. Set the negative weight to 0 to see collapse." : "Arrastra la esfera para girarla. Cambia $\\tau$, el peso de los negativos o el tamaño del aumento mientras entrena: pon el peso de los negativos en 0 y mira cómo colapsa."}
      controls={
        <>
          <Slider label={en ? "Temperature $\\tau$" : "Temperatura $\\tau$"} value={lt} min={Math.log10(0.05)} max={0} step={0.01} onChange={setLt} format={(v) => num(10 ** v, 3)} />
          <Slider label={en ? "Negative weight $\\beta$" : "Peso de los negativos $\\beta$"} value={beta} min={0} max={1.5} step={0.05} onChange={setBeta} format={(v) => num(v, 2)} />
          <Slider label={en ? "Augmentation size $\\sigma$" : "Tamaño del aumento $\\sigma$"} value={sigma} min={0.05} max={0.5} step={0.01} onChange={setSigma} format={(v) => num(v, 2)} />
          <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
            <Button variant="primary" onClick={() => setRunning((r) => !r)} disabled={stepRef.current >= MAX_STEPS && !running}>
              {running ? (en ? "Pause" : 'Pausa') : (en ? "Train" : 'Entrenar')}
            </Button>
            <Button onClick={() => { restart(); setRunning(true); }}>{en ? 'Reset network' : 'Reiniciar red'}</Button>
          </div>
        </>
      }
      readouts={
        <>
          <Readout label={en ? "Training steps" : "Pasos de entrenamiento"} value={`${stepRef.current}`} />
          <Readout label={en ? "Alignment $\\mathbb{E}\\|z - z'\\|^2$" : "Alineamiento $\\mathbb{E}\\|z - z'\\|^2$"} value={num(cur.align, 3)} emphasis />
          <Readout label={en ? "Uniformity (population reference $-2.080$)" : "Uniformidad (referencia poblacional $-2.080$)"} value={minus(num(cur.unif, 3))} emphasis />
          <Readout label={en ? "Mean norm $\\|\\bar z\\|$ (1 = collapse)" : "Norma de la media $\\|\\bar z\\|$ (1 = colapso)"} value={num(cur.meanNorm, 3)} />
          <Readout label={en ? "Group recovered by 5 nearest neighbors" : "Grupo recuperado por 5 vecinos"} value={`${num(100 * cur.knn, 1)} %`} />
          {collapsed && (
            <Callout tone="warn">
              <RichText text={en ? "Collapse: every point lies in the same part of the sphere. Alignment is nearly 0, and the representation distinguishes nothing." : "Colapso: todos los puntos están en la misma región de la esfera. El alineamiento es casi 0, pero la representación no distingue nada."} />
            </Callout>
          )}
        </>
      }
    >
      <div ref={ref} style={{ minWidth: 0 }}>
        <svg
          viewBox={`0 0 ${W} ${H}`}
          width={W}
          height={H}
          role="img"
          aria-label={en ? "All 120 embeddings on the unit sphere, colored by group" : "Las 120 incrustaciones sobre la esfera unidad, coloreadas por grupo"}
          style={{ display: 'block', maxWidth: '100%', touchAction: 'pan-y', cursor: 'grab' }}
          onPointerDown={onDown}
          onPointerMove={onMove}
          onPointerUp={onUp}
          onPointerCancel={onUp}
        >
          <circle cx={p2(cx)} cy={p2(cyy)} r={p2(R)} fill="var(--viz-surface)" stroke="var(--viz-axis)" strokeWidth={1.25} />
          <polyline points={ring((t) => [Math.cos(t), Math.sin(t), 0])} fill="none" stroke="var(--viz-grid)" strokeWidth={1} />
          <polyline points={ring((t) => [Math.cos(t), 0, Math.sin(t)])} fill="none" stroke="var(--viz-grid)" strokeWidth={1} />
          <polyline points={ring((t) => [0, Math.cos(t), Math.sin(t)])} fill="none" stroke="var(--viz-grid)" strokeWidth={1} />
          {items.map(({ i, a, b }) => {
            const front = a.sd >= 0;
            return (
              <line
                key={`l${i}`}
                x1={p2(cx + R * a.px)}
                y1={p2(cyy - R * a.sv)}
                x2={p2(cx + R * b.px)}
                y2={p2(cyy - R * b.sv)}
                stroke={COLORS[DATA.lab[i]]}
                strokeWidth={1}
                opacity={front ? 0.55 : 0.2}
              />
            );
          })}
          {items.map(({ i, a }) => {
            const front = a.sd >= 0;
            return (
              <circle
                key={i}
                cx={p2(cx + R * a.px)}
                cy={p2(cyy - R * a.sv)}
                r={front ? 4.2 : 3}
                fill={COLORS[DATA.lab[i]]}
                opacity={front ? 0.95 : 0.35}
                stroke={front ? 'var(--viz-surface)' : 'none'}
                strokeWidth={1}
              />
            );
          })}
        </svg>
        <Legend
          items={[
            ...COLORS.map((c, k) => ({ label: (en ? `group ${k + 1}` : `grupo ${k + 1}`), color: c, kind: 'dot' as const })),
            { label: (en ? "segment from $z(x)$ to $z$ of an augmented view" : 'segmento: de $z(x)$ a $z$ de una vista aumentada'), color: 'var(--ink-2)', kind: 'line' as const },
          ]}
        />
        <div style={{ ...panelTitle, marginTop: '0.5rem' }}>
          <RichText text={en ? "Training trajectory with uniformity on the horizontal axis and alignment on the vertical. The lower left is the target. The lower right is collapse." : "Trayectoria del entrenamiento: uniformidad (abscisa) y alineamiento (ordenada). La esquina inferior izquierda es el objetivo; la inferior derecha, el colapso."} />
        </div>
        <svg viewBox={`0 0 ${TW} ${TH}`} width={TW} height={TH} role="img" aria-label={en ? "Alignment and uniformity trajectory during training" : "Trayectoria del alineamiento y la uniformidad durante el entrenamiento"} style={{ display: 'block', maxWidth: '100%' }}>
          {xt.map((t) => (
            <g key={`x${t.v}`}>
              <line x1={sx(t.v)} x2={sx(t.v)} y1={m.t} y2={TH - m.b} stroke="var(--viz-grid)" />
              <SvgText x={sx(t.v)} y={TH - m.b + 14} anchor="middle" size={10} weight={500}>{t.label}</SvgText>
            </g>
          ))}
          {yt.map((t) => (
            <g key={`y${t.v}`}>
              <line x1={m.l} x2={TW - m.r} y1={sy(t.v)} y2={sy(t.v)} stroke="var(--viz-grid)" />
              <SvgText x={m.l - 5} y={sy(t.v) + 3} anchor="end" size={10} weight={500}>{t.label}</SvgText>
            </g>
          ))}
          <line x1={sx(UNIF_MIN)} x2={sx(UNIF_MIN)} y1={m.t} y2={TH - m.b} stroke="var(--ink-3)" strokeDasharray="4 3" />
          <SvgText x={sx(UNIF_MIN) + 4} y={m.t + 10} size={10} weight={500} color="var(--ink-2)">{en ? 'uniform' : 'uniforme'}</SvgText>
          <SvgText x={TW - m.r - 2} y={TH - m.b - 5} anchor="end" size={10} weight={500} color="var(--ink-2)">{en ? 'collapse' : 'colapso'}</SvgText>
          <polyline points={path} fill="none" stroke="var(--viz-1)" strokeWidth={2} strokeLinejoin="round" />
          <circle cx={sx(hs[0].unif)} cy={sy(hs[0].align)} r={3.5} fill="none" stroke="var(--viz-1)" strokeWidth={1.5} />
          <circle cx={sx(cur.unif)} cy={sy(cur.align)} r={5} fill="var(--viz-1)" stroke="var(--viz-surface)" strokeWidth={2} />
          <SvgText x={(m.l + TW - m.r) / 2} y={TH - 3} anchor="middle" size={10} weight={500}>{en ? 'uniformity (lower is better)' : 'uniformidad (menor es mejor)'}</SvgText>
        </svg>
      </div>
    </Widget>
  );
}
