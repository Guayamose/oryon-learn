import { useMemo, useState } from 'react';
import {
  Widget,
  Plot,
  Arrow,
  DraggableVector,
  InfiniteLine,
  PointMark,
  Curve,
  Label,
  Segmented,
  Slider,
  Readout,
  LiveTex,
  Callout,
  RichText,
  Legend,
  type Vec2,
} from '@/widgets/kit';
import LogChart from './LogChart';
import { householder2, makeArith, fmtSci, texSci, tx, sup, useMounted, useElementWidth, type HouseSign } from './lib';
import { useWidgetLocale } from '@/widgets/kit/locale';
import type { Locale } from '@/lib/i18n';

/*
  El espejo de Householder.
  Pregunta: ¿cómo se construye el espejo que lleva x a un múltiplo de e₁, y por qué importa el signo?
  El lector arrastra x; se dibujan los dos destinos posibles ±‖x‖e₁, el vector v = x - destino (la flecha que
  une el destino con x) y el espejo, perpendicular a v. Con el destino «siempre +‖x‖e₁» y x cerca de e₁, v es la
  diferencia de dos vectores casi iguales: la cancelación arruina su dirección y el espejo calculado deja de anular
  la segunda componente. La gráfica mide ese error en función del ángulo con la aritmética elegida.
*/

type Prec = '2' | '3' | '4' | 'd';
const PRECS: { value: Prec; label: string }[] = [
  { value: '2', label: '2' },
  { value: '3', label: '3' },
  { value: '4', label: '4' },
  { value: 'd', label: 'doble' },
];
const pOf = (p: Prec) => (p === 'd' ? null : Number(p));
const X0: Vec2 = [1.5, 1.2];
const THETAS = Array.from({ length: 121 }, (_, i) => 10 ** (-10 + (i * 10.5) / 120)); // 1e-10 .. ~3.16

/** Ángulo en grados, con las cifras que hagan falta. */
function fmtDeg(rad: number) {
  const d = (rad * 180) / Math.PI;
  if (d >= 10) return `${d.toFixed(0)}°`;
  if (d >= 0.1) return `${d.toFixed(1)}°`;
  if (d >= 0.001) return `${d.toFixed(3)}°`;
  const e = Math.floor(Math.log10(d));
  return `${(d / 10 ** e).toFixed(1)}×10${sup(e)}°`;
}

/**
 * Interactivo de m02-l09: el espejo de Householder que envía x a ±‖x‖e₁, la elección del signo y la cancelación
 * catastrófica de la elección ingenua, medida con aritméticas de 2, 3 y 4 cifras y en doble precisión.
 */
export default function HouseholderMirror({ locale: localeOverride }: { locale?: Locale } = {}) {
  const locale = useWidgetLocale(localeOverride);
  const mounted = useMounted();
  return mounted ? <Mirror locale={locale} /> : <div style={{ minHeight: 720 }} aria-busy="true" />;
}

function Mirror({ locale }: { locale: Locale }) {
  const english = locale === 'en';
  const [x, setX] = useState<Vec2>(X0);
  const [sign, setSign] = useState<HouseSign>('stable');
  const [prec, setPrec] = useState<Prec>('d');
  const [stageRef, stageW] = useElementWidth<HTMLDivElement>(600);
  const ar = useMemo(() => makeArith(pOf(prec)), [prec]);
  const narrow = stageW < 480;

  const nx = Math.hypot(x[0], x[1]);
  const theta = Math.atan2(Math.abs(x[1]), x[0]); // ángulo con +e1, en [0, π]
  const res = householder2(x, sign, ar);
  const target = res.target;
  const other: Vec2 = [-target[0], 0];
  const Hx = res.Hx;
  const zeroErr = Math.abs(Hx[1]) / Math.max(nx, 1e-12);
  const totalErr = Math.hypot(Hx[0] - target[0], Hx[1] - target[1]) / Math.max(nx, 1e-12);
  const vNorm = Math.hypot(res.v[0], res.v[1]);
  const vRel = vNorm / Math.max(nx, 1e-12);
  const mirrorDir: Vec2 = vNorm > 0 ? [-res.v[1], res.v[0]] : [0, 1];
  const cancel = sign === 'plus' && x[0] > 0;

  // curva de error frente al ángulo, para las dos elecciones, con la aritmética actual
  // (con la norma del x actual, para que el punto marcado caiga sobre su curva)
  const curves = useMemo(() => {
    const mk = (sg: HouseSign): [number, number][] =>
      THETAS.map((t) => {
        const xx: Vec2 = [nx * Math.cos(t), nx * Math.sin(t)];
        const r = householder2(xx, sg, ar);
        const e = Math.hypot(r.Hx[0] - r.target[0], r.Hx[1] - r.target[1]) / nx;
        return [t, Math.max(e, 1e-18)];
      });
    return { stable: mk('stable'), plus: mk('plus') };
  }, [ar, nx]);

  const setTheta = (logT: number) => {
    const t = 10 ** logT;
    const sgn = x[1] < 0 ? -1 : 1;
    const r = Math.max(nx, 0.5);
    setX([r * Math.cos(t), sgn * r * Math.sin(t)]);
  };
  const logTheta = Math.log10(Math.max(theta, 1e-6));

  // las etiquetas de Hx y de su destino van a lados opuestos del eje para no pisarse
  const hxBelow = Hx[1] < -0.04;
  const hxLabelOff: Vec2 = hxBelow ? [-10, 18] : [-10, -18];
  const targetLabelOff: Vec2 = hxBelow ? [-46, -22] : [-46, 14];
  // la etiqueta de v no va en el punto medio (por ahí pasa siempre el espejo, que es el mediador del segmento):
  // a tres cuartos del camino hacia x, desplazada en perpendicular hacia arriba
  const vLab: Vec2 = [Hx[0] + 0.72 * (x[0] - Hx[0]), Hx[1] + 0.72 * (x[1] - Hx[1])];
  const vPerp: Vec2 = (() => {
    const dx = x[0] - Hx[0];
    const dy = x[1] - Hx[1];
    const L = Math.hypot(dx, dy) || 1;
    const n: Vec2 = [-dy / L, dx / L];
    return n[1] >= 0 ? n : [-n[0], -n[1]];
  })();

  const legend = [
    { label: '$\\vb{x}$', color: 'var(--viz-1)', kind: 'arrow' as const },
    { label: english ? '$\\vb{v}$ = $\\vb{x}$ − target' : '$\\vb{v}$ = $\\vb{x}$ − destino', color: 'var(--viz-7)', kind: 'arrow' as const },
    { label: english ? 'mirror $\\vb{v}^\\perp$' : 'espejo $\\vb{v}^\\perp$', color: 'var(--ink-2)', kind: 'dash' as const },
    { label: english ? 'computed $\\mat{H}\\vb{x}$' : '$\\mat{H}\\vb{x}$ calculado', color: 'var(--viz-5)', kind: 'arrow' as const },
  ];

  return (
    <Widget
      locale={locale}
      hint={english ? 'Drag $\\vb{x}$. Choose “Always $+\\norm{\\vb{x}}\\vb{e}_1$”, move $\\vb{x}$ toward the axis with the slider, and reduce precision to 2 or 3 digits.' : 'Arrastra $\\vb{x}$. Elige «Siempre $+\\norm{\\vb{x}}\\vb{e}_1$», acerca $\\vb{x}$ al eje con el deslizador y baja a 2 o 3 cifras.'}
      onReset={() => {
        setX(X0);
        setSign('stable');
        setPrec('d');
      }}
      controls={
        <>
          <Segmented
            label={english ? 'Target of $\\vb{x}$' : 'Destino de $\\vb{x}$'}
            value={sign}
            onChange={setSign}
            options={[
              { value: 'stable', label: english ? 'Stable' : 'Estable' },
              { value: 'plus', label: english ? 'Always $+\\norm{\\vb{x}}\\vb{e}_1$' : 'Siempre $+\\norm{\\vb{x}}\\vb{e}_1$' },
            ]}
          />
          <Segmented label={english ? 'Significant digits' : 'Cifras significativas'} value={prec} onChange={setPrec} options={PRECS.map(item => ({ ...item, label: item.value === 'd' && english ? 'double' : item.label }))} />
          <Slider label={english ? 'Angle $\\theta$ between $\\vb{x}$ and $\\vb{e}_1$' : 'Ángulo $\\theta$ entre $\\vb{x}$ y $\\vb{e}_1$'} value={logTheta} min={-6} max={Math.log10(Math.PI)} step={0.02} onChange={setTheta} format={() => fmtDeg(theta)} />
        </>
      }
      readouts={
        <>
          <LiveTex tex={`\\vb{v} = \\begin{bmatrix} ${tx(res.v[0], 3)} \\\\ ${tx(res.v[1], 3)} \\end{bmatrix}`} />
          <Readout label="$\norm{\vb{v}}/\norm{\vb{x}}$" value={fmtSci(vRel, 1, [1e-2, 1e4])} />
          <Readout label={english ? 'Entry to be zeroed, $\\abs{(\\mat{H}\\vb{x})_2}/\\norm{\\vb{x}}$' : 'Entrada que debía anularse, $\\abs{(\\mat{H}\\vb{x})_2}/\\norm{\\vb{x}}$'} value={fmtSci(zeroErr, 1, [1e-2, 1e4])} emphasis />
          <Readout label={english ? 'Unit roundoff $u$' : 'Unidad de redondeo $u$'} value={fmtSci(ar.u, 1, [1e-2, 1e4])} />
          {cancel && theta < 0.35 ? (
            <Callout tone="warn">
              <RichText text={english ? `$\\vb{x}$ is near its target: $v_1 = x_1 - \\norm{\\vb{x}}$ subtracts nearly equal numbers and suffers cancellation. The mirror remains orthogonal but no longer zeros $x_2$: relative error $${texSci(totalErr, 1)}$, versus $u = ${texSci(ar.u, 1)}$.` : `$\\vb{x}$ está cerca de su destino: $v_1 = x_1 - \\norm{\\vb{x}}$ resta dos números casi iguales y se cancela. El espejo sigue siendo ortogonal, pero ya no es el que anula $x_2$: error relativo $${texSci(totalErr, 1)}$, frente a $u = ${texSci(ar.u, 1)}$.`} />
            </Callout>
          ) : sign === 'stable' ? (
            <Callout tone="good">
              <RichText text={english ? 'Target on the opposite side: $v_1 = x_1 + \\sgn(x_1)\\norm{\\vb{x}}$ adds numbers of the same sign and cannot cancel.' : 'Destino en el lado opuesto: $v_1 = x_1 + \\sgn(x_1)\\norm{\\vb{x}}$ suma dos números del mismo signo y no puede cancelarse.'} />
            </Callout>
          ) : (
            <Callout tone="info">
              <RichText text={x[0] <= 0 ? (english ? 'With $x_1 \\le 0$ both choices agree: the target is already on the opposite side.' : 'Con $x_1 \\le 0$ las dos elecciones coinciden: el destino ya está en el lado opuesto.') : (english ? 'Far from $\\vb{e}_1$ the naive choice still works. Move $\\vb{x}$ toward the axis.' : 'Lejos de $\\vb{e}_1$ la elección ingenua aún funciona. Acerca $\\vb{x}$ al eje.')} />
            </Callout>
          )}
        </>
      }
    >
      <div ref={stageRef}>
        <div style={{ padding: '0 2px 4px' }}>
          <Legend items={legend} />
        </div>
        <Plot x={narrow ? [-2.3, 2.3] : [-2.7, 2.7]} y={[-2.1, 2.1]} height={narrow ? 360 : 400} xStep={1} yStep={1} ticks={false} ariaLabel={english ? 'Householder reflection of x onto a multiple of e1' : 'Reflexión de Householder de x sobre un múltiplo de e1'}>
          <Curve points={Array.from({ length: 121 }, (_, i) => [nx * Math.cos((i * Math.PI) / 60), nx * Math.sin((i * Math.PI) / 60)] as Vec2)} color="var(--ink-3)" width={1} dashed opacity={0.7} />
          <InfiniteLine point={[0, 0]} direction={mirrorDir} color="var(--ink-2)" width={1.75} dashed />
          <PointMark at={other} r={4} color="var(--ink-3)" hollow />
          <PointMark at={target} r={5} color="var(--ink-2)" hollow />
          <Label at={target} tex={target[0] >= 0 ? '+\\norm{\\vb{x}}\\vb{e}_1' : '-\\norm{\\vb{x}}\\vb{e}_1'} offset={targetLabelOff} size={12.5} />
          {vNorm * 1 > 0.02 && <Arrow from={Hx} to={x} color="var(--viz-7)" width={2} headSize={8} />}
          {vNorm > 0.25 && <Label at={vLab} tex="\vb{v}" offset={[vPerp[0] * 14, -vPerp[1] * 14]} size={13} />}
          <Arrow to={Hx} color="var(--viz-5)" width={2.5} label="\mat{H}\vb{x}" labelOffset={hxLabelOff} />
          <DraggableVector value={x} onChange={(p) => setX(Math.hypot(p[0], p[1]) < 0.3 ? x : p)} color="var(--viz-1)" label="\vb{x}" snap={0.01} name="vector x" />
        </Plot>
        <div style={{ marginTop: 10, fontSize: 'var(--text-xs)', color: 'var(--ink-2)', textAlign: 'center' }}>
          <RichText text={english ? `Relative error of $\\mat{H}\\vb{x}$ by angle between $\\vb{x}$ and $\\vb{e}_1$ (${prec === 'd' ? 'double precision' : `${prec} digits`}):` : `Error relativo de $\\mat{H}\\vb{x}$ según el ángulo entre $\\vb{x}$ y $\\vb{e}_1$ (${prec === 'd' ? 'doble precisión' : `${prec} cifras`}):`} />
        </div>
        <div style={{ padding: '4px 2px 0' }}>
          <Legend
            items={[
              { label: english ? 'stable target' : 'destino estable', color: 'var(--viz-3)', kind: 'line' },
              { label: english ? 'always $+\\norm{\\vb{x}}\\vb{e}_1$' : 'siempre $+\\norm{\\vb{x}}\\vb{e}_1$', color: 'var(--viz-8)', kind: 'line' },
              { label: english ? 'references $u$, $u/\\theta$' : 'referencias $u$, $u/\\theta$', color: 'var(--ink-3)', kind: 'dash' },
            ]}
          />
        </div>
        <LogChart
          ariaLabel={english ? 'Householder reflection error versus angle for both sign choices' : 'Error de la reflexión de Householder frente al ángulo, para las dos elecciones del signo'}
          x={{ domain: [1e-10, 4], label: english ? 'angle θ between x and e₁ (radians)' : 'ángulo θ entre x y e₁ (radianes)', step: narrow ? 4 : 2 }}
          y={{ domain: [1e-17, 1], label: english ? 'relative error' : 'error relativo', step: 4 }}
          height={narrow ? 200 : 220}
          guides={[
            { label: 'u/θ', points: THETAS.filter((t) => t <= 1).map((t) => [t, ar.u / t] as [number, number]), anchor: 'start' },
            { label: 'u', points: THETAS.map((t) => [t, ar.u] as [number, number]) },
          ]}
          series={[
            { name: english ? 'stable target' : 'destino estable', color: 'var(--viz-3)', points: curves.stable },
            { name: english ? 'always +‖x‖e₁' : 'siempre +‖x‖e₁', color: 'var(--viz-8)', points: curves.plus },
          ]}
          marker={{ x: Math.max(theta, 1e-10), values: [{ color: sign === 'stable' ? 'var(--viz-3)' : 'var(--viz-8)', y: Math.max(totalErr, 1e-17) }] }}
        />
      </div>
    </Widget>
  );
}
