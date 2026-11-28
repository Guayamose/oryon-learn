import { useMemo, useState } from 'react';
import {
  Widget,
  Plot,
  Arrow,
  Curve,
  Polygon,
  InfiniteLine,
  Label,
  Slider,
  Select,
  MatrixInput,
  Readout,
  Callout,
  RichText,
  Legend,
  type Vec2,
  type Mat2,
  type LegendItem,
} from '@/widgets/kit';
import { svd2, apply2, nf, deg, useMounted, useElementWidth } from './lib';

/*
  Vectores singulares frente a autovectores.
  Pregunta: ¿en qué se parecen y en qué se diferencian las dos descomposiciones de una matriz cuadrada?
  Para una A no simétrica se dibujan a la vez sus autovectores xᵢ (direcciones invariantes: Axᵢ sigue en la misma recta, pero
  xᵢ no son ortogonales) y sus vectores singulares vᵢ (ortogonales, y llegan ortogonales, pero Avᵢ no es paralelo a vᵢ).
  El deslizador s simetriza la matriz, A(s) = A − s(A − Aᵀ)/2: en s = 1 los dos conjuntos coinciden (salvo signo) y σᵢ = |λᵢ|.
  Los ejemplos incluyen una matriz defectiva, una con autovalores complejos y una muy no normal (radio espectral pequeño, σ₁ grande).
*/

const EIG = 'var(--viz-2)';
const SING = 'var(--viz-1)';

type Key = 'gen' | 'shear' | 'complex' | 'indef' | 'transient';
const PRESETS: Record<Key, { label: string; A: Mat2 }> = {
  gen: { label: 'No simétrica', A: [[1.4, 1.0], [0.2, 0.6]] },
  shear: { label: 'Cizalla (defectiva)', A: [[1, 1], [0, 1]] },
  complex: { label: 'Autovalores complejos', A: [[1, -1.2], [0.5, 0.8]] },
  indef: { label: 'Un autovalor negativo', A: [[0.5, 1.6], [0.6, -0.5]] },
  transient: { label: 'Muy no normal', A: [[0.5, 1.8], [0, 0.5]] },
};

const N = 145;
const CIRCLE: Vec2[] = Array.from({ length: N }, (_, i) => [Math.cos((2 * Math.PI * i) / (N - 1)), Math.sin((2 * Math.PI * i) / (N - 1))]);

interface Eig {
  kind: 'real' | 'complex' | 'defective' | 'scalar';
  values: [number, number];
  imag: number;
  vectors: Vec2[];
}

function eigen(A: Mat2): Eig {
  const [[a, b], [c, d]] = A;
  const tr = a + d;
  const det = a * d - b * c;
  const disc = tr * tr - 4 * det;
  const scale = Math.max(1e-9, tr * tr + Math.abs(det));
  if (Math.abs(b) < 1e-9 && Math.abs(c) < 1e-9 && Math.abs(a - d) < 1e-9) return { kind: 'scalar', values: [a, a], imag: 0, vectors: [] };
  if (disc < -1e-9 * scale) return { kind: 'complex', values: [tr / 2, tr / 2], imag: Math.sqrt(-disc) / 2, vectors: [] };
  const r = Math.sqrt(Math.max(disc, 0));
  const ls: [number, number] = [(tr + r) / 2, (tr - r) / 2];
  const vec = (l: number): Vec2 => {
    const r1: Vec2 = [a - l, b];
    const r2: Vec2 = [c, d - l];
    const row = Math.hypot(...r1) >= Math.hypot(...r2) ? r1 : r2;
    const v: Vec2 = [-row[1], row[0]];
    const n = Math.hypot(...v) || 1;
    return [v[0] / n, v[1] / n];
  };
  if (Math.abs(disc) < 1e-6 * scale) return { kind: 'defective', values: ls, imag: 0, vectors: [vec(ls[0])] };
  return { kind: 'real', values: ls, imag: 0, vectors: [vec(ls[0]), vec(ls[1])] };
}

/** Ángulo entre dos rectas (en grados, entre 0 y 90). */
const lineAngle = (p: Vec2, q: Vec2) => {
  const c = Math.abs(p[0] * q[0] + p[1] * q[1]) / ((Math.hypot(...p) * Math.hypot(...q)) || 1);
  return deg(Math.acos(Math.min(1, c)));
};

/** Interactivo de m02-l15: autovectores (invariantes, no ortogonales) frente a vectores singulares (ortogonales, no invariantes). */
export default function SvdVsEigen({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const mounted = useMounted();
  return mounted ? <Inner locale={locale} /> : <div style={{ minHeight: 600 }} aria-busy="true" />;
}

function Inner({ locale }: { locale: 'es' | 'en' }) {
  const en = locale === 'en';
  const [key, setKey] = useState<Key | 'custom'>('gen');
  const [A0, setA0] = useState<Mat2>(PRESETS.gen.A);
  const [s, setS] = useState(0);
  const [ref, width] = useElementWidth<HTMLDivElement>(640);
  const narrow = width < 520;

  const A: Mat2 = useMemo(() => {
    const k = s / 2;
    return [
      [A0[0][0], A0[0][1] - k * (A0[0][1] - A0[1][0])],
      [A0[1][0] - k * (A0[1][0] - A0[0][1]), A0[1][1]],
    ];
  }, [A0, s]);
  const E = eigen(A);
  const S = svd2(A);
  const det = A[0][0] * A[1][1] - A[0][1] * A[1][0];
  const asym = Math.abs(A[0][1] - A[1][0]) / Math.max(1e-9, Math.hypot(A[0][0], A[0][1], A[1][0], A[1][1]));
  const ellipse = CIRCLE.map((p) => apply2(A, p));

  const eigAngle = E.kind === 'real' ? lineAngle(E.vectors[0], E.vectors[1]) : null;
  const invAngle = lineAngle(S.v[0], S.u[0]);
  const maxAbsL = E.kind === 'complex' ? Math.hypot(E.values[0], E.imag) : Math.max(Math.abs(E.values[0]), Math.abs(E.values[1]));
  const minAbsL = E.kind === 'complex' ? maxAbsL : Math.min(Math.abs(E.values[0]), Math.abs(E.values[1]));

  const lamText =
    E.kind === 'complex'
      ? `${nf(E.values[0])} ± ${nf(E.imag)}i`
      : E.kind === 'scalar'
        ? `${nf(E.values[0])} ${en ? "double" : "doble"}`
        : E.kind === 'defective'
          ? `${nf(E.values[0])} ${en ? "double" : "doble"}`
          : `${nf(E.values[0])}, ${nf(E.values[1])}`;

  let callout: { tone: 'info' | 'good' | 'warn'; text: string };
  if (E.kind === 'complex')
    callout = { tone: 'warn', text: (en ? 'Complex eigenvalues: no real line is invariant, so there are no eigenvectors to draw. The SVD still exists: there are always two orthogonal directions whose images are orthogonal.' : 'Autovalores complejos: ninguna recta real es invariante y no hay autovectores que dibujar. La SVD existe igual: siempre hay dos direcciones ortogonales que salen ortogonales.') };
  else if (E.kind === 'defective')
    callout = { tone: 'warn', text: (en ? 'Defective matrix: a double eigenvalue has only one invariant line, so its eigenvectors do not form a basis. The SVD has no such problem.' : 'Matriz defectiva: un autovalor doble con una sola recta invariante, así que los autovectores no forman base. La SVD no tiene este problema.') };
  else if (E.kind === 'scalar') callout = { tone: 'info', text: (en ? '$\\mat{A} = \\lambda\\mat{I}$: every direction is an eigendirection and every orthonormal basis is a singular basis.' : '$\\mat{A} = \\lambda\\mat{I}$: toda dirección es propia y toda base ortonormal es singular.') };
  else if (asym < 1e-6)
    callout = { tone: 'good', text: (en ? 'Symmetric: the eigenvectors are orthogonal and agree with the $\\vb{v}_i$ up to sign, and $\\sigma_i = \\abs{\\lambda_i}$. If $\\lambda_i < 0$, then $\\vb{u}_i = -\\vb{v}_i$.' : 'Simétrica: los autovectores ya son ortogonales y coinciden con los $\\vb{v}_i$ (salvo signo), y $\\sigma_i = \\abs{\\lambda_i}$. Si un $\\lambda_i < 0$, entonces $\\vb{u}_i = -\\vb{v}_i$.') };
  else
    callout = { tone: 'info', text: (en ? `Eigenvectors are ${nf(eigAngle ?? 0, 0)}° apart (not orthogonal). The $\\vb{v}_i$ are orthogonal, but $\\mat{A}\\vb{v}_1$ deviates ${nf(invAngle, 0)}° from the line of $\\vb{v}_1$. Increase $s$.` : `Autovectores a ${nf(eigAngle ?? 0, 0)}° entre sí (no ortogonales). Los $\\vb{v}_i$ son ortogonales, pero $\\mat{A}\\vb{v}_1$ se desvía ${nf(invAngle, 0)}° de la recta de $\\vb{v}_1$. Sube $s$.`) };

  const legend: LegendItem[] = [
    { label: (en ? 'eigenvectors ' : 'autovectores ') + '$\\vb{x}_i$ y $\\lambda_i\\vb{x}_i$', color: EIG, kind: 'arrow' },
    { label: (en ? 'singular vectors ' : 'singulares ') + '$\\vb{v}_i$ y $\\sigma_i\\vb{u}_i$', color: SING, kind: 'arrow' },
    { label: (en ? "dashed: input; solid: image" : "discontinua: entrada; continua: imagen"), color: 'var(--ink-3)', kind: 'dash' },
  ];

  // Etiquetas de las imágenes con un reparto sencillo de colisiones (en píxeles aproximados del plano).
  const xs = narrow ? 5.2 : 6;
  const unit = Math.min((width - 16) / xs, ((narrow ? 340 : 430) - 16) / 5.2);
  const tips: { tip: Vec2; tex: string; side: 1 | -1 }[] = [
    ...S.v.map((_, i) => ({ tip: [S.s[i] * S.u[i][0], S.s[i] * S.u[i][1]] as Vec2, tex: `\\sigma_${i + 1}\\vb{u}_${i + 1}`, side: 1 as const })),
    ...E.vectors.map((x, i) => ({ tip: [E.values[i] * x[0], E.values[i] * x[1]] as Vec2, tex: `\\lambda_${i + 1}\\vb{x}_${i + 1}`, side: -1 as const })),
  ];
  const placed: Vec2[] = [];
  const labels = tips.map(({ tip, tex, side }) => {
    const n = Math.hypot(...tip);
    if (n < 0.12) return null;
    const d: Vec2 = [tip[0] / n, -tip[1] / n]; // dirección en pantalla (y hacia abajo)
    const p: Vec2 = [-d[1], d[0]];
    let best: Vec2 = [0, 0];
    let bestScore = -1;
    for (const [along, perp] of [[16, 14 * side], [16, -14 * side], [30, 22 * side], [30, -22 * side], [44, 0]] as const) {
      const off: Vec2 = [d[0] * along + p[0] * perp, d[1] * along + p[1] * perp];
      const px: Vec2 = [tip[0] * unit + off[0], -tip[1] * unit + off[1]];
      const score = placed.length ? Math.min(...placed.map((q) => Math.hypot(q[0] - px[0], (q[1] - px[1]) * 1.6))) : 999;
      if (score > bestScore) {
        bestScore = score;
        best = off;
      }
      if (score > 46) break;
    }
    placed.push([tip[0] * unit + best[0], -tip[1] * unit + best[1]]);
    return <Label key={tex} at={tip} tex={tex} offset={best} size={13} />;
  });

  return (
    <Widget
      locale={locale}
      hint={en ? "Choose a matrix and increase $s$ to symmetrize it. Compare the orange arrows (eigenvectors) with the blue ones (singular vectors)." : "Elige una matriz y sube $s$ para simetrizarla. Compara las flechas naranjas (autovectores) con las azules (vectores singulares)."}
      onReset={() => {
        setKey('gen');
        setA0(PRESETS.gen.A);
        setS(0);
      }}
      controls={
        <>
          <Select
            label={en ? "Starting matrix" : "Matriz de partida"}
            value={key}
            onChange={(k) => {
              setKey(k);
              if (k !== 'custom') setA0(PRESETS[k].A);
              setS(0);
            }}
            options={[...(Object.keys(PRESETS) as Key[]).map((k) => ({ value: k as Key | 'custom', label: en ? ({ gen: 'Non-symmetric', shear: 'Shear (defective)', complex: 'Complex eigenvalues', indef: 'One negative eigenvalue', transient: 'Highly non-normal' } as Record<Key, string>)[k] : PRESETS[k].label })), { value: 'custom', label: (en ? "Custom" : "Personalizada") }]}
          />
          <div>
            <div style={{ fontSize: '0.8rem', color: 'var(--ink-2)', marginBottom: 4 }}>
              <RichText text={en ? "Starting $\\mat{A}$ (editable)" : "$\\mat{A}$ de partida (editable)"} />
            </div>
            <MatrixInput
              value={A0}
              onChange={(m) => {
                setA0([
                  [m[0][0], m[0][1]],
                  [m[1][0], m[1][1]],
                ]);
                setKey('custom');
              }}
              step={0.1}
              min={-1.8}
              max={1.8}
              name={en ? "starting matrix" : "matriz de partida"}
            />
          </div>
          <Slider label={en ? "Symmetrization $s$" : "Simetrización $s$"} value={s} min={0} max={1} step={0.01} onChange={setS} />
        </>
      }
      readouts={
        <>
          <Readout label="$\lambda_1, \lambda_2$" value={lamText} color={EIG} emphasis />
          <Readout label="$\sigma_1, \sigma_2$" value={`${nf(S.s[0])}, ${nf(S.s[1])}`} color={SING} emphasis />
          <Readout label={en ? "angle between eigenvectors" : "ángulo entre autovectores"} value={eigAngle === null ? '·' : `${nf(eigAngle, 1)}°`} />
          <Readout label={en ? "angle between $\\mat{A}\\vb{v}_1$ and $\\vb{v}_1$" : "desvío de $\\mat{A}\\vb{v}_1$ respecto a $\\vb{v}_1$"} value={`${nf(invAngle, 1)}°`} />
          <Readout label="$\abs{\lambda_1\lambda_2} = \sigma_1\sigma_2 = \abs{\det\mat{A}}$" value={nf(Math.abs(det), 3)} />
          <Readout label={en ? "minimum and maximum $\\abs{\\lambda}$ (between $\\sigma_2$ and $\\sigma_1$)" : "$\\abs{\\lambda}$ mín. y máx. (entre $\\sigma_2$ y $\\sigma_1$)"} value={`${nf(minAbsL)}, ${nf(maxAbsL)}`} />
          <Callout tone={callout.tone}>
            <RichText text={callout.text} />
          </Callout>
        </>
      }
    >
      <div ref={ref}>
        <div style={{ padding: '0 2px 4px' }}>
          <Legend items={legend} />
        </div>
        <Plot x={narrow ? [-2.6, 2.6] : [-3, 3]} y={[-2.6, 2.6]} height={narrow ? 340 : 430} ticks={false} grid="major" xStep={1} yStep={1} ariaLabel={en ? "Eigenvectors and singular vectors of A" : "Autovectores y vectores singulares de A"}>
          <Curve points={CIRCLE} color="var(--ink-3)" width={1.1} dashed />
          <Polygon points={ellipse} fill="var(--ink-3)" fillOpacity={0.08} stroke="var(--ink-3)" width={1.3} />
          {E.vectors.map((x, i) => (
            <InfiniteLine key={`l${i}`} point={[0, 0]} direction={x} color={EIG} width={1} opacity={0.35} />
          ))}
          {S.v.map((v, i) => (
            <Arrow key={`v${i}`} to={v} color={SING} width={1.6} dashed />
          ))}
          {S.v.map((v, i) => (
            <Arrow key={`u${i}`} to={[S.s[i] * S.u[i][0], S.s[i] * S.u[i][1]]} color={SING} width={2.8} />
          ))}
          {E.vectors.map((x, i) => (
            <Arrow key={`x${i}`} to={x} color={EIG} width={1.6} dashed />
          ))}
          {E.vectors.map((x, i) => (
            <Arrow key={`ax${i}`} to={[E.values[i] * x[0], E.values[i] * x[1]]} color={EIG} width={2.8} />
          ))}
          {labels}
        </Plot>
      </div>
    </Widget>
  );
}
