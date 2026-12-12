import { useMemo, useState } from 'react';
import {
  Widget,
  Plot,
  Arrow,
  Draggable,
  InfiniteLine,
  Segment,
  Polygon,
  PointMark,
  Curve,
  Parametric,
  Select,
  Toggle,
  Button,
  Readout,
  Callout,
  RichText,
  ControlGroup,
  Legend,
  Player,
  useStepper,
  usePlot,
  num,
  r2,
  ROLE,
  type Vec2,
} from '@/widgets/kit';
import {
  mkHalfPlane,
  hpB,
  feasiblePolygon,
  solveLP,
  simplexPath,
  activeCount,
  type HalfPlane,
} from './lib';
import type { CSSProperties, ReactElement } from 'react';

/*
  Interactivo 1 de m06-l04: la geometría de un LP.
  Pregunta: ¿por qué el óptimo de un programa lineal siempre está en un vértice, y cuándo deja de estarlo?
  El lector arrastra las rectas (asa llena: desplaza la recta; asa hueca en la flecha: la gira), cambia la dirección
  de descenso −c en el dial y ve cómo el óptimo salta de vértice en vértice, se convierte en una arista entera cuando
  c es perpendicular a una cara, y el problema se vuelve no acotado o infactible al quitar o contradecir restricciones.
  El recorrido simplex baja de vértice en vértice por las aristas.
*/

const X_DOM: Vec2 = [-1.5, 10];
const Y_DOM: Vec2 = [-2.2, 7];
const DIAL: Vec2 = [8.6, -1.0];
const DEG = Math.PI / 180;

type PresetKey = 'basic' | 'edge' | 'unbounded' | 'infeasible';

/* Las asas se colocan en puntos visibles y separados de cada recta (no en la proyección del origen, que haría
   coincidir las de x ≥ 0 e y ≥ 0 y dejaría fuera del lienzo la de x − y ≤ 5). */
const baseSet = (): HalfPlane[] => [
  mkHalfPlane(-1, 0, 0, true, [0, 3.5]),
  mkHalfPlane(0, -1, 0, true, [2.5, 0]),
  mkHalfPlane(2, 1, 12, true, [3.5, 5]),
  mkHalfPlane(1, 2, 10),
  mkHalfPlane(1, -1, 5, true, [7, 2]),
];

const PRESETS: Record<PresetKey, { label: string; hs: () => HalfPlane[]; ang: number; note: string }> = {
  basic: { label: 'Un vértice óptimo', hs: baseSet, ang: 40, note: 'Cinco restricciones, óptimo en un único vértice.' },
  edge: {
    label: 'Coste perpendicular a una cara',
    hs: baseSet,
    ang: Math.atan2(2, 1) / DEG,
    note: '−c es perpendicular a la restricción 4: toda la arista es óptima.',
  },
  unbounded: {
    label: 'No acotado',
    hs: () => {
      const h = baseSet();
      h[2].on = false;
      h[3].on = false;
      return h;
    },
    ang: 35,
    note: 'Sin las restricciones 3 y 4 la región se abre hacia la derecha.',
  },
  infeasible: {
    label: 'Infactible',
    hs: () => {
      const h = baseSet();
      h[4] = mkHalfPlane(-1, -1, -12);
      return h;
    },
    ang: 40,
    note: 'La restricción 5 pide x + y ≥ 12, incompatible con las restricciones 3 y 4.',
  },
};

const unit = (v: Vec2): Vec2 => {
  const L = Math.hypot(v[0], v[1]) || 1;
  return [v[0] / L, v[1] / L];
};

function Ticks({ h, color, opacity }: { h: HalfPlane; color: string; opacity: number }) {
  const t: Vec2 = [-h.n[1], h.n[0]];
  const items: ReactElement[] = [];
  for (let s = -14; s <= 14; s += 1.1) {
    const a: Vec2 = [h.p[0] + t[0] * s, h.p[1] + t[1] * s];
    if (a[0] < X_DOM[0] || a[0] > X_DOM[1] || a[1] < Y_DOM[0] || a[1] > Y_DOM[1]) continue;
    items.push(<Segment key={s} from={a} to={[a[0] + h.n[0] * 0.3, a[1] + h.n[1] * 0.3]} color={color} width={1.25} opacity={opacity} />);
  }
  return <g>{items}</g>;
}

function Tag({ at, text, color }: { at: Vec2; text: string; color: string }) {
  const { sx, sy } = usePlot();
  const x = r2(sx(at[0]));
  const y = r2(sy(at[1]));
  return (
    <g pointerEvents="none">
      <text x={x} y={y} textAnchor="middle" dominantBaseline="central" style={{ fontFamily: 'var(--font-sans)', fontSize: 10.5, fontWeight: 700, fill: color } as CSSProperties}>
        {text}
      </text>
    </g>
  );
}

export default function LpVertexWalker({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const presetNames: Record<PresetKey, string> = { basic: 'One optimal vertex', edge: 'Cost perpendicular to a face', unbounded: 'Unbounded', infeasible: 'Infeasible' };
  const [preset, setPreset] = useState<PresetKey>('basic');
  const [hs, setHs] = useState<HalfPlane[]>(PRESETS.basic.hs());
  const [ang, setAng] = useState(PRESETS.basic.ang);
  const [sel, setSel] = useState(3);
  const [walk, setWalk] = useState(false);

  const c: Vec2 = [-Math.cos(ang * DEG), -Math.sin(ang * DEG)];
  const sol = useMemo(() => solveLP(hs, c), [hs, ang]); // eslint-disable-line react-hooks/exhaustive-deps
  const path = useMemo(() => (sol.status === 'optimal' && sol.bounded ? simplexPath(sol.region, c) : []), [sol]); // eslint-disable-line react-hooks/exhaustive-deps
  const stepper = useStepper(Math.max(1, path.length), { interval: 900 });
  const draw = useMemo(() => feasiblePolygon(hs, 40), [hs]);

  const loadPreset = (k: PresetKey) => {
    setPreset(k);
    setHs(PRESETS[k].hs());
    setAng(PRESETS[k].ang);
    stepper.reset();
  };

  const setH = (i: number, f: (h: HalfPlane) => HalfPlane) => {
    setHs((prev) => prev.map((h, k) => (k === i ? f(h) : h)));
    stepper.reset();
  };

  const clampP = (p: Vec2): Vec2 => [Math.max(-1.1, Math.min(9.6, p[0])), Math.max(-1.7, Math.min(6.7, p[1]))];

  const origin: Vec2 =
    sol.opt.length === 1
      ? sol.opt[0]
      : sol.opt.length === 2
        ? [(sol.opt[0][0] + sol.opt[1][0]) / 2, (sol.opt[0][1] + sol.opt[1][1]) / 2]
        : sol.vertices.length
          ? [sol.vertices.reduce((s, q) => s + q[0], 0) / sol.vertices.length, sol.vertices.reduce((s, q) => s + q[1], 0) / sol.vertices.length]
          : [4, 3];
  const levelV = sol.status === 'optimal' ? sol.value : c[0] * origin[0] + c[1] * origin[1];
  const perp: Vec2 = [-c[1], c[0]];

  const cur = walk && path.length ? path[Math.min(stepper.step, path.length - 1)] : null;
  const curVal = cur ? c[0] * cur[0] + c[1] * cur[1] : null;

  const status =
    sol.status === 'infeasible'
      ? { tone: 'warn' as const, text: en ? 'Infeasible: no point satisfies all constraints at once. The optimal value is $+\\infty$.' : 'Infactible: ningún punto cumple todas las restricciones a la vez. El valor óptimo es $+\\infty$.' }
      : sol.status === 'unbounded'
        ? { tone: 'warn' as const, text: en ? 'Unbounded: $-\\vb{c}$ points in a direction where the region does not end. The optimal value is $-\\infty$.' : 'No acotado: $-\\vb{c}$ apunta por una dirección en la que la región no termina. El valor óptimo es $-\\infty$.' }
        : sol.opt.length >= 2
          ? { tone: 'info' as const, text: en ? 'An entire edge is optimal: $\\vb{c}$ is perpendicular to it and the solver returns only one of its points.' : 'Toda una arista es óptima: $\\vb{c}$ es perpendicular a ella y el solver devuelve solo uno de sus puntos.' }
          : sol.optRay
            ? { tone: 'info' as const, text: en ? 'The set of optima is a ray: the value is finite although the region is unbounded.' : 'El conjunto de óptimos es una semirrecta: el valor es finito aunque la región no esté acotada.' }
            : { tone: 'good' as const, text: en ? 'Unique optimum at a vertex: at least two constraints intersect there.' : 'Óptimo único en un vértice: ahí se cruzan al menos dos restricciones.' };

  const reading = sol.opt.length === 1 ? `(${num(sol.opt[0][0], 2)}, ${num(sol.opt[0][1], 2)})` : sol.opt.length === 2 ? (en ? 'entire edge' : 'toda la arista') : '-';

  return (
    <Widget
      onReset={() => loadPreset(preset)}
      hint={en ? 'Drag the lines (numbered circles), rotate each with its arrow ring, and orient the cost with the dial at bottom right.' : 'Arrastra las rectas (círculo numerado), gira cada una con el aro de su flecha y orienta el coste con el dial de abajo a la derecha.'}
      layout="bottom"
      controls={
        <>
          <Select
            label={en ? 'Example' : 'Ejemplo'}
            value={preset}
            options={(Object.keys(PRESETS) as PresetKey[]).map((k) => ({ value: k, label: en ? presetNames[k] : PRESETS[k].label }))}
            onChange={loadPreset}
          />
          <ControlGroup title={`${en ? 'Constraint' : 'Restricción'} ${sel + 1}`}>
            <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
              {hs.map((h, i) => (
                <Button key={i} variant={i === sel ? 'primary' : 'default'} onClick={() => setSel(i)}>
                  {i + 1}
                </Button>
              ))}
            </div>
            <Toggle label={hs[sel].on ? (en ? 'Active' : 'Activa') : (en ? 'Removed' : 'Quitada')} checked={hs[sel].on} onChange={(v) => setH(sel, (h) => ({ ...h, on: v }))} />
          </ControlGroup>
          <ControlGroup title="Simplex">
            <Toggle label={en ? 'Show the vertex path' : 'Mostrar el recorrido por vértices'} checked={walk} onChange={setWalk} disabled={!path.length} />
            {walk && path.length > 0 && <Player stepper={stepper} label={(s) => en ? `vertex ${s + 1} of ${path.length}` : `vértice ${s + 1} de ${path.length}`} />}
          </ControlGroup>
        </>
      }
      readouts={
        <>
          <Readout label={en ? 'Status' : 'Estado'} value={sol.status === 'optimal' ? (en ? 'optimal' : 'óptimo') : sol.status === 'unbounded' ? (en ? 'unbounded' : 'no acotado') : (en ? 'infeasible' : 'infactible')} emphasis />
          <Readout label={en ? String.raw`Value $p^\star$` : String.raw`Valor $p^\star$`} value={sol.status === 'optimal' ? num(sol.value, 3) : sol.status === 'unbounded' ? '−∞' : '+∞'} />
          <Readout label={en ? 'Solution' : 'Solución'} value={reading} />
          <Readout label={en ? 'Active constraints' : 'Restricciones activas'} value={sol.opt.length === 1 ? String(activeCount(hs, sol.opt[0])) : '-'} />
          <Readout label={en ? 'Vertices' : 'Vértices'} value={String(sol.vertices.length)} />
          {cur && curVal !== null && <Readout label={en ? 'Cost at current vertex' : 'Coste en el vértice actual'} value={num(curVal, 3)} />}
          <Callout tone={status.tone}>
            <RichText text={status.text} />
          </Callout>
        </>
      }
    >
      <Plot x={X_DOM} y={Y_DOM} height={440} grid="major" xStep={1} yStep={1} ticks={false} ariaLabel={en ? 'Linear program feasible region, draggable constraints and cost vector' : 'Región factible de un programa lineal, restricciones arrastrables y vector de coste'}>
        {sol.status !== 'infeasible' && draw.length > 2 && <Polygon points={draw} fill={ROLE.u} fillOpacity={0.14} stroke="none" />}

        {/* rectas de nivel del coste */}
        {[-2, -1, 1, 2, 3].map((k) => (
          <InfiniteLine key={k} point={[c[0] * (levelV + k * 1.6), c[1] * (levelV + k * 1.6)]} direction={perp} color={ROLE.e1} width={1} dashed opacity={0.4} />
        ))}
        {sol.status === 'optimal' && <InfiniteLine point={[c[0] * levelV, c[1] * levelV]} direction={perp} color={ROLE.e1} width={2} opacity={0.85} />}
        {cur && curVal !== null && <InfiniteLine point={[c[0] * curVal, c[1] * curVal]} direction={perp} color={ROLE.e2} width={2} opacity={0.9} />}

        {/* restricciones */}
        {hs.map((h, i) => {
          const colr = !h.on ? 'var(--ink-3)' : i === sel ? 'var(--accent)' : 'var(--ink-2)';
          return (
            <g key={i}>
              <InfiniteLine point={h.p} direction={[-h.n[1], h.n[0]]} color={colr} width={i === sel ? 2.25 : 1.5} dashed={!h.on} opacity={h.on ? 1 : 0.45} />
              {h.on && <Ticks h={h} color={colr} opacity={0.55} />}
            </g>
          );
        })}

        {/* arista de óptimos y recorrido simplex */}
        {sol.opt.length === 2 && <Segment from={sol.opt[0]} to={sol.opt[1]} color={ROLE.w} width={6} opacity={0.9} />}
        {walk && path.length > 1 && <Curve points={path.slice(0, Math.min(stepper.step, path.length - 1) + 1)} color={ROLE.e2} width={3.5} />}
        {sol.vertices.map((q, i) => (
          <PointMark key={i} at={q} color="var(--ink-2)" r={3.5} hollow />
        ))}
        {sol.opt.map((q, i) => (
          <PointMark key={`o${i}`} at={q} color={ROLE.w} r={6.5} />
        ))}
        {cur && <PointMark at={cur} color={ROLE.e2} r={6.5} />}

        {/* −c desde el óptimo */}
        {sol.status !== 'infeasible' && <Arrow from={origin} to={[origin[0] - c[0] * 1.5, origin[1] - c[1] * 1.5]} color={ROLE.e1} width={3} label="-\vb{c}" labelOffset={[10, -12]} />}

        {/* asas de las restricciones */}
        {hs.map((h, i) => {
          const tip: Vec2 = [h.p[0] + h.n[0] * 1.15, h.p[1] + h.n[1] * 1.15];
          return (
            <g key={`h${i}`}>
              {i === sel && <Arrow from={h.p} to={tip} color="var(--accent)" width={1.5} />}
              <Draggable
                value={tip}
                onChange={(q) => {
                  const v: Vec2 = [q[0] - h.p[0], q[1] - h.p[1]];
                  if (Math.hypot(v[0], v[1]) < 0.25) return;
                  setSel(i);
                  setH(i, (hh) => ({ ...hh, n: unit(v) }));
                }}
                color={i === sel ? 'var(--accent)' : 'var(--ink-3)'}
                r={4.5}
                name={en ? `normal of constraint ${i + 1}` : `normal de la restricción ${i + 1}`}
                constrain={(q) => {
                  const v: Vec2 = [q[0] - h.p[0], q[1] - h.p[1]];
                  const L = Math.hypot(v[0], v[1]) || 1;
                  return [h.p[0] + (v[0] / L) * 1.15, h.p[1] + (v[1] / L) * 1.15];
                }}
              />
            </g>
          );
        })}
        {hs.map((h, i) => (
          <g key={`a${i}`}>
            <Draggable
              value={h.p}
              onChange={(q) => setH(i, (hh) => ({ ...hh, p: clampP(q) }))}
              onDragStart={() => setSel(i)}
              color={!h.on ? 'var(--ink-3)' : i === sel ? 'var(--accent)' : 'var(--ink-2)'}
              r={8}
              name={`${en ? 'constraint' : 'restricción'} ${i + 1}`}
            />
            <Tag at={h.p} text={String(i + 1)} color="var(--ink-inverse)" />
          </g>
        ))}

        {/* dial del coste */}
        <Parametric f={(t) => [DIAL[0] + Math.cos(t), DIAL[1] + Math.sin(t)]} t={[0, 2 * Math.PI]} color="var(--ink-3)" width={1.25} />
        <Arrow from={DIAL} to={[DIAL[0] - c[0], DIAL[1] - c[1]]} color={ROLE.e1} width={2.5} />
        <Draggable
          value={[DIAL[0] - c[0], DIAL[1] - c[1]]}
          onChange={(q) => {
            let a = Math.atan2(q[1] - DIAL[1], q[0] - DIAL[0]) / DEG;
            if (Math.abs(a - Math.round(a / 5) * 5) < 1.2) a = Math.round(a / 5) * 5;
            setAng(a);
            stepper.reset();
          }}
          color={ROLE.e1}
          r={7}
          name={en ? 'descent direction, minus c' : 'dirección de descenso, menos c'}
          constrain={(q) => {
            const v: Vec2 = [q[0] - DIAL[0], q[1] - DIAL[1]];
            const L = Math.hypot(v[0], v[1]) || 1;
            return [DIAL[0] + v[0] / L, DIAL[1] + v[1] / L];
          }}
        />
      </Plot>
      <div style={{ marginTop: '0.5rem' }}>
        <Legend
          items={[
            { label: en ? 'feasible region' : 'región factible', color: ROLE.u, kind: 'area' },
            { label: en ? '$-\\vb{c}$ and level lines of $\\vb{c}\\T\\vb{x}$' : '$-\\vb{c}$ y rectas de nivel de $\\vb{c}\\T\\vb{x}$', color: ROLE.e1, kind: 'arrow' },
            { label: en ? 'optimum' : 'óptimo', color: ROLE.w, kind: 'dot' },
            ...(walk ? [{ label: en ? 'simplex path' : 'recorrido simplex', color: ROLE.e2, kind: 'line' as const }] : []),
          ]}
        />
      </div>
    </Widget>
  );
}
