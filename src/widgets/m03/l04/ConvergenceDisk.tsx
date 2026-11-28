import { useMemo, useState } from 'react';
import {
  Widget,
  Plot,
  FunctionGraph,
  Polygon,
  Segment,
  PointMark,
  Draggable,
  Slider,
  Segmented,
  Readout,
  Legend,
  Callout,
  RichText,
  useNarrow,
  num,
  ROLE,
  type Vec2,
} from '@/widgets/kit';
import { fval, horner, taylorCoeffs, radiusFromCoeffs, sci, tn, VBand, Cross, PlotText, panelTitle } from './lib';

/*
  Interactivo 4 de m03-l04: el disco de convergencia vive en ℂ.
  Pregunta: ¿por qué la serie de 1/(1 + x²) en 0 diverge en x = 1.5 si la función es perfectamente suave en ℝ?
  A la izquierda, el plano complejo con las singularidades de f (aspas) y el disco de convergencia de su serie de
  Taylor centrada en un punto real a, que el usuario arrastra: su radio es siempre la distancia a la singularidad
  más próxima. Una lectura estima el radio solo con los coeficientes c₀..c₆₀ (sin saber dónde están las
  singularidades) y coincide. A la derecha, la recta real: f, Tₙ y el intervalo (a − R, a + R), el disco cortado
  por el eje real, con los dos puntos de prueba que también se marcan en el plano complejo.
*/

type Fn = 'runge' | 'tanh' | 'sigmoid' | 'log1p';

interface Spec {
  label: string;
  tex: string;
  cx: [number, number];
  cy: [number, number];
  /** paso de las marcas del plano complejo (separadas de las singularidades para que no se tapen) */
  step: [number, number];
  ry: [number, number];
  aRange: [number, number];
  sing: Vec2[];
  singTex: string;
}

const tanhPoles: Vec2[] = [-3, -2, -1, 0, 1, 2].map((k) => [0, Math.PI * (k + 0.5)]);
const sigPoles: Vec2[] = [-2, -1, 0, 1].map((k) => [0, Math.PI * (2 * k + 1)]);
const SPECS: Record<Fn, Spec> = {
  runge: { label: '1/(1 + x²)', tex: '\\frac{1}{1 + x^2}', cx: [-4, 4], cy: [-3.3, 3.3], step: [1, 2], ry: [-0.8, 1.6], aRange: [-3, 3], sing: [[0, 1], [0, -1]], singTex: 'polos en $\\pm i$' },
  tanh: { label: 'tanh x', tex: '\\tanh x', cx: [-4, 4], cy: [-5.4, 5.4], step: [2, 2], ry: [-1.9, 1.9], aRange: [-3, 3], sing: tanhPoles, singTex: 'polos en $i\\pi(k + \\tfrac12)$, $k \\in \\mathbb{Z}$' },
  sigmoid: { label: 'σ(x)', tex: '\\sigma(x) = \\frac{1}{1 + e^{-x}}', cx: [-9, 9], cy: [-10.5, 10.5], step: [4, 5], ry: [-0.5, 1.5], aRange: [-6, 6], sing: sigPoles, singTex: 'polos en $i\\pi(2k + 1)$, $k \\in \\mathbb{Z}$' },
  log1p: { label: 'ln(1 + x)', tex: '\\ln(1 + x)', cx: [-2, 4], cy: [-2.5, 2.5], step: [2, 1], ry: [-2.6, 1.9], aRange: [-0.8, 3], sing: [[-1, 0]], singTex: 'punto de ramificación en $-1$' },
};
const DC = ROLE.u;
const FC = ROLE.truth;
const SC = ROLE.v;
const EC = ROLE.w;
const K = 60;

export default function ConvergenceDisk({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const [fn, setFn] = useState<Fn>('runge');
  const [a, setA] = useState(0);
  const [n, setN] = useState(10);
  const narrow = useNarrow();
  const S = SPECS[fn];

  const nearest = useMemo(() => {
    let best = S.sing[0];
    for (const s of S.sing) if (Math.hypot(s[0] - a, s[1]) < Math.hypot(best[0] - a, best[1])) best = s;
    return best;
  }, [S, a]);
  const R = Math.hypot(nearest[0] - a, nearest[1]);
  const c = useMemo(() => taylorCoeffs(fn, a, K), [fn, a]);
  const Rest = useMemo(() => radiusFromCoeffs(c), [c]);

  const T = (x: number) => horner(c, x - a, n);
  const f = (x: number) => fval(fn, x);
  const xIn = a + 0.75 * R;
  const xOut = a + 1.25 * R;
  const eIn = Math.abs(f(xIn) - T(xIn));
  const eOut = Math.abs(f(xOut) - T(xOut));
  const rx: [number, number] = fn === 'log1p' ? [-1.4, 4] : S.cx;

  const changeFn = (v: Fn) => {
    setFn(v);
    setA(0);
  };
  const clampA = (v: number) => Math.round(Math.min(S.aRange[1], Math.max(S.aRange[0], v)) * 100) / 100;

  return (
    <Widget
      locale={locale}
      onReset={() => {
        changeFn('runge');
        setN(10);
      }}
      hint={en ? 'Drag center $a$ along the real axis and watch the disk change. Increase the degree and compare errors inside and outside.' : 'Arrastra el centro $a$ por el eje real y mira cómo cambia el disco. Sube el grado y compara el error dentro y fuera.'}
      controls={
        <>
          <Segmented label={en ? 'Function' : 'Función'} value={fn} options={(Object.keys(SPECS) as Fn[]).map((id) => ({ value: id, label: SPECS[id].label }))} onChange={(v) => changeFn(v as Fn)} />
          <Slider label={en ? 'Center $a$' : 'Centro $a$'} value={a} min={S.aRange[0]} max={S.aRange[1]} step={0.01} onChange={(v) => setA(clampA(v))} format={(v) => num(v, 2)} color={DC} />
          <Slider label={en ? 'Degree $n$ (real graph)' : 'Grado $n$ (gráfica real)'} value={n} min={0} max={40} step={1} onChange={setN} format={(v) => String(v)} />
        </>
      }
      readouts={
        <>
          <Readout label={en ? 'Distance to nearest singularity' : 'Distancia a la singularidad más próxima'} value={num(R, 4)} color={SC} emphasis />
          <Readout label={en ? 'Radius estimated from $c_0, \\dots, c_{60}$ only' : 'Radio estimado solo con $c_0, \\dots, c_{60}$'} value={Number.isFinite(Rest) ? num(Rest, 4) : '∞'} color={DC} />
          <Readout label={en ? `Error of $T_{${n}}$ at $a + 0.75R = ${tn(xIn)}$ (inside)` : `Error de $T_{${n}}$ en $a + 0.75R = ${tn(xIn)}$ (dentro)`} value={sci(eIn)} color={EC} />
          <Readout label={en ? `Error of $T_{${n}}$ at $a + 1.25R = ${tn(xOut)}$ (outside)` : `Error de $T_{${n}}$ en $a + 1.25R = ${tn(xOut)}$ (fuera)`} value={sci(eOut)} color={EC} />
          <Callout tone="info">
            <RichText text={en ? `$f(x) = ${S.tex}$: ${S.singTex.replace('polos en', 'poles at').replace('punto de ramificación en', 'branch point at')}. Nothing special happens on the real line at $a \\pm R$; the obstacle lies outside it.` : `$f(x) = ${S.tex}$: ${S.singTex}. En la recta real no pasa nada especial en $a \\pm R$; el obstáculo está fuera de ella.`} />
          </Callout>
        </>
      }
    >
      <div style={{ display: 'grid', gridTemplateColumns: narrow ? 'minmax(0, 1fr)' : 'minmax(0, 1.1fr) minmax(0, 0.9fr)', gap: '0.75rem', alignItems: 'start' }}>
        <div style={{ minWidth: 0 }}>
          <div style={panelTitle}>{en ? 'Complex plane' : 'Plano complejo'}</div>
          <Plot x={S.cx} y={S.cy} height={narrow ? 260 : 310} grid="major" xStep={S.step[0]} yStep={S.step[1]} margin={{ left: 26, bottom: 22, top: 6, right: 6 }} ariaLabel={en ? 'Convergence disk in the complex plane' : 'Disco de convergencia en el plano complejo'}>
            <Polygon points={Array.from({ length: 121 }, (_, i) => [a + R * Math.cos((i * Math.PI) / 60), R * Math.sin((i * Math.PI) / 60)] as Vec2)} fill={DC} fillOpacity={0.12} stroke={DC} width={2} />
            <Segment from={[a - R, 0]} to={[a + R, 0]} color={DC} width={4} />
            <Segment from={[a, 0]} to={nearest} color={SC} width={1.5} dashed />
            {S.sing.map((s, i) => (
              <Cross key={i} at={s} color={SC} />
            ))}
            {fn === 'log1p' && <Segment from={[S.cx[0], 0]} to={[-1, 0]} color={SC} width={2} dashed opacity={0.7} />}
            <PlotText at={[(a + nearest[0]) / 2, nearest[1] / 2]} anchor="start" offset={[6, 0]} style={{ fill: SC }}>
              R
            </PlotText>
            <PlotText at={[S.cx[1], S.cy[1]]} anchor="end" offset={[-6, 10]}>
              Im
            </PlotText>
            <PlotText at={[S.cx[1], 0]} anchor="end" offset={[-6, -10]}>
              Re
            </PlotText>
            <PointMark at={[xIn, 0]} color={EC} r={3.5} />
            <PointMark at={[xOut, 0]} color={EC} r={3.5} />
            <Draggable value={[a, 0]} onChange={(p) => setA(clampA(p[0]))} constrain={(p) => [clampA(p[0]), 0]} color="var(--ink)" r={6.5} label="a" labelOffset={[0, 15]} name={en ? 'expansion center' : 'centro del desarrollo'} />
          </Plot>
        </div>
        <div style={{ minWidth: 0 }}>
          <div style={panelTitle}>
            <RichText text={en ? `Real line: $f$ and $T_{${n}}$` : `Recta real: $f$ y $T_{${n}}$`} />
          </div>
          <Plot x={rx} y={S.ry} equal={false} height={narrow ? 210 : 310} grid="major" margin={{ left: 30, bottom: 22, top: 6, right: 6 }} ariaLabel={en ? 'Function and Taylor polynomial on the real line' : 'Función y polinomio de Taylor en la recta real'}>
            <VBand a={Math.max(rx[0], a - R)} b={Math.min(rx[1], a + R)} color={DC} opacity={0.1} />
            <FunctionGraph f={f} color={FC} width={2.25} samples={500} domain={fn === 'log1p' ? [-0.999, rx[1]] : undefined} />
            <FunctionGraph f={T} color={DC} width={2.5} samples={500} />
            <PointMark at={[xIn, f(xIn)]} color={EC} r={4} />
            {xOut < rx[1] && <PointMark at={[xOut, f(xOut)]} color={EC} r={4} />}
            <PointMark at={[a, f(a)]} color="var(--ink)" r={4.5} />
          </Plot>
        </div>
      </div>
      <div style={{ marginTop: '0.4rem' }}>
        <Legend
          items={[
            { label: en ? 'convergence disk, its intersection with $\\mathbb{R}$ and $T_n$' : 'disco de convergencia, su corte con $\\mathbb{R}$ y $T_n$', color: DC, kind: 'line' },
            { label: en ? 'singularities' : 'singularidades', color: SC, kind: 'dot' },
            { label: '$f$', color: FC, kind: 'line' },
            { label: en ? 'test points $a + 0.75R$ and $a + 1.25R$' : 'puntos de prueba $a + 0.75R$ y $a + 1.25R$', color: EC, kind: 'dot' },
          ]}
        />
      </div>
    </Widget>
  );
}
