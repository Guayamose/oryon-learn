import { useMemo, useState } from 'react';
import {
  Widget,
  Plot,
  Arrow,
  Draggable,
  Parametric,
  Contours,
  Segment,
  FunctionGraph,
  PointMark,
  Label,
  Segmented,
  Toggle,
  Button,
  Readout,
  Callout,
  Legend,
  RichText,
  ROLE,
  useNarrow,
  type Vec2,
} from '@/widgets/kit';
import { EQ_PROBLEMS, analyseEq, findCriticalEq, projectEq, wrapS, add, scl, nf, type EqKey } from './lib';

/*
  Interactivo 1 de m06-l05: tangencia de Lagrange.
  Pregunta: ¿qué ocurre con los gradientes en un punto de la restricción h(x) = 0 donde f₀ deja de cambiar
  a lo largo de la curva?
  El lector desliza un punto por la restricción, dibujada sobre las curvas de nivel de f₀. Ve ∇f₀ y ∇h,
  y la descomposición de ∇f₀ en su parte normal (−ν∇h) y su parte tangencial (la que hace cambiar f₀ sobre la
  curva). Abajo, f₀ a lo largo de la curva: sus puntos estacionarios son exactamente aquellos en que la parte
  tangencial se anula, es decir, ∇f₀ ∥ ∇h. Las lecturas muestran ν y la segunda derivada de f₀ a lo largo de
  la curva, que coincide con tᵀ∇²ₓₓL t.
*/

const PRESET_ORDER: EqKey[] = ['budget', 'circle', 'parabola'];

export default function LagrangeTangency({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const names: Record<EqKey, string> = { budget: 'Budget', circle: 'Circle', parabola: 'Parabola' };
  const stories: Record<EqKey, string> = { budget: 'Maximize the product $xy$ subject to a budget $x + 2y = 10$ (minimize $-xy$).', circle: 'A convex quadratic on a circle: the constraint is nonconvex and several stationary points appear.', parabola: 'Squared distance from a point to a parabola: the stationary points are the feet of the normals.' };
  const [key, setKey] = useState<EqKey>('budget');
  const [s, setS] = useState(EQ_PROBLEMS.budget.sInit);
  const [parts, setParts] = useState(true);
  const narrow = useNarrow();

  const p = EQ_PROBLEMS[key];
  const crit = useMemo(() => findCriticalEq(p), [p]);
  const st = analyseEq(p, s);
  const critStates = useMemo(() => crit.map((c) => analyseEq(p, c)), [p, crit]);

  const ext = Math.max(p.view.x[1] - p.view.x[0], p.view.y[1] - p.view.y[0]);
  const aligned = Math.min(st.angle, 180 - st.angle) < 0.8;
  const here = aligned ? critStates.find((c) => Math.hypot(c.x[0] - st.x[0], c.x[1] - st.x[1]) < 0.05 * ext) : undefined;

  const curveVals = useMemo(() => {
    const [a, b] = p.sRange;
    let lo = Infinity;
    let hi = -Infinity;
    for (let i = 0; i <= 240; i++) {
      const v = p.f(...p.curve(a + ((b - a) * i) / 240));
      lo = Math.min(lo, v);
      hi = Math.max(hi, v);
    }
    return { lo, hi };
  }, [p]);

  const move = (pt: Vec2) => {
    let ns = wrapS(p, projectEq(p, pt));
    // imán: cerca de un punto estacionario, se coloca exactamente sobre él
    for (const c of critStates) {
      const x = p.curve(ns);
      if (Math.hypot(c.x[0] - x[0], c.x[1] - x[1]) < 0.035 * ext) ns = c.s;
    }
    setS(ns);
  };

  const next = () => {
    if (!crit.length) return;
    const after = crit.filter((c) => c > s + 1e-6);
    setS(after.length ? after[0] : crit[0]);
  };

  const reset = (k: EqKey = key) => {
    setKey(k);
    setS(EQ_PROBLEMS[k].sInit);
  };

  const [a, b] = p.sRange;
  const plotH = narrow ? 300 : 400;
  const sc = (v: Vec2, f: number): Vec2 => scl(v, f);
  const tipF = add(st.x, sc(st.gf, p.scaleF));
  const tipH = add(st.x, sc(st.gh, p.scaleH));
  const tipN = add(st.x, sc(st.normalPart, p.scaleF));
  const tipT = add(st.x, sc(st.tangPart, p.scaleF));
  const tang = scl(st.tangent, 0.07 * ext);

  const kind = here ? (here.d2F > 1e-6 ? 'mínimo' : here.d2F < -1e-6 ? 'máximo' : 'degenerado') : null;

  return (
    <Widget
      onReset={() => reset()}
      hint={en ? String.raw`Drag the point along the thick curve (or press the button): when $\nabla f_0$ and $\nabla h$ align, the tangential component vanishes and $f_0$ stops changing along the curve.` : String.raw`Arrastra el punto por la curva gruesa (o pulsa el botón): cuando $\nabla f_0$ y $\nabla h$ se alinean, la parte tangencial desaparece y $f_0$ deja de cambiar a lo largo de la curva.`}
      controls={
        <>
          <Segmented label={en ? 'Problem' : 'Problema'} value={key} options={PRESET_ORDER.map((k) => ({ value: k, label: en ? names[k] : EQ_PROBLEMS[k].label }))} onChange={(k) => reset(k)} />
          <Toggle label={en ? String.raw`Decompose $\nabla f_0$` : String.raw`Descomponer $\nabla f_0$`} checked={parts} onChange={setParts} />
          <Button variant="primary" onClick={next}>
            {en ? 'Next stationary point' : 'Siguiente punto estacionario'}
          </Button>
        </>
      }
      readouts={
        <>
          <Readout label="$f_0(\vb{x})$" value={nf(st.f, 3)} />
          <Readout label="$\angle(\nabla f_0, \nabla h)$" value={`${nf(st.angle, 1)}°`} emphasis={aligned} />
          <Readout label="$\nu = -\nabla f_0\!\cdot\!\nabla h / \|\nabla h\|^2$" value={nf(st.nu, 3)} emphasis={aligned} />
          <Readout label={en ? String.raw`$\|\nabla f_0 + \nu\nabla h\|$ (tangential component)` : String.raw`$\|\nabla f_0 + \nu\nabla h\|$ (parte tangencial)`} value={nf(st.resid, 3)} color={ROLE.w} emphasis={aligned} />
          <Readout label={en ? String.raw`$\mathrm{d}^2 f_0 / \mathrm{d}\ell^2$ along the curve` : String.raw`$\mathrm{d}^2 f_0 / \mathrm{d}\ell^2$ sobre la curva`} value={nf(st.d2F, 3)} />
          <Readout label="$\vb{t}\T \nabla^2_{xx} L\, \vb{t}$" value={nf(st.tHt, 3)} />
          {here ? (
            <Callout tone="good">
              <RichText
                text={en ? `Stationary point: $\\nabla f_0 = -\\nu\\nabla h$ with $\\nu = ${nf(here.nu, 3).replace('−', '-')}$. The second derivative along the curve is ${nf(here.d2F, 2)}: ${kind === 'mínimo' ? 'local minimum' : kind === 'máximo' ? 'local maximum' : 'degenerate case'} of constrained $f_0$.` : `Punto estacionario: $\\nabla f_0 = -\\nu\\nabla h$ con $\\nu = ${nf(here.nu, 3).replace('−', '-')}$. La segunda derivada sobre la curva es ${nf(here.d2F, 2)}: ${kind === 'mínimo' ? 'mínimo local' : kind === 'máximo' ? 'máximo local' : 'caso degenerado'} de $f_0$ restringida.`}
              />
            </Callout>
          ) : (
            <Callout tone="info">
              <RichText text={en ? stories[key] : p.story} />
            </Callout>
          )}
        </>
      }
    >
      <Plot x={p.view.x} y={p.view.y} height={plotH} grid={false} ticks={false} ariaLabel={en ? 'Contours of f0, constraint h = 0 and gradients at the selected point' : 'Curvas de nivel de f0, la restricción h = 0 y los gradientes en el punto elegido'}>
        <Contours f={(x, y) => p.f(x, y)} levels={p.levels} color="var(--line-strong)" width={1} />
        <Contours f={(x, y) => p.f(x, y)} levels={[st.f]} color={ROLE.u} width={2.25} />
        <Parametric f={p.curve} t={[a, b]} color="var(--ink)" width={3} samples={400} />
        <Segment from={add(st.x, scl(tang, -1))} to={add(st.x, tang)} color="var(--ink-2)" width={1.5} dashed />
        {critStates.map((c) => (
          <PointMark key={c.s} at={c.x} color="var(--ink-2)" r={4.5} hollow />
        ))}
        {parts && <Arrow from={st.x} to={tipN} color="var(--viz-3)" width={3} dashed opacity={0.9} />}
        {parts && st.resid > 0.01 && <Arrow from={st.x} to={tipT} color={ROLE.w} width={3} />}
        <Arrow from={st.x} to={tipH} color="var(--viz-3)" width={1.5} opacity={0.7} label="\nabla h" labelOffset={[8, -8]} />
        <Arrow from={st.x} to={tipF} color={ROLE.u} width={3} label="\nabla f_0" labelOffset={[8, 6]} />
        <Draggable value={st.x} onChange={move} color="var(--ink)" r={7} name={en ? 'point on constraint' : 'punto sobre la restricción'} constrain={(q) => p.curve(wrapS(p, projectEq(p, q)))} />
      </Plot>
      <div style={{ marginTop: '0.5rem' }}>
        <Legend
          items={[
            { label: en ? 'constraint $h(\\vb{x}) = 0$' : 'restricción $h(\\vb{x}) = 0$', color: 'var(--ink)', kind: 'line' },
            { label: '$\\nabla f_0$', color: ROLE.u, kind: 'arrow' },
            { label: en ? '$\\nabla h$ (own scale)' : '$\\nabla h$ (escala propia)', color: 'var(--viz-3)', kind: 'arrow' },
            { label: en ? 'tangential component of $\\nabla f_0$' : 'parte tangencial de $\\nabla f_0$', color: ROLE.w, kind: 'arrow' },
            { label: en ? 'normal component $-\\nu\\nabla h$' : 'parte normal $-\\nu\\nabla h$', color: 'var(--viz-3)', kind: 'dash' },
          ]}
        />
      </div>
      <div style={{ marginTop: '0.35rem' }}>
        <div style={{ fontWeight: 600, fontSize: '0.78rem', color: 'var(--ink-2)', margin: '0.25rem 0 0.1rem 0.25rem' }}>
          <RichText text={en ? `$f_0$ along the curve, as a function of ${p.sLabel === 'x' ? '$x$' : 'the angle'}` : `$f_0$ a lo largo de la curva, en función de ${p.sLabel === 'x' ? '$x$' : 'el ángulo'}`} />
        </div>
        <Plot
          x={[p.sShow(a), p.sShow(b)]}
          y={[curveVals.lo - 0.12 * (curveVals.hi - curveVals.lo), curveVals.hi + 0.18 * (curveVals.hi - curveVals.lo)]}
          equal={false}
          height={narrow ? 130 : 150}
          grid={false}
          axes={false}
          ticks={false}
          margin={{ left: 10, bottom: 4, top: 6, right: 10 }}
          ariaLabel={en ? 'Value of f0 along the constraint' : 'Valor de f0 a lo largo de la restricción'}
        >
          <FunctionGraph f={(u) => p.f(...p.curve(p.closed ? (u * Math.PI) / 180 : u))} color={ROLE.u} width={2.25} samples={360} />
          {critStates.map((c) => (
            <g key={c.s}>
              <PointMark at={[p.sShow(c.s), c.f]} color="var(--ink-2)" r={4.5} hollow />
              <Label at={[p.sShow(c.s), c.f]} text={c.d2F > 0 ? (en ? 'min' : 'mín') : (en ? 'max' : 'máx')} offset={[0, c.d2F > 0 ? 16 : -16]} color="var(--ink-2)" size={11} />
            </g>
          ))}
          <PointMark at={[p.sShow(s), st.f]} color="var(--ink)" r={5.5} />
        </Plot>
      </div>
    </Widget>
  );
}
