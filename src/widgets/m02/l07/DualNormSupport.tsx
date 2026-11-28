import { useMemo, useState } from 'react';
import {
  Widget,
  Plot,
  Polygon,
  Curve,
  Segment,
  InfiniteLine,
  PointMark,
  DraggableVector,
  Label,
  Slider,
  Toggle,
  Readout,
  Callout,
  Legend,
  RichText,
  type Vec2,
} from '@/widgets/kit';
import { C, num, lpNorm, lpSphere, lpArgmax, dualExp, pFromU, uFromP, fmtP, fixU, r9v, chipStyle, chipActive, useElementWidth } from './lib';
import { useWidgetLocale } from '@/widgets/kit/locale';
import type { Locale } from '@/lib/i18n';

/*
  La norma dual como recta de apoyo.
  Pregunta: si x recorre la bola unidad de ‖·‖_p, ¿cuánto puede valer yᵀx, y dónde se alcanza el máximo?
  Las rectas yᵀx = c son perpendiculares a y; la última que toca la bola es la recta de apoyo, y su nivel es
  ‖y‖_* = ‖y‖_q con 1/p + 1/q = 1. Con p = 1 el contacto es un vértice (‖y‖_* = máx |y_i|), con p = ∞ una
  esquina sgn(y) (‖y‖_* = Σ |y_i|) y con p = 2 la dirección de y. Un punto x arrastrable comprueba Hölder.
*/

const Y0: Vec2 = [1.4, 0.9];
const X0: Vec2 = [0.5, -0.7];
const PRESETS: { label: string; p: number }[] = [
  { label: 'p = 1', p: 1 },
  { label: 'p = 3/2', p: 1.5 },
  { label: 'p = 2', p: 2 },
  { label: 'p = 3', p: 3 },
  { label: 'p = ∞', p: Infinity },
];

export default function DualNormSupport({ locale: localeOverride }: { locale?: Locale } = {}) {
  const locale = useWidgetLocale(localeOverride);
  const english = locale === 'en';
  const [u, setU] = useState(uFromP(1));
  const [y, setY] = useState<Vec2>(Y0);
  const [x, setX] = useState<Vec2>(X0);
  const [showDual, setShowDual] = useState(false);
  const [showX, setShowX] = useState(false);
  const [plotRef, plotW] = useElementWidth<HTMLDivElement>(640);
  // en pantallas estrechas una unidad ocupa menos píxeles: el rótulo de la recta se busca más cerca del centro
  const xLim = plotW < 520 ? 1.45 : 1.9;

  const p = pFromU(u);
  const q = dualExp(p);
  const ny = Math.hypot(y[0], y[1]);
  const dualVal = lpNorm(y, q);
  const { x: xs, edge } = lpArgmax(y, p);
  const ball = useMemo(() => lpSphere(p), [p]);
  // comprobación numérica: máximo de yᵀx sobre 2000 puntos de la esfera unidad
  const numMax = useMemo(() => {
    let m = -Infinity;
    for (const pt of lpSphere(p, 1, 2000)) m = Math.max(m, pt[0] * y[0] + pt[1] * y[1]);
    return m;
  }, [p, y]);
  const dir: Vec2 = ny > 1e-9 ? [-y[1] / ny, y[0] / ny] : [1, 0];
  // rótulo de la recta de apoyo: sobre la recta, lejos del contacto, de los ejes y de los bordes
  const lineLabelAt: Vec2 = (() => {
    for (const s of [-1.1, 1.1, -0.8, 0.8, -1.4, 1.4]) {
      const pt: Vec2 = [xs[0] + dir[0] * s, xs[1] + dir[1] * s];
      if (Math.abs(pt[0]) < xLim &&Math.abs(pt[1]) < 1.4 && Math.abs(pt[0]) > 0.35 && Math.abs(pt[1]) > 0.3) return r9v(pt);
    }
    return r9v([xs[0] + dir[0], xs[1] + dir[1]]);
  })();
  // el rótulo (centrado en su punto, unos 80 × 20 px) se separa de la recta en perpendicular, hacia fuera de la bola,
  // lo justo para que su caja no la toque
  const nPix: Vec2 = ny > 1e-9 ? [y[0] / ny, -y[1] / ny] : [0, -1];
  const sep = 40 * Math.abs(nPix[0]) + 11 * Math.abs(nPix[1]) + 6;
  const labelOff: Vec2 = [nPix[0] * sep, nPix[1] * sep];
  // rótulo de x*: hacia dentro de la bola y del lado opuesto a y, para no pisar la flecha, el segmento ni la recta
  const xsLabelOff: Vec2 = (() => {
    const nxs = Math.hypot(xs[0], xs[1]);
    if (nxs < 1e-9) return [-28, -24];
    const ux = xs[0] / nxs;
    const uy = xs[1] / nxs;
    const side = ux * y[1] - uy * y[0] >= 0 ? -1 : 1; // y en sentido antihorario de x*: el rótulo va al otro lado
    const mx = -ux * 20 + side * -uy * 18;
    const my = -uy * 20 + side * ux * 18;
    return [mx - 8, -my - 8];
  })();
  const nx = lpNorm(x, p);
  const yx = x[0] * y[0] + x[1] * y[1];
  const holder = nx * dualVal;

  const reset = () => {
    setU(uFromP(1));
    setY(Y0);
    setX(X0);
    setShowDual(false);
    setShowX(false);
  };

  let explain: string;
  if (Math.abs(p - 1) < 1e-9) explain = english ? 'With $p = 1$ the ball is a diamond and contact is a vertex $\\pm\\vb{e}_k$: $\\norm{\\vb{y}}_* = \\max_i \\abs{y_i} = \\norm{\\vb{y}}_\\infty$.' : 'Con $p = 1$ la bola es un rombo y el contacto es un vértice $\\pm\\vb{e}_k$: $\\norm{\\vb{y}}_* = \\max_i \\abs{y_i} = \\norm{\\vb{y}}_\\infty$.';
  else if (!Number.isFinite(p)) explain = english ? 'With $p = \\infty$ the ball is a square and contact is the corner $\\sgn(\\vb{y})$: $\\norm{\\vb{y}}_* = \\sum_i \\abs{y_i} = \\norm{\\vb{y}}_1$.' : 'Con $p = \\infty$ la bola es un cuadrado y el contacto es la esquina $\\sgn(\\vb{y})$: $\\norm{\\vb{y}}_* = \\sum_i \\abs{y_i} = \\norm{\\vb{y}}_1$.';
  else if (Math.abs(p - 2) < 1e-9) explain = english ? 'With $p = 2$ contact is $\\vb{y}/\\norm{\\vb{y}}_2$ and $\\norm{\\vb{y}}_* = \\norm{\\vb{y}}_2$: the Euclidean norm is its own dual.' : 'Con $p = 2$ el contacto es $\\vb{y}/\\norm{\\vb{y}}_2$ y $\\norm{\\vb{y}}_* = \\norm{\\vb{y}}_2$: la norma euclídea es su propia dual.';
  else explain = english ? `With $p = ${num(p, 2)}$ contact is $x_i \\propto \\sgn(y_i)\\abs{y_i}^{q-1}$ and $\\norm{\\vb{y}}_* = \\norm{\\vb{y}}_q$ with $q = ${num(q, 2)}$.` : `Con $p = ${num(p, 2)}$ el contacto es $x_i \\propto \\sgn(y_i)\\abs{y_i}^{q-1}$ y $\\norm{\\vb{y}}_* = \\norm{\\vb{y}}_q$ con $q = ${num(q, 2)}$.`;

  return (
    <Widget
      locale={locale}
      hint={english ? 'Drag $\\vb{y}$ and change $p$. The magenta line is the last line perpendicular to $\\vb{y}$ that touches the ball.' : 'Arrastra $\\vb{y}$ y cambia $p$. La recta magenta es la última recta perpendicular a $\\vb{y}$ que toca la bola.'}
      onReset={reset}
      controls={
        <>
          <Slider label={english ? 'Exponent $p$' : 'Exponente $p$'} value={u} min={1} max={2} step={0.0025} onChange={setU} format={() => fmtP(p)} color={C.ball} />
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
            {PRESETS.map((pr) => {
              const active = Number.isFinite(pr.p) ? Math.abs(p - pr.p) < 1e-6 : !Number.isFinite(p);
              return (
                <button key={pr.label} type="button" onClick={() => setU(uFromP(pr.p))} style={active ? chipActive : chipStyle} aria-pressed={active}>
                  {pr.label}
                </button>
              );
            })}
          </div>
          <Toggle label={english ? 'Dual ball through $\\vb{y}$' : 'Bola dual que pasa por $\\vb{y}$'} checked={showDual} onChange={setShowDual} color={C.y} />
          <Toggle label={english ? 'Check Hölder with a $\\vb{x}$' : 'Comprobar Hölder con un $\\vb{x}$'} checked={showX} onChange={setShowX} color={C.x} />
        </>
      }
      readouts={
        <>
          <Readout label={english ? 'Dual exponent $q$' : 'Exponente dual $q$'} value={fmtP(q)} />
          <Readout label={english ? '$\\norm{\\vb{y}}_q$ (formula)' : '$\\norm{\\vb{y}}_q$ (fórmula)'} value={fixU(dualVal, 3)} color={C.result} emphasis />
          <Readout label={english ? '$\\max\\, \\vb{y}\\T\\vb{x}$ on the ball (numerical)' : '$\\max\\, \\vb{y}\\T\\vb{x}$ en la bola (numérico)'} value={fixU(numMax, 3)} />
          <Readout label={english ? 'Maximizer $\\vb{x}^*$' : 'Maximizador $\\vb{x}^*$'} value={edge ? (english ? 'an entire side' : 'un lado entero') : `(${fixU(xs[0], 2)}, ${fixU(xs[1], 2)})`} />
          {showX && (
            <>
              <Readout label="$\vb{y}\T\vb{x}$" value={fixU(yx, 3)} color={C.x} />
              <Readout label="$\norm{\vb{x}}_p\,\norm{\vb{y}}_q$" value={fixU(holder, 3)} />
            </>
          )}
          <Callout tone="info">
            <RichText text={explain} />
          </Callout>
        </>
      }
    >
      <div style={{ padding: '0 2px 8px' }}>
        <Legend
          items={[
            { label: `${english ? 'unit ball of' : 'bola unidad de'} $\\ell_{${Number.isFinite(p) ? num(p, 2) : '\\infty'}}$`, color: C.ball, kind: 'area' },
            { label: '$\\vb{y}$', color: C.y, kind: 'arrow' },
            { label: english ? 'support line $\\vb{y}\\T\\vb{x} = \\norm{\\vb{y}}_*$' : 'recta de apoyo $\\vb{y}\\T\\vb{x} = \\norm{\\vb{y}}_*$', color: C.result, kind: 'line' },
            { label: english ? 'opposite line, $\\vb{y}\\T\\vb{x} = -\\norm{\\vb{y}}_*$' : 'la opuesta, $\\vb{y}\\T\\vb{x} = -\\norm{\\vb{y}}_*$', color: 'var(--ink-3)', kind: 'dash' as const },
            ...(showDual ? [{ label: `${english ? 'ball of' : 'bola de'} $\\ell_{${Number.isFinite(q) ? num(q, 2) : '\\infty'}}$ ${english ? 'through' : 'que pasa por'} $\\vb{y}$`, color: C.y, kind: 'dash' as const }] : []),
            ...(showX ? [{ label: english ? 'test $\\vb{x}$' : '$\\vb{x}$ de prueba', color: C.x, kind: 'arrow' as const }] : []),
          ]}
        />
      </div>
      <div ref={plotRef}>
      <Plot x={[-2.4, 2.4]} y={[-1.7, 1.7]} grid="major" xStep={1} yStep={1} ariaLabel={english ? 'Unit l p ball, vector y, and support line perpendicular to y' : 'Bola unidad de l p, el vector y y la recta de apoyo perpendicular a y'}>
        <Polygon points={ball} fill={C.ball} fillOpacity={0.13} stroke={C.ball} width={2} />
        {showDual && ny > 1e-9 && <Curve points={lpSphere(q, dualVal)} color={C.y} width={1.5} dashed opacity={0.85} />}
        {ny > 1e-9 && (
          <>
            <InfiniteLine point={r9v([-xs[0], -xs[1]])} direction={dir} color="var(--ink-3)" width={1} dashed />
            <InfiniteLine point={xs} direction={dir} color={C.result} width={2.25} />
            <Label at={lineLabelAt} tex={`\\vb{y}\\T\\vb{x} = ${num(dualVal, 2)}`} offset={labelOff} size={13} />
          </>
        )}
        {edge && <Segment from={edge[0]} to={edge[1]} color={C.result} width={6} opacity={0.6} />}
        {ny > 1e-9 && <Segment from={[0, 0]} to={xs} color={C.result} width={1.25} dashed />}
        {ny > 1e-9 && <PointMark at={xs} r={6} color={C.result} label="\vb{x}^*" labelOffset={xsLabelOff} />}
        {showX && <DraggableVector value={x} onChange={setX} color={C.x} label="\vb{x}" snap={0.05} name={english ? 'test vector x' : 'vector x de prueba'} />}
        <DraggableVector value={y} onChange={setY} color={C.y} label="\vb{y}" snap={0.05} name="vector y" />
      </Plot>
      </div>
    </Widget>
  );
}
