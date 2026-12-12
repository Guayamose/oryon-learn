import { useMemo, useState } from 'react';
import {
  Widget,
  Plot,
  Arrow,
  Draggable,
  Contours,
  VectorField,
  InfiniteLine,
  Curve,
  Segmented,
  Select,
  Toggle,
  MatrixInput,
  Readout,
  Callout,
  Legend,
  RichText,
  Tex,
  ROLE,
  type Vec2,
  type Mat2,
  type LegendItem,
} from '@/widgets/kit';
import { nf, texM, useMounted, useElementWidth } from './lib';

/*
  ¿2Ax o (A + Aᵀ)x?
  Pregunta: ¿cuál es el gradiente de f(x) = xᵀAx cuando A no es simétrica?
  Se dibujan las curvas de nivel de f (que solo dependen de la parte simétrica S) y el campo de la fórmula elegida.
  En el punto arrastrable x se comparan la flecha correcta (A + Aᵀ)x, perpendicular a la curva de nivel, y la errónea 2Ax,
  que se desvía justo en 2Kx (K = parte antisimétrica). Opcionalmente se trazan las trayectorias de descenso con cada fórmula.
*/

type Key = 'gen' | 'rot' | 'sym' | 'indef';
const PRESETS: Record<Key, { label: string; A: Mat2 }> = {
  gen: { label: 'No simétrica', A: [[1, 1.5], [-0.5, 2]] },
  rot: { label: 'Antisimetría dominante', A: [[1, 2], [-2, 1]] },
  sym: { label: 'Simétrica', A: [[2, 0.5], [0.5, 1]] },
  indef: { label: 'Indefinida', A: [[1, 2], [0, -1]] },
};
const X0: Vec2 = [0.9, 0.85];

const GOOD = 'var(--viz-1)';
const BAD = 'var(--viz-8)';
const ANTI = 'var(--viz-5)';

const mv = (A: Mat2, x: Vec2): Vec2 => [A[0][0] * x[0] + A[0][1] * x[1], A[1][0] * x[0] + A[1][1] * x[1]];
const quad = (A: Mat2, x: Vec2) => x[0] * (A[0][0] * x[0] + A[0][1] * x[1]) + x[1] * (A[1][0] * x[0] + A[1][1] * x[1]);
const gradOk = (A: Mat2, x: Vec2): Vec2 => [(2 * A[0][0]) * x[0] + (A[0][1] + A[1][0]) * x[1], (A[0][1] + A[1][0]) * x[0] + 2 * A[1][1] * x[1]];
const gradBad = (A: Mat2, x: Vec2): Vec2 => {
  const y = mv(A, x);
  return [2 * y[0], 2 * y[1]];
};
const deg = (r: number) => (r * 180) / Math.PI;

/** Interactivo de m02-l21: el gradiente de xᵀAx con A no simétrica es (A + Aᵀ)x, no 2Ax. */
export default function NonsymmetricQuadraticGradient({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const mounted = useMounted();
  return mounted ? <Inner locale={locale} /> : <div style={{ minHeight: 560 }} aria-busy="true" />;
}

function Inner({ locale }: { locale: 'es' | 'en' }) {
  const en = locale === 'en';
  const [key, setKey] = useState<Key | 'custom'>('gen');
  const [A, setA] = useState<Mat2>(PRESETS.gen.A);
  const [x, setX] = useState<Vec2>(X0);
  const [field, setField] = useState<'ok' | 'bad'>('bad');
  const [paths, setPaths] = useState(false);
  const [ref, width] = useElementWidth<HTMLDivElement>(600);
  const narrow = width < 480;
  const R = 3;

  const g = gradOk(A, x);
  const b = gradBad(A, x);
  const k: Vec2 = [b[0] - g[0], b[1] - g[1]];
  const fx = quad(A, x);
  const ng = Math.hypot(...g);
  const tang: Vec2 = ng > 1e-9 ? [-g[1] / ng, g[0] / ng] : [1, 0];
  const angleTo = (v: Vec2) => {
    const nv = Math.hypot(...v);
    if (nv < 1e-9) return NaN;
    return deg(Math.acos(Math.min(1, Math.abs(v[0] * tang[0] + v[1] * tang[1]) / nv)));
  };
  // ángulo con la recta tangente: 90° = perpendicular
  const angOk = angleTo(g);
  const angBad = angleTo(b);
  const dirBad = b[0] * tang[0] + b[1] * tang[1];
  const descentCos = (g[0] * b[0] + g[1] * b[1]) / Math.max(1e-12, ng * Math.hypot(...b));
  const S: Mat2 = [[A[0][0], (A[0][1] + A[1][0]) / 2], [(A[0][1] + A[1][0]) / 2, A[1][1]]];
  const K: Mat2 = [[0, (A[0][1] - A[1][0]) / 2], [(A[1][0] - A[0][1]) / 2, 0]];
  const symmetric = Math.abs(A[0][1] - A[1][0]) < 1e-9;

  const levels = useMemo(() => {
    const base = [0.25, 0.5, 1, 2, 3.5, 5.5, 8, 11];
    return [...base.map((v) => -v).reverse(), ...base];
  }, []);

  const trajectories = useMemo(() => {
    if (!paths) return null;
    const run = (gr: (A: Mat2, x: Vec2) => Vec2) => {
      const pts: Vec2[] = [x];
      let p: Vec2 = x;
      const eta = 0.06;
      for (let i = 0; i < 80; i++) {
        const d = gr(A, p);
        p = [p[0] - eta * d[0], p[1] - eta * d[1]];
        if (Math.abs(p[0]) > 50 || Math.abs(p[1]) > 50) break;
        pts.push(p);
      }
      return pts;
    };
    return { ok: run(gradOk), bad: run(gradBad) };
  }, [paths, A, x]);

  const legend: LegendItem[] = [
    { label: (en ? "correct gradient $(\\mat{A} + \\mat{A}\\T)\\vb{x}$" : 'gradiente correcto $(\\mat{A} + \\mat{A}\\T)\\vb{x}$'), color: GOOD, kind: 'arrow' },
    { label: (en ? "incorrect formula $2\\mat{A}\\vb{x}$" : 'fórmula errónea $2\\mat{A}\\vb{x}$'), color: BAD, kind: 'arrow' },
    { label: (en ? "difference $(\\mat{A} - \\mat{A}\\T)\\vb{x}$" : 'diferencia $(\\mat{A} - \\mat{A}\\T)\\vb{x}$'), color: ANTI, kind: 'dash' },
    { label: (en ? "level curve through $\\vb{x}$ and its tangent" : 'curva de nivel por $\\vb{x}$ y su tangente'), color: 'var(--ink-2)', kind: 'line' },
  ];

  // escala de las flechas en el punto (para que quepan en el lienzo)
  const big = Math.max(ng, Math.hypot(...b));
  let sc = big > 2.2 ? 2.2 / big : 1;
  for (const v of [g, b])
    for (const c of [0, 1]) {
      const lim = 0.94 * R;
      const to = x[c] + sc * v[c];
      if (Math.abs(to) > lim && Math.abs(v[c]) > 1e-9) sc = Math.max(0.05, Math.min(sc, ((Math.sign(v[c]) * lim - x[c]) / v[c])));
    }
  const tip = (v: Vec2): Vec2 => [x[0] + sc * v[0], x[1] + sc * v[1]];

  let callout: { tone: 'info' | 'good' | 'warn'; text: string };
  if (symmetric) callout = { tone: 'good', text: (en ? "For symmetric $\\mat{A}$, $\\mat{A} + \\mat{A}\\T = 2\\mat{A}$ and both formulas agree. Try a nonsymmetric matrix." : 'Con $\\mat{A}$ simétrica, $\\mat{A} + \\mat{A}\\T = 2\\mat{A}$ y las dos fórmulas coinciden. Prueba una matriz no simétrica.') };
  else if (descentCos < 0)
    callout = { tone: 'warn', text: (en ? "Here $-2\\mat{A}\\vb{x}$ is not even a descent direction: it forms an obtuse angle with $-\\grad f$, and a small step that way **increases** $f$." : 'Aquí $-2\\mat{A}\\vb{x}$ ni siquiera es dirección de descenso: forma un ángulo obtuso con $-\\grad f$ y un paso pequeño en esa dirección hace **subir** $f$.') };
  else
    callout = {
      tone: 'info',
      text: en ? `The red arrow deviates ${nf(Math.abs(90 - angBad), 1)}° from perpendicular. If it were the gradient, moving along the level curve would change $f$ at rate ${nf(dirBad, 2)}, but $f$ is constant there.` : `La flecha roja se desvía ${nf(Math.abs(90 - angBad), 1)}° de la perpendicular. Si fuese el gradiente, moverse por la curva de nivel cambiaría $f$ a ritmo ${nf(dirBad, 2)}, pero $f$ es constante en ella.`,
    };

  return (
    <Widget
      locale={locale}
      hint={en ? "Drag point $\\vb{x}$. Switch the displayed field between the correct and incorrect formulas, and edit $\\mat{A}$." : "Arrastra el punto $\\vb{x}$. Cambia el campo dibujado entre la fórmula correcta y la errónea, y edita $\\mat{A}$."}
      onReset={() => {
        setKey('gen');
        setA(PRESETS.gen.A);
        setX(X0);
        setField('bad');
        setPaths(false);
      }}
      controls={
        <>
          <Segmented
            label={en ? "Displayed field" : "Campo dibujado"}
            value={field}
            onChange={setField}
            options={[
              { value: 'ok', label: '(A + Aᵀ)x' },
              { value: 'bad', label: '2Ax' },
            ]}
          />
          <Select
            label={en ? "Matrix A" : "Matriz A"}
            value={key}
            onChange={(kk) => {
              setKey(kk);
              if (kk !== 'custom') setA(PRESETS[kk].A);
            }}
            options={[...(Object.keys(PRESETS) as Key[]).map((kk) => ({ value: kk as Key | 'custom', label: en ? ({ gen: "Nonsymmetric", rot: "Dominant antisymmetry", sym: "Symmetric", indef: "Indefinite" } as Record<Key,string>)[kk] : PRESETS[kk].label })), { value: 'custom', label: (en ? "Custom" : 'Personalizada') }]}
          />
          <MatrixInput
            value={A}
            name="A"
            onChange={(m) => {
              setA([[m[0][0], m[0][1]], [m[1][0], m[1][1]]]);
              setKey('custom');
            }}
          />
          <Toggle label={en ? "Descent trajectories" : "Trayectorias de descenso"} checked={paths} onChange={setPaths} />
        </>
      }
      readouts={
        <>
          <Readout label="$f(\vb{x}) = \vb{x}\T\mat{A}\vb{x}$" value={nf(fx, 3)} />
          <Readout label={en ? "angle to tangent, correct" : "ángulo con la tangente, correcto"} value={`${nf(angOk, 1)}°`} color={GOOD} />
          <Readout label={en ? "angle to tangent, $2\\mat{A}\\vb{x}$" : "ángulo con la tangente, $2\\mat{A}\\vb{x}$"} value={`${nf(angBad, 1)}°`} color={BAD} emphasis />
          <Readout label="$\norm{(\mat{A} - \mat{A}\T)\vb{x}}$" value={nf(Math.hypot(...k), 3)} color={ANTI} />
        </>
      }
    >
      <div ref={ref} style={{ display: 'grid', gap: 8, minWidth: 0 }}>
        <Plot x={[-R, R]} y={[-R, R]} height={narrow ? 340 : 440} grid ticks ariaLabel={en ? "Level curves of x transpose A x and gradient field" : "Curvas de nivel de x transpuesta A x y campo de gradientes"}>
          <Contours f={(a, c) => quad(A, [a, c])} levels={levels} color="var(--ink-3)" width={1} />
          <VectorField f={(p) => (field === 'ok' ? gradOk(A, p) : gradBad(A, p))} step={0.5} scale={0.32} normalize color={field === 'ok' ? 'var(--viz-1)' : 'var(--viz-8)'} />
          {Math.abs(fx) > 1e-6 && <Contours f={(a, c) => quad(A, [a, c])} levels={[fx]} color="var(--ink-2)" width={2.2} />}
          <InfiniteLine point={x} direction={tang} color="var(--ink-2)" dashed width={1.2} />
          {trajectories && <Curve points={trajectories.ok} color={GOOD} width={2} />}
          {trajectories && <Curve points={trajectories.bad} color={BAD} width={2} />}
          <Arrow from={x} to={tip(g)} color={GOOD} width={3} />
          <Arrow from={x} to={tip(b)} color={BAD} width={3} />
          <Arrow from={tip(g)} to={tip(b)} color={ANTI} width={1.75} dashed headSize={7} />
          <Draggable value={x} onChange={setX} color="var(--ink)" r={7} label="\vb{x}" name={en ? "point x" : "punto x"} />
        </Plot>
        <Legend items={legend} />
        <div style={{ textAlign: 'center', overflowX: 'auto', fontSize: narrow ? '0.8rem' : '0.9rem' }}>
          <Tex display>{String.raw`\mat{A} = \underbrace{${texM(S as unknown as number[][], 2)}}_{\mat{S}\ \text{(${en ? "symmetric" : "simétrica"})}} + \underbrace{${texM(K as unknown as number[][], 2)}}_{\mat{K}\ \text{(${en ? "antisymmetric" : "antisimétrica"})}}, \qquad \vb{x}\T\mat{K}\vb{x} = 0`}</Tex>
        </div>
        <Callout tone={callout.tone}>
          <RichText text={callout.text} />
        </Callout>
      </div>
    </Widget>
  );
}
