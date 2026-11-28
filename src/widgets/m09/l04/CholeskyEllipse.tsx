import { useState } from 'react';
import { Widget, Plot, Arrow, Parametric, Contours, Slider, Segmented, Readout, LiveTex, Callout, RichText, Legend, ROLE, num, useNarrow, type Vec2 } from '@/widgets/kit';
import { PlotText } from './lib';

/*
  Interactivo 3 de m09-l04: Cholesky como transformación del círculo en elipse.
  Pregunta: ¿qué significa geométricamente A = L Lᵀ, y qué ve el algoritmo cuando A deja de ser definida positiva?
  El lector mueve a₁₁, a₁₂ = a₂₁ y a₂₂ (y una diagonal añadida δ, el jitter). Si A + δI es definida positiva, el
  algoritmo de Cholesky calcula l₁₁ = √a₁₁, l₂₁ = a₂₁/l₁₁ y l₂₂ = √(a₂₂ − l₂₁²), y L lleva el círculo unidad a la
  elipse {y : yᵀA⁻¹y = 1} (la elipse de una desviación típica de N(0, A)): las flechas son las columnas de L,
  imágenes de e₁ y e₂. Si no lo es, el algoritmo encuentra un radicando ≤ 0 en el paso 1 o en el 2, y la cónica
  yᵀA⁻¹y = 1 pasa a ser una hipérbola (o vacía, si A es definida negativa). Todo se calcula con las fórmulas
  cerradas en doble.
*/

type Preset = 'pd' | 'near' | 'indef';
const PRESETS: Record<Preset, { label: string; a: number; b: number; c: number }> = {
  pd: { label: 'definida positiva', a: 1.5, b: 1, c: 1 },
  near: { label: 'casi semidefinida', a: 1, b: 0.98, c: 1 },
  indef: { label: 'indefinida', a: 1, b: 1.4, c: 1 },
};

export default function CholeskyEllipse({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const english = locale === 'en';
  const narrow = useNarrow();
  const [a0, setA] = useState(PRESETS.pd.a);
  const [b, setB] = useState(PRESETS.pd.b);
  const [c0, setC] = useState(PRESETS.pd.c);
  const [delta, setDelta] = useState(0);
  const [preset, setPreset] = useState<Preset>('pd');

  const a = a0 + delta;
  const c = c0 + delta;
  const det = a * c - b * b;
  const tr = a + c;
  const disc = Math.sqrt(Math.max(0, ((a - c) / 2) ** 2 + b * b));
  const lam1 = tr / 2 + disc;
  const lam2 = tr / 2 - disc;

  // Cholesky paso a paso
  const step1Fails = a <= 0;
  const l11 = step1Fails ? NaN : Math.sqrt(a);
  const l21 = step1Fails ? NaN : b / l11;
  const rad = step1Fails ? NaN : c - l21 * l21;
  const step2Fails = !step1Fails && rad <= 0;
  const ok = !step1Fails && !step2Fails;
  const l22 = ok ? Math.sqrt(rad) : NaN;

  // forma cuadrática de A⁻¹ = adj(A)/det
  const invForm = (x: number, y: number) => (c * x * x - 2 * b * x * y + a * y * y) / det;
  const degenerate = Math.abs(det) < 1e-9;

  // elipse original (sin jitter) como referencia del sesgo que introduce δ
  const det0 = a0 * c0 - b * b;
  const pd0 = a0 > 0 && det0 > 0;
  const L0: [number, number, number] | null = pd0 ? [Math.sqrt(a0), b / Math.sqrt(a0), Math.sqrt(c0 - (b * b) / a0)] : null;

  const R = 2.6;
  const loadPreset = (p: Preset) => {
    setPreset(p);
    setA(PRESETS[p].a);
    setB(PRESETS[p].b);
    setC(PRESETS[p].c);
    setDelta(0);
  };

  const fmt = (v: number) => (Number.isFinite(v) ? num(v, 3) : '?');
  const tex = (() => {
    const s1 = step1Fails ? String.raw`l_{11} = \sqrt{${num(a, 3).replace('−', '-')}}\ \text{${english ? 'fails' : 'falla'}}` : String.raw`l_{11} = \sqrt{${num(a, 3)}} = ${fmt(l11)}`;
    if (step1Fails) return s1;
    const s2 = String.raw`l_{21} = a_{21}/l_{11} = ${fmt(l21).replace('−', '-')}`;
    const s3 = String.raw`a_{22} - l_{21}^2 = ${num(rad, 3).replace('−', '-')}`;
    const s4 = step2Fails ? String.raw`l_{22} = \sqrt{${num(rad, 3).replace('−', '-')}}\ \text{${english ? 'fails' : 'falla'}}` : String.raw`l_{22} = \sqrt{${num(rad, 3)}} = ${fmt(l22)}`;
    return String.raw`\begin{aligned} &${s1} \\ &${s2} \\ &${s3} \\ &${s4} \end{aligned}`;
  })();

  return (
    <Widget
      locale={locale}
      onReset={() => loadPreset('pd')}
      hint={english ? 'Increase $a_{12}$ until $a_{12}^2$ exceeds $a_{11}a_{22}$. Then add jitter $\\delta$ and see how much the ellipse changes.' : 'Sube $a_{12}$ hasta que $a_{12}^2$ supere $a_{11}a_{22}$. Después añade jitter $\\delta$ y mira cuánto cambia la elipse.'}
      controls={
        <>
          <Segmented label={english ? 'Starting point' : 'Punto de partida'} value={preset} onChange={loadPreset} options={(Object.keys(PRESETS) as Preset[]).map((p) => ({ value: p, label: english ? ({ pd: 'positive definite', near: 'almost semidefinite', indef: 'indefinite' } as Record<Preset, string>)[p] : PRESETS[p].label }))} />
          <Slider label="$a_{11}$" value={a0} min={-0.5} max={3} step={0.01} onChange={setA} color={ROLE.e1} />
          <Slider label="$a_{12} = a_{21}$" value={b} min={-2} max={2} step={0.01} onChange={setB} />
          <Slider label="$a_{22}$" value={c0} min={-0.5} max={3} step={0.01} onChange={setC} color={ROLE.e2} />
          <Slider label={english ? 'Jitter $\\delta$ (added to diagonal)' : 'Jitter $\\delta$ (se suma a la diagonal)'} value={delta} min={0} max={1} step={0.01} onChange={setDelta} />
        </>
      }
      readouts={
        <>
          <LiveTex tex={tex} />
          <Readout label={english ? 'Eigenvalues of $\\mat{A} + \\delta\\mat{I}$' : 'Autovalores de $\\mat{A} + \\delta\\mat{I}$'} value={`${num(lam1, 3)},  ${num(lam2, 3)}`} emphasis={lam2 <= 0} />
          {ok && <Readout label="$\abs{l_{21}} \le \sqrt{a_{22}}$" value={`${num(Math.abs(l21), 3)} ≤ ${num(Math.sqrt(c), 3)}`} />}
          {ok && <Readout label="$\kappa_2(\mat{A} + \delta\mat{I})$" value={num(lam1 / lam2, lam1 / lam2 < 100 ? 2 : 0)} />}
          <Callout tone={ok ? 'good' : 'warn'}>
            <RichText
              text={
                english ? ok
                  ? 'Cholesky completes: the matrix is positive definite and $\\mat{L}$ maps the circle to the ellipse.'
                  : step1Fails
                    ? 'Fails at step 1: $a_{11} \\le 0$, so the matrix is not positive definite.'
                    : 'Fails at step 2: the Schur complement $a_{22} - a_{21}^2/a_{11}$ is not positive. The conic $\\vb{y}\\T\\mat{A}^{-1}\\vb{y} = 1$ is no longer an ellipse.'
                : ok
                  ? 'Cholesky termina: la matriz es definida positiva y $\\mat{L}$ lleva el círculo a la elipse.'
                  : step1Fails
                    ? 'Falla en el paso 1: $a_{11} \\le 0$, así que la matriz no es definida positiva.'
                    : 'Falla en el paso 2: el complemento de Schur $a_{22} - a_{21}^2/a_{11}$ no es positivo. La cónica $\\vb{y}\\T\\mat{A}^{-1}\\vb{y} = 1$ ya no es una elipse.'
              }
            />
          </Callout>
        </>
      }
    >
      <Plot x={[-R, R]} y={[-R, R]} height={narrow ? 330 : 420} grid="major" xStep={1} yStep={1} ticks={!narrow} ariaLabel={english ? 'Unit circle, ellipse and Cholesky factor' : 'Círculo unidad, elipse y factor de Cholesky'}>
        <Parametric f={(t) => [Math.cos(t), Math.sin(t)]} color="var(--ink-3)" width={1.25} />
        {delta > 0 && L0 && (
          <Parametric f={(t) => [L0[0] * Math.cos(t), L0[1] * Math.cos(t) + L0[2] * Math.sin(t)]} color="var(--ink-2)" width={1.25} dashed />
        )}
        {ok && (
          <>
            <Parametric
              f={(t): Vec2 => [l11 * Math.cos(t), l21 * Math.cos(t) + l22 * Math.sin(t)]}
              color={ROLE.w}
              width={2.25}
              fill={`color-mix(in srgb, ${ROLE.w} 12%, transparent)`}
            />
            <Arrow to={[l11, l21]} color={ROLE.e1} width={2.5} label="\mat{L}\vb{e}_1" labelOffset={[8, l21 >= 0 ? -10 : 16]} />
            <Arrow to={[0, l22]} color={ROLE.e2} width={2.5} label="\mat{L}\vb{e}_2" labelOffset={[-46, -6]} />
          </>
        )}
        {!ok && !degenerate && (
          <Contours f={invForm} levels={[1]} color={ROLE.w} width={2.25} resolution={140} />
        )}
        {!ok && (
          <PlotText at={[0, -R + 0.3]} style={{ fontSize: 12 }}>
            {english ? degenerate ? 'A is singular: A⁻¹ does not exist' : det > 0 ? 'A negative definite: yᵀA⁻¹y = 1 is empty' : 'yᵀA⁻¹y = 1 is a hyperbola' : degenerate ? 'A es singular: A⁻¹ no existe' : det > 0 ? 'A definida negativa: yᵀA⁻¹y = 1 es vacía' : 'yᵀA⁻¹y = 1 es una hipérbola'}
          </PlotText>
        )}
      </Plot>
      <div style={{ marginTop: '0.4rem' }}>
        <Legend
          items={[
            { label: english ? 'unit circle' : 'círculo unidad', color: 'var(--ink-3)', kind: 'line' },
            { label: ok ? (english ? '$\\{\\vb{y} : \\vb{y}\\T\\mat{A}^{-1}\\vb{y} = 1\\} = \\mat{L}\\cdot$ circle' : '$\\{\\vb{y} : \\vb{y}\\T\\mat{A}^{-1}\\vb{y} = 1\\} = \\mat{L}\\cdot$círculo') : '$\\{\\vb{y} : \\vb{y}\\T\\mat{A}^{-1}\\vb{y} = 1\\}$', color: ROLE.w, kind: 'line' as const },
            ...(ok ? [{ label: english ? 'columns of $\\mat{L}$' : 'columnas de $\\mat{L}$', color: ROLE.e1, kind: 'arrow' as const }] : []),
            ...(delta > 0 ? [{ label: english ? 'ellipse without jitter' : 'elipse sin jitter', color: 'var(--ink-2)', kind: 'dash' as const }] : []),
          ]}
        />
      </div>
    </Widget>
  );
}
