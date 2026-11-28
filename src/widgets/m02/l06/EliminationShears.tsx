import { useMemo, useRef, useState } from 'react';
import {
  Widget,
  Plot,
  Arrow,
  Curve,
  Segment,
  InfiniteLine,
  Draggable,
  MatrixInput,
  Readout,
  LiveTex,
  Toggle,
  Player,
  Callout,
  RichText,
  useStepper,
  useTween,
  ROLE,
  det2,
  matMul2,
  matVec2,
  type Mat2,
  type Vec2,
} from '@/widgets/kit';
import { signColor, RoundPolygon, I2, col2, fromCols2, lerpM2, num, signedNum, tn, texM, PlotText, pairOffsets, useNarrow, labelStyle } from './lib';

/*
  Interactivo 4 de m02-l06: eliminar es cizallar.
  Pregunta: ¿por qué det A es el producto de los pivotes, con el signo de los intercambios?
  Cada paso de la eliminación gaussiana de una 2×2 actúa sobre el paralelogramo de las columnas:
  intercambiar filas es reflejar en la diagonal (el área se conserva y la orientación se invierte) y restar un
  múltiplo de la fila 1 a la fila 2 es una cizalla vertical, que desliza cada segmento vertical a lo largo de sí mismo
  (Cavalieri: el área no cambia). Al final la base está sobre el eje x: área |u₁₁ u₂₂|.
*/

type Kind = 'start' | 'swap' | 'elim' | 'rect';
interface Step {
  kind: Kind;
  M: Mat2;
  /** transformación del plano que lleva el paso anterior a este (se aplica por la izquierda) */
  T: Mat2;
  name: string;
  m?: number;
}

const INITIAL: Mat2 = [
  [1, 2],
  [2, 0.5],
];
const P: Mat2 = [
  [0, 1],
  [1, 0],
];

function buildSteps(A: Mat2, pivot: boolean) {
  const steps: Step[] = [{ kind: 'start', M: A, T: I2, name: '\\mat{A}' }];
  let M = A;
  let swaps = 0;
  const zeroPivot = Math.abs(M[0][0]) < 1e-12 && Math.abs(M[1][0]) > 1e-12;
  if (zeroPivot || (pivot && Math.abs(M[1][0]) > Math.abs(M[0][0]) + 1e-12)) {
    M = matMul2(P, M);
    swaps = 1;
    steps.push({ kind: 'swap', M, T: P, name: '\\mat{P}\\mat{A}' });
  }
  const colZero = Math.abs(M[0][0]) < 1e-12;
  let U = M;
  if (!colZero) {
    const m = M[1][0] / M[0][0];
    if (Math.abs(m) > 1e-12) {
      const E: Mat2 = [
        [1, 0],
        [-m, 1],
      ];
      U = matMul2(E, M);
      U[1][0] = 0;
      steps.push({ kind: 'elim', M: U, T: E, name: swaps ? '\\mat{U} = \\mat{E}\\mat{P}\\mat{A}' : '\\mat{U} = \\mat{E}\\mat{A}', m });
    }
    const [u11, u12] = U[0];
    const u22 = U[1][1];
    if (Math.abs(u22) > 1e-12 && Math.abs(u12) > 1e-12) {
      const T: Mat2 = [
        [1, -u12 / u22],
        [0, 1],
      ];
      const R = matMul2(T, U);
      R[0][1] = 0;
      steps.push({ kind: 'rect', M: R, T, name: '\\operatorname{diag}(u_{11}, u_{22})' });
    }
    void u11;
  }
  return { steps, swaps, U, colZero };
}

/** Segmento de un polígono convexo cortado por la recta x = c (axis 0) o y = c (axis 1); null si no lo corta. */
function sliceAt(poly: Vec2[], c: number, axis: 0 | 1): [Vec2, Vec2] | null {
  const o = 1 - axis;
  const hits: number[] = [];
  for (let i = 0; i < poly.length; i++) {
    const p = poly[i];
    const q = poly[(i + 1) % poly.length];
    if ((p[axis] - c) * (q[axis] - c) <= 0 && Math.abs(q[axis] - p[axis]) > 1e-12) {
      const t = (c - p[axis]) / (q[axis] - p[axis]);
      hits.push(p[o] + t * (q[o] - p[o]));
    }
  }
  if (hits.length < 2) return null;
  const lo = Math.min(...hits);
  const hi = Math.max(...hits);
  if (hi - lo < 1e-6) return null;
  return axis === 0 ? [[c, lo], [c, hi]] : [[lo, c], [hi, c]];
}

const para = (M: Mat2): Vec2[] => {
  const a = col2(M, 0);
  const b = col2(M, 1);
  return [[0, 0], a, [a[0] + b[0], a[1] + b[1]], b];
};

/** Eliminación gaussiana de una 2×2 vista como cizallas y reflexiones del paralelogramo de las columnas. */
export default function EliminationShears({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const [A, setA] = useState<Mat2>(INITIAL);
  const [pivot, setPivot] = useState(true);
  const dragging = useRef(false);
  const narrow = useNarrow();
  const { steps, swaps, U, colZero } = useMemo(() => buildSteps(A, pivot), [A, pivot]);
  const stepper = useStepper(steps.length, { interval: 1600 });
  const s = Math.min(useTween(stepper.step, 1100), steps.length - 1);
  const k = Math.min(steps.length - 1, Math.floor(s + 1e-9));
  const t = s - k;
  const cur: Mat2 = k + 1 < steps.length && t > 1e-6 ? lerpM2(steps[k].M, steps[k + 1].M, t) : steps[k].M;
  // paso que se está ejecutando (o el último terminado, si la animación está parada)
  const active = t > 1e-6 && k + 1 < steps.length ? k + 1 : k;
  const act = steps[active];
  const prevM = steps[Math.max(0, active - 1)].M;
  const dNow = det2(cur);
  const dA = det2(A);
  const color = signColor(dNow);
  const shape = para(cur);

  // trozos (slices) de Cavalieri: segmentos del paralelogramo anterior que la cizalla traslada a lo largo de sí mismos
  const partial: Mat2 = active === k + 1 ? lerpM2(I2, act.T, t) : act.T;
  const slices = useMemo(() => {
    if (act.kind !== 'elim' && act.kind !== 'rect') return [] as [Vec2, Vec2][];
    const poly = para(prevM);
    const axis: 0 | 1 = act.kind === 'elim' ? 0 : 1;
    const vals = poly.map((p) => p[axis]);
    const lo = Math.min(...vals);
    const hi = Math.max(...vals);
    const K = 11;
    const out: [Vec2, Vec2][] = [];
    for (let i = 1; i < K; i++) {
      const sl = sliceAt(poly, lo + ((hi - lo) * i) / K, axis);
      if (sl) out.push(sl);
    }
    return out;
  }, [act.kind, prevM.flat().join()]); // eslint-disable-line react-hooks/exhaustive-deps

  const dom = useMemo(() => {
    const pts = steps.flatMap((st) => para(st.M));
    const xs = pts.map((p) => p[0]);
    const ys = pts.map((p) => p[1]);
    const pad = 0.5;
    return { x: [Math.min(...xs, 0) - pad, Math.max(...xs, 1) + pad] as [number, number], y: [Math.min(...ys, 0) - pad, Math.max(...ys, 1) + pad] as [number, number] };
  }, [steps]);

  const setCol = (j: 0 | 1, p: Vec2) => {
    const g = dragging.current ? 0.1 : 0.01;
    const w: Vec2 = [Number((Math.round(p[0] / g) * g).toFixed(4)), Number((Math.round(p[1] / g) * g).toFixed(4))];
    const other = col2(A, j === 0 ? 1 : 0);
    setA(j === 0 ? fromCols2(w, other) : fromCols2(other, w));
    stepper.setPlaying(false);
    stepper.setStep(0);
  };

  const u11 = U[0][0];
  const u22 = U[1][1];
  const c1 = col2(cur, 0);
  const c2 = col2(cur, 1);
  const [off1, off2] = pairOffsets(c1, c2, 22);
  const sgnTex = swaps ? '(-1)^1' : '(-1)^0';
  const finalTex = colZero ? `\\det\\mat{A} = 0` : `\\det\\mat{A} = ${sgnTex}\\,u_{11}u_{22} = ${swaps ? '-' : ''}(${tn(u11)})(${tn(u22)}) = ${tn(dA)}`;

  let desc = '';
  if (act.kind === 'start') desc = 'Paso 0. El paralelogramo de las columnas de $\\mat{A}$, de área $\\abs{\\det \\mat{A}}$. Pulsa reproducir.';
  else if (act.kind === 'swap')
    desc = colZero
      ? 'Intercambio de filas: la reflexión en la diagonal $y = x$ conserva el área e invierte la orientación ($\\det \\mat{P} = -1$).'
      : `Paso ${active}. ${Math.abs(A[0][0]) < 1e-12 ? 'El pivote $a_{11}$ es 0' : 'Pivoteo parcial: $\\abs{a_{21}} > \\abs{a_{11}}$'}, así que se intercambian las filas. En el plano es la reflexión en la diagonal $y = x$: conserva el área e invierte la orientación ($\\det \\mat{P} = -1$).`;
  else if (act.kind === 'elim')
    desc = `Paso ${active}. Fila 2 menos $${tn(act.m ?? 0)}$ veces la fila 1: la cizalla vertical $(x, y) \\mapsto (x,\\, y ${(act.m ?? 0) >= 0 ? '-' : '+'} ${tn(Math.abs(act.m ?? 0))}\\,x)$. Cada segmento vertical se desliza a lo largo de sí mismo, así que el área no cambia (Cavalieri) y la primera columna cae sobre el eje $x$.`;
  else desc = `Paso ${active}, solo para leer el área (no forma parte de LU): una cizalla horizontal convierte el paralelogramo en un rectángulo de lados $\\abs{u_{11}} = ${tn(Math.abs(u11))}$ y $\\abs{u_{22}} = ${tn(Math.abs(u22))}$.`;


  if (en) {
    if (act.kind === 'start') desc = 'Step 0. The parallelogram of the columns of $\\mat{A}$, with area $\\abs{\\det \\mat{A}}$. Press play.';
    else if (act.kind === 'swap')
      desc = colZero
        ? 'Row swap: reflection across the diagonal $y = x$ preserves area and reverses orientation ($\\det \\mat{P} = -1$).'
        : `Step ${active}. ${Math.abs(A[0][0]) < 1e-12 ? 'The pivot $a_{11}$ is 0' : 'Partial pivoting: $\\abs{a_{21}} > \\abs{a_{11}}$'}, so the rows are swapped. In the plane this is reflection across $y = x$: it preserves area and reverses orientation ($\\det \\mat{P} = -1$).`;
    else if (act.kind === 'elim')
      desc = `Step ${active}. Row 2 minus $${tn(act.m ?? 0)}$ times row 1: the vertical shear $(x, y) \\mapsto (x,\\, y ${(act.m ?? 0) >= 0 ? '-' : '+'} ${tn(Math.abs(act.m ?? 0))}\\,x)$. Each vertical segment slides along itself, so area is unchanged (Cavalieri) and the first column falls onto the $x$ axis.`;
    else desc = `Step ${active}, only to read area (not part of LU): a horizontal shear turns the parallelogram into a rectangle with sides $\\abs{u_{11}} = ${tn(Math.abs(u11))}$ and $\\abs{u_{22}} = ${tn(Math.abs(u22))}$.`;
  }

  const elemTex = act.kind === 'swap' ? `\\mat{P} = ${texM(P, 0)}` : act.kind === 'elim' ? `\\mat{E} = ${texM(act.T)}` : act.kind === 'rect' ? `${texM(act.T)}` : '';
  const elemDet = act.kind === 'swap' ? -1 : 1;
  const stepNames = steps.map((st) => (st.kind === 'start' ? 'A' : st.kind === 'swap' ? (en ? 'swap' : 'intercambio') : st.kind === 'elim' ? (en ? 'elimination' : 'eliminación') : (en ? 'rectangle' : 'rectángulo')));

  return (
    <Widget
      locale={locale}
      hint={en ? "Press play or advance step by step. Drag the columns (at step 0) or edit $\\mat{A}$; try without pivoting." : "Pulsa reproducir o avanza paso a paso. Arrastra las columnas (en el paso 0) o edita $\\mat{A}$; prueba sin pivoteo."}
      onReset={() => {
        setA(INITIAL);
        setPivot(true);
        stepper.setPlaying(false);
        stepper.setStep(0);
      }}
      controls={
        <>
          <div>
            <span style={labelStyle}>
              <RichText text={en ? "Matrix $\\mat{A}$" : "Matriz $\\mat{A}$"} />
            </span>
            <MatrixInput
              value={A}
              onChange={(m) => {
                setA(m as Mat2);
                stepper.setPlaying(false);
                stepper.setStep(0);
              }}
              columnColors={[ROLE.e1, ROLE.e2]}
              name="A"
            />
          </div>
          <Toggle
            label={en ? "Partial pivoting" : "Pivoteo parcial"}
            checked={pivot}
            onChange={(v) => {
              setPivot(v);
              stepper.setPlaying(false);
              stepper.setStep(0);
            }}
          />
          <Player locale={locale} stepper={stepper} label={(i) => stepNames[i] ?? ''} />
          <LiveTex tex={`${act.name} = ${texM(steps[active].M)}`} />
        </>
      }
      readouts={
        <>
          {act.kind !== 'start' && (
            <div style={{ textAlign: 'center', fontSize: '0.95em' }}>
              <LiveTex tex={elemTex} caption={act.kind === 'rect' ? (en ? 'Horizontal shear of this step' : 'Cizalla horizontal del paso') : (en ? 'Elementary matrix of this step' : 'Matriz elemental del paso')} />
            </div>
          )}
          {act.kind !== 'start' && <Readout label={en ? "$\\det$ of the step matrix" : "$\\det$ de la matriz del paso"} value={act.kind === 'rect' ? '+1' : signedNum(elemDet, 0)} />}
          <Readout label={en ? "$\\det$ of the current shape" : "$\\det$ de la figura actual"} value={signedNum(dNow)} emphasis color={color} />
          <Readout label={en ? "Area $= \\abs{\\det}$" : "Área $= \\abs{\\det}$"} value={num(Math.abs(dNow))} />
          <Readout label={en ? "Swaps $s$" : "Intercambios $s$"} value={String(swaps)} />
          {colZero ? (
            <Callout tone="warn">
              <RichText text={en ? "The first column is zero: there is no pivot, the columns are dependent and $\\det \\mat{A} = 0$." : "La primera columna es nula: no hay pivote, las columnas son dependientes y $\\det \\mat{A} = 0$."} />
            </Callout>
          ) : Math.abs(u22) < 1e-12 ? (
            <Callout tone="warn">
              <RichText text={en ? "$u_{22} = 0$: the parallelogram is flattened onto the $x$ axis and $\\det \\mat{A} = 0$." : "$u_{22} = 0$: el paralelogramo queda aplastado sobre el eje $x$ y $\\det \\mat{A} = 0$."} />
            </Callout>
          ) : null}
        </>
      }
    >
      <Plot x={dom.x} y={dom.y} ariaLabel={en ? "Parallelogram of the columns during Gaussian elimination" : "Paralelogramo de las columnas durante la eliminación gaussiana"}>
        {act.kind === 'swap' && <InfiniteLine point={[0, 0]} direction={[1, 1]} color="var(--ink-2)" width={1.3} dashed />}
        {active > 0 && <Curve points={[...para(prevM), [0, 0]]} color="var(--ink-3)" width={1.2} dashed opacity={0.85} />}
        <RoundPolygon points={shape} fill={color} fillOpacity={0.18} stroke={color} width={1.7} />
        {slices.map(([p, q], i) => (
          <Segment key={i} from={matVec2(partial, p)} to={matVec2(partial, q)} color={color} width={1.3} opacity={0.55} />
        ))}
        {act.kind === 'rect' && t < 1e-6 && Math.abs(u11) > 0.6 && <PlotText at={[u11 / 2, 0]} offset={[0, u22 >= 0 ? -14 : 14]} style={{ fill: 'var(--ink)' }}>{`|u₁₁| = ${num(Math.abs(u11))}`}</PlotText>}
        {act.kind === 'rect' && t < 1e-6 && Math.abs(u22) > 0.4 && <PlotText at={[0, u22 / 2]} anchor={u11 >= 0 ? 'start' : 'end'} offset={[u11 >= 0 ? 10 : -10, 0]} style={{ fill: 'var(--ink)' }}>{`|u₂₂| = ${num(Math.abs(u22))}`}</PlotText>}
        <Arrow to={c1} color={ROLE.e1} width={2.6} />
        <Arrow to={c2} color={ROLE.e2} width={2.6} />
        {s < 1e-6 && (
          <>
            <Draggable value={c1} onChange={(p) => setCol(0, p)} onDragStart={() => (dragging.current = true)} onDragEnd={() => (dragging.current = false)} color={ROLE.e1} r={6} label="\vb{a}_1" labelOffset={off1} name={en ? "column a1" : "columna a1"} />
            <Draggable value={c2} onChange={(p) => setCol(1, p)} onDragStart={() => (dragging.current = true)} onDragEnd={() => (dragging.current = false)} color={ROLE.e2} r={6} label="\vb{a}_2" labelOffset={off2} name={en ? "column a2" : "columna a2"} />
          </>
        )}
      </Plot>
      <div style={{ padding: '0.55rem 0.35rem 0', fontSize: 'var(--text-sm)', color: 'var(--ink-2)', minHeight: narrow ? '5.5em' : '3.4em' }}>
        <RichText text={desc} />
      </div>
      <div style={{ padding: '0.35rem 0.25rem 0.1rem', textAlign: 'center', overflowX: 'auto', overflowY: 'hidden' }}>
        <LiveTex tex={finalTex} />
      </div>
    </Widget>
  );
}
