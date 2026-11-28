import { useMemo, useState } from 'react';
import {
  Widget,
  Plot,
  PointMark,
  Polygon,
  InfiniteLine,
  Parametric,
  Slider,
  Select,
  Segmented,
  Button,
  Readout,
  LiveTex,
  Callout,
  Legend,
  RichText,
  ControlGroup,
  useAnimationFrame,
  useNarrow,
  num,
  ROLE,
  type Mat2,
  type Vec2,
} from '@/widgets/kit';
import { rk4Step, numJac, eigJ, classify, eigTex, matTex, tn, PlotText, TrajPath, DirectionField, prefersReducedMotion, type Field } from './lib';

/*
  Interactivo 1 de m03-l18: plano de fases no lineal con lupa de linealización.
  Pregunta: ¿cuándo decide la linealización lo que pasa cerca de un equilibrio?
  El lector lanza trayectorias pulsando en el plano y elige un equilibrio. La lupa muestra, lado a lado, el retrato
  no lineal ampliado y el de la linealización ẋ = J(x − x*). En equilibrios hiperbólicos (silla, nodo, foco) los dos
  coinciden cualitativamente (Hartman-Grobman); en los centros de Lotka-Volterra o del péndulo sin rozamiento la
  linealización no decide y la órbita se cierra por una cantidad conservada; en el juego bilineal, el centro continuo
  se convierte en una espiral divergente al discretizar con paso finito (descenso-ascenso simultáneo).
*/

type SysKey = 'pend' | 'lv' | 'vdp' | 'game';
type GameMode = 'cont' | 'sim' | 'alt';

interface Eq {
  p: Vec2;
  name: string;
}

interface SysDef {
  label: string;
  x: [number, number];
  y: [number, number];
  step: number;
  param?: { label: string; min: number; max: number; step: number; def: number };
  field: (a: number) => Field;
  eqs: (a: number) => Eq[];
  seeds: Vec2[];
  T: number;
  lupa: number;
}

const SYS: Record<SysKey, SysDef> = {
  pend: {
    label: 'Péndulo amortiguado',
    x: [-5, 5],
    y: [-3, 3],
    step: 0.5,
    param: { label: 'Rozamiento $c$', min: 0, max: 1.2, step: 0.05, def: 0.5 },
    field: (c) => (p) => [p[1], -Math.sin(p[0]) - c * p[1]],
    eqs: () => [
      { p: [0, 0], name: '(0, 0)' },
      { p: [Math.PI, 0], name: '(π, 0)' },
      { p: [-Math.PI, 0], name: '(−π, 0)' },
    ],
    seeds: [
      [-4.6, 2.5],
      [2.2, 0.9],
    ],
    T: 32,
    lupa: 0.9,
  },
  lv: {
    label: 'Lotka-Volterra',
    x: [-0.4, 3.6],
    y: [-0.4, 2.8],
    step: 0.32,
    field: () => (p) => [p[0] * (1 - p[1]), p[1] * (p[0] - 1)],
    eqs: () => [
      { p: [1, 1], name: '(1, 1)' },
      { p: [0, 0], name: '(0, 0)' },
    ],
    seeds: [
      [1, 0.45],
      [1, 0.15],
    ],
    T: 26,
    lupa: 0.6,
  },
  vdp: {
    label: 'Van der Pol',
    x: [-4.5, 4.5],
    y: [-4, 4],
    step: 0.5,
    param: { label: 'No linealidad $\\mu$', min: 0, max: 2.5, step: 0.05, def: 1 },
    field: (mu) => (p) => [p[1], mu * (1 - p[0] * p[0]) * p[1] - p[0]],
    eqs: () => [{ p: [0, 0], name: '(0, 0)' }],
    seeds: [
      [0.15, 0],
      [3.6, 3.2],
    ],
    T: 40,
    lupa: 0.8,
  },
  game: {
    label: 'Juego bilineal $f(x, y) = xy$',
    x: [-3.5, 3.5],
    y: [-3, 3],
    step: 0.5,
    field: () => (p) => [-p[1], p[0]],
    eqs: () => [{ p: [0, 0], name: '(0, 0)' }],
    seeds: [[1.4, 0]],
    T: 14,
    lupa: 1.2,
  },
};

const COLORS = ['var(--viz-1)', 'var(--viz-2)', 'var(--viz-3)', 'var(--viz-5)', 'var(--viz-7)', 'var(--viz-4)'];
const MAX_TRAJ = 6;

/** Trayectoria hacia delante (RK4) o iterados del juego discreto. */
function trajectory(key: SysKey, f: Field, p0: Vec2, mode: GameMode, h: number): Vec2[] {
  const def = SYS[key];
  const bx = 3 * Math.max(Math.abs(def.x[0]), Math.abs(def.x[1]));
  const by = 3 * Math.max(Math.abs(def.y[0]), Math.abs(def.y[1]));
  const out: Vec2[] = [p0];
  if (key === 'game' && mode !== 'cont') {
    let p = p0;
    for (let k = 0; k < 60; k++) {
      // simultáneo: los dos jugadores usan el estado viejo; alternado: y responde al x ya actualizado
      const xn = p[0] - h * p[1];
      const yn = mode === 'sim' ? p[1] + h * p[0] : p[1] + h * xn;
      p = [xn, yn];
      out.push(p);
      if (Math.abs(p[0]) > bx || Math.abs(p[1]) > by) break;
    }
    return out;
  }
  const dt = 0.02;
  const n = Math.round(def.T / dt);
  let p = p0;
  for (let i = 1; i <= n; i++) {
    p = rk4Step(f, p, dt);
    if (!Number.isFinite(p[0]) || Math.abs(p[0]) > bx || Math.abs(p[1]) > by) break;
    if (i % 2 === 0) out.push(p);
  }
  return out;
}

/** Órbitas locales para la lupa: hacia atrás y hacia delante desde puntos de un círculo, recortadas a la ventana. */
function localOrbits(f: Field, c: Vec2, r: number): Vec2[][] {
  const res: Vec2[][] = [];
  const inside = (p: Vec2) => Math.abs(p[0] - c[0]) < 1.25 * r && Math.abs(p[1] - c[1]) < 1.25 * r;
  const run = (p0: Vec2, sign: number) => {
    const pts: Vec2[] = [];
    let p = p0;
    for (let i = 0; i < 450; i++) {
      p = rk4Step(f, p, sign * 0.02);
      if (!Number.isFinite(p[0]) || !inside(p)) break;
      pts.push(p);
      if (Math.hypot(p[0] - c[0], p[1] - c[1]) < 0.015 * r) break;
    }
    return pts;
  };
  const N = 8;
  for (let k = 0; k < N; k++) {
    const a = (2 * Math.PI * (k + 0.25)) / N;
    const rho = r * (0.22 + (0.68 * ((k * 3) % N)) / (N - 1)); // radios distintos: en un centro, órbitas distintas
    const p0: Vec2 = [c[0] + rho * Math.cos(a), c[1] + rho * Math.sin(a)];
    const back = run(p0, -1).reverse();
    const fwd = run(p0, 1);
    res.push([...back, p0, ...fwd]);
  }
  return res;
}

/** Cantidades que conviene seguir a lo largo de la última trayectoria. */
const energy = (p: Vec2) => 0.5 * p[1] * p[1] + 1 - Math.cos(p[0]);
const lvH = (p: Vec2) => p[0] - Math.log(p[0]) + p[1] - Math.log(p[1]);

export default function PhasePlane({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const [key, setKey] = useState<SysKey>('pend');
  const [param, setParam] = useState(SYS.pend.param!.def);
  const [mode, setMode] = useState<GameMode>('cont');
  const [h, setH] = useState(0.25);
  const [eqIdx, setEqIdx] = useState(0);
  const [zoom, setZoom] = useState(1);
  const [seeds, setSeeds] = useState<Vec2[]>(SYS.pend.seeds);
  const [reveal, setReveal] = useState(1);
  const narrow = useNarrow();

  const def = SYS[key];
  const f = useMemo(() => def.field(param), [key, param]); // eslint-disable-line react-hooks/exhaustive-deps
  const eqs = def.eqs(param);
  const eq = eqs[Math.min(eqIdx, eqs.length - 1)];
  const r = def.lupa * zoom;

  const trajs = useMemo(() => seeds.map((s) => trajectory(key, f, s, mode, h)), [seeds, key, f, mode, h]);

  const J: Mat2 = useMemo(() => numJac(f, eq.p), [f, eq.p[0], eq.p[1]]); // eslint-disable-line react-hooks/exhaustive-deps
  const e = eigJ(J);
  const cl = classify(J);
  const lin: Field = useMemo(() => (p: Vec2) => [J[0][0] * (p[0] - eq.p[0]) + J[0][1] * (p[1] - eq.p[1]), J[1][0] * (p[0] - eq.p[0]) + J[1][1] * (p[1] - eq.p[1])], [J, eq.p]);
  const orbitsNL = useMemo(() => localOrbits(f, eq.p, r), [f, eq.p, r]);
  const orbitsL = useMemo(() => localOrbits(lin, eq.p, r), [lin, eq.p, r]);

  const discrete = key === 'game' && mode !== 'cont';

  useAnimationFrame(
    (_t, dt) => {
      setReveal((v) => Math.min(1, v + dt / 2.2));
    },
    reveal < 1,
  );

  const changeSystem = (k: SysKey) => {
    setKey(k);
    setParam(SYS[k].param?.def ?? 0);
    setSeeds(SYS[k].seeds);
    setEqIdx(0);
    setZoom(1);
    setMode('cont');
    setReveal(1);
  };

  const onClick = (p: Vec2) => {
    const w = def.x[1] - def.x[0];
    const hit = eqs.findIndex((q) => Math.hypot(q.p[0] - p[0], q.p[1] - p[1]) < 0.045 * w);
    if (hit >= 0) {
      setEqIdx(hit);
      return;
    }
    setSeeds((s) => [...s.slice(-(MAX_TRAJ - 1)), p]);
    setReveal(prefersReducedMotion() ? 1 : 0);
  };

  // lecturas de la última trayectoria
  const last = trajs[trajs.length - 1] ?? [];
  const lastReadout = (() => {
    if (last.length < 2) return null;
    const a = last[0];
    const b = last[last.length - 1];
    if (key === 'pend') return <Readout label={en ? "Energy $E = \\tfrac12 y^2 + 1 - \\cos x$: start → end" : "Energía $E = \\tfrac12 y^2 + 1 - \\cos x$: inicio → final"} value={`${num(energy(a), 3)} → ${num(energy(b), 3)}`} />;
    if (key === 'lv') {
      if (a[0] <= 0 || a[1] <= 0) return <Readout label={en ? "Conserved quantity $H$" : "Cantidad conservada $H$"} value={en ? "undefined on the axes" : "no definida en los ejes"} />;
      let lo = Infinity;
      let hi = -Infinity;
      for (const p of last) {
        const v = lvH(p);
        lo = Math.min(lo, v);
        hi = Math.max(hi, v);
      }
      return <Readout label={en ? "$H$ on the orbit (min, max)" : "$H$ en la órbita (mín, máx)"} value={`${num(lo, 5)}, ${num(hi, 5)}`} />;
    }
    if (key === 'vdp') {
      const tail = last.slice(Math.floor(last.length * 0.7));
      const amp = Math.max(...tail.map((p) => Math.abs(p[0])));
      return <Readout label={en ? "Final amplitude $\\max\\abs{x}$" : "Amplitud final $\\max\\abs{x}$"} value={num(amp, 3)} />;
    }
    const r0 = Math.hypot(a[0], a[1]);
    const r1 = Math.hypot(b[0], b[1]);
    return <Readout label={discrete ? `${en ? 'Radius: start → after' : 'Radio: inicio → tras'} ${last.length - 1} ${en ? 'steps' : 'pasos'}` : (en ? 'Radius: start → end' : 'Radio: inicio → final')} value={`${num(r0, 3)} → ${num(r1, 3)}`} emphasis={discrete} />;
  })();

  const verdict = (() => {
    if (discrete) {
      const mod = mode === 'sim' ? Math.sqrt(1 + h * h) : 1;
      return mode === 'sim'
        ? { tone: 'warn' as const, text: `El paso simultáneo es la aplicación lineal $\\begin{bmatrix} 1 & -h \\\\ h & 1 \\end{bmatrix}$, con autovalores $1 \\pm ih$ de módulo $\\sqrt{1 + h^2} = ${num(mod, 4)} > 1$: el centro del flujo continuo se convierte en una espiral que diverge, para cualquier $h > 0$.` }
        : { tone: 'good' as const, text: 'El paso alternado tiene determinante 1 y, para $h < 2$, autovalores de módulo 1: los iterados recorren una elipse cerrada y no divergen.' };
    }
    if (cl.hyperbolic)
      return { tone: 'good' as const, text: `Hiperbólico (ningún autovalor con parte real nula): por Hartman-Grobman, cerca de $\\vb{x}^*$ el retrato no lineal es una copia deformada del lineal. Veredicto: ${cl.verdict}.` };
    const extra =
      key === 'lv'
        ? ' Aquí la cantidad conservada $H$ obliga a las órbitas a cerrarse: es un centro de verdad.'
        : key === 'pend'
          ? ' Sin rozamiento la energía se conserva y las órbitas se cierran; con $c > 0$ el equilibrio deja de ser un centro.'
          : key === 'game'
            ? ' El flujo es lineal y el centro es exacto, pero ningún paso de Euler lo conserva: prueba el modo discreto.'
            : ' Con $\\mu = 0$ el sistema es el oscilador armónico, lineal: centro exacto.';
    return { tone: 'warn' as const, text: `No hiperbólico (parte real nula): la linealización no decide.${extra}` };
  })();

  const square = (c: Vec2, s: number): Vec2[] => [
    [c[0] - s, c[1] - s],
    [c[0] + s, c[1] - s],
    [c[0] + s, c[1] + s],
    [c[0] - s, c[1] + s],
  ];

  const lupaPlot = (fld: Field, orbits: Vec2[][], title: string, showEig: boolean) => (
    <div style={{ minWidth: 0 }}>
      <div style={{ font: '600 0.76rem var(--font-sans)', color: 'var(--ink-2)', margin: '0 0 0.2rem 0.15rem' }}>
        <RichText text={title} />
      </div>
      <Plot x={[eq.p[0] - r, eq.p[0] + r]} y={[eq.p[1] - r, eq.p[1] + r]} axes={false} ticks={false} grid={false} ariaLabel={title}>
        <Polygon points={square(eq.p, r)} fill="var(--viz-surface)" fillOpacity={1} stroke="var(--viz-grid)" width={1} />
        <DirectionField f={fld} step={r / 3.5} opacity={0.45} />
        {showEig && e.vecs && !discrete && (
          <>
            <InfiniteLine point={eq.p} direction={e.vecs[0]} color={ROLE.e1} width={2} opacity={0.55} />
            <InfiniteLine point={eq.p} direction={e.vecs[1]} color={ROLE.e2} width={2} opacity={0.55} />
          </>
        )}
        {orbits.map((o, i) => (
          <TrajPath key={i} points={o} color="var(--ink-2)" width={1.3} opacity={0.8} head={Math.hypot(o[o.length - 1][0] - eq.p[0], o[o.length - 1][1] - eq.p[1]) > 0.12 * r} />
        ))}
        <PointMark at={eq.p} color={cl.verdict === 'asintóticamente estable' ? 'var(--ink)' : 'var(--viz-surface)'} r={4} hollow={cl.verdict !== 'asintóticamente estable'} />
      </Plot>
    </div>
  );

  const gridCols = 'minmax(0, 1fr)';

  return (
    <Widget
      locale={locale}
      onReset={() => changeSystem('pend')}
      hint={en ? "Click the plane to launch a trajectory; click an equilibrium (or choose it under “Zoom at”) to inspect it." : "Pulsa en el plano para lanzar una trayectoria; pulsa un equilibrio (o elígelo en «Lupa en») para verlo en la lupa."}
      controls={
        <>
          <Select label={en ? "System" : "Sistema"} value={key} options={(Object.keys(SYS) as SysKey[]).map((k) => ({ value: k, label: en ? ({ pend: 'Damped pendulum', lv: 'Lotka-Volterra', vdp: 'Van der Pol', game: 'Bilinear game f(x, y) = xy' } as const)[k] : SYS[k].label.replace(/\$/g, '') }))} onChange={changeSystem} />
          {def.param && <Slider label={en ? def.param.label.replace('Rozamiento', 'Friction').replace('No linealidad', 'Nonlinearity') : def.param.label} value={param} min={def.param.min} max={def.param.max} step={def.param.step} onChange={setParam} format={(v) => num(v, 2)} />}
          {key === 'game' && (
            <ControlGroup title={en ? "Dynamics" : "Dinámica"}>
              <Segmented
                value={mode}
                onChange={setMode}
                options={[
                  { value: 'cont', label: en ? 'Flow' : 'Flujo' },
                  { value: 'sim', label: en ? 'Simultaneous' : 'Simultáneo' },
                  { value: 'alt', label: en ? 'Alternating' : 'Alternado' },
                ]}
              />
              {mode !== 'cont' && <Slider label={en ? "Step $h$" : "Paso $h$"} value={h} min={0.05} max={0.6} step={0.01} onChange={setH} format={(v) => num(v, 2)} />}
            </ControlGroup>
          )}
          {eqs.length > 1 && (
            <Segmented label={en ? "Zoom at" : "Lupa en"} value={String(Math.min(eqIdx, eqs.length - 1))} onChange={(v) => setEqIdx(Number(v))} options={eqs.map((q, i) => ({ value: String(i), label: q.name }))} />
          )}
          <Slider label={en ? "Zoom size" : "Tamaño de la lupa"} value={zoom} min={0.15} max={2} step={0.05} onChange={setZoom} format={(v) => `×${num(v, 2)}`} />
          <Button onClick={() => setSeeds([])}>{en ? 'Clear trajectories' : 'Borrar trayectorias'}</Button>
        </>
      }
      readouts={
        <>
          <LiveTex tex={`\\mat{J}(\\vb{x}^*) = ${matTex(J)}`} />
          <LiveTex tex={discrete ? (mode === 'sim' ? `\\abs{1 \\pm ih} = ${num(Math.sqrt(1 + h * h), 4)}` : `\\det = 1`) : eigTex(e)} />
          <Readout label={en ? "Type (linearization)" : "Tipo (linealización)"} value={discrete ? (mode === 'sim' ? (en ? 'diverging spiral' : 'espiral divergente') : (en ? 'closed ellipse' : 'elipse cerrada')) : en ? cl.kind.replace('centro lineal', 'linear center').replace('foco estable', 'stable focus').replace('foco inestable', 'unstable focus').replace('no hiperbólico', 'nonhyperbolic').replace('nodo estable', 'stable node').replace('nodo inestable', 'unstable node').replace('silla', 'saddle') : cl.kind} emphasis />
          {lastReadout}
          <Callout tone={verdict.tone}>
            <RichText text={en ? (discrete ? (mode === 'sim' ? `The simultaneous step is the linear map $\\begin{bmatrix} 1 & -h \\\\ h & 1 \\end{bmatrix}$, with eigenvalues $1 \\pm ih$ of magnitude $\\sqrt{1 + h^2} = ${num(Math.sqrt(1 + h * h), 4)} > 1$: the continuous-flow center becomes a diverging spiral for every $h > 0$.` : 'The alternating step has determinant 1 and, for $h < 2$, eigenvalues of magnitude 1: iterates follow a closed ellipse and do not diverge.') : cl.hyperbolic ? `Hyperbolic (no eigenvalue with zero real part): by Hartman–Grobman, near $\\vb{x}^*$ the nonlinear portrait is a deformed copy of the linear one. Verdict: ${cl.verdict === 'asintóticamente estable' ? 'asymptotically stable' : cl.verdict === 'inestable' ? 'unstable' : 'inconclusive'}.` : `Nonhyperbolic (zero real part): linearization is inconclusive.${key === 'lv' ? ' Here the conserved quantity $H$ forces closed orbits: this is a true center.' : key === 'pend' ? ' Without friction energy is conserved and orbits close; with $c > 0$ the equilibrium is no longer a center.' : key === 'game' ? ' The flow is linear and the center exact, but no Euler step preserves it: try discrete mode.' : ' With $\\mu = 0$ the system is the linear harmonic oscillator: an exact center.'}`) : verdict.text} />
          </Callout>
        </>
      }
    >
      <div style={{ display: 'grid', gridTemplateColumns: gridCols, gap: '0.75rem', alignItems: 'start' }}>
        <div style={{ minWidth: 0 }}>
          <Plot x={def.x} y={def.y} height={narrow ? 330 : 420} grid="major" xStep={1} yStep={1} ticks={!narrow} onClick={onClick} ariaLabel={en ? 'Phase plane' : `Plano de fases: ${def.label}`}>
            <DirectionField f={f} step={narrow ? def.step * 1.6 : def.step} />
            {key === 'game' && discrete && <Parametric f={(t) => [1.4 * Math.cos(t), 1.4 * Math.sin(t)]} color="var(--ink-3)" width={1} dashed />}
            <Polygon points={square(eq.p, r)} fill="var(--accent)" fillOpacity={0.06} stroke="var(--accent)" width={1.25} />
            {trajs.map((t, i) => {
              const isLast = i === trajs.length - 1;
              const pts = isLast && reveal < 1 ? t.slice(0, Math.max(2, Math.ceil(t.length * reveal))) : t;
              return (
                <g key={i}>
                  <TrajPath points={pts} color={COLORS[i % COLORS.length]} width={2.2} />
                  <PointMark at={t[0]} color={COLORS[i % COLORS.length]} r={3.5} />
                </g>
              );
            })}
            {discrete &&
              trajs.map((t, i) => {
                const pts = i === trajs.length - 1 && reveal < 1 ? t.slice(0, Math.max(2, Math.ceil(t.length * reveal))) : t;
                return pts.map((p, j) => <PointMark key={`${i}-${j}`} at={p} color={COLORS[i % COLORS.length]} r={2.5} />);
              })}
            {eqs.map((q, i) => {
              const c = classify(numJac(f, q.p));
              const filled = c.verdict === 'asintóticamente estable';
              return <PointMark key={q.name} at={q.p} color="var(--ink)" r={i === eqIdx ? 6 : 5} hollow={!filled} />;
            })}
            <PlotText at={[eq.p[0] + r, eq.p[1] + r]} anchor="end" offset={[-3, 9]} style={{ fontSize: 11, fill: 'var(--accent)' }}>
              lupa
            </PlotText>
          </Plot>
          <div style={{ marginTop: '0.4rem' }}>
            <Legend
              items={[
                { label: en ? 'trajectory (click to launch another)' : 'trayectoria (pulsa para lanzar otra)', color: 'var(--viz-1)', kind: 'arrow' },
                { label: en ? 'equilibrium (filled if asymptotically stable)' : 'equilibrio (relleno si es asintóticamente estable)', color: 'var(--ink)', kind: 'dot' },
                ...(key === 'game' && discrete ? [{ label: en ? 'circle preserved by the flow' : 'círculo que conserva el flujo', color: 'var(--ink-3)', kind: 'dash' as const }] : []),
              ]}
            />
          </div>
        </div>
        <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr) minmax(0, 1fr)', gap: narrow ? '0.5rem' : '1rem', minWidth: 0 }}>
          {lupaPlot(f, orbitsNL, `${en ? 'Nonlinear, near' : 'No lineal, cerca de'} ${eq.name}`, false)}
          {lupaPlot(lin, orbitsL, (en ? 'Linearization $\\dot{\\vb{u}} = \\mat{J}\\vb{u}$' : 'Linealización $\\dot{\\vb{u}} = \\mat{J}\\vb{u}$'), true)}
        </div>
        {e.vecs && !discrete && (
          <Legend
            items={[
              { label: `${en ? 'eigenline of' : 'recta propia de'} $\\lambda_1 = ${tn(e.re[0])}$`, color: ROLE.e1, kind: 'line' },
              { label: `${en ? 'eigenline of' : 'recta propia de'} $\\lambda_2 = ${tn(e.re[1])}$`, color: ROLE.e2, kind: 'line' },
            ]}
          />
        )}
      </div>
    </Widget>
  );
}
