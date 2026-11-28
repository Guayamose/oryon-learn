import { useMemo, useRef, useState } from 'react';
import {
  Widget,
  Plot,
  Arrow,
  Draggable,
  Curve,
  InfiniteLine,
  FunctionGraph,
  Segment,
  Polygon,
  PointMark,
  MatrixInput,
  Readout,
  Select,
  Toggle,
  Button,
  Callout,
  Legend,
  LiveTex,
  RichText,
  ControlGroup,
  useAnimationFrame,
  useNarrow,
  usePlot,
  rng,
  ROLE,
  type Mat2,
  type Vec2,
} from '@/widgets/kit';
import { eigReal, num, tn, px, mv, tr2, det2m, expm2, matrixFromTD, classify, ClientOnly, PlotText, prefersReducedMotion, unit } from './lib';

/*
  Interactivo 1 de m03-l17: el plano traza-determinante.
  Pregunta: ¿qué dice (tr A, det A) del retrato de fases de x' = Ax?
  El lector arrastra un punto en el plano (τ, δ), o edita A, y el retrato se redibuja con trayectorias exactas
  (x(t) = e^{tA} x₀, hacia delante y hacia atrás), las rectas propias y flechas del sentido. La parábola τ² = 4δ
  separa nodos de focos, el semiplano δ < 0 son sillas y cruzar τ = 0 cambia la estabilidad. Un clic en el
  retrato lanza una trayectoria propia; las partículas muestran el flujo.
*/

const P: Mat2 = [[1, 1], [0, 1]];
const R = 3;
const TAU: [number, number] = [-4, 4];
const DEL: [number, number] = [-2.2, 5];

const PRESETS: Record<string, { label: string; tau: number; delta: number; jordan?: boolean }> = {
  focusS: { label: 'Foco estable', tau: -1, delta: 2.5 },
  focusU: { label: 'Foco inestable', tau: 1, delta: 2.5 },
  center: { label: 'Centro', tau: 0, delta: 2 },
  nodeS: { label: 'Nodo estable', tau: -3, delta: 2 },
  nodeU: { label: 'Nodo inestable', tau: 3, delta: 2 },
  saddle: { label: 'Silla', tau: 0.5, delta: -1.5 },
  degS: { label: 'Nodo degenerado (Jordan)', tau: -2, delta: 1, jordan: true },
  star: { label: 'Nodo estrella', tau: -2, delta: 1, jordan: false },
};

/** Órbita exacta por la exponencial: x_{k+1} = e^{hA} x_k, hacia delante o hacia atrás. */
function orbit(E: Mat2, x0: Vec2, maxSteps: number): Vec2[] {
  const pts: Vec2[] = [];
  let x = x0;
  for (let k = 0; k < maxSteps; k++) {
    x = mv(E, x);
    if (Math.abs(x[0]) > R * 1.15 || Math.abs(x[1]) > R * 1.15 || Math.hypot(x[0], x[1]) < 0.025 || !Number.isFinite(x[0])) break;
    pts.push([Math.round(x[0] * 1000) / 1000, Math.round(x[1] * 1000) / 1000]);
  }
  return pts;
}

const STATUS: Record<string, string> = {
  saddle: 'Una dirección propia atrae y la otra repele: casi toda trayectoria acaba escapando pegada a la recta inestable. Solo las de la recta estable llegan al origen.',
  node: 'Los dos autovalores reales tienen el mismo signo: todas las trayectorias llegan (o salen) del origen, tangentes a la recta del autovalor más lento.',
  star: 'La matriz es un múltiplo de la identidad: todas las direcciones son propias y las trayectorias son rayos.',
  'degenerate-node': 'Autovalor doble con una sola recta propia (bloque de Jordan): las trayectorias se curvan y se pegan a esa recta, con el factor $t\\,e^{\\lambda t}$.',
  focus: 'Autovalores complejos $\\alpha \\pm i\\beta$: giro con frecuencia $\\beta$ y crecimiento $e^{\\alpha t}$. El signo de la traza decide si la espiral entra o sale.',
  center: 'Autovalores imaginarios puros: las órbitas son elipses cerradas (en el plano lineal). Es un caso frontera: cualquier perturbación de la traza lo convierte en foco.',
  line: 'Un autovalor nulo: no hay un equilibrio aislado, sino toda una recta de equilibrios (el núcleo de $\\mat{A}$). Las demás trayectorias son rectas paralelas a la otra dirección propia.',
  shear: 'Autovalor $0$ doble con una sola recta propia: $\\mat{A}$ es nilpotente y $e^{t\\mat{A}} = \\mat{I} + t\\mat{A}$. Esa recta está llena de equilibrios y las demás trayectorias se escapan linealmente: el origen es inestable aunque ningún autovalor tenga parte real positiva.',
  zero: '$\\mat{A} = \\mat{0}$: todos los puntos son equilibrios y nada se mueve.',
};

export default function TraceDeterminantPlane({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const narrow = useNarrow();
  const [A, setA] = useState<Mat2>(() => matrixFromTD(-1, 2.5, true, P));
  const [jordan, setJordan] = useState(true);
  const [seeds, setSeeds] = useState<Vec2[]>([]);
  const [particles, setParticles] = useState(false);
  const [preset, setPreset] = useState('focusS');
  const parts = useRef<Vec2[]>([]);
  const [, force] = useState(0);

  const tau = tr2(A);
  const delta = det2m(A);
  const scalar = Math.abs(A[0][1]) < 1e-9 && Math.abs(A[1][0]) < 1e-9 && Math.abs(A[0][0] - A[1][1]) < 1e-9;
  const cls = classify(tau, delta, scalar);
  const eg = useMemo(() => eigReal(A), [A]);

  // paso de tiempo según la rapidez del campo
  const speed = Math.max(0.5, Math.hypot(A[0][0], A[0][1], A[1][0], A[1][1]) / 1.4);
  const h = 0.05 / speed;
  const E = useMemo(() => expm2(A, h), [A, h]);
  const Ei = useMemo(() => expm2(A, -h), [A, h]);

  const bundle = useMemo(() => {
    const out: { seed: Vec2; path: Vec2[]; mine: boolean }[] = [];
    const add = (s: Vec2, mine: boolean) => {
      const fwd = orbit(E, s, 700);
      const bwd = orbit(Ei, s, 700).reverse();
      out.push({ seed: s, path: [...bwd, s, ...fwd], mine });
    };
    const ring = (n: number, r: number, off: number) => {
      for (let i = 0; i < n; i++) {
        const a = off + (2 * Math.PI * i) / n;
        add([r * Math.cos(a), r * Math.sin(a)], false);
      }
    };
    ring(10, 2.7, 0.3);
    ring(6, 1.35, 0.9);
    for (const s of seeds) add(s, true);
    return out;
  }, [E, Ei, seeds]);

  const setTD = (t: number, d: number, jor = jordan) => {
    setA(matrixFromTD(t, d, jor, P));
    setSeeds([]);
  };

  useAnimationFrame(
    (_t, dt) => {
      const r = rng(Math.floor(performance.now())).uniform;
      const Et = expm2(A, Math.min(dt, 0.05) * (1.2 / Math.max(0.6, speed)) * 1.0);
      if (parts.current.length === 0) parts.current = Array.from({ length: 70 }, () => [(r() - 0.5) * 2 * R, (r() - 0.5) * 2 * R] as Vec2);
      parts.current = parts.current.map((p) => {
        const q = mv(Et, p);
        if (Math.abs(q[0]) > R || Math.abs(q[1]) > R || Math.hypot(q[0], q[1]) < 0.05) return [(r() - 0.5) * 2 * R, (r() - 0.5) * 2 * R] as Vec2;
        return q;
      });
      force((n) => n + 1);
    },
    particles,
  );

  const onParticles = (v: boolean) => {
    if (v && prefersReducedMotion()) return;
    parts.current = [];
    setParticles(v);
  };

  const tauPlot = Math.max(TAU[0], Math.min(TAU[1], tau));
  const deltaPlot = Math.max(DEL[0], Math.min(DEL[1], delta));
  const px0: Vec2 = [tauPlot, deltaPlot];
  const lamText = eg.kind === 'complex' ? `${num(eg.re, 2)} ± ${num(eg.im, 2)} i` : eg.kind === 'repeated' ? `${num(eg.l1, 2)} (doble)` : `${num(eg.l1, 2)},  ${num(eg.l2, 2)}`;
  const tex = `\\mat{A} = \\begin{bmatrix} ${tn(A[0][0])} & ${tn(A[0][1])} \\\\ ${tn(A[1][0])} & ${tn(A[1][1])} \\end{bmatrix}`;

  return (
    <Widget
      locale={locale}
      onReset={() => {
        setPreset('focusS');
        setJordan(true);
        setParticles(false);
        setTD(-1, 2.5, true);
      }}
      hint={en ? "Drag the point $(\\tau, \\delta)$ on the left or edit $\\mat{A}$. Click the portrait to launch your own trajectories." : "Arrastra el punto $(\\tau, \\delta)$ del plano de la izquierda o edita $\\mat{A}$. Haz clic en el retrato para lanzar tus propias trayectorias."}
      controls={
        <>
          <Select
            label={en ? "Examples" : "Ejemplos"}
            value={preset}
            options={Object.entries(PRESETS).map(([k, v]) => ({ value: k, label: en ? ({ focusS: 'Stable focus', focusU: 'Unstable focus', center: 'Center', nodeS: 'Stable node', nodeU: 'Unstable node', saddle: 'Saddle', degS: 'Degenerate node (Jordan)', star: 'Star node' } as Record<string, string>)[k] : v.label }))}
            onChange={(k) => {
              setPreset(k);
              const p = PRESETS[k];
              if (p.jordan !== undefined) setJordan(p.jordan);
              setTD(p.tau, p.delta, p.jordan ?? jordan);
            }}
          />
          <ControlGroup title={en ? "Entries of A" : "Entradas de A"}>
            <ClientOnly minHeight={64}>
              <MatrixInput
                value={A}
                onChange={(m) => {
                  setA(m as Mat2);
                  setSeeds([]);
                }}
                step={0.05}
                name="A"
                columnColors={[ROLE.e1, ROLE.e2]}
              />
            </ClientOnly>
          </ControlGroup>
          <Toggle
            label={en ? "On the parabola: Jordan block" : "Sobre la parábola: bloque de Jordan"}
            checked={jordan}
            onChange={(v) => {
              setJordan(v);
              if (cls.disc === 0 || Math.abs(cls.disc) < 1e-6) setTD(tau, delta, v);
            }}
          />
          <Toggle label={en ? "Particles in the flow" : "Partículas en el flujo"} checked={particles} onChange={onParticles} />
          <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
            <Button onClick={() => setSeeds([])} disabled={seeds.length === 0}>
              Quitar mis trayectorias
            </Button>
          </div>
        </>
      }
      readouts={
        <>
          <Readout label="$\tau = \tr\mat{A}$" value={num(tau, 2)} />
          <Readout label="$\delta = \det\mat{A}$" value={num(delta, 2)} />
          <Readout label="$\tau^2 - 4\delta$" value={num(cls.disc, 2)} />
          <Readout label={en ? "Eigenvalues" : "Autovalores"} value={lamText} />
          <Readout label={en ? "Portrait" : "Retrato"} value={en ? cls.name.replace('cizalla (λ = 0 doble)', 'shear (double λ = 0)').replace('recta de equilibrios', 'line of equilibria').replace('silla', 'saddle').replace('estrella estable', 'stable star').replace('estrella inestable', 'unstable star').replace('degenerado estable', 'stable degenerate node').replace('degenerado inestable', 'unstable degenerate node').replace('nodo estable', 'stable node').replace('nodo inestable', 'unstable node').replace('centro', 'center').replace('foco estable', 'stable focus').replace('foco inestable', 'unstable focus') : cls.name} emphasis />
          <Callout tone={cls.stability === 'stable' ? 'good' : cls.stability === 'unstable' ? 'warn' : 'info'}>
            <RichText text={en ? ({ saddle: 'One eigendirection attracts and the other repels: almost every trajectory escapes along the unstable line. Only those on the stable line reach the origin.', node: 'Both real eigenvalues have the same sign: all trajectories reach (or leave) the origin tangent to the slowest eigendirection.', star: 'The matrix is a multiple of the identity: all directions are eigenvectors and trajectories are rays.', 'degenerate-node': 'A repeated eigenvalue with one eigenline (Jordan block): trajectories curve and approach that line with factor $t\\,e^{\\lambda t}$.', focus: 'Complex eigenvalues $\\alpha \\pm i\\beta$: rotation at frequency $\\beta$ and growth $e^{\\alpha t}$. The sign of the trace decides whether the spiral enters or leaves.', center: 'Pure imaginary eigenvalues: orbits are closed ellipses in the linear plane. This boundary case becomes a focus under any trace perturbation.', line: 'One zero eigenvalue: there is a line of equilibria (the kernel of $\\mat{A}$), rather than an isolated equilibrium. Other trajectories are lines parallel to the other eigenvector.', shear: 'A double zero eigenvalue with one eigenline: $\\mat{A}$ is nilpotent and $e^{t\\mat{A}} = \\mat{I} + t\\mat{A}$. That line contains equilibria and other trajectories escape linearly: the origin is unstable even though no eigenvalue has positive real part.', zero: '$\\mat{A} = \\mat{0}$: every point is an equilibrium and nothing moves.' } as Record<string, string>)[cls.kind] : STATUS[cls.kind]} />
          </Callout>
        </>
      }
    >
      <div style={{ display: 'grid', gridTemplateColumns: narrow ? 'minmax(0, 1fr)' : 'minmax(0, 1fr) minmax(0, 1fr)', gap: '0.75rem', alignItems: 'start' }}>
        <div style={{ minWidth: 0 }}>
          <div style={{ font: '600 0.78rem var(--font-sans)', color: 'var(--ink-2)', margin: '0 0 0.15rem 0.25rem' }}>
            <RichText text={en ? "$(\\tau, \\delta)$ plane" : "Plano $(\\tau, \\delta)$"} />
          </div>
          <Plot x={TAU} y={DEL} height={narrow ? 300 : 340} grid="major" xStep={1} yStep={1} ticks ariaLabel={en ? "Trace-determinant plane with parabola tau squared equals four delta" : "Plano traza-determinante con la parábola tau al cuadrado igual a cuatro delta"}>
            <Polygon points={[[TAU[0], 0], [0, 0], [0, DEL[1]], [TAU[0], DEL[1]]]} fill="var(--viz-3)" fillOpacity={0.1} />
            <Segment from={[TAU[0], 0]} to={[TAU[1], 0]} color="var(--viz-axis)" width={1.5} />
            <Segment from={[0, DEL[0]]} to={[0, DEL[1]]} color="var(--viz-axis)" width={1.5} />
            <FunctionGraph f={(t) => (t * t) / 4} domain={TAU} color="var(--ink-2)" width={2} />
            <PlotText at={[-2.9, 0.75]} style={{ fontSize: 11 }}>nodo</PlotText>
            <PlotText at={[2.9, 0.75]} style={{ fontSize: 11 }}>nodo</PlotText>
            <PlotText at={[-1.5, 3.9]} style={{ fontSize: 11 }}>foco</PlotText>
            <PlotText at={[1.5, 3.9]} style={{ fontSize: 11 }}>foco</PlotText>
            <PlotText at={[0, -1.3]} style={{ fontSize: 11 }}>silla</PlotText>
            <PlotText at={[0, 4.65]} anchor="middle" style={{ fontSize: 11 }}>centros</PlotText>
            <PlotText at={[-3.9, 4.65]} anchor="start" style={{ fontSize: 11 }}>estable</PlotText>
            <PlotText at={[3.9, 4.65]} anchor="end" style={{ fontSize: 11 }}>inestable</PlotText>
            <PlotText at={[3.95, 1.4]} anchor="end" style={{ fontSize: 11 }}>{'δ = τ²/4'}</PlotText>
            <PlotText at={[TAU[1] - 0.12, 0.32]} anchor="end" style={{ fontSize: 11 }}>τ</PlotText>
            <Draggable
              value={px0}
              onChange={(p) => {
                let t = p[0];
                let d = p[1];
                t = Math.max(TAU[0], Math.min(TAU[1], t));
                d = Math.max(DEL[0], Math.min(DEL[1], d));
                if (Math.abs(d - (t * t) / 4) < 0.1) d = (t * t) / 4;
                if (Math.abs(t) < 0.07) t = 0;
                if (Math.abs(d) < 0.07) d = 0;
                setPreset('');
                setTD(t, d);
              }}
              color={ROLE.w}
              r={8}
              name={en ? "trace-determinant point" : "punto traza determinante"}
              label="(\tau, \delta)"
              labelOffset={[34, 4]}
            />
          </Plot>
        </div>
        <div style={{ minWidth: 0 }}>
          <div style={{ font: '600 0.78rem var(--font-sans)', color: 'var(--ink-2)', margin: '0 0 0.15rem 0.25rem' }}>
            <RichText text={en ? "Phase portrait of $\\vb{x}' = \\mat{A}\\vb{x}$" : "Retrato de fases de $\\vb{x}' = \\mat{A}\\vb{x}$"} />
          </div>
          <Plot
            x={[-R, R]}
            y={[-R, R]}
            height={narrow ? 320 : 380}
            grid="major"
            xStep={1}
            yStep={1}
            ticks={false}
            ariaLabel={en ? "Phase portrait of the linear system" : "Retrato de fases del sistema lineal"}
            onClick={(p) => setSeeds((s) => [...s.slice(-5), [p[0], p[1]] as Vec2])}
          >
            <g style={{ pointerEvents: 'none' }}>
            {eg.kind === 'real' && (
              <>
                <InfiniteLine point={[0, 0]} direction={eg.v1} color={ROLE.e1} width={2.5} opacity={0.8} dashed />
                <InfiniteLine point={[0, 0]} direction={eg.v2} color={ROLE.e2} width={2.5} opacity={0.8} dashed />
              </>
            )}
            {eg.kind === 'repeated' && !scalar && <InfiniteLine point={[0, 0]} direction={eg.v1} color={ROLE.e1} width={2.5} opacity={0.8} dashed />}
            {bundle.map((b, i) => (
              <Curve key={i} points={b.path} color={b.mine ? ROLE.w : ROLE.u} width={b.mine ? 2.5 : 1.5} opacity={b.mine ? 0.95 : 0.6} />
            ))}
            {bundle.map((b, i) => {
              const v = mv(A, b.seed);
              const n = Math.hypot(v[0], v[1]);
              if (n < 1e-9) return null;
              const u = unit(v);
              const L = 0.13;
              return <Arrow key={`a${i}`} from={[b.seed[0] - u[0] * L, b.seed[1] - u[1] * L]} to={[b.seed[0] + u[0] * L, b.seed[1] + u[1] * L]} color={b.mine ? ROLE.w : ROLE.u} width={b.mine ? 2.5 : 1.8} headSize={9} />;
            })}
            {particles && (
              <g>
                {parts.current.map((p, i) => (
                  <PDot key={i} p={p} />
                ))}
              </g>
            )}
            <PointMark at={[0, 0]} color="var(--ink)" r={5.5} hollow={cls.stability === 'unstable'} />
            </g>
          </Plot>
        </div>
      </div>
      <div style={{ marginTop: '0.4rem', display: 'flex', flexWrap: 'wrap', gap: '0.5rem 1.25rem', alignItems: 'center' }}>
        <Legend
          items={[
            { label: en ? 'trajectories $e^{t\\mat{A}}\\vb{x}_0$' : 'trayectorias $e^{t\\mat{A}}\\vb{x}_0$', color: ROLE.u, kind: 'line' },
            { label: en ? 'eigenline of larger $\\lambda$' : 'recta propia del $\\lambda$ mayor', color: ROLE.e1, kind: 'dash' },
            { label: en ? 'eigenline of smaller $\\lambda$' : 'recta propia del $\\lambda$ menor', color: ROLE.e2, kind: 'dash' },
            { label: en ? 'your trajectories' : 'tus trayectorias', color: ROLE.w, kind: 'line' },
          ]}
        />
        <LiveTex tex={tex} />
      </div>
    </Widget>
  );
}

function PDot({ p }: { p: Vec2 }) {
  const { sx, sy } = usePlot();
  return <circle cx={px(sx(p[0]))} cy={px(sy(p[1]))} r={2.4} fill={ROLE.w} opacity={0.8} />;
}
