import { useMemo, useState, type ReactElement } from 'react';
import {
  Widget,
  Plot,
  Arrow,
  Draggable,
  DraggableVector,
  InfiniteLine,
  Polygon,
  Curve,
  PointMark,
  Segment,
  Segmented,
  Select,
  Readout,
  Callout,
  Legend,
  RichText,
  useNarrow,
  type Vec2,
} from '@/widgets/kit';
import { num, short, PlotText } from './lib';

/*
  Interactivo 1 de m06-l01: el problema por dentro.
  Pregunta: ¿qué diferencia un problema que tiene solución de uno que no, aunque se escriba igual?
  El lector elige objetivo (distancia a un punto c o función lineal g·x), sentido (minimizar o maximizar) y conjunto
  factible, y arrastra c o g. El interactivo resuelve el problema en forma cerrada y distingue cuatro destinos:
  óptimo alcanzado, ínfimo no alcanzado, no acotado e infactible. Maximizar f es minimizar −f: el valor óptimo cambia
  de signo.
*/

type ObjK = 'dist' | 'lin';
type SetK = 'all' | 'ball' | 'open' | 'line' | 'empty' | 'outside';
type Status = 'attained' | 'notAttained' | 'unbounded' | 'infeasible' | 'flat';

const R = 1.3; // radio de las bolas
const N: Vec2 = [2, 1]; // normal de la recta n·x = B
const B = 2;
const nn = Math.hypot(...N);
const EMPTY_HALF = 1.5; // semiplano x ≥ 1.5 del caso infactible (junto con la bola unidad)

const SETS: { value: SetK; label: string }[] = [
  { value: 'ball', label: 'Bola cerrada ‖x‖ ≤ 1.3' },
  { value: 'open', label: 'Bola abierta ‖x‖ < 1.3' },
  { value: 'all', label: 'Sin restricciones (todo ℝ²)' },
  { value: 'line', label: 'Recta 2x + y = 2' },
  { value: 'outside', label: 'Exterior ‖x‖ ≥ 1.3 (no convexo)' },
  { value: 'empty', label: 'Bola unidad y x ≥ 1.5 (incompatibles)' },
];

interface Sol {
  status: Status;
  x?: Vec2; // minimizador (o punto límite si no se alcanza)
  p: number; // valor óptimo del problema de minimización
}

const unit = (v: Vec2): Vec2 => {
  const n = Math.hypot(...v);
  return n < 1e-9 ? [1, 0] : [v[0] / n, v[1] / n];
};

function solve(obj: ObjK, max: boolean, set: SetK, c: Vec2, g: Vec2): Sol {
  if (set === 'empty') return { status: 'infeasible', p: Infinity };
  if (obj === 'dist') {
    const nc = Math.hypot(...c);
    if (!max) {
      switch (set) {
        case 'all':
          return { status: 'attained', x: c, p: 0 };
        case 'ball': {
          const x: Vec2 = nc <= R ? c : [(R * c[0]) / nc, (R * c[1]) / nc];
          return { status: 'attained', x, p: (x[0] - c[0]) ** 2 + (x[1] - c[1]) ** 2 };
        }
        case 'open':
          if (nc < R) return { status: 'attained', x: c, p: 0 };
          return { status: 'notAttained', x: [(R * c[0]) / nc, (R * c[1]) / nc], p: (nc - R) ** 2 };
        case 'line': {
          const t = (N[0] * c[0] + N[1] * c[1] - B) / (nn * nn);
          const x: Vec2 = [c[0] - t * N[0], c[1] - t * N[1]];
          return { status: 'attained', x, p: t * t * nn * nn };
        }
        case 'outside': {
          if (nc >= R) return { status: 'attained', x: c, p: 0 };
          if (nc < 1e-9) return { status: 'attained', x: [R, 0], p: R * R };
          return { status: 'attained', x: [(R * c[0]) / nc, (R * c[1]) / nc], p: (R - nc) ** 2 };
        }
      }
    }
    // maximizar la distancia = minimizar −‖x − c‖²
    const u = nc < 1e-9 ? ([-1, 0] as Vec2) : ([-c[0] / nc, -c[1] / nc] as Vec2);
    if (set === 'ball') return { status: 'attained', x: [R * u[0], R * u[1]], p: -((nc + R) ** 2) };
    if (set === 'open') return { status: 'notAttained', x: [R * u[0], R * u[1]], p: -((nc + R) ** 2) };
    return { status: 'unbounded', p: -Infinity };
  }
  // objetivo lineal f = g·x; se minimiza g' · x con g' = ±g
  const gp: Vec2 = max ? [-g[0], -g[1]] : g;
  const ng = Math.hypot(...gp);
  if (set === 'ball') return { status: 'attained', x: [(-R * gp[0]) / ng, (-R * gp[1]) / ng], p: -R * ng };
  if (set === 'open') return { status: 'notAttained', x: [(-R * gp[0]) / ng, (-R * gp[1]) / ng], p: -R * ng };
  if (set === 'line') {
    const cr = gp[0] * N[1] - gp[1] * N[0];
    if (Math.abs(cr) < 1e-6) {
      const x0: Vec2 = [(B * N[0]) / (nn * nn), (B * N[1]) / (nn * nn)];
      return { status: 'flat', x: x0, p: gp[0] * x0[0] + gp[1] * x0[1] };
    }
  }
  return { status: 'unbounded', p: -Infinity };
}

const circle = (r: number, n = 90): Vec2[] => Array.from({ length: n }, (_, i) => [r * Math.cos((2 * Math.PI * i) / n), r * Math.sin((2 * Math.PI * i) / n)] as Vec2);

export default function FeasibleSetLab({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const [obj, setObj] = useState<ObjK>('dist');
  const [max, setMax] = useState(false);
  const [set, setSet] = useState<SetK>('ball');
  const [c, setC] = useState<Vec2>([2.1, 1.1]);
  const [g, setG] = useState<Vec2>([1.2, 0.6]);
  const narrow = useNarrow();

  const sol = useMemo(() => solve(obj, max, set, c, g), [obj, max, set, c, g]);
  const fval = (x: Vec2) => (obj === 'dist' ? (x[0] - c[0]) ** 2 + (x[1] - c[1]) ** 2 : g[0] * x[0] + g[1] * x[1]);
  const fstar = sol.x && Number.isFinite(sol.p) ? (max ? -sol.p : sol.p) : NaN;

  const reset = () => {
    setObj('dist');
    setMax(false);
    setSet('ball');
    setC([2.1, 1.1]);
    setG([1.2, 0.6]);
  };

  // curvas de nivel de f
  const levels = useMemo(() => {
    const out: ReactElement[] = [];
    if (obj === 'dist') {
      for (let k = 1; k <= 12; k++) out.push(<Curve key={k} points={circle(0.5 * k, 120).map((p) => [p[0] + c[0], p[1] + c[1]] as Vec2)} closed color="var(--ink-3)" width={1} opacity={0.4} />);
    } else {
      const ng = Math.hypot(...g);
      for (let j = -9; j <= 9; j++) {
        const k = j * 0.6 * ng;
        out.push(<InfiniteLine key={j} point={[(k * g[0]) / (ng * ng), (k * g[1]) / (ng * ng)]} direction={[-g[1], g[0]]} color="var(--ink-3)" width={1} opacity={0.4} />);
      }
    }
    return out;
  }, [obj, c, g]);

  const tint = 'var(--viz-3)';
  const feasible = (() => {
    switch (set) {
      case 'all':
        return <Polygon points={[[-9, -9], [9, -9], [9, 9], [-9, 9]]} fill={tint} fillOpacity={0.12} stroke="none" />;
      case 'ball':
        return <Polygon points={circle(R)} fill={tint} fillOpacity={0.22} stroke={tint} width={2.5} />;
      case 'open':
        return (
          <>
            <Polygon points={circle(R)} fill={tint} fillOpacity={0.22} stroke="none" />
            <Curve points={circle(R)} closed color={tint} width={2.5} dashed />
          </>
        );
      case 'line':
        return <InfiniteLine point={[(B * N[0]) / (nn * nn), (B * N[1]) / (nn * nn)]} direction={[-N[1], N[0]]} color={tint} width={4} />;
      case 'outside':
        return (
          <>
            <Polygon points={[[-9, -9], [9, -9], [9, 9], [-9, 9]]} fill={tint} fillOpacity={0.18} stroke="none" />
            <Polygon points={circle(R)} fill="var(--viz-surface)" fillOpacity={1} stroke={tint} width={2.5} />
          </>
        );
      case 'empty':
        return (
          <>
            <Polygon points={circle(1)} fill={tint} fillOpacity={0.22} stroke={tint} width={2.5} />
            <Polygon points={[[EMPTY_HALF, -9], [9, -9], [9, 9], [EMPTY_HALF, 9]]} fill="var(--viz-2)" fillOpacity={0.16} stroke="var(--viz-2)" width={2.5} />
          </>
        );
    }
  })();

  const status = (() => {
    if (en) {
      switch (sol.status) {
        case 'attained': return { tone: 'good' as const, text: `Optimum attained: $p^\\star = ${short(sol.p, 3)}$ at $\\vb{x}^\\star = (${short(sol.x![0], 3)}, ${short(sol.x![1], 3)})$.${max ? ` Maximizing $f$ minimizes $-f$, so the maximum value of $f$ is $${short(-sol.p, 3)}$.` : ''}` };
        case 'notAttained': return { tone: 'warn' as const, text: `The infimum is $p^\\star = ${short(sol.p, 3)}$ but is not attained: the feasible set is open and the limit point $(${short(sol.x![0], 2)}, ${short(sol.x![1], 2)})$ does not belong to it. There is an optimal value but no solution.` };
        case 'unbounded': return { tone: 'warn' as const, text: 'Unbounded below: $p^\\star = -\\infty$. Feasible points can make $f$ arbitrarily small, so there is no solution.' };
        case 'infeasible': return { tone: 'warn' as const, text: 'Infeasible: no point satisfies all constraints. By convention the infimum of the empty set is $p^\\star = +\\infty$.' };
        case 'flat': return { tone: 'info' as const, text: 'The gradient is parallel to the constraint normal: $f$ is constant on the line and every feasible point is optimal. A solution exists and is not unique.' };
      }
    }
    switch (sol.status) {
      case 'attained':
        return { tone: 'good' as const, text: `Óptimo alcanzado: $p^\\star = ${short(sol.p, 3)}$ en $\\vb{x}^\\star = (${short(sol.x![0], 3)}, ${short(sol.x![1], 3)})$.${max ? ` Como maximizar $f$ es minimizar $-f$, el valor máximo de $f$ es $${short(-sol.p, 3)}$.` : ''}` };
      case 'notAttained':
        return { tone: 'warn' as const, text: `El ínfimo es $p^\\star = ${short(sol.p, 3)}$ pero no se alcanza: el conjunto factible es abierto y el punto límite $(${short(sol.x![0], 2)}, ${short(sol.x![1], 2)})$ no pertenece a él. Hay valor óptimo y no hay solución.` };
      case 'unbounded':
        return { tone: 'warn' as const, text: 'No acotado inferiormente: $p^\\star = -\\infty$. Existen puntos factibles con $f$ tan pequeña como se quiera, así que no hay solución.' };
      case 'infeasible':
        return { tone: 'warn' as const, text: 'Infactible: ningún punto cumple todas las restricciones. Por convención el ínfimo del conjunto vacío es $p^\\star = +\\infty$.' };
      case 'flat':
        return { tone: 'info' as const, text: 'El gradiente es paralelo a la normal de la restricción: $f$ es constante sobre la recta y todo punto factible es óptimo. Hay solución, y no es única.' };
    }
  })();

  // con c en el origen, el óptimo de la distancia sobre el exterior (o el máximo en la bola) es toda la circunferencia
  const ringAll = obj === 'dist' && Math.hypot(...c) < 1e-9 && ((set === 'outside' && !max) || (set === 'ball' && max));
  const xstar = sol.x;
  const levelThrough = xstar && sol.status !== 'flat' ? fval(xstar) : null;
  const plotH = narrow ? 300 : 400;

  return (
    <Widget
      onReset={reset}
      hint={en ? 'Drag point c (or vector g), change the feasible set and switch between minimizing and maximizing: observe when the solution disappears.' : String.raw`Arrastra el punto $\vb{c}$ (o el vector $\vb{g}$), cambia el conjunto factible y alterna entre minimizar y maximizar: observa cuándo desaparece la solución.`}
      controls={
        <>
          <Segmented<ObjK>
            label={en ? 'Objective' : 'Objetivo'}
            value={obj}
            options={[
              { value: 'dist', label: '$\\norm{\\vb{x}-\\vb{c}}^2$' },
              { value: 'lin', label: '$\\vb{g}\\T\\vb{x}$' },
            ]}
            onChange={setObj}
          />
          <Segmented<'min' | 'max'> label={en ? 'Direction' : 'Sentido'} value={max ? 'max' : 'min'} options={[{ value: 'min', label: en ? 'Minimize' : 'Minimizar' }, { value: 'max', label: en ? 'Maximize' : 'Maximizar' }]} onChange={(v) => setMax(v === 'max')} />
          <Select label={en ? 'Feasible set' : 'Conjunto factible'} value={set} options={en ? SETS.map((o, i) => ({ ...o, label: ['Closed ball ‖x‖ ≤ 1.3', 'Open ball ‖x‖ < 1.3', 'Unconstrained (all ℝ²)', 'Line 2x + y = 2', 'Exterior ‖x‖ ≥ 1.3 (nonconvex)', 'Unit ball and x ≥ 1.5 (incompatible)'][i] })) : SETS} onChange={setSet} />
        </>
      }
      readouts={
        <>
          <Readout label={en ? 'Optimal value $p^\\star$' : 'Valor óptimo $p^\\star$'} value={sol.status === 'infeasible' ? '+∞' : Number.isFinite(sol.p) ? num(sol.p, 3) : '−∞'} emphasis />
          <Readout label="$\vb{x}^\star$" value={ringAll ? (en ? 'entire circle' : 'toda la circunferencia') : xstar && sol.status === 'attained' ?`(${num(xstar[0], 2)}, ${num(xstar[1], 2)})` : sol.status === 'flat' ? (en ? 'every feasible point' : 'todo punto factible') : (en ? 'does not exist' : 'no existe')} />
          {max && Number.isFinite(fstar) && <Readout label={en ? 'Maximum value of $f$' : 'Valor máximo de $f$'} value={num(fstar, 3)} />}
          {status && (
            <Callout tone={status.tone}>
              <RichText text={ringAll && en ? `Optimum attained: $p^\\star = ${short(sol.p, 3)}$${max ? ` (maximum value of $f$: $${short(-sol.p, 3)}$)` : ''}, but not at a unique point: with $\\vb{c}$ at the center, every point on the circle $\\norm{\\vb{x}} = 1.3$ is equally distant and is a solution.` : ringAll ? `Óptimo alcanzado: $p^\\star = ${short(sol.p, 3)}$${max ? ` (valor máximo de $f$: $${short(-sol.p, 3)}$)` : ''}, pero no en un único punto: con $\\vb{c}$ en el centro, todos los puntos de la circunferencia $\\norm{\\vb{x}} = 1.3$ están a la misma distancia y todos son solución.` : status.text} />
            </Callout>
          )}
        </>
      }
    >
      <Plot x={[-3.2, 3.2]} y={[-2.4, 2.4]} height={plotH} grid="major" xStep={1} yStep={1} ticks={!narrow} ariaLabel={en ? 'Feasible set, objective contours and solution' : 'Conjunto factible, curvas de nivel del objetivo y solución del problema'}>
        {feasible}
        {levels}
        {levelThrough !== null && obj === 'dist' && <Curve points={circle(Math.sqrt(Math.max(levelThrough, 0)), 120).map((p) => [p[0] + c[0], p[1] + c[1]] as Vec2)} closed color="var(--accent)" width={2} />}
        {levelThrough !== null && obj === 'lin' && (() => {
          const ng = Math.hypot(...g);
          return <InfiniteLine point={[(levelThrough * g[0]) / (ng * ng), (levelThrough * g[1]) / (ng * ng)]} direction={[-g[1], g[0]]} color="var(--accent)" width={2} />;
        })()}
        {obj === 'dist' && (
          <>
            <Draggable value={c} onChange={(p) => setC(Math.hypot(...p) < 0.12 ? [0, 0] : p)} color="var(--viz-1)" r={7} label="\vb{c}" labelOffset={[12, -12]} name={en ? 'point c' : 'punto c'} constrain={(p) => [Math.max(-3, Math.min(3, p[0])), Math.max(-2.25, Math.min(2.25, p[1]))]} />
            {xstar && sol.status === 'attained' && Math.hypot(xstar[0] - c[0], xstar[1] - c[1]) > 0.05 && <Segment from={c} to={xstar} color="var(--viz-1)" width={1.5} dashed />}
          </>
        )}
        {obj === 'lin' && (
          <DraggableVector
            value={g}
            onChange={(v) => {
              // imán: casi paralelo a la normal de la recta, se coloca exactamente (caso en que f es constante sobre ella)
              const n = Math.hypot(...v) || 1;
              const cr = (v[0] * N[1] - v[1] * N[0]) / (n * nn);
              const s = Math.sign(v[0] * N[0] + v[1] * N[1]) || 1;
              if (Math.abs(cr) < 0.04) setG([(s * N[0] * n) / nn, (s * N[1] * n) / nn]);
              else setG(Math.hypot(...v) < 0.3 ? [0.3 * (v[0] / n), 0.3 * (v[1] / n)] : v);
            }}
            color="var(--viz-1)"
            label="\vb{g}"
            labelOffset={[10, -12]}
            name="vector g"
            constrain={(p) => [Math.max(-3, Math.min(3, p[0])), Math.max(-2.25, Math.min(2.25, p[1]))]}
          />
        )}
        {xstar && !ringAll && (sol.status === 'attained' || sol.status === 'notAttained') && (
          <>
            <PointMark at={xstar} color={sol.status === 'attained' ? 'var(--accent)' : 'var(--viz-8)'} r={7} hollow={sol.status === 'notAttained'} />
            <PlotText at={xstar} offset={[0, -16]}>{sol.status === 'attained' ? 'x*' : en ? 'unattained infimum' : 'ínfimo sin alcanzar'}</PlotText>
          </>
        )}
        {set === 'empty' && <PlotText at={[2.4, 1.8]} style={{ fill: 'var(--viz-2)' }}>x ≥ 1.5</PlotText>}
        {set === 'empty' && <PlotText at={[0, 0]} style={{ fill: 'var(--viz-3)' }}>‖x‖ ≤ 1</PlotText>}
        {sol.status === 'unbounded' && <PlotText at={[0, -2.1]} style={{ fill: 'var(--viz-8)' }}>{en ? 'f decreases without bound over the feasible set' : 'f baja sin límite por el conjunto factible'}</PlotText>}
        {obj === 'lin' && sol.status !== 'infeasible' && (
          <Arrow from={[0, 0]} to={[(max ? 1 : -1) * unit(g)[0] * 0.9, (max ? 1 : -1) * unit(g)[1] * 0.9]} color="var(--viz-3)" width={2.5} />
        )}
      </Plot>
      <div style={{ marginTop: '0.5rem' }}>
        <Legend
          items={[
            { label: en ? 'feasible set' : 'conjunto factible', color: 'var(--viz-3)', kind: 'area' },
            { label: en ? 'contours of $f$' : 'curvas de nivel de $f$', color: 'var(--ink-3)', kind: 'line' },
            { label: en ? 'level through the optimum' : 'nivel que pasa por el óptimo', color: 'var(--accent)', kind: 'line' },
            ...(obj === 'lin' ? [{ label: en ? 'improvement direction' : 'dirección de mejora', color: 'var(--viz-3)', kind: 'arrow' as const }] : []),
          ]}
        />
      </div>
    </Widget>
  );
}
