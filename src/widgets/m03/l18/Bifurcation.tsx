import { useMemo, useState } from 'react';
import {
  Widget,
  Plot,
  Curve,
  FunctionGraph,
  Parametric,
  PointMark,
  Segment,
  Arrow,
  Slider,
  Segmented,
  Toggle,
  Button,
  Readout,
  LiveTex,
  Callout,
  Legend,
  RichText,
  useAnimationFrame,
  useNarrow,
  num,
  ROLE,
  type Vec2,
} from '@/widgets/kit';
import { rk4Step, tn, PlotText, TrajPath, prefersReducedMotion } from './lib';

/*
  Interactivo 4 de m03-l18: diagrama de bifurcación en vivo.
  Pregunta: ¿cómo cambia cualitativamente una dinámica al mover un parámetro?
  Con el deslizador de μ (o «Barrer») el lector recorre la horquilla x' = μx ∓ x³, la silla-nodo x' = μ − x² y la
  forma normal de Hopf r' = μr ∓ r³, θ' = 1. A la derecha, la línea de fases (o el plano de fases en Hopf) para el μ
  actual; a la izquierda, el diagrama de bifurcación se dibuja solo en los valores de μ que ya ha visitado.
*/

type Kind = 'pitch' | 'saddle' | 'hopf';
interface Branch {
  a: number;
  b: number;
  g: (mu: number) => number;
  stable: boolean;
  cycle?: boolean;
}

const sq = Math.sqrt;
function branches(kind: Kind, sub: boolean): Branch[] {
  if (kind === 'saddle')
    return [
      { a: 0, b: 1, g: (m) => sq(m), stable: true },
      { a: 0, b: 1, g: (m) => -sq(m), stable: false },
    ];
  const base: Branch[] = [
    { a: -1, b: 0, g: () => 0, stable: true },
    { a: 0, b: 1, g: () => 0, stable: false },
  ];
  const cycle = kind === 'hopf';
  if (!sub)
    return [...base, { a: 0, b: 1, g: (m) => sq(m), stable: true, cycle }, { a: 0, b: 1, g: (m) => -sq(m), stable: true, cycle }];
  return [...base, { a: -1, b: 0, g: (m) => sq(-m), stable: false, cycle }, { a: -1, b: 0, g: (m) => -sq(-m), stable: false, cycle }];
}

const BINS = 200;
const binOf = (mu: number) => Math.max(0, Math.min(BINS - 1, Math.floor(((mu + 1) / 2) * BINS)));

export default function Bifurcation({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const [kind, setKind] = useState<Kind>('pitch');
  const [sub, setSub] = useState(false);
  const [mu, setMu] = useState(0.5);
  const [visited, setVisited] = useState<boolean[]>(() => {
    const v = Array(BINS).fill(false);
    for (let i = binOf(-1); i <= binOf(0.5); i++) v[i] = true;
    return v;
  });
  const [sweeping, setSweeping] = useState(false);
  const narrow = useNarrow();

  const visit = (m0: number, m1: number) => {
    setVisited((prev) => {
      const next = [...prev];
      const [lo, hi] = m0 < m1 ? [m0, m1] : [m1, m0];
      for (let i = binOf(lo); i <= binOf(hi); i++) next[i] = true;
      return next;
    });
  };
  const moveMu = (m: number) => {
    visit(mu, m);
    setMu(m);
  };

  useAnimationFrame(
    (_t, dt) => {
      const m = Math.min(1, mu + dt / 3);
      visit(mu, m);
      setMu(m);
      if (m >= 1) setSweeping(false);
    },
    sweeping,
  );

  const startSweep = () => {
    setVisited(Array(BINS).fill(false));
    if (prefersReducedMotion()) {
      setVisited(Array(BINS).fill(true));
      setMu(1);
      return;
    }
    setMu(-1);
    setSweeping(true);
  };

  const br = useMemo(() => branches(kind, sub), [kind, sub]);
  const isHopf = kind === 'hopf';

  // flujo 1D y equilibrios para el μ actual
  const f1 = (x: number) => (kind === 'saddle' ? mu - x * x : sub ? mu * x + x * x * x : mu * x - x * x * x);
  const df1 = (x: number) => (kind === 'saddle' ? -2 * x : sub ? mu + 3 * x * x : mu - 3 * x * x);
  const current = br.filter((b) => mu >= b.a - 1e-9 && mu <= b.b + 1e-9);
  const eqPts = (() => {
    const pts: { x: number; stable: boolean; cycle: boolean }[] = [];
    for (const b of current) {
      const x = b.g(mu);
      if (!Number.isFinite(x)) continue;
      if (pts.some((p) => Math.abs(p.x - x) < 1e-6 && p.cycle === !!b.cycle)) continue;
      // en μ = 0 el origen de la horquilla y de Hopf es no hiperbólico: decide el término cúbico
      const atZero = Math.abs(mu) < 1e-9 && Math.abs(x) < 1e-9 && kind !== 'saddle';
      const stable = b.cycle ? b.stable : atZero ? !sub : isHopf ? mu < 0 : df1(x) < 0;
      pts.push({ x, stable, cycle: !!b.cycle });
    }
    return pts.sort((p, q) => p.x - q.x);
  })();

  // diagrama: tramos visitados
  const branchPts = (b: Branch, onlyVisited: boolean): Vec2[] => {
    const pts: Vec2[] = [];
    const n = 200;
    for (let i = 0; i <= n; i++) {
      const m = b.a + ((b.b - b.a) * i) / n;
      const ok = !onlyVisited || visited[binOf(m)];
      pts.push(ok ? [m, b.g(m)] : [NaN, NaN]);
    }
    return pts;
  };

  // Hopf: trayectorias en el plano
  const hopfTraj = useMemo(() => {
    if (!isHopf) return [];
    const s = sub ? 1 : -1;
    const F = (p: Vec2): Vec2 => {
      const r2 = p[0] * p[0] + p[1] * p[1];
      return [mu * p[0] - p[1] + s * p[0] * r2, p[0] + mu * p[1] + s * p[1] * r2];
    };
    const starts: Vec2[] = sub ? [[0.3, 0], [-0.75, 0]] : [[0.08, 0], [-1.5, 0]];
    return starts.map((p0) => {
      const pts: Vec2[] = [p0];
      let p = p0;
      for (let i = 1; i <= 1500; i++) {
        p = rk4Step(F, p, 0.02);
        if (!(Math.hypot(p[0], p[1]) < 2.2)) break;
        if (i % 2 === 0) pts.push(p);
      }
      return pts;
    });
  }, [isHopf, sub, mu]);

  const cycleR = isHopf ? (sub ? (mu < 0 ? sq(-mu) : NaN) : mu > 0 ? sq(mu) : NaN) : NaN;

  const status = (() => {
    if (kind === 'saddle') {
      if (mu < -1e-9) return { tone: 'warn' as const, text: 'Con $\\mu < 0$ no hay equilibrios: todas las trayectorias se van a $-\\infty$.' };
      if (mu < 1e-9) return { tone: 'info' as const, text: 'En $\\mu = 0$ nace un único equilibrio, semiestable y no hiperbólico ($f\'(0) = 0$).' };
      return { tone: 'good' as const, text: 'Con $\\mu > 0$ hay dos equilibrios, $\\pm\\sqrt{\\mu}$: uno estable y otro inestable. Nacen juntos de la nada.' };
    }
    if (Math.abs(mu) < 1e-9)
      return sub
        ? { tone: 'warn' as const, text: `En $\\mu = 0$ el origen es no hiperbólico y lo decide el término cúbico: $\\dot ${isHopf ? 'r = r^3' : 'x = x^3'}$ lo hace inestable.` }
        : { tone: 'info' as const, text: `En $\\mu = 0$ el origen es no hiperbólico, pero el término cúbico lo salva: $\\dot ${isHopf ? 'r = -r^3' : 'x = -x^3'}$ es asintóticamente estable, aunque no exponencialmente.` };
    if (kind === 'pitch')
      return sub
        ? mu < 0
          ? { tone: 'info' as const, text: 'Subcrítica, $\\mu < 0$: el origen es estable, pero solo localmente: lo rodean dos equilibrios inestables $\\pm\\sqrt{-\\mu}$ que marcan el borde de su cuenca.' }
          : { tone: 'warn' as const, text: 'Subcrítica, $\\mu > 0$: el origen se desestabiliza y no queda ningún equilibrio estable cerca. Las trayectorias saltan lejos: una transición brusca.' }
        : mu < 0
          ? { tone: 'good' as const, text: 'Supercrítica, $\\mu < 0$: un único equilibrio, el origen, estable.' }
          : { tone: 'good' as const, text: 'Supercrítica, $\\mu > 0$: el origen se vuelve inestable y le salen dos ramas estables $\\pm\\sqrt{\\mu}$. La simetría $x \\mapsto -x$ se rompe.' };
    return sub
      ? mu < 0
        ? { tone: 'info' as const, text: `Hopf subcrítica, $\\mu < 0$: foco estable rodeado por un ciclo límite inestable de radio $\\sqrt{-\\mu} = ${num(cycleR, 3)}$. Fuera de él, las trayectorias se escapan.` }
        : { tone: 'warn' as const, text: 'Hopf subcrítica, $\\mu > 0$: el ciclo se ha fundido con el origen, que ahora es un foco inestable. No queda nada estable cerca.' }
      : mu < 0
        ? { tone: 'good' as const, text: 'Hopf supercrítica, $\\mu < 0$: foco estable. Los autovalores $\\mu \\pm i$ tienen parte real negativa.' }
        : { tone: 'good' as const, text: `Hopf supercrítica, $\\mu > 0$: el par $\\mu \\pm i$ ha cruzado el eje imaginario y nace un ciclo límite estable de radio $\\sqrt{\\mu} = ${num(cycleR, 3)}$.` };
  })();

  const eqTex = kind === 'saddle' ? `\\dot x = ${tn(mu)} - x^2` : kind === 'pitch' ? `\\dot x = ${tn(mu)}\\,x ${sub ? '+' : '-'} x^3` : `\\dot r = ${tn(mu)}\\,r ${sub ? '+' : '-'} r^3,\\quad \\dot\\theta = 1`;
  const eqColor = (cycle: boolean) => (cycle ? ROLE.w : ROLE.u);

  return (
    <Widget
      locale={locale}
      onReset={() => {
        setKind('pitch');
        setSub(false);
        setMu(0.5);
        setSweeping(false);
        const v = Array(BINS).fill(false);
        for (let i = binOf(-1); i <= binOf(0.5); i++) v[i] = true;
        setVisited(v);
      }}
      hint={en ? "Move $\\mu$ or press “Sweep”: the diagram is drawn at the $\\mu$ values you visit." : "Mueve $\\mu$ o pulsa «Barrer»: el diagrama se dibuja en los valores de $\\mu$ que visitas."}
      controls={
        <>
          <Segmented
            label={en ? "Bifurcation" : "Bifurcación"}
            value={kind}
            onChange={(k) => {
              setKind(k);
              setVisited(Array(BINS).fill(false));
              setSweeping(false);
            }}
            options={[
              { value: 'saddle', label: en ? 'Saddle-node' : 'Silla-nodo' },
              { value: 'pitch', label: en ? 'Pitchfork' : 'Horquilla' },
              { value: 'hopf', label: 'Hopf' },
            ]}
          />
          {kind !== 'saddle' && (
            <Toggle
              label={en ? "Subcritical" : "Subcrítica"}
              checked={sub}
              onChange={(v) => {
                setSub(v);
                setVisited(Array(BINS).fill(false));
              }}
            />
          )}
          <Slider label={en ? "Parameter $\\mu$" : "Parámetro $\\mu$"} value={mu} min={-1} max={1} step={0.01} onChange={moveMu} format={(v) => num(v, 2)} color={ROLE.u} />
          <Button variant="primary" onClick={startSweep} disabled={sweeping}>
            {en ? 'Sweep μ from −1 to 1' : 'Barrer μ de −1 a 1'}
          </Button>
        </>
      }
      readouts={
        <>
          <LiveTex tex={eqTex} />
          {isHopf ? (
            <>
              <LiveTex tex={`\\lambda(\\mat{J}(\\vb{0})) = ${tn(mu)} \\pm i`} />
              <Readout label={en ? "Limit-cycle radius" : "Radio del ciclo límite"} value={Number.isFinite(cycleR) ? num(cycleR, 3) : (en ? 'none' : 'no hay')} color={ROLE.w} />
            </>
          ) : (
            <>
              <Readout label={en ? "Number of equilibria" : "Número de equilibrios"} value={String(eqPts.length)} emphasis />
              {eqPts.map((p, i) => (
                <Readout key={i} label={`$x^* = ${tn(p.x)}$`} value={`f′ = ${num(df1(p.x))}`} color={ROLE.u} />
              ))}
            </>
          )}
          <Callout tone={status.tone}>
            <RichText text={en ? (kind === 'saddle' ? (mu < -1e-9 ? 'With $\\mu < 0$ there are no equilibria: all trajectories go to $-\\infty$.' : mu < 1e-9 ? "At $\\mu = 0$ one semistable nonhyperbolic equilibrium is born ($f'(0) = 0$)." : 'With $\\mu > 0$ there are two equilibria, $\\pm\\sqrt{\\mu}$: one stable and one unstable. They arise together.') : Math.abs(mu) < 1e-9 ? (sub ? `At $\\mu = 0$ the origin is nonhyperbolic and the cubic term decides: $\\dot ${isHopf ? 'r = r^3' : 'x = x^3'}$ makes it unstable.` : `At $\\mu = 0$ the origin is nonhyperbolic, but the cubic term saves it: $\\dot ${isHopf ? 'r = -r^3' : 'x = -x^3'}$ is asymptotically stable, though not exponentially.`) : kind === 'pitch' ? (sub ? (mu < 0 ? 'Subcritical, $\\mu < 0$: the origin is locally stable, surrounded by two unstable equilibria $\\pm\\sqrt{-\\mu}$ marking the basin boundary.' : 'Subcritical, $\\mu > 0$: the origin becomes unstable and no stable equilibrium remains nearby. Trajectories jump away: an abrupt transition.') : (mu < 0 ? 'Supercritical, $\\mu < 0$: one stable equilibrium at the origin.' : 'Supercritical, $\\mu > 0$: the origin becomes unstable and two stable branches $\\pm\\sqrt{\\mu}$ appear. The symmetry $x \\mapsto -x$ breaks.')) : sub ? (mu < 0 ? `Subcritical Hopf, $\\mu < 0$: stable focus surrounded by an unstable limit cycle of radius $\\sqrt{-\\mu} = ${num(cycleR, 3)}$. Trajectories outside escape.` : 'Subcritical Hopf, $\\mu > 0$: the cycle has merged with the origin, now an unstable focus. Nothing stable remains nearby.') : (mu < 0 ? 'Supercritical Hopf, $\\mu < 0$: stable focus. Eigenvalues $\\mu \\pm i$ have negative real part.' : `Supercritical Hopf, $\\mu > 0$: $\\mu \\pm i$ crosses the imaginary axis and a stable limit cycle of radius $\\sqrt{\\mu} = ${num(cycleR, 3)}$ appears.`)) : status.text} />
          </Callout>
        </>
      }
    >
      <div style={{ display: 'grid', gridTemplateColumns: narrow ? 'minmax(0, 1fr)' : 'minmax(0, 1.15fr) minmax(0, 1fr)', gap: '0.75rem', alignItems: 'start' }}>
        <div style={{ minWidth: 0 }}>
          <div style={{ font: '600 0.76rem var(--font-sans)', color: 'var(--ink-2)', margin: '0 0 0.15rem 0.2rem' }}>
            <RichText text={isHopf ? (en ? 'Bifurcation diagram: $\\pm r^*$ versus $\\mu$' : 'Diagrama de bifurcación: $\\pm r^*$ frente a $\\mu$') : (en ? 'Bifurcation diagram: $x^*$ versus $\\mu$' : 'Diagrama de bifurcación: $x^*$ frente a $\\mu$')} />
          </div>
          <Plot x={[-1, 1]} y={[-1.4, 1.4]} equal={false} height={narrow ? 230 : 300} grid="major" xStep={0.5} yStep={0.5} margin={{ left: 30, bottom: 22, top: 8, right: 10 }} ariaLabel={en ? "Bifurcation diagram" : "Diagrama de bifurcación"}>
            {br.map((b, i) => (
              <Curve key={`g${i}`} points={branchPts(b, false)} color="var(--ink-3)" width={1} opacity={0.35} dashed />
            ))}
            {br.map((b, i) => (
              <Curve key={`v${i}`} points={branchPts(b, true)} color={b.cycle ? ROLE.w : ROLE.u} width={2.6} dashed={!b.stable} />
            ))}
            <Segment from={[mu, -1.4]} to={[mu, 1.4]} color="var(--accent)" width={1.25} opacity={0.6} />
            {eqPts.map((p, i) => (
              <PointMark key={i} at={[mu, p.x]} color={eqColor(p.cycle)} r={5} hollow={!p.stable} />
            ))}
            <PlotText at={[1, -1.4]} anchor="end" offset={[-2, -10]} style={{ fontSize: 12 }}>
              μ
            </PlotText>
          </Plot>
        </div>
        <div style={{ minWidth: 0 }}>
          <div style={{ font: '600 0.76rem var(--font-sans)', color: 'var(--ink-2)', margin: '0 0 0.15rem 0.2rem' }}>
            <RichText text={isHopf ? `${en ? 'Phase plane for' : 'Plano de fases para'} $\\mu = ${tn(mu)}$` : `${en ? 'Phase line' : 'Línea de fases'}: $\\dot x = f(x)$ ${en ? 'for' : 'para'} $\\mu = ${tn(mu)}$`} />
          </div>
          {isHopf ? (
            <Plot x={[-1.6, 1.6]} y={[-1.6, 1.6]} height={narrow ? 260 : 300} grid="major" xStep={0.5} yStep={0.5} ticks={false} ariaLabel={en ? "Phase plane of the Hopf normal form" : "Plano de fases de la forma normal de Hopf"}>
              {Number.isFinite(cycleR) && <Parametric f={(t) => [Math.round(cycleR * Math.cos(t) * 1e6) / 1e6, Math.round(cycleR * Math.sin(t) * 1e6) / 1e6]} color={ROLE.w} width={2.6} dashed={sub} />}
              {hopfTraj.map((t, i) => (
                <TrajPath key={i} points={t} color={i === 0 ? ROLE.u : 'var(--viz-2)'} width={1.5} opacity={0.9} />
              ))}
              <PointMark at={[0, 0]} color="var(--ink)" r={4.5} hollow={Math.abs(mu) < 1e-9 ? sub : mu > 0} />
            </Plot>
          ) : (
            <Plot x={[-1.6, 1.6]} y={[-1.2, 1.2]} equal={false} height={narrow ? 220 : 300} grid="major" xStep={0.5} yStep={0.5} margin={{ left: 30, bottom: 22, top: 8, right: 10 }} ariaLabel={en ? "Phase line" : "Línea de fases"}>
              <FunctionGraph f={f1} color="var(--ink-3)" width={1.6} />
              {[-1.45, -1.15, -0.85, -0.55, -0.25, 0.25, 0.55, 0.85, 1.15, 1.45].map((x) => {
                const v = f1(x);
                if (Math.abs(v) < 0.02 || eqPts.some((p) => Math.abs(p.x - x) < 0.12)) return null;
                const d = v > 0 ? 0.13 : -0.13;
                return <Arrow key={x} from={[x - d / 2, 0]} to={[x + d / 2, 0]} color="var(--ink)" width={2.2} headSize={8} />;
              })}
              {eqPts.map((p, i) => (
                <PointMark key={i} at={[p.x, 0]} color={ROLE.u} r={6} hollow={!p.stable} />
              ))}
              <PlotText at={[-1.6, 1.2]} anchor="start" offset={[4, 8]} style={{ fontSize: 11, fontWeight: 500 }}>
                f(x)
              </PlotText>
            </Plot>
          )}
        </div>
      </div>
      <div style={{ marginTop: '0.4rem' }}>
        <Legend
          items={[
            { label: en ? 'stable equilibrium' : 'equilibrio estable', color: ROLE.u, kind: 'line' },
            { label: en ? 'unstable equilibrium' : 'equilibrio inestable', color: ROLE.u, kind: 'dash' },
            ...(isHopf
              ? [
                  { label: en ? 'limit cycle (± radius)' : 'ciclo límite (± radio)', color: ROLE.w, kind: 'line' as const },
                  { label: en ? 'unstable cycle' : 'ciclo inestable', color: ROLE.w, kind: 'dash' as const },
                ]
              : []),
          ]}
        />
      </div>
    </Widget>
  );
}
