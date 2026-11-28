import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Widget,
  Plot,
  Arrow,
  Draggable,
  Contours,
  Curve,
  PointMark,
  InfiniteLine,
  LineChart,
  Slider,
  Readout,
  Callout,
  Legend,
  RichText,
  Player,
  useStepper,
  useNarrow,
  ROLE,
  type Vec2,
} from '@/widgets/kit';
import { PlotText, fnum, px } from './lib';

/*
  Interactivo 2 de m06-l07: modos propios del error.
  Pregunta: ¿por qué el descenso por gradiente con paso fijo converge, oscila o explota según η, y por qué las direcciones
  de poca curvatura son las lentas?
  En f(x) = ½ xᵀAx el error e_k = x_k − x* se descompone en las autodirecciones: c_i(k) = (1 − ηλ_i)^k c_i(0). El lector
  mueve η, λ_1, λ_2 y el punto inicial; dos barras muestran las coordenadas c_1 y c_2 paso a paso (una cambia de signo en
  cada paso cuando ηλ > 1 y crece cuando ηλ > 2), el plano muestra el iterado como suma de las dos componentes y la
  gráfica logarítmica muestra rectas de pendiente ln|1 − ηλ_i|.
*/

const TH = Math.PI / 6;
const U1: Vec2 = [Math.cos(TH), Math.sin(TH)];
const U2: Vec2 = [-Math.sin(TH), Math.cos(TH)];
const K = 30;
const START = 6;
const X0: Vec2 = [0.886, 1.666]; // c = (1.6, 1.0) en la base propia
const dot = (a: Vec2, b: Vec2) => a[0] * b[0] + a[1] * b[1];

export default function EigenModeDecay({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const [lam1, setLam1] = useState(0.5);
  const [lam2, setLam2] = useState(5);
  const [eta, setEta] = useState(0.28);
  const [x0, setX0] = useState<Vec2>(X0);
  const st = useStepper(K + 1, { interval: 500 });
  const narrow = useNarrow();
  const k = st.step;
  useEffect(() => st.setStep(START), []); // eslint-disable-line react-hooks/exhaustive-deps

  const c0: Vec2 = [dot(x0, U1), dot(x0, U2)];
  const r1 = 1 - eta * lam1;
  const r2 = 1 - eta * lam2;
  const c1k = (j: number) => c0[0] * r1 ** j;
  const c2k = (j: number) => c0[1] * r2 ** j;
  const pt = (j: number): Vec2 => [c1k(j) * U1[0] + c2k(j) * U2[0], c1k(j) * U1[1] + c2k(j) * U2[1]];
  const path = useMemo(() => Array.from({ length: K + 1 }, (_, j) => pt(j)), [c0[0], c0[1], r1, r2]); // eslint-disable-line react-hooks/exhaustive-deps
  const f = useCallback((x: number, y: number) => 0.5 * (lam1 * (x * U1[0] + y * U1[1]) ** 2 + lam2 * (x * U2[0] + y * U2[1]) ** 2), [lam1, lam2]);
  const f0 = f(x0[0], x0[1]);
  const levels = useMemo(() => [0.02, 0.06, 0.14, 0.3, 0.55, 1, 1.7].map((t) => Math.max(t * f0, 1e-6)), [f0]);

  const rhoV = Math.max(Math.abs(r1), Math.abs(r2));
  const clipLog = (v: number) => Math.min(1e6, Math.max(1e-6, v));
  const sErr = (j: number) => Math.hypot(c1k(j), c2k(j));
  const series = useMemo(() => {
    const pts = (fn: (j: number) => number) => Array.from({ length: K + 1 }, (_, j) => [j, clipLog(Math.abs(fn(j)))] as [number, number]);
    return [
      { name: '$\\abs{c_1}$', points: pts(c1k), color: ROLE.e1 },
      { name: '$\\abs{c_2}$', points: pts(c2k), color: ROLE.e2 },
      { name: '$\\norm{\\vb{e}_k}$', points: pts(sErr), color: 'var(--ink-2)', dashed: true },
    ];
  }, [c0[0], c0[1], r1, r2]); // eslint-disable-line react-hooks/exhaustive-deps

  // barras
  const scale = 1.3 * Math.max(Math.abs(c0[0]), Math.abs(c0[1]), 0.2);
  const H = 52;
  const bar = (v: number) => Math.max(-H, Math.min(H, (v / scale) * H));
  const bars = [
    { x: 80, color: ROLE.e1, name: 'c₁', now: c1k(k), prev: k > 0 ? c1k(k - 1) : null },
    { x: 180, color: ROLE.e2, name: 'c₂', now: c2k(k), prev: k > 0 ? c2k(k - 1) : null },
  ];

  let tone: 'info' | 'good' | 'warn' = 'info';
  let msg: string;
  if (en) {
  if (eta * lam2 > 2) {
    tone = 'warn';
    msg = `$\\eta\\lambda_2 = ${fnum(eta * lam2, 3)} > 2$: the factor $1 - \\eta\\lambda_2 = ${fnum(r2, 3)}$ has magnitude greater than 1. The coordinate $c_2$ changes sign and grows at each step: gradient descent diverges.`;
  } else if (eta * lam2 > 1) {
    msg = `$1 < \\eta\\lambda_2 < 2$: $c_2$ changes sign at each step but shrinks (factor $${fnum(r2, 3)}$). This is zigzagging. ${
      Math.abs(r1) >= Math.abs(r2)
        ? `The slow mode, with factor $${fnum(r1, 3)}$, determines the overall rate.`
        : `Here $\\abs{1 - \\eta\\lambda_2} > \\abs{1 - \\eta\\lambda_1} = ${fnum(Math.abs(r1), 3)}$: the fast mode now limits convergence.`
    }`;
  } else if (Math.abs(r1) > 0.97) {
    msg = `Everything is stable, but the low-curvature mode shrinks by only ${fnum((1 - Math.abs(r1)) * 100, 2)} % per step. Increasing $\\eta$ speeds it up, but only until $\\eta$ approaches $2/\\lambda_2$, where the fast mode stops contracting.`;
  } else {
    tone = 'good';
    msg = `Both modes shrink without oscillating (factors $${fnum(r1, 3)}$ and $${fnum(r2, 3)}$). The slower one still determines the rate: $\\rho = ${fnum(rhoV, 3)}$.`;
  }
  } else {
  if (eta * lam2 > 2) {
    tone = 'warn';
    msg = `$\\eta\\lambda_2 = ${fnum(eta * lam2, 3)} > 2$: el factor $1 - \\eta\\lambda_2 = ${fnum(r2, 3)}$ tiene módulo mayor que 1. La coordenada $c_2$ cambia de signo y crece en cada paso: el descenso diverge.`;
  } else if (eta * lam2 > 1) {
    msg = `$1 < \\eta\\lambda_2 < 2$: $c_2$ cambia de signo en cada paso pero se encoge (factor $${fnum(r2, 3)}$). Es el zigzag. ${
      Math.abs(r1) >= Math.abs(r2)
        ? `El modo lento, con factor $${fnum(r1, 3)}$, manda la velocidad total.`
        : `Aquí $\\abs{1 - \\eta\\lambda_2} > \\abs{1 - \\eta\\lambda_1} = ${fnum(Math.abs(r1), 3)}$: ya es el modo rápido el que frena la convergencia.`
    }`;
  } else if (Math.abs(r1) > 0.97) {
    msg = `Todo es estable, pero el modo de curvatura baja se encoge solo un ${fnum((1 - Math.abs(r1)) * 100, 2)} % por paso. Subir $\\eta$ lo acelera, pero solo hasta que $\\eta$ se acerque a $2/\\lambda_2$, donde el modo rápido deja de contraerse.`;
  } else {
    tone = 'good';
    msg = `Los dos modos se encogen sin oscilar (factores $${fnum(r1, 3)}$ y $${fnum(r2, 3)}$). Aun así el más lento decide: $\\rho = ${fnum(rhoV, 3)}$.`;
  }
  }

  const plotH = narrow ? 250 : 320;
  const tip1: Vec2 = [c1k(k) * U1[0], c1k(k) * U1[1]];

  return (
    <Widget
      locale={locale}
      onReset={() => {
        setLam1(0.5);
        setLam2(5);
        setEta(0.28);
        setX0(X0);
        st.setPlaying(false);
        st.setStep(START);
      }}
      hint={en ? "Press play (or use the step buttons). Drag $\\eta$ from 0 to $2/\\lambda_2 = 0.4$ and beyond: watch $c_2$ change from decaying to oscillating and exploding." : "Pulsa reproducir (o avanza con los botones). Arrastra $\\eta$ de 0 a $2/\\lambda_2 = 0.4$ y más allá: mira cómo $c_2$ pasa de decaer a oscilar y a explotar."}
      controls={
        <>
          <Slider label="$\eta$" value={eta} min={0.01} max={0.6} step={0.005} onChange={setEta} format={(v) => fnum(v, 3)} color="var(--viz-1)" />
          <Slider label={en ? "$\\lambda_1$ (low curvature)" : "$\\lambda_1$ (curvatura baja)"} value={lam1} min={0.1} max={2} step={0.05} onChange={setLam1} format={(v) => fnum(v, 2)} color={ROLE.e1} />
          <Slider label={en ? "$\\lambda_2$ (high curvature)" : "$\\lambda_2$ (curvatura alta)"} value={lam2} min={2} max={10} step={0.1} onChange={setLam2} format={(v) => fnum(v, 2)} color={ROLE.e2} />
        </>
      }
      readouts={
        <>
          <Readout label="$1 - \eta\lambda_1$" value={fnum(r1, 3)} color={ROLE.e1} />
          <Readout label="$1 - \eta\lambda_2$" value={fnum(r2, 3)} color={ROLE.e2} />
          <Readout label="$\rho = \max_i \abs{1 - \eta\lambda_i}$" value={fnum(rhoV, 3)} emphasis />
          <Readout label={en ? "$1/\\lambda_2$ and $2/\\lambda_2$" : "$1/\\lambda_2$ y $2/\\lambda_2$"} value={`${fnum(1 / lam2, 3)} ${en ? 'and' : 'y'} ${fnum(2 / lam2, 3)}`} />
          <Readout label="$\kappa = \lambda_2/\lambda_1$" value={fnum(lam2 / lam1, 3)} />
          <Callout tone={tone}>
            <RichText text={msg} />
          </Callout>
        </>
      }
    >
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 280px), 1fr))', gap: '0.7rem' }}>
        <div style={{ minWidth: 0 }}>
          <Plot x={[-2.4, 2.4]} y={[-1.9, 1.9]} height={plotH} grid="major" xStep={1} yStep={1} ariaLabel={en ? "Quadratic contours, eigendirections and iterates" : "Curvas de nivel de la cuadrática, autodirecciones e iterados"}>
            <Contours f={f} levels={levels} color="var(--viz-4)" width={1.4} />
            <InfiniteLine point={[0, 0]} direction={U1} color={ROLE.e1} width={1.5} dashed />
            <InfiniteLine point={[0, 0]} direction={U2} color={ROLE.e2} width={1.5} dashed />
            <PlotText at={[2.15 * U1[0], 2.15 * U1[1]]} style={{ fill: ROLE.e1 }}>u₁</PlotText>
            <PlotText at={[1.75 * U2[0], 1.75 * U2[1]]} style={{ fill: ROLE.e2 }}>u₂</PlotText>
            <Curve points={path} color="var(--ink-3)" width={1.2} opacity={0.5} dashed />
            <Curve points={path.slice(0, k + 1)} color="var(--viz-8)" width={2} />
            {path.slice(0, k).map((p, i) => (
              <PointMark key={i} at={p} color="var(--viz-8)" r={2.6} />
            ))}
            <Arrow from={[0, 0]} to={tip1} color={ROLE.e1} width={2.5} />
            <Arrow from={tip1} to={pt(k)} color={ROLE.e2} width={2.5} />
            <PointMark at={pt(k)} color="var(--viz-8)" r={5.5} />
            <PointMark at={[0, 0]} color="var(--ink-2)" r={4} hollow />
            <Draggable value={x0} onChange={(p) => { setX0(p); st.setPlaying(false); }} color="var(--viz-1)" r={6.5} label="x_0" labelOffset={[0, -15]} name={en ? "initial error" : "error inicial"} />
          </Plot>
        </div>
        <div style={{ minWidth: 0, display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
          <svg viewBox="0 0 260 150" style={{ width: '100%', height: 150, display: 'block' }} role="img" aria-label={en ? "Bars showing error coordinates c1 and c2 in the eigendirections" : "Barras con las coordenadas c1 y c2 del error en las autodirecciones"}>
            <line x1={14} x2={246} y1={84} y2={84} stroke="var(--axis)" strokeWidth={1} />
            {bars.map((b) => {
              const h = bar(b.now);
              const clipped = Math.abs(b.now) > scale * 1.02 + 1e-9;
              const top = h >= 0 ? 84 - h : 84;
              const ph = b.prev === null ? 0 : bar(b.prev);
              return (
                <g key={b.name}>
                  {b.prev !== null && (
                    <rect x={px(b.x - 20)} y={px(ph >= 0 ? 84 - ph : 84)} width={40} height={px(Math.abs(ph))} fill="none" stroke={b.color} strokeWidth={1.2} strokeDasharray="3 3" opacity={0.7} />
                  )}
                  <rect x={px(b.x - 20)} y={px(top)} width={40} height={px(Math.abs(h))} fill={b.color} opacity={0.9} rx={2} />
                  {clipped && <path d={h > 0 ? `M${b.x - 8} 30 L${b.x} 22 L${b.x + 8} 30 Z` : `M${b.x - 8} 130 L${b.x} 138 L${b.x + 8} 130 Z`} fill="var(--viz-8)" />}
                  <text x={b.x} y={13} textAnchor="middle" style={{ fill: 'var(--ink-2)', fontSize: 12, fontWeight: 600, fontFamily: 'var(--font-sans)' }}>
                    {b.name}
                  </text>
                  <text x={b.x} y={px(h >= 0 ? Math.min(top - 5, 80) : Math.max(top + Math.abs(h) + 13, 98))} textAnchor="middle" style={{ fill: 'var(--ink)', fontSize: 11, fontVariantNumeric: 'tabular-nums', fontFamily: 'var(--font-sans)', fontWeight: 600 }}>
                    {fnum(b.now, 3)}
                  </text>
                </g>
              );
            })}
            <text x={130} y={147} textAnchor="middle" style={{ fill: 'var(--ink-3)', fontSize: 10.5, fontFamily: 'var(--font-sans)' }}>
              {`${en ? 'step' : 'paso'} k = ${k}`}
            </text>
          </svg>
          <LineChart series={series} x={{ label: en ? 'iteration k' : 'iteración k', domain: [0, K] }} y={{ label: en ? 'log scale' : 'escala log', log: true, domain: [1e-6, 1e6] }} height={narrow ? 170 : 190} marker={k} endDots={false} hover={false} />
        </div>
      </div>
      <div style={{ marginTop: '0.4rem' }}>
        <Player locale={locale} stepper={st} label={(s) => `${en ? 'step' : 'paso'} ${s}`} />
      </div>
      <div style={{ marginTop: '0.3rem' }}>
        <Legend
          items={[
            { label: en ? 'component along $\\vb{u}_1$ (low curvature)' : 'componente en $\\vb{u}_1$ (curvatura baja)', color: ROLE.e1, kind: 'arrow' },
            { label: en ? 'component along $\\vb{u}_2$ (high curvature)' : 'componente en $\\vb{u}_2$ (curvatura alta)', color: ROLE.e2, kind: 'arrow' },
            { label: en ? 'iterate $\\vb{x}_k$' : 'iterado $\\vb{x}_k$', color: 'var(--viz-8)', kind: 'dot' },
          ]}
        />
      </div>
    </Widget>
  );
}
