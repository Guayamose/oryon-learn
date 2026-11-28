import { useEffect, useMemo, useState } from 'react';
import {
  Widget,
  Plot,
  Contours,
  Parametric,
  Polygon,
  PointMark,
  Slider,
  Select,
  Button,
  Readout,
  LiveTex,
  Callout,
  Legend,
  RichText,
  ControlGroup,
  LineChart,
  useNarrow,
  num,
  pct,
  ROLE,
  type Mat2,
  type Vec2,
} from '@/widgets/kit';
import { rk4Step, matTex, DirectionField, TrajPath, type Field } from './lib';

/*
  Interactivo 2 de m03-l18: certificar una cuenca de atracción con una función de Lyapunov cuadrática.
  Pregunta: ¿qué región puedo garantizar que acaba en el equilibrio sin resolver la ecuación?
  El lector edita V(x) = xᵀPx y ve sombreada la región donde V̇ > 0. El mayor conjunto de subnivel {V ≤ c} que no
  la toca (c = c*) es una estimación certificada de la cuenca. Se compara con la cuenca verdadera, calculada por
  simulación (línea discontinua), y al pulsar en el plano se ve V(x(t)) a lo largo de una trayectoria.
*/

type SysKey = 'vdpr' | 'well' | 'pend';
interface SysDef {
  label: string;
  f: Field;
  A: Mat2;
  x: [number, number];
  y: [number, number];
  /** ¿acaba en el origen? (tras integrar) */
  converged: (p: Vec2) => boolean;
  T: number;
}

const SYS: Record<SysKey, SysDef> = {
  vdpr: {
    label: 'Van der Pol hacia atrás',
    f: (p) => [-p[1], p[0] + (p[0] * p[0] - 1) * p[1]],
    A: [
      [0, -1],
      [1, -1],
    ],
    x: [-3.2, 3.2],
    y: [-3, 3],
    converged: (p) => Math.hypot(p[0], p[1]) < 0.1,
    T: 30,
  },
  well: {
    label: 'Pozo cúbico amortiguado',
    f: (p) => [p[1], -p[0] - p[1] + (p[0] * p[0] * p[0]) / 3],
    A: [
      [0, 1],
      [-1, -1],
    ],
    x: [-3.5, 3.5],
    y: [-3, 3],
    converged: (p) => Math.hypot(p[0], p[1]) < 0.1,
    T: 30,
  },
  pend: {
    label: 'Péndulo amortiguado (c = 0.5)',
    f: (p) => [p[1], -Math.sin(p[0]) - 0.5 * p[1]],
    A: [
      [0, 1],
      [-1, -0.5],
    ],
    x: [-5, 5],
    y: [-3, 3],
    converged: (p) => Math.hypot(p[0], p[1]) < 0.3,
    T: 45,
  },
};

/** Resuelve AᵀP + PA = −Q con Q = I (P simétrica 2×2) por Cramer. */
function lyapunovP(A: Mat2): [number, number, number] {
  const [[a, b], [c, d]] = A;
  // incógnitas (p11, p12, p22)
  const M = [
    [2 * a, 2 * c, 0],
    [b, a + d, c],
    [0, 2 * b, 2 * d],
  ];
  const rhs = [-1, 0, -1];
  const det3 = (m: number[][]) => m[0][0] * (m[1][1] * m[2][2] - m[1][2] * m[2][1]) - m[0][1] * (m[1][0] * m[2][2] - m[1][2] * m[2][0]) + m[0][2] * (m[1][0] * m[2][1] - m[1][1] * m[2][0]);
  const D = det3(M);
  const sol = [0, 1, 2].map((j) => det3(M.map((row, i) => row.map((v, k) => (k === j ? rhs[i] : v)))) / D);
  return [sol[0], sol[1], sol[2]];
}

/** Redondeo a 1e-7: Math.sin/cos pueden diferir en el último bit entre SSR y navegador. */
const rd = (v: number) => Math.round(v * 1e7) / 1e7;

const symEig = (a: number, b: number, d: number) => {
  const m = (a + d) / 2;
  const s = Math.hypot((a - d) / 2, b);
  return [m - s, m + s] as [number, number];
};

/* Cuenca verdadera por simulación: rejilla calculada una vez por sistema (en el cliente). */
const NX = 150;
const basinCache = new Map<SysKey, { ny: number; data: Uint8Array; area: number }>();
function computeBasin(key: SysKey) {
  const cached = basinCache.get(key);
  if (cached) return cached;
  const s = SYS[key];
  const ny = Math.round((NX * (s.y[1] - s.y[0])) / (s.x[1] - s.x[0]));
  const data = new Uint8Array(NX * ny);
  const h = 0.06;
  const n = Math.round(s.T / h);
  let count = 0;
  for (let j = 0; j < ny; j++)
    for (let i = 0; i < NX; i++) {
      let p: Vec2 = [s.x[0] + ((s.x[1] - s.x[0]) * (i + 0.5)) / NX, s.y[0] + ((s.y[1] - s.y[0]) * (j + 0.5)) / ny];
      let ok = 0;
      for (let k = 0; k < n; k++) {
        p = rk4Step(s.f, p, h);
        if (!(Math.abs(p[0]) < 25 && Math.abs(p[1]) < 25)) break;
        if (Math.hypot(p[0], p[1]) < 0.02) {
          ok = 1;
          break;
        }
      }
      if (!ok && Math.abs(p[0]) < 25 && s.converged(p)) ok = 1;
      data[j * NX + i] = ok;
      count += ok;
    }
  const cell = ((s.x[1] - s.x[0]) / NX) * ((s.y[1] - s.y[0]) / ny);
  const res = { ny, data, area: count * cell };
  basinCache.set(key, res);
  return res;
}

export default function LyapunovCertificate({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const [key, setKey] = useState<SysKey>('vdpr');
  const s = SYS[key];
  const P0 = useMemo(() => lyapunovP(s.A), [key]); // eslint-disable-line react-hooks/exhaustive-deps
  const [p, setP] = useState<[number, number, number]>(() => lyapunovP(SYS.vdpr.A));
  const [cFrac, setCFrac] = useState<number | null>(null); // null: c = c*
  const [basin, setBasin] = useState<{ ny: number; data: Uint8Array; area: number } | null>(null);
  const [seed, setSeed] = useState<Vec2 | null>(null);
  const narrow = useNarrow();

  useEffect(() => {
    setBasin(null);
    const id = window.setTimeout(() => setBasin(computeBasin(key)), 30);
    return () => window.clearTimeout(id);
  }, [key]);

  const [p11, p12, p22] = p;
  const V = (x: number, y: number) => p11 * x * x + 2 * p12 * x * y + p22 * y * y;
  const Vdot = (x: number, y: number) => {
    const [fx, fy] = s.f([x, y]);
    return 2 * ((p11 * x + p12 * y) * fx + (p12 * x + p22 * y) * fy);
  };
  const eigP = symEig(p11, p12, p22);
  const posDef = eigP[0] > 1e-6;
  // V̇ cerca del origen: −Q = AᵀP + PA
  const [[a, b], [c, d]] = s.A;
  const q11 = -2 * (a * p11 + c * p12);
  const q12 = -(b * p11 + (a + d) * p12 + c * p22);
  const q22 = -2 * (b * p12 + d * p22);
  const eigQ = symEig(q11, q12, q22);

  // c* = ínfimo de V en la región V̇ > 0 (búsqueda radial)
  const { cStar, touch } = useMemo(() => {
    if (!posDef) return { cStar: 0, touch: null as Vec2 | null };
    let best = Infinity;
    let at: Vec2 | null = null;
    const R = 2 * Math.max(s.x[1], s.y[1]);
    for (let k = 0; k < 720; k++) {
      const t = (2 * Math.PI * k) / 720;
      const u = Math.cos(t);
      const w = Math.sin(t);
      for (let r = 0.004; r < R; r += 0.004) {
        const x = r * u;
        const y = r * w;
        const v = V(x, y);
        if (v >= best) break;
        if (Vdot(x, y) > 1e-12 * r * r) {
          // refina el primer cruce de V̇ = 0 en (r − 0.004, r] por bisección
          let lo = r - 0.004;
          let hi = r;
          for (let it = 0; it < 18; it++) {
            const mid = 0.5 * (lo + hi);
            if (Vdot(mid * u, mid * w) > 1e-12 * mid * mid) hi = mid;
            else lo = mid;
          }
          const vh = V(hi * u, hi * w);
          if (vh < best) {
            best = vh;
            at = [rd(hi * u), rd(hi * w)];
          }
          break;
        }
      }
    }
    return { cStar: Number.isFinite(best) ? best : 0, touch: at };
  }, [key, p11, p12, p22, posDef]); // eslint-disable-line react-hooks/exhaustive-deps

  // mayor nivel que cabe en la ventana: escala del deslizador
  const cWin = useMemo(() => {
    if (!posDef) return 1;
    let m = Infinity;
    for (let k = 0; k < 360; k++) {
      const t = (2 * Math.PI * k) / 360;
      const ex = Math.abs(Math.cos(t)) > 1e-9 ? s.x[1] / Math.abs(Math.cos(t)) : Infinity;
      const ey = Math.abs(Math.sin(t)) > 1e-9 ? s.y[1] / Math.abs(Math.sin(t)) : Infinity;
      const rr = Math.min(ex, ey);
      m = Math.min(m, V(rr * Math.cos(t), rr * Math.sin(t)));
    }
    return m;
  }, [key, p11, p12, p22, posDef]); // eslint-disable-line react-hooks/exhaustive-deps

  const cMax = Math.max(cWin, cStar * 1.05, 1e-6);
  const cLevel = cFrac === null ? cStar : cFrac * cMax;
  // sin AᵀP + PA ⪯ 0, V̇ > 0 en puntos arbitrariamente cerca del origen y ningún nivel c > 0 certifica nada
  const certified = posDef && eigQ[0] >= -1e-9 && cStar > 0 && cLevel <= cStar * (1 + 1e-9);
  const ellArea = posDef ? (Math.PI * cLevel) / Math.sqrt(eigP[0] * eigP[1]) : 0;

  // elipse {V = c}: x = Q diag(sqrt(c/d)) (cos, sin)
  const ellipse = (cc: number) => {
    const th = 0.5 * Math.atan2(2 * p12, p11 - p22);
    const ct = Math.cos(th);
    const st = Math.sin(th);
    const d1 = p11 * ct * ct + 2 * p12 * ct * st + p22 * st * st;
    const d2 = p11 * st * st - 2 * p12 * ct * st + p22 * ct * ct;
    const r1 = Math.sqrt(Math.max(0, cc) / d1);
    const r2 = Math.sqrt(Math.max(0, cc) / d2);
    return (t: number): Vec2 => [rd(r1 * Math.cos(t) * ct - r2 * Math.sin(t) * st), rd(r1 * Math.cos(t) * st + r2 * Math.sin(t) * ct)];
  };

  const basinF = useMemo(() => {
    if (!basin) return null;
    // la rejilla 0/1 se suaviza con un núcleo binomial 5×5 (separable) y se interpola bilinealmente: el contorno
    // de nivel 0.5 sigue el borde real sin el escalonado de las celdas
    const ny = basin.ny;
    const raw = (i: number, j: number) => (i < 0 || j < 0 || i >= NX || j >= ny ? 0 : basin.data[j * NX + i]);
    const w = [1, 4, 6, 4, 1];
    const tmp = new Float32Array(NX * ny);
    const sm = new Float32Array(NX * ny);
    for (let j = 0; j < ny; j++)
      for (let i = 0; i < NX; i++) {
        let acc = 0;
        for (let k = -2; k <= 2; k++) acc += w[k + 2] * raw(i + k, j);
        tmp[j * NX + i] = acc / 16;
      }
    for (let j = 0; j < ny; j++)
      for (let i = 0; i < NX; i++) {
        let acc = 0;
        for (let k = -2; k <= 2; k++) acc += w[k + 2] * (j + k < 0 || j + k >= ny ? 0 : tmp[(j + k) * NX + i]);
        sm[j * NX + i] = acc / 16;
      }
    const at = (i: number, j: number) => (i < 0 || j < 0 || i >= NX || j >= ny ? 0 : sm[j * NX + i]);
    return (x: number, y: number) => {
      const gx = ((x - s.x[0]) / (s.x[1] - s.x[0])) * NX - 0.5;
      const gy = ((y - s.y[0]) / (s.y[1] - s.y[0])) * ny - 0.5;
      const i = Math.floor(gx);
      const j = Math.floor(gy);
      const u = gx - i;
      const v = gy - j;
      return (1 - u) * (1 - v) * at(i, j) + u * (1 - v) * at(i + 1, j) + (1 - u) * v * at(i, j + 1) + u * v * at(i + 1, j + 1);
    };
  }, [basin]); // eslint-disable-line react-hooks/exhaustive-deps

  const VdotF = useMemo(() => (x: number, y: number) => Vdot(x, y), [key, p11, p12, p22]); // eslint-disable-line react-hooks/exhaustive-deps
  const VF = useMemo(() => (x: number, y: number) => V(x, y), [p11, p12, p22]); // eslint-disable-line react-hooks/exhaustive-deps

  const traj = useMemo(() => {
    if (!seed) return null;
    const pts: Vec2[] = [seed];
    const vals: [number, number][] = [[0, V(seed[0], seed[1])]];
    let q = seed;
    const hh = 0.02;
    for (let i = 1; i <= Math.round(16 / hh); i++) {
      q = rk4Step(s.f, q, hh);
      if (!(Math.abs(q[0]) < 30 && Math.abs(q[1]) < 30)) break;
      if (i % 3 === 0) {
        pts.push(q);
        vals.push([i * hh, V(q[0], q[1])]);
      }
    }
    let monotone = true;
    for (let i = 1; i < vals.length; i++) if (vals[i][1] > vals[i - 1][1] + 1e-9) monotone = false;
    return { pts, vals, monotone };
  }, [seed, key, p11, p12, p22]); // eslint-disable-line react-hooks/exhaustive-deps

  const changeSystem = (k: SysKey) => {
    setKey(k);
    setP(lyapunovP(SYS[k].A));
    setCFrac(null);
    setSeed(null);
  };

  const status = (() => {
    if (!posDef) return { tone: 'warn' as const, text: '$\\mat{P}$ no es definida positiva: $V$ no tiene un mínimo estricto en el origen y no sirve como candidata.' };
    if (eigQ[0] < -1e-9) return { tone: 'warn' as const, text: '$\\mat{A}\\T\\mat{P} + \\mat{P}\\mat{A}$ no es definida negativa: $\\dot V > 0$ en puntos arbitrariamente cerca del origen y $c^* = 0$. Esta $\\mat{P}$ no certifica nada.' };
    if (eigQ[0] < 1e-6) return { tone: 'info' as const, text: '$\\dot V$ es solo semidefinida cerca del origen: se anula sobre una recta. El certificado necesita además el principio de LaSalle (ninguna trayectoria se queda en $\\dot V = 0$).' };
    if (!certified) return { tone: 'warn' as const, text: 'El conjunto $\\{V \\le c\\}$ invade la región roja: allí $V$ puede crecer y el conjunto ya no es invariante. No certifica nada.' };
    return { tone: 'good' as const, text: 'Todo $\\{V \\le c\\}$ está donde $\\dot V \\le 0$: las trayectorias que empiezan dentro no salen y acaban en el origen. Es una estimación certificada de la cuenca.' };
  })();

  const slider = (i: 0 | 1 | 2, label: string, min: number, max: number) => (
    <Slider
      label={label}
      value={p[i]}
      min={min}
      max={max}
      step={0.01}
      onChange={(v) => {
        const n = [...p] as [number, number, number];
        n[i] = v;
        setP(n);
      }}
      format={(v) => num(v, 2)}
    />
  );

  const good = certified ? ROLE.u : 'var(--viz-8)';

  return (
    <Widget
      locale={locale}
      onReset={() => changeSystem(key)}
      hint={en ? "Change the entries of $\\mat{P}$ and level $c$. Click the plane to see $V$ along a trajectory." : "Mueve las entradas de $\\mat{P}$ y el nivel $c$. Pulsa en el plano para ver $V$ a lo largo de una trayectoria."}
      controls={
        <>
          <Select label={en ? "System" : "Sistema"} value={key} options={(Object.keys(SYS) as SysKey[]).map((k) => ({ value: k, label: en ? ({ vdpr: 'Reverse Van der Pol', well: 'Damped cubic well', pend: 'Damped pendulum (c = 0.5)' } as const)[k] : SYS[k].label }))} onChange={changeSystem} />
          <ControlGroup title={en ? "Quadratic candidate" : "Candidata cuadrática"}>
            {slider(0, '$p_{11}$', 0.05, 3)}
            {slider(1, '$p_{12}$', -1.5, 1.5)}
            {slider(2, '$p_{22}$', 0.05, 3)}
          </ControlGroup>
          <Slider label={en ? "Level $c$" : "Nivel $c$"} value={cLevel} min={0} max={cMax} step={cMax / 400} onChange={(v) => setCFrac(v / cMax)} format={(v) => num(v, 3)} color={good} />
          <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
            <Button variant="primary" onClick={() => setCFrac(null)}>
              c = c*
            </Button>
            <Button
              onClick={() => {
                setP(P0);
                setCFrac(null);
              }}
            >
              P de Lyapunov
            </Button>
          </div>
        </>
      }
      readouts={
        <>
          <LiveTex tex={`\\mat{P} = ${matTex([[p11, p12], [p12, p22]])}`} />
          <Readout label={en ? "Eigenvalues of $\\mat{P}$" : "Autovalores de $\\mat{P}$"} value={`${num(eigP[0])}, ${num(eigP[1])}`} />
          <Readout label={en ? "Eigenvalues of $\\mat{A}\\T\\mat{P} + \\mat{P}\\mat{A}$" : "Autovalores de $\\mat{A}\\T\\mat{P} + \\mat{P}\\mat{A}$"} value={`${num(-eigQ[1])}, ${num(-eigQ[0])}`} />
          <Readout label={en ? "Largest certified level $c^*$" : "Mayor nivel certificado $c^*$"} value={num(cStar, 3)} emphasis />
          <Readout label={en ? "Certified area / basin area" : "Área certificada / área de la cuenca"} value={basin && certified ? pct(ellArea / basin.area) : basin ? (en ? 'not certified' : 'no certifica') : (en ? 'calculating…' : 'calculando…')} />
          {traj && <Readout label={en ? "$V(\\vb{x}(t))$ always decreases" : "$V(\\vb{x}(t))$ decrece siempre"} value={traj.monotone ? (en ? 'yes' : 'sí') : 'no'} />}
          <Callout tone={status.tone}>
            <RichText text={en ? (!posDef ? '$\\mat{P}$ is not positive definite: $V$ has no strict minimum at the origin and is not a suitable candidate.' : eigQ[0] < -1e-9 ? '$\\mat{A}\\T\\mat{P} + \\mat{P}\\mat{A}$ is not negative definite: $\\dot V > 0$ arbitrarily close to the origin and $c^* = 0$. This $\\mat{P}$ certifies nothing.' : eigQ[0] < 1e-6 ? '$\\dot V$ is only semidefinite near the origin: it vanishes on a line. The certificate also needs LaSalle’s principle (no trajectory remains in $\\dot V = 0$).' : !certified ? 'The set $\\{V \\le c\\}$ enters the red region: $V$ can grow there and the set is no longer invariant. It certifies nothing.' : 'All of $\\{V \\le c\\}$ lies where $\\dot V \\le 0$: trajectories starting inside stay inside and reach the origin. This is a certified estimate of the basin.') : status.text} />
          </Callout>
        </>
      }
    >
      <Plot x={s.x} y={s.y} height={narrow ? 300 : 400} grid="major" xStep={1} yStep={1} ticks={!narrow} onClick={(q) => setSeed(q)} ariaLabel={en ? "Region where the derivative of V is positive and certified sublevel set" : "Región donde la derivada de V es positiva y conjunto de subnivel certificado"}>
        <g opacity={0.2}>
          <Contours f={VdotF} levels={[0]} color="none" fillRamp={() => 'var(--viz-8)'} resolution={narrow ? 90 : 130} />
        </g>
        <Contours f={VdotF} levels={[0]} color="var(--viz-8)" width={1} resolution={narrow ? 90 : 130} />
        <DirectionField f={s.f} step={0.5} opacity={0.35} />
        {posDef && cStar > 0 && [0.5, 1.5, 2.5].map((m) => <Parametric key={m} f={ellipse(m * cStar)} color="var(--ink-3)" width={0.9} opacity={0.6} />)}
        {basinF && <Contours f={basinF} levels={[0.5]} color="var(--ink)" width={1.6} resolution={narrow ? 160 : 240} />}
        {posDef && cLevel > 0 && (
          <Polygon
            points={Array.from({ length: 120 }, (_, i) => ellipse(cLevel)((2 * Math.PI * i) / 120))}
            fill={good}
            fillOpacity={0.16}
            stroke={good}
            width={2.4}
          />
        )}
        {certified && cFrac === null && touch && <PointMark at={touch} color="var(--viz-8)" r={5} />}
        {traj && <TrajPath points={traj.pts} color="var(--viz-2)" width={2} />}
        {seed && <PointMark at={seed} color="var(--viz-2)" r={4} />}
        <PointMark at={[0, 0]} color="var(--ink)" r={4} />
      </Plot>
      <div style={{ marginTop: '0.4rem' }}>
        <Legend
          items={[
            { label: en ? 'region where $\\dot V > 0$' : 'región donde $\\dot V > 0$', color: 'var(--viz-8)', kind: 'area' },
            { label: en ? 'set $\\{V \\le c\\}$' : 'conjunto $\\{V \\le c\\}$', color: good, kind: 'area' },
            { label: en ? 'actual basin boundary (simulated)' : 'borde de la cuenca real (simulada)', color: 'var(--ink)', kind: 'line' },
            { label: en ? 'launched trajectory' : 'trayectoria lanzada', color: 'var(--viz-2)', kind: 'arrow' },
          ]}
        />
      </div>
      {traj && (
        <div style={{ marginTop: '0.4rem' }}>
          <div style={{ font: '600 0.76rem var(--font-sans)', color: 'var(--ink-2)', margin: '0 0 0.1rem 0.25rem' }}>
            <RichText text={en ? "$V(\\vb{x}(t))$ along the launched trajectory" : "$V(\\vb{x}(t))$ a lo largo de la trayectoria lanzada"} />
          </div>
          <LineChart series={[{ name: 'V(x(t))', points: traj.vals, color: 'var(--viz-2)' }]} x={{ label: 't' }} y={{ label: 'V' }} height={140} />
        </div>
      )}
    </Widget>
  );
}
