import { useMemo, useState } from 'react';
import {
  Widget,
  Plot,
  FunctionGraph,
  Draggable,
  PointMark,
  Polygon,
  Region,
  InfiniteLine,
  Segment,
  Curve,
  Contours,
  Segmented,
  Slider,
  Readout,
  Callout,
  Legend,
  RichText,
  ControlGroup,
  useNarrow,
  type Vec2,
} from '@/widgets/kit';
import { FN1, NORM2, PlotText, fnum, lineMargin, nearestInSet, snapKink, worstWitness, type Fn1Key, type Norm2Key, type ConvexSet } from './lib';

/*
  Interactivo 1 de m06-l10: el abanico de subgradientes.
  Pregunta: ¿qué rectas (o hiperplanos) pasan por (x, f(x)) y quedan por debajo de la gráfica, y cómo es el conjunto de
  sus pendientes?
  En 1D el lector arrastra el punto sobre la gráfica (con imán a las esquinas) y gira la recta con un asa: la recta se
  pone aguamarina si es soporte y roja si corta la gráfica (con el tramo infractor marcado). El intervalo ∂f(x) aparece
  como un segmento sobre una recta de pendientes. En 2D elige una norma (ℓ1, ℓ2, ℓ∞), sitúa x y arrastra g en el plano
  de subgradientes: el subdiferencial es un punto, un segmento, un cuadrado, un disco... y para un g que no pertenece
  se muestra un testigo y que falla la desigualdad.
*/

const GREEN = 'var(--viz-3)';
const RED = 'var(--viz-8)';
const BLUE = 'var(--viz-1)';
const r6 = (v: number) => Math.round(v * 1e6) / 1e6;
const clampN = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));

function subText(iv: [number, number] | null): string {
  if (!iv) return '∅ (vacío)';
  if (iv[0] === iv[1]) return `{${fnum(iv[0], 3)}}`;
  return `[${fnum(iv[0], 3)}, ${fnum(iv[1], 3)}]`;
}

function describeSet(s: ConvexSet, nk: Norm2Key): string {
  if (s.kind === 'disk') return 'un disco';
  if (s.pts.length === 1) return 'un punto (el gradiente)';
  if (s.pts.length === 2) return 'un segmento';
  if (s.pts.length === 4) return nk === 'linf' ? 'un rombo' : 'un cuadrado';
  return 'un polígono';
}

export default function SubgradientFan({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const formatSub = (iv: [number, number] | null) => en && !iv ? '∅ (empty)' : subText(iv);
  const describe = (set: ConvexSet, norm: Norm2Key) => en ? ({ 'un disco': 'a disk', 'un punto (el gradiente)': 'a point (the gradient)', 'un segmento': 'a segment', 'un rombo': 'a diamond', 'un cuadrado': 'a square', 'un polígono': 'a polygon' } as Record<string, string>)[describeSet(set, norm)] : describeSet(set, norm);
  const narrow = useNarrow();
  const [mode, setMode] = useState<'1d' | '2d'>('1d');
  // 1D
  const [fk, setFk] = useState<Fn1Key>('abs');
  const [x0, setX0] = useState(0);
  const [s, setS] = useState(0.4);
  // 2D
  const [nk, setNk] = useState<Norm2Key>('l1');
  const [xp, setXp] = useState<Vec2>([0, 1.4]);
  const [gp, setGp] = useState<Vec2>([0.6, 1]);

  const fn = FN1[fk];
  const nm = NORM2[nk];

  /* ------------------------- 1D ------------------------- */
  const iv = fn.sub(x0);
  const f0 = fn.f(x0);
  const lm = useMemo(() => {
    const [a, b] = fn.xr;
    const w = b - a;
    // margen sobre un intervalo ampliado (para que un fallo lejos de la ventana también cuente)
    let best = Infinity;
    const n = 961;
    for (let i = 0; i <= n; i++) {
      const y = a - 1.5 * w + ((4 * w) * i) / n;
      best = Math.min(best, fn.f(y) - f0 - s * (y - x0));
    }
    for (const k of fn.kinks) best = Math.min(best, fn.f(k) - f0 - s * (k - x0));
    return { margin: best, at: lineMargin(fn, x0, s).at };
  }, [fn, x0, s, f0]);
  const valid1 = lm.margin > -1e-7;
  const ell = (y: number) => f0 + s * (y - x0);

  // tramos de la recta que cortan la gráfica (por encima de f), en la ventana visible
  const redRuns = useMemo(() => {
    const [a, b] = fn.xr;
    const runs: Vec2[][] = [];
    let cur: Vec2[] = [];
    const n = 300;
    for (let i = 0; i <= n; i++) {
      const y = a + ((b - a) * i) / n;
      const above = ell(y) - fn.f(y) > 1e-6;
      if (above) cur.push([y, ell(y)]);
      else if (cur.length) {
        runs.push(cur);
        cur = [];
      }
    }
    if (cur.length) runs.push(cur);
    return runs;
  }, [fn, x0, s, f0]); // eslint-disable-line react-hooks/exhaustive-deps

  const hx = x0 + 1.2 <= fn.xr[1] - 0.2 ? x0 + 1.2 : x0 - 1.2;
  const onHandle = (p: Vec2) => {
    let ns = (p[1] - f0) / (hx - x0);
    if (iv) {
      if (Math.abs(ns - iv[0]) < 0.07) ns = iv[0];
      else if (Math.abs(ns - iv[1]) < 0.07) ns = iv[1];
    }
    setS(clampN(ns, -3.4, 3.4));
  };
  const onPoint = (p: Vec2) => {
    const nx = snapKink(fn, clampN(p[0], fn.xr[0] + 0.05, fn.xr[1] - 0.05));
    setX0(nx);
  };

  const pickFn = (k: Fn1Key) => {
    const g = FN1[k];
    setFk(k);
    setX0(g.x0);
    const sb = g.sub(g.x0);
    setS(sb ? (sb[0] + sb[1]) / 2 + (sb[0] === sb[1] ? 0 : 0.35 * (sb[1] - sb[0]) / 2) : 0.5);
  };

  /* ------------------------- 2D ------------------------- */
  const subset = nm.sub(xp);
  const projG = nearestInSet(subset, gp);
  const dG = Math.hypot(projG[0] - gp[0], projG[1] - gp[1]);
  const valid2 = dG < 1e-9;
  const wit = useMemo(() => worstWitness(nm, xp, gp), [nm, xp, gp]);
  const gLevels = useMemo(() => [0.5, 1, 1.5, 2, 2.5, 3, 3.5, 4], []);
  const fContour = useMemo(() => (a: number, b: number) => nm.value([a, b]), [nm]);

  const onX2 = (p: Vec2) => {
    let [a, b] = p;
    if (Math.abs(a) < 0.14) a = 0;
    if (Math.abs(b) < 0.14) b = 0;
    setXp([clampN(a, -2.9, 2.9), clampN(b, -2.9, 2.9)]);
  };
  const onG2 = (p: Vec2) => {
    const q = nearestInSet(subset, p);
    const d = Math.hypot(q[0] - p[0], q[1] - p[1]);
    setGp(d < 0.09 ? q : [clampN(p[0], -1.7, 1.7), clampN(p[1], -1.7, 1.7)]);
  };

  const reset = () => {
    setMode('1d');
    pickFn('abs');
    setS(0.4);
    setNk('l1');
    setXp([0, 1.4]);
    setGp([0.6, 1]);
  };

  /* --------------------- textos y lecturas --------------------- */
  let tone: 'info' | 'good' | 'warn' = 'info';
  let msg = '';
  if (en) {
  if (mode === '1d') {
    if (!fn.convex) {
      tone = 'warn';
      msg = `Without convexity there is no guarantee: here no line through the graph lies below it, not even the tangent. The subdifferential is empty and $s$ is never valid.`;
    } else if (!valid1) {
      tone = 'warn';
      msg = `The line with slope $s = ${fnum(s, 3)}$ **crosses** the graph (red segment): points of $f$ lie below it, so $s \\notin \\partial f(x_0)$.`;
    } else if (iv && iv[0] === iv[1]) {
      tone = 'good';
      msg = `At a point where $f$ is differentiable there is only one supporting line, the tangent: $\\partial f(x_0) = \\{f'(x_0)\\}$. Rotate the handle and see any other slope cross the graph.`;
    } else {
      tone = 'good';
      msg = `At the corner any slope in ${formatSub(iv)} gives a supporting line: a **fan**. The extreme lines are the one-sided slopes of $f$.`;
    }
  } else if (valid2) {
    tone = 'good';
    msg = `$\\vb{g} \\in \\partial f(\\vb{x})$: the inequality $f(\\vb{y}) \\ge f(\\vb{x}) + \\vb{g}\\T(\\vb{y} - \\vb{x})$ holds across the grid (the minimum margin is $0$ and is reached at $\\vb{y} = \\vb{x}$). At this point the subdifferential is ${describe(subset, nk)}.`;
  } else {
    tone = 'warn';
    msg = `$\\vb{g} \\notin \\partial f(\\vb{x})$: at the red point $\\vb{y}$ the plane $f(\\vb{x}) + \\vb{g}\\T(\\vb{y} - \\vb{x})$ is **above** $f(\\vb{y})$ by ${fnum(-wit.margin, 3)}.`;
  }
  } else {
  if (mode === '1d') {
    if (!fn.convex) {
      tone = 'warn';
      msg = `Sin convexidad no hay garantía: aquí ninguna recta que pase por la gráfica queda por debajo, ni siquiera la tangente. El subdiferencial es vacío y el valor $s$ nunca es válido.`;
    } else if (!valid1) {
      tone = 'warn';
      msg = `La recta de pendiente $s = ${fnum(s, 3)}$ **corta** la gráfica (tramo rojo): por debajo de ella hay puntos de $f$, así que $s \\notin \\partial f(x_0)$.`;
    } else if (iv && iv[0] === iv[1]) {
      tone = 'good';
      msg = `En un punto donde $f$ es diferenciable solo hay una recta soporte, la tangente: $\\partial f(x_0) = \\{f'(x_0)\\}$. Gira el asa y verás que cualquier otra pendiente corta la gráfica.`;
    } else {
      tone = 'good';
      msg = `En la esquina cualquier pendiente de ${formatSub(iv)} da una recta soporte: es un **abanico**. Las rectas de los extremos son las pendientes laterales de $f$.`;
    }
  } else if (valid2) {
    tone = 'good';
    msg = `$\\vb{g} \\in \\partial f(\\vb{x})$: la desigualdad $f(\\vb{y}) \\ge f(\\vb{x}) + \\vb{g}\\T(\\vb{y} - \\vb{x})$ se cumple en toda la rejilla (el mínimo del margen es $0$ y se alcanza en $\\vb{y} = \\vb{x}$). En este punto el subdiferencial es ${describe(subset, nk)}.`;
  } else {
    tone = 'warn';
    msg = `$\\vb{g} \\notin \\partial f(\\vb{x})$: en el punto rojo $\\vb{y}$ el plano $f(\\vb{x}) + \\vb{g}\\T(\\vb{y} - \\vb{x})$ queda **por encima** de $f(\\vb{y})$ en ${fnum(-wit.margin, 3)}.`;
  }
  }

  const hPlot = narrow ? 240 : 300;
  const hStrip = 74;
  const sSize = narrow ? 190 : 250;

  const controls =
    mode === '1d' ? (
      <>
        <Segmented<'1d' | '2d'>
          label={en ? "Dimension" : "Dimensión"}
          value={mode}
          onChange={setMode}
          options={[
            { value: '1d', label: en ? 'One variable' : 'Una variable' },
            { value: '2d', label: en ? 'Two variables' : 'Dos variables' },
          ]}
        />
        <Segmented<Fn1Key>
          label={en ? "Function" : "Función"}
          value={fk}
          onChange={pickFn}
          options={[
            { value: 'abs', label: '$\\abs{x}$' },
            { value: 'max3', label: en ? 'Max of 3 lines' : 'Máx. 3 rectas' },
            { value: 'hinge', label: en ? 'Hinge' : 'Bisagra' },
            { value: 'smooth', label: '$x^2/2$' },
            { value: 'concave', label: '$-\\abs{x}$' },
          ]}
        />
        <Slider label={en ? "Line slope $s$" : "Pendiente $s$ de la recta"} value={s} min={-3.4} max={3.4} step={0.01} onChange={setS} format={(v) => fnum(v, 3)} color={valid1 ? GREEN : RED} />
        <Slider label={en ? "Position $x_0$" : "Posición $x_0$"} value={x0} min={fn.xr[0] + 0.05} max={fn.xr[1] - 0.05} step={0.01} onChange={(v) => setX0(snapKink(fn, v, 0.02))} format={(v) => fnum(v, 3)} color={BLUE} />
      </>
    ) : (
      <>
        <Segmented<'1d' | '2d'>
          label={en ? "Dimension" : "Dimensión"}
          value={mode}
          onChange={setMode}
          options={[
            { value: '1d', label: en ? 'One variable' : 'Una variable' },
            { value: '2d', label: en ? 'Two variables' : 'Dos variables' },
          ]}
        />
        <Segmented<Norm2Key>
          label={en ? "Norm" : "Norma"}
          value={nk}
          onChange={(k) => {
            setNk(k);
            const set = NORM2[k].sub(xp);
            setGp(nearestInSet(set, [0.6, 1]));
          }}
          options={[
            { value: 'l1', label: '$\\ell_1$' },
            { value: 'l2', label: '$\\ell_2$' },
            { value: 'linf', label: '$\\ell_\\infty$' },
          ]}
        />
        <ControlGroup title={en ? "Points of interest" : "Puntos de interés"}>
          <Segmented<'o' | 'a' | 'd'>
            label={en ? "Move $\\vb{x}$ to" : "Llevar $\\vb{x}$ a"}
            value={xp[0] === 0 && xp[1] === 0 ? 'o' : xp[0] === 0 || xp[1] === 0 ? 'a' : 'd'}
            onChange={(v) => {
              const p: Vec2 = v === 'o' ? [0, 0] : v === 'a' ? [0, 1.4] : [1.4, 1.4];
              setXp(p);
              setGp(nearestInSet(nm.sub(p), [0.6, 1]));
            }}
            options={[
              { value: 'o', label: en ? 'the origin' : 'el origen' },
              { value: 'a', label: en ? 'an axis' : 'un eje' },
              { value: 'd', label: en ? 'the diagonal' : 'la diagonal' },
            ]}
          />
        </ControlGroup>
      </>
    );

  const readouts =
    mode === '1d' ? (
      <>
        <Readout label={en ? "$x_0$ and $f(x_0)$" : "$x_0$ y $f(x_0)$"} value={`${fnum(x0, 3)} ${en ? 'and' : 'y'} ${fnum(f0, 3)}`} />
        <Readout label="$\partial f(x_0)$" value={formatSub(iv)} color={GREEN} emphasis />
        <Readout label={en ? "slope $s$" : "pendiente $s$"} value={fnum(s, 3)} color={valid1 ? GREEN : RED} />
        <Readout label={en ? "min. of $f(y) - f(x_0) - s(y - x_0)$" : "mín. de $f(y) - f(x_0) - s(y - x_0)$"} value={fnum(Math.min(lm.margin, 0) === 0 ? 0 : lm.margin, 3)} />
        <Callout tone={tone}>
          <RichText text={msg} />
        </Callout>
      </>
    ) : (
      <>
        <Readout label="$\vb{x}$" value={`(${fnum(xp[0], 2)}, ${fnum(xp[1], 2)})`} />
        <Readout label={en ? "$\\partial f(\\vb{x})$ is" : "$\\partial f(\\vb{x})$ es"} value={describe(subset, nk)} color={GREEN} emphasis />
        <Readout label="$\vb{g}$" value={`(${fnum(gp[0], 2)}, ${fnum(gp[1], 2)})`} color={valid2 ? GREEN : RED} />
        <Readout label={en ? "min. margin on grid" : "mín. del margen en la rejilla"} value={fnum(valid2 ? 0 : wit.margin, 3)} />
        <Callout tone={tone}>
          <RichText text={msg} />
        </Callout>
      </>
    );

  return (
    <Widget
      locale={locale}
      onReset={reset}
      layout="side"
      hint={
        mode === '1d'
          ? (en ? 'Drag the blue point to a corner and rotate the line with the right handle (or slider). For $\\abs{x}$ at the origin, which slopes work?' : 'Arrastra el punto azul sobre la gráfica hasta una esquina y gira la recta con el asa de la derecha (o el deslizador). Con $\\abs{x}$ en el origen, ¿qué pendientes sirven?')
          : (en ? 'Drag $\\vb{x}$ in the left plane (it snaps to the axes) and $\\vb{g}$ on the right. Move $\\vb{x}$ to the origin and compare the three norms.' : 'Arrastra $\\vb{x}$ en el plano de la izquierda (se pega a los ejes) y $\\vb{g}$ en el de la derecha. Lleva $\\vb{x}$ al origen y compara las tres normas.')
      }
      controls={controls}
      readouts={readouts}
    >
      {mode === '1d' ? (
        <div>
          <Plot x={fn.xr} y={fn.yr} equal={false} height={hPlot} grid="major" margin={{ left: 34, bottom: 26, top: 8, right: 10 }} xLabel="x" yLabel="f(x)" ariaLabel={en ? "Function graph with its supporting line" : "Gráfica de la función con su recta soporte"}>
            {fn.convex && iv && iv[0] !== iv[1] && (
              <Region f={(y) => f0 + iv[0] * (y - x0)} g={(y) => f0 + iv[1] * (y - x0)} a={fn.xr[0]} b={fn.xr[1]} color={GREEN} opacity={0.13} />
            )}
            <FunctionGraph f={fn.f} color="var(--ink)" width={3} samples={600} />
            {fn.convex && iv && iv[0] !== iv[1] && (
              <>
                <InfiniteLine point={[x0, f0]} direction={[1, iv[0]]} color={GREEN} width={1.3} dashed opacity={0.8} />
                <InfiniteLine point={[x0, f0]} direction={[1, iv[1]]} color={GREEN} width={1.3} dashed opacity={0.8} />
              </>
            )}
            <InfiniteLine point={[x0, f0]} direction={[1, s]} color={valid1 ? GREEN : RED} width={2.6} />
            {redRuns.map((run, i) => (
              <Curve key={i} points={run} color={RED} width={5} opacity={0.9} />
            ))}
            <Draggable value={[hx, ell(hx)]} onChange={onHandle} constrain={(p) => [hx, clampN(p[1], fn.yr[0], fn.yr[1])]} color={valid1 ? GREEN : RED} r={7} name={en ? "slope handle" : "asa de la pendiente"} />
            <Draggable value={[x0, f0]} onChange={onPoint} constrain={(p) => { const q = clampN(p[0], fn.xr[0] + 0.05, fn.xr[1] - 0.05); return [q, fn.f(q)]; }} color={BLUE} r={8} name={en ? "point x0" : "punto x0"} />
          </Plot>
          <div style={{ marginTop: 4 }}>
            <Plot x={[-3.6, 3.6]} y={[-1, 1]} equal={false} height={hStrip} grid={false} margin={{ left: 34, bottom: 22, top: 4, right: 10 }} xStep={1} ariaLabel={en ? "Slope line with subdifferential" : "Recta de pendientes con el subdiferencial"}>
              <InfiniteLine point={[0, 0]} direction={[1, 0]} color="var(--ink-3)" width={1.5} />
              {fn.convex && iv && <Segment from={[iv[0], 0]} to={[iv[1], 0]} color={GREEN} width={7} />}
              {fn.convex && iv && iv[0] === iv[1] && <PointMark at={[iv[0], 0]} color={GREEN} r={6} />}
              {fn.convex && iv && (
                <PlotText at={[(iv[0] + iv[1]) / 2, 0]} offset={[0, -16]} color="var(--ink-2)">
                  {iv[0] === iv[1] ? 'f′(x₀)' : '∂f(x₀)'}
                </PlotText>
              )}
              {!fn.convex && (
                <PlotText at={[0, 0]} offset={[0, -16]} color="var(--ink-2)">
                  ∂f(x₀) = ∅
                </PlotText>
              )}
              <Draggable value={[clampN(s, -3.5, 3.5), 0]} onChange={(p) => setS(clampN(p[0], -3.4, 3.4))} constrain={(p) => [clampN(p[0], -3.4, 3.4), 0]} color={valid1 ? GREEN : RED} r={7} name={en ? "slope s" : "pendiente s"} />
            </Plot>
          </div>
          <p style={{ margin: '0.2rem 0 0.35rem', fontSize: '0.82rem', color: 'var(--ink-3)' }}>
            <RichText text={en ? "Slope line: the teal segment is $\\partial f(x_0)$ and the point is your $s$." : "Recta de pendientes: el segmento aguamarina es $\\partial f(x_0)$ y el punto es tu $s$."} />
          </p>
          <Legend
            items={[
              { label: en ? 'supporting line' : 'recta soporte', color: GREEN, kind: 'line' },
              { label: en ? 'line crossing the graph' : 'recta que corta la gráfica', color: RED, kind: 'line' },
              { label: en ? 'fan of valid slopes' : 'abanico de pendientes válidas', color: GREEN, kind: 'area' },
            ]}
          />
        </div>
      ) : (
        <div>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 230px), 1fr))', gap: '0.7rem' }}>
            <div style={{ minWidth: 0 }}>
              <div style={{ fontSize: '0.8rem', fontWeight: 600, color: 'var(--ink-2)', margin: '0 0 2px' }}>
                <RichText text={`${en ? 'Plane of' : 'Plano de'} $\\vb{x}$: ${en ? 'contours of' : 'curvas de nivel de'} ${nm.tex ? '$' + nm.tex + '$' : ''}`} />
              </div>
              <Plot x={[-3, 3]} y={[-3, 3]} height={sSize} grid="major" margin={{ left: 22, bottom: 20, top: 6, right: 8 }} ariaLabel={en ? "x plane with the norm" : "Plano de x con la norma"}>
                <Contours f={fContour} levels={gLevels} color="var(--ink-3)" width={1} resolution={90} />
                {!valid2 && wit.margin < 0 && (
                  <>
                    <Segment from={xp} to={wit.y} color={RED} width={1.6} dashed />
                    <PointMark at={wit.y} color={RED} r={6} hollow label="y" labelOffset={[10, -9]} />
                  </>
                )}
                <Draggable value={xp} onChange={onX2} color={BLUE} r={8} name={en ? "point x" : "punto x"} label="x" labelOffset={[11, -10]} />
              </Plot>
            </div>
            <div style={{ minWidth: 0 }}>
              <div style={{ fontSize: '0.8rem', fontWeight: 600, color: 'var(--ink-2)', margin: '0 0 2px' }}>
                <RichText text={`${en ? 'Plane of' : 'Plano de'} $\\vb{g}$: ${en ? 'dual ball' : 'bola dual'} $${nm.dualTex}$`} />
              </div>
              <Plot x={[-1.7, 1.7]} y={[-1.7, 1.7]} height={sSize} grid="major" margin={{ left: 22, bottom: 20, top: 6, right: 8 }} ariaLabel={en ? "Subgradient plane" : "Plano de los subgradientes"}>
                <DualBall nk={nk} />
                <SetShape set={subset} />
                <Draggable value={gp} onChange={onG2} color={valid2 ? GREEN : RED} r={8} name={en ? "subgradient g" : "subgradiente g"} label="g" labelOffset={[11, -10]} />
              </Plot>
            </div>
          </div>
          <div style={{ marginTop: '0.35rem' }}>
            <Legend
              items={[
                { label: '$\\partial f(\\vb{x})$', color: GREEN, kind: 'area' },
                { label: en ? 'dual ball (boundary)' : 'bola dual (borde)', color: 'var(--ink-3)', kind: 'dash' },
                { label: en ? 'witness $\\vb{y}$ where it fails' : 'testigo $\\vb{y}$ donde falla', color: RED, kind: 'dot' },
              ]}
            />
          </div>
        </div>
      )}
    </Widget>
  );
}

/** Borde de la bola dual (el conjunto de los g con norma dual ≤ 1). */
function DualBall({ nk }: { nk: Norm2Key }) {
  if (nk === 'l1') {
    return <Polygon points={[[-1, -1], [1, -1], [1, 1], [-1, 1]]} fill="var(--ink-3)" fillOpacity={0.05} stroke="var(--ink-3)" width={1.2} />;
  }
  if (nk === 'linf') {
    return <Polygon points={[[1, 0], [0, 1], [-1, 0], [0, -1]]} fill="var(--ink-3)" fillOpacity={0.05} stroke="var(--ink-3)" width={1.2} />;
  }
  const pts: Vec2[] = Array.from({ length: 73 }, (_, i) => [r6(Math.cos((2 * Math.PI * i) / 72)), r6(Math.sin((2 * Math.PI * i) / 72))]);
  return <Polygon points={pts} fill="var(--ink-3)" fillOpacity={0.05} stroke="var(--ink-3)" width={1.2} />;
}

/** El subdiferencial como punto, segmento o región rellena. */
function SetShape({ set }: { set: ConvexSet }) {
  if (set.kind === 'disk') {
    const pts: Vec2[] = Array.from({ length: 73 }, (_, i) => [r6(set.c[0] + set.r * Math.cos((2 * Math.PI * i) / 72)), r6(set.c[1] + set.r * Math.sin((2 * Math.PI * i) / 72))]);
    return <Polygon points={pts} fill={GREEN} fillOpacity={0.3} stroke={GREEN} width={2.4} />;
  }
  if (set.pts.length === 1) return <PointMark at={set.pts[0]} color={GREEN} r={6} hollow />;
  if (set.pts.length === 2) return <Segment from={set.pts[0]} to={set.pts[1]} color={GREEN} width={6} />;
  return <Polygon points={set.pts} fill={GREEN} fillOpacity={0.3} stroke={GREEN} width={2.4} />;
}
