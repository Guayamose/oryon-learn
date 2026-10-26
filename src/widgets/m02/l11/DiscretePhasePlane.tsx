import { useMemo, useState } from 'react';
import {
  Widget,
  Plot,
  InfiniteLine,
  PointMark,
  Curve,
  Polygon,
  Draggable,
  Label,
  Segmented,
  Select,
  Button,
  Readout,
  LiveTex,
  Legend,
  Callout,
  RichText,
  ROLE,
  clamp,
  matVec2,
  type Vec2,
  type Mat2,
} from '@/widgets/kit';
import { fromEigen, fromComplex, cols, iterate, circle, texG, useMounted } from './lib';

/*
  Plano de fases discreto.
  Pregunta: ¿qué decide si x_{k+1} = A x_k va a cero, escapa o gira?
  El lector arrastra los autovalores en el plano complejo (panel lateral) y lanza trayectorias con clics.
  La frontera es el círculo unidad: nodos, sillas, saltos de lado (λ < 0) y espirales hacia dentro o hacia fuera.
*/

type Mode = 'real' | 'complex';
type Preset = 'node' | 'flip' | 'saddle' | 'source' | 'spiralIn' | 'spiralOut' | 'center';

const V = cols([1, 0.3], [-0.35, 1]);
const P: Mat2 = [
  [1, 0.45],
  [0, 0.75],
];
const SEEDS: Vec2[] = [
  [3.2, 2.2],
  [-3.4, 1.2],
  [2.4, -2.4],
  [-1.6, -2.5],
  [0.5, 0.35],
  [-0.45, -0.3],
];
const N_STEPS = 60;
const PRESETS: Record<Preset, { label: string; mode: Mode; real?: Vec2; cx?: Vec2 }> = {
  node: { label: 'Nodo estable', mode: 'real', real: [0.95, 0.7] },
  flip: { label: 'Nodo con saltos (λ < 0)', mode: 'real', real: [-0.9, 0.6] },
  saddle: { label: 'Silla', mode: 'real', real: [1.08, 0.6] },
  source: { label: 'Fuente (inestable)', mode: 'real', real: [1.06, 1.02] },
  spiralIn: { label: 'Espiral hacia dentro', mode: 'complex', cx: [0.85, 0.32] },
  spiralOut: { label: 'Espiral hacia fuera', mode: 'complex', cx: [1.0, 0.25] },
  center: { label: 'Centro (|λ| = 1)', mode: 'complex', cx: [Math.cos(0.45), Math.sin(0.45)] },
};

const fmtL = (v: number) => v.toFixed(3).replace('-', '−');

/** Interactivo de m02-l11: plano de fases de x_{k+1} = A x_k gobernado por los autovalores. */
export default function DiscretePhasePlane() {
  const mounted = useMounted();
  return mounted ? <Phase /> : <div style={{ minHeight: 560 }} aria-busy="true" />;
}

function Phase() {
  const [mode, setMode] = useState<Mode>('real');
  const [lr, setLr] = useState<Vec2>([0.95, 0.7]);
  const [lc, setLc] = useState<Vec2>([0.85, 0.32]);
  const [seeds, setSeeds] = useState<Vec2[]>(SEEDS);
  const [preset, setPreset] = useState<Preset | ''>('node');

  const A = useMemo<Mat2>(() => (mode === 'real' ? fromEigen(V, lr[0], lr[1]) : fromComplex(P, lc[0], lc[1])), [mode, lr, lc]);
  const trajs = useMemo(() => seeds.map((s) => iterate(A, s, N_STEPS, 14)), [A, seeds]);

  const mods = mode === 'real' ? [Math.abs(lr[0]), Math.abs(lr[1])] : [Math.hypot(lc[0], lc[1]), Math.hypot(lc[0], lc[1])];
  const rho = Math.max(...mods);
  const tol = 0.005;
  let verdict: { tone: 'good' | 'warn' | 'info'; text: string };
  if (mode === 'real') {
    const [a, b] = mods;
    const neg = lr[0] < 0 || lr[1] < 0;
    if (a < 1 - tol && b < 1 - tol)
      verdict = { tone: 'good', text: `**Nodo estable**: $\\rho(\\mat{A}) < 1$ y toda trayectoria va a $\\vb{0}$, al final pegada a la recta del autovalor de mayor módulo.${neg ? ' Con $\\lambda < 0$ la componente salta de lado en cada paso.' : ''}` };
    else if (a > 1 + tol && b > 1 + tol) verdict = { tone: 'warn', text: '**Fuente**: los dos autovalores fuera del círculo; todo escapa salvo $\\vb{0}$.' };
    else if ((a < 1 - tol && b > 1 + tol) || (a > 1 + tol && b < 1 - tol))
      verdict = { tone: 'warn', text: '**Silla**: solo va a $\\vb{0}$ lo que empieza exactamente sobre la recta del autovalor de módulo menor que 1; el resto escapa.' };
    else verdict = { tone: 'info', text: '**Caso frontera**: un autovalor sobre el círculo unidad; esa componente ni crece ni decrece.' };
  } else {
    const r = mods[0];
    const turn = (Math.atan2(lc[1], lc[0]) * 180) / Math.PI;
    if (r < 1 - tol) verdict = { tone: 'good', text: `**Espiral estable**: cada paso gira unos ${turn.toFixed(0)}° (en la base $\\mat{P}$) y encoge por $\\abs{\\lambda} = ${r.toFixed(3)}$.` };
    else if (r > 1 + tol) verdict = { tone: 'warn', text: `**Espiral inestable**: gira unos ${turn.toFixed(0)}° por paso y crece por $\\abs{\\lambda} = ${r.toFixed(3)}$.` };
    else verdict = { tone: 'info', text: '**Centro**: $\\abs{\\lambda} = 1$; las órbitas quedan sobre las elipses grises, ni entran ni salen.' };
  }

  const applyPreset = (p: Preset) => {
    const pr = PRESETS[p];
    setPreset(p);
    setMode(pr.mode);
    if (pr.real) setLr(pr.real);
    if (pr.cx) setLc(pr.cx);
  };

  const constrainReal = (p: Vec2): Vec2 => [clamp(p[0], -1.5, 1.5), 0];
  const constrainCx = (p: Vec2): Vec2 => [clamp(p[0], -1.5, 1.5), clamp(p[1], 0.02, 1.2)];

  const lambdaTex =
    mode === 'real'
      ? `\\lambda_1 = ${texG(lr[0], 3)},\\quad \\lambda_2 = ${texG(lr[1], 3)}`
      : `\\lambda = ${texG(lc[0], 3)} \\pm ${texG(lc[1], 3)}i`;

  return (
    <Widget
      hint="Arrastra los autovalores en el panel y haz clic en el plano de fases para lanzar trayectorias. El círculo unidad es la frontera."
      onReset={() => {
        applyPreset('node');
        setSeeds(SEEDS);
      }}
      controls={
        <>
          <div style={{ fontSize: 'var(--text-xs)', fontWeight: 600, color: 'var(--ink-2)' }}>
            <RichText text="Autovalores en el plano complejo" />
          </div>
          <Plot x={[-1.55, 1.55]} y={[-1.3, 1.3]} xStep={1} yStep={1} ariaLabel="Autovalores de A en el plano complejo">
            <Polygon points={circle(1)} fill="var(--viz-6)" fillOpacity={0.08} />
            <Curve points={circle(1)} color="var(--ink-2)" width={1.5} />
            <Label at={[0, -0.62]} text="estable" size={11} offset={[-20, 0]} color="var(--ink-3)" />
            {mode === 'real' ? (
              <>
                <Draggable value={[lr[0], 0]} onChange={(p) => { setPreset(''); setLr([p[0], lr[1]]); }} constrain={constrainReal} snap={0.01} color={ROLE.e1} r={6} label="\lambda_1" labelOffset={[-6, -26]} name="Autovalor lambda 1" />
                <Draggable value={[lr[1], 0]} onChange={(p) => { setPreset(''); setLr([lr[0], p[0]]); }} constrain={constrainReal} snap={0.01} color={ROLE.e2} r={6} label="\lambda_2" labelOffset={[-6, 10]} name="Autovalor lambda 2" />
              </>
            ) : (
              <>
                <PointMark at={[lc[0], -lc[1]]} color="var(--viz-5)" r={5} hollow />
                <Label at={[lc[0], -lc[1]]} tex="\bar{\lambda}" offset={[8, 2]} />
                <Draggable value={lc} onChange={(p) => { setPreset(''); setLc(p); }} constrain={constrainCx} snap={0.01} color="var(--viz-5)" r={6} label="\lambda" name="Autovalor complejo lambda" />
              </>
            )}
          </Plot>
          <Segmented<Mode>
            label="Autovalores"
            value={mode}
            onChange={(m) => {
              setPreset('');
              setMode(m);
            }}
            options={[
              { value: 'real', label: 'Reales' },
              { value: 'complex', label: 'Complejos' },
            ]}
          />
          <Select<Preset | ''>
            label="Casos típicos"
            value={preset}
            onChange={(v) => v && applyPreset(v)}
            options={[{ value: '', label: 'Personalizado' }, ...(Object.keys(PRESETS) as Preset[]).map((p) => ({ value: p, label: PRESETS[p].label }))]}
          />
          <div>
            <Button onClick={() => setSeeds([])}>Borrar trayectorias</Button>
          </div>
        </>
      }
      readouts={
        <>
          <LiveTex tex={lambdaTex} />
          <Readout label="Radio espectral $\rho(\mat{A})$" value={fmtL(rho)} emphasis />
          <Readout label="Matriz $\mat{A}$" value={`\\begin{bmatrix} ${texG(A[0][0], 3)} & ${texG(A[0][1], 3)} \\\\ ${texG(A[1][0], 3)} & ${texG(A[1][1], 3)} \\end{bmatrix}`} tex />
          <Callout tone={verdict.tone}>
            <RichText text={verdict.text} />
          </Callout>
        </>
      }
    >
      <div style={{ padding: '0 2px 8px' }}>
        <Legend
          items={
            mode === 'real'
              ? [
                  { label: 'trayectorias $\\vb{x}_0, \\vb{x}_1, \\dots$', color: ROLE.u, kind: 'dot' },
                  { label: 'recta de $\\lambda_1$', color: ROLE.e1, kind: 'dash' },
                  { label: 'recta de $\\lambda_2$', color: ROLE.e2, kind: 'dash' },
                ]
              : [
                  { label: 'trayectorias $\\vb{x}_0, \\vb{x}_1, \\dots$', color: ROLE.u, kind: 'dot' },
                  { label: 'órbitas si $\\abs{\\lambda} = 1$', color: 'var(--ink-3)', kind: 'dash' },
                ]
          }
        />
      </div>
      <Plot
        x={[-4, 4]}
        y={[-3, 3]}
        xStep={1}
        yStep={1}
        onClick={(p) => setSeeds((s) => [...s.slice(-9), p])}
        ariaLabel="Plano de fases: haz clic para lanzar una trayectoria"
      >
        {mode === 'real' ? (
          <>
            <InfiniteLine point={[0, 0]} direction={[V[0][0], V[1][0]]} color={ROLE.e1} width={1.5} dashed />
            <InfiniteLine point={[0, 0]} direction={[V[0][1], V[1][1]]} color={ROLE.e2} width={1.5} dashed />
          </>
        ) : (
          [0.75, 1.5, 2.5, 3.5].map((r) => <Curve key={r} points={circle(r).map((q) => matVec2(P, q))} color="var(--ink-3)" width={1} dashed opacity={0.55} />)
        )}
        {trajs.map((t, i) => (
          <g key={i}>
            <Curve points={t} color={ROLE.u} width={1} opacity={0.35} />
            {t.slice(1).map((p, j) => (
              <PointMark key={j} at={p} r={2.4} color={ROLE.u} />
            ))}
            <PointMark at={t[0]} r={4.5} color={ROLE.u} hollow />
          </g>
        ))}
      </Plot>
    </Widget>
  );
}
