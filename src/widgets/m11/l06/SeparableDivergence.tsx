import { useMemo, useState } from 'react';
import {
  Widget,
  Plot,
  Arrow,
  InfiniteLine,
  PointMark,
  Slider,
  Toggle,
  Readout,
  Callout,
  RichText,
  Legend,
  LineChart,
  Player,
  useStepper,
  useNarrow,
  num,
} from '@/widgets/kit';
import { SEP_X, SEP_S, maxMarginDir, lmax2, type Pt } from './lib';

/*
  Interactivo 2 de m11-l06: datos separables y la norma de w hacia infinito.
  Pregunta: ¿qué hace el descenso por gradiente cuando el MLE no existe?
  Los 20 puntos de la celda «Datos separables: el descenso por gradiente y el margen máximo» (separables por una
  recta que pasa por el origen; modelo homogéneo sin término independiente). Descenso por gradiente sobre la pérdida
  logística media con paso η = 1/L, L = λmax(XᵀX)/(4n), desde w = 0, hasta 10⁵ iteraciones. Se muestran
  instantáneas en tiempos espaciados logarítmicamente: la norma crece como ‖ŵ‖ ln t (Soudry et al., 2018) y el
  ángulo con el vector de margen máximo ŵ (gris) tiende a 0 muy despacio. Con L2 (λ/2)‖w‖² la iteración converge a un
  w finito cuya dirección no es exactamente la de ŵ.
*/

const T_MAX = 100000;
const CKPTS: number[] = (() => {
  const s = new Set<number>();
  for (let k = 0; k <= 60; k++) s.add(Math.round(10 ** (k / 12)));
  return [...s].sort((a, b) => a - b);
})();

function runGd(lam: number) {
  const n = SEP_X.length;
  let a = 0;
  let bb = 0;
  let c = 0;
  for (const p of SEP_X) {
    a += p[0] * p[0];
    bb += p[0] * p[1];
    c += p[1] * p[1];
  }
  const L = lmax2(a / n, bb / n, c / n) / 4 + lam;
  const eta = 1 / L;
  const Z = SEP_X.map((p, i) => [SEP_S[i] * p[0], SEP_S[i] * p[1]] as Pt);
  let w: Pt = [0, 0];
  const snaps: { t: number; w: Pt; loss: number }[] = [];
  let k = 0;
  for (let t = 1; t <= T_MAX; t++) {
    let g0 = 0;
    let g1 = 0;
    for (const z of Z) {
      const m = w[0] * z[0] + w[1] * z[1];
      const q = m >= 0 ? Math.exp(-m) / (1 + Math.exp(-m)) : 1 / (1 + Math.exp(m)); // σ(−m)
      g0 -= q * z[0];
      g1 -= q * z[1];
    }
    w = [w[0] - eta * (g0 / n + lam * w[0]), w[1] - eta * (g1 / n + lam * w[1])];
    if (t === CKPTS[k]) {
      let loss = 0;
      for (const z of Z) {
        const m = w[0] * z[0] + w[1] * z[1];
        loss += m > 0 ? Math.log1p(Math.exp(-m)) : -m + Math.log1p(Math.exp(m));
      }
      snaps.push({ t, w, loss: loss / n });
      k++;
    }
  }
  return { snaps, eta };
}

const ang = (u: Pt, v: Pt) => (Math.acos(Math.min(1, Math.max(-1, (u[0] * v[0] + u[1] * v[1]) / (Math.hypot(...u) * Math.hypot(...v))))) * 180) / Math.PI;

export default function SeparableDivergence({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const narrow = useNarrow();
  const [l2, setL2] = useState(false);
  const [lam, setLam] = useState(0.002);
  const stepper = useStepper(CKPTS.length, { interval: 160, startAtEnd: true });
  const k = stepper.step;

  const mm = useMemo(() => maxMarginDir(SEP_X, SEP_S), []);
  const wHat: Pt = [mm.u[0] / mm.gamma, mm.u[1] / mm.gamma];
  const nHat = 1 / mm.gamma;
  const free = useMemo(() => runGd(0), []);
  const reg = useMemo(() => (l2 ? runGd(lam) : null), [l2, lam]);
  const run = reg ?? free;
  const snap = run.snaps[k];
  const wt = snap.w;
  const nw = Math.hypot(...wt);
  const angle = ang(wt, mm.u);
  let margin = Infinity;
  SEP_X.forEach((p, i) => (margin = Math.min(margin, (SEP_S[i] * (wt[0] * p[0] + wt[1] * p[1])) / nw)));

  // pendiente medida de ‖w‖ frente a ln t entre la instantánea actual y la de un factor ~10 antes
  const j = Math.max(0, k - 12);
  const slope = k > 0 ? (nw - Math.hypot(...run.snaps[j].w)) / Math.log(snap.t / run.snaps[j].t) : NaN;

  const normSeries = (r: typeof free, name: string, color: string, dashed = false) => ({
    name,
    color,
    dashed,
    points: r.snaps.map((s) => [s.t, Math.hypot(...s.w)] as [number, number]),
  });
  const angSeries = (r: typeof free, name: string, color: string, dashed = false) => ({
    name,
    color,
    dashed,
    points: r.snaps.map((s) => [s.t, Math.max(1e-3, ang(s.w, mm.u))] as [number, number]),
  });
  const pred: [number, number][] = CKPTS.filter((t) => t >= 10).map((t) => [t, nHat * Math.log(t)]);

  const unitW: Pt = [wt[0] / nw, wt[1] / nw];
  const R = 3.1;

  return (
    <Widget
      layout="bottom"
      onReset={() => {
        setL2(false);
        setLam(0.002);
        stepper.setPlaying(false);
        stepper.setStep(CKPTS.length - 1);
      }}
      hint={en ? "Press play: time advances logarithmically to 10⁵ iterations. Then enable the L2 penalty." : "Pulsa reproducir: el tiempo avanza en escala logarítmica hasta 10⁵ iteraciones. Después activa la penalización L2."}
      controls={
        <>
          <Player stepper={stepper} label={(s) => `t = ${CKPTS[s].toLocaleString(en ? 'en-US' : 'es-ES')}`} />
          <Toggle label={en ? "L2 penalty $\\tfrac{\\lambda}{2}\\norm{\\vb{w}}^2$" : "Penalización L2 $\\tfrac{\\lambda}{2}\\norm{\\vb{w}}^2$"} checked={l2} onChange={setL2} color="var(--viz-3)" />
          <Slider label="$\lambda$" value={lam} min={0.0005} max={0.05} step={0.0005} disabled={!l2} color="var(--viz-3)" format={(v) => num(v, 4)} onChange={setLam} />
        </>
      }
      readouts={
        <>
          <Readout label={en ? "Iteration $t$" : "Iteración $t$"} value={snap.t.toLocaleString(en ? 'en-US' : 'es-ES')} />
          <Readout label="$\norm{\vb{w}_t}$" value={num(nw, 2)} emphasis />
          <Readout label={en ? "Angle between $\\vb{w}_t$ and $\\hat{\\vb{w}}$" : "Ángulo entre $\\vb{w}_t$ y $\\hat{\\vb{w}}$"} value={`${num(angle, 2)}°`} />
          <Readout label={en ? "Mean loss" : "Pérdida media"} value={snap.loss < 1e-3 ? snap.loss.toExponential(1).replace('-', '−') : num(snap.loss, 4)} />
          <Readout label={en ? "Margin of $\\vb{w}_t$ and maximum $\\gamma$" : "Margen de $\\vb{w}_t$ y el máximo $\\gamma$"} value={`${num(margin, 3)} ${en ? 'and' : 'y'} ${num(mm.gamma, 3)}`} />
          {!l2 && k >= 12 && <Readout label={en ? "$\\Delta\\norm{\\vb{w}}/\\Delta\\ln t$ and $\\norm{\\hat{\\vb{w}}} = 1/\\gamma$" : "$\\Delta\\norm{\\vb{w}}/\\Delta\\ln t$ y $\\norm{\\hat{\\vb{w}}} = 1/\\gamma$"} value={`${num(slope, 2)} ${en ? 'and' : 'y'} ${num(nHat, 2)}`} />}
          <Callout tone={l2 ? 'good' : 'warn'}>
            <RichText
              text={
                l2
                  ? (en ? `With $\\lambda = ${num(lam, 4)}$ the iteration stops at a finite $\\vb{w}$: the angle to $\\hat{\\vb{w}}$ stops decreasing.` : `Con $\\lambda = ${num(lam, 4)}$ la iteración se detiene en un $\\vb{w}$ finito: el ángulo con $\\hat{\\vb{w}}$ deja de bajar.`)
                  : (en ? 'Without a penalty loss approaches 0 without reaching it: $\\norm{\\vb{w}_t}$ grows like $\\norm{\\hat{\\vb{w}}}\\ln t$ and direction approaches $\\hat{\\vb{w}}$ with error $O(1/\\ln t)$.' : 'Sin penalización la pérdida tiende a 0 sin alcanzarlo: $\\norm{\\vb{w}_t}$ crece como $\\norm{\\hat{\\vb{w}}}\\ln t$ y la dirección se acerca a $\\hat{\\vb{w}}$ con error $O(1/\\ln t)$.')
              }
            />
          </Callout>
        </>
      }
    >
      <div style={{ display: 'grid', gridTemplateColumns: narrow ? 'minmax(0, 1fr)' : 'minmax(0, 0.85fr) minmax(0, 1.15fr)', gap: '0.75rem', alignItems: 'center' }}>
        <div style={{ minWidth: 0 }}>
          <Plot x={[-R, R]} y={[-R, R]} grid="major" xStep={1} yStep={1} height={narrow ? 300 : 330} ariaLabel={en ? "Separable points, current gradient-descent boundary and maximum-margin boundary" : "Puntos separables, frontera actual del descenso por gradiente y frontera de margen máximo"}>
            <InfiniteLine point={[0, 0]} direction={[-mm.u[1], mm.u[0]]} color="var(--ink-3)" width={2} dashed />
            <InfiniteLine point={[mm.u[0] * mm.gamma, mm.u[1] * mm.gamma]} direction={[-mm.u[1], mm.u[0]]} color="var(--ink-3)" width={1} opacity={0.5} dashed />
            <InfiniteLine point={[-mm.u[0] * mm.gamma, -mm.u[1] * mm.gamma]} direction={[-mm.u[1], mm.u[0]]} color="var(--ink-3)" width={1} opacity={0.5} dashed />
            <InfiniteLine point={[0, 0]} direction={[-unitW[1], unitW[0]]} color="var(--viz-5)" width={2.5} />
            {SEP_X.map((p, i) => (
              <PointMark key={i} at={p} color={SEP_S[i] > 0 ? 'var(--viz-2)' : 'var(--viz-1)'} r={4.5} />
            ))}
            <Arrow to={[unitW[0] * 1.6, unitW[1] * 1.6]} color="var(--viz-5)" width={2.5} label="\vb{w}_t / \norm{\vb{w}_t}" labelOffset={[6, -18]} />
          </Plot>
        </div>
        <div style={{ minWidth: 0 }}>
          <LineChart
            height={narrow ? 180 : 165}
            marker={snap.t}
            endDots={false}
            series={[
              normSeries(free, (en ? 'unpenalized' : 'sin penalizar'), 'var(--viz-5)'),
              ...(reg ? [normSeries(reg, `L2, λ = ${num(lam, 4)}`, 'var(--viz-3)')] : []),
              { name: '‖ŵ‖ ln t', points: pred, color: 'var(--ink-3)', dashed: true },
            ]}
            x={{ label: en ? 'iteration t' : 'iteración t', log: true, domain: [1, T_MAX] }}
            y={{ label: '‖w_t‖', domain: [0, 21] }}
          />
          <LineChart
            height={narrow ? 180 : 165}
            marker={snap.t}
            endDots={false}
            series={[angSeries(free, (en ? 'unpenalized' : 'sin penalizar'), 'var(--viz-5)'), ...(reg ? [angSeries(reg, `L2, λ = ${num(lam, 4)}`, 'var(--viz-3)')] : [])]}
            x={{ label: en ? 'iteration t' : 'iteración t', log: true, domain: [1, T_MAX] }}
            y={{ label: en ? 'angle to ŵ (degrees)' : 'ángulo con ŵ (grados)', log: true, domain: [0.5, 60] }}
          />
        </div>
      </div>
      <div style={{ marginTop: '0.4rem' }}>
        <Legend
          items={[
            { label: en ? 'class $+1$' : 'clase $+1$', color: 'var(--viz-2)', kind: 'dot' },
            { label: en ? 'class $-1$' : 'clase $-1$', color: 'var(--viz-1)', kind: 'dot' },
            { label: en ? 'boundary of $\\vb{w}_t$' : 'frontera de $\\vb{w}_t$', color: 'var(--viz-5)', kind: 'line' },
            { label: en ? 'maximum margin $\\hat{\\vb{w}}$ and its margins' : 'margen máximo $\\hat{\\vb{w}}$ y sus márgenes', color: 'var(--ink-3)', kind: 'dash' },
          ]}
        />
      </div>
    </Widget>
  );
}
