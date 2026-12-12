import { useMemo, useState } from 'react';
import { Widget, Segmented, Readout, Callout, RichText, LiveTex, Legend, Player, useStepper, num, useNarrow, useWidth, r2 } from '@/widgets/kit';
import { ChartFrame, useChart, ValueList } from './chart';
import { descEig, fitBox, procrustes2, type Pt } from './lib';

/*
  Interactivo 4 de m12-l15: doble centrado paso a paso.
  Tres conjuntos explícitos y comprobables a mano:
  - tres puntos en una recta, x = 0, 1, 3;
  - cinco puntos del plano (0,0), (4,0), (4,2), (2,3), (0,2);
  - tres «distancias imposibles»: d12 = d23 = 1 y d13 = 3, que violan la desigualdad triangular.
  Todo el cálculo (cuadrados, centrados, B, autovalores, coordenadas) es el del MDS clásico, sin aproximaciones.
*/

type Preset = 'line' | 'plane' | 'bad';

const PRESETS: Record<Preset, { name: string; X: Pt[] | null; D?: number[][] }> = {
  line: {
    name: 'Tres puntos en una recta',
    X: [
      [0, 0],
      [1, 0],
      [3, 0],
    ],
  },
  plane: {
    name: 'Cinco puntos del plano',
    X: [
      [0, 0],
      [4, 0],
      [4, 2],
      [2, 3],
      [0, 2],
    ],
  },
  bad: {
    name: 'Distancias imposibles',
    X: null,
    D: [
      [0, 1, 3],
      [1, 0, 1],
      [3, 1, 0],
    ],
  },
};

const STEPS = [
  { title: 'La tabla de distancias', tex: String.raw`\mat{D} = (\delta_{ij})`, note: 'Es lo único que conoce el método: ni coordenadas ni ejes.' },
  { title: 'Elevar al cuadrado', tex: String.raw`\mat{D}^{(2)} = (\delta_{ij}^2)`, note: String.raw`El cuadrado convierte las distancias en sumas de cuadrados de coordenadas: $\delta_{ij}^2 = \lVert\vb{x}_i\rVert^2 + \lVert\vb{x}_j\rVert^2 - 2\,\vb{x}_i\T\vb{x}_j$.` },
  { title: 'Restar la media de cada columna', tex: String.raw`\mat{J}\mat{D}^{(2)} = \mat{D}^{(2)} - \tfrac1n\vb{1}\vb{1}\T\mat{D}^{(2)}`, note: String.raw`Anula la media de cada columna: desaparece el término $\lVert\vb{x}_j\rVert^2$, constante en la columna, y quedan $\lVert\vb{x}_i\rVert^2$ menos su media, que solo depende de la fila, y $-2(\vb{x}_i - \bar{\vb{x}})\T\vb{x}_j$.` },
  { title: 'Restar la media de cada fila', tex: String.raw`\mat{J}\mat{D}^{(2)}\mat{J}`, note: String.raw`Ahora se anulan los dos términos de normas: solo queda $-2\,\vb{x}_i\T\vb{x}_j$ de las coordenadas centradas.` },
  { title: 'Multiplicar por −1/2', tex: String.raw`\mat{B} = -\tfrac12\mat{J}\mat{D}^{(2)}\mat{J}`, note: String.raw`$\mat{B}$ es la matriz de productos escalares de las coordenadas centradas, $\mat{B} = \mat{X}_c\mat{X}_c\T$, si las distancias eran euclídeas.` },
  { title: 'Descomposición espectral', tex: String.raw`\mat{B} = \mat{V}\mat{\Lambda}\mat{V}\T`, note: 'Con distancias euclídeas, cada autovalor positivo es la suma de cuadrados de las coordenadas centradas sobre un eje principal ($n$ veces su varianza con divisor $n$); uno negativo es una señal de alarma.' },
  { title: 'Coordenadas', tex: String.raw`\mat{Y} = \mat{V}_{1:2}\,\mat{\Lambda}_{1:2}^{1/2}`, note: String.raw`Las columnas $\vb{v}_k\sqrt{\lambda_k}$, con los autovalores negativos sustituidos por 0, son las coordenadas del mapa.` },
];

function build(p: Preset) {
  const P = PRESETS[p];
  let D: number[][];
  if (P.X) {
    const X = P.X;
    D = X.map((a) => X.map((b) => Math.hypot(a[0] - b[0], a[1] - b[1])));
  } else D = (P.D as number[][]).map((r) => r.slice());
  const n = D.length;
  const D2 = D.map((r) => r.map((v) => v * v));
  const colMean = Array.from({ length: n }, (_, j) => D2.reduce((s, r) => s + r[j], 0) / n);
  const S1 = D2.map((r) => r.map((v, j) => v - colMean[j]));
  const rowMean = S1.map((r) => r.reduce((s, v) => s + v, 0) / n);
  const S2 = S1.map((r, i) => r.map((v) => v - rowMean[i]));
  const B = S2.map((r) => r.map((v) => -0.5 * v));
  const flat = Float64Array.from(B.flat());
  const e = descEig(flat, n);
  const lam = e.values;
  const Y = Array.from({ length: n }, (_, i) => [0, 1].map((k) => (k < n ? e.vecs[k][i] * Math.sqrt(Math.max(lam[k], 0)) : 0)) as Pt);
  const aligned = P.X ? procrustes2(Y, P.X.map((x) => [x[0], x[1]] as Pt)) : Y;
  return { D, D2, S1, S2, B, lam, Y: aligned, X: P.X, colMean, rowMean, n, trace: B.reduce((s, r, i) => s + r[i], 0) };
}

function heat(v: number, mx: number) {
  const a = Math.min(1, Math.abs(v) / (mx || 1));
  const c = v < 0 ? 'var(--viz-8)' : 'var(--viz-1)';
  return `color-mix(in srgb, ${c} ${Math.round(a * 55)}%, transparent)`;
}

export default function DoubleCenteringSteps({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const titles = ['Distance table', 'Square the entries', 'Subtract each column mean', 'Subtract each row mean', 'Multiply by −1/2', 'Spectral decomposition', 'Coordinates'];
  const notes = ['This is all the method knows: neither coordinates nor axes.', 'Squaring turns distances into sums of coordinate squares: δᵢⱼ² = ‖xᵢ‖² + ‖xⱼ‖² − 2xᵢᵀxⱼ.', 'Each column mean is removed: the term ‖xⱼ‖² disappears, leaving the centered row-dependent squared norm and −2(xᵢ − x̄)ᵀxⱼ.', 'Both norm terms now vanish, leaving −2xᵢᵀxⱼ for centered coordinates.', 'B is the Gram matrix of centered coordinates, B = XcXcᵀ, if distances are Euclidean.', 'For Euclidean distances, each positive eigenvalue is the sum of squared centered coordinates along a principal axis (n times its variance using divisor n); a negative one is a warning.', 'Columns vₖ√λₖ, with negative eigenvalues replaced by zero, give map coordinates.'];
  const [preset, setPreset] = useState<Preset>('plane');
  const st = useStepper(STEPS.length, { interval: 1400 });
  const narrow = useNarrow();
  const m = useMemo(() => build(preset), [preset]);
  const step = st.step;
  const [wRef, W] = useWidth<HTMLDivElement>(420, 240);

  const mats = [m.D, m.D2, m.S1, m.S2, m.B];
  const mat = mats[Math.min(step, 4)];
  const mx = Math.max(...mat.flat().map(Math.abs));
  const fmtc = (v: number) => (Math.abs(v) < 5e-10 ? '0' : step === 0 || step === 1 ? num(v, Number.isInteger(v) ? 0 : 2) : num(v, 2));
  const side = step === 2 ? m.colMean : step === 3 ? m.rowMean : null;
  const negMass = m.lam.filter((v) => v < -1e-9).reduce((s, v) => s - v, 0);

  const cS = useChart([0, m.n + 1], [Math.min(0, ...m.lam) * 1.2 - 0.1, Math.max(...m.lam) * 1.12 + 0.1], 190, { l: 40, r: 8, t: 8, b: 22 });
  const bw = Math.min(34, (cS.W - cS.m.l - cS.m.r) / (m.n + 1) - 6);
  const H = 220;
  const showMap = step >= 6;
  const allPts: Pt[] = m.X ? [...m.Y, ...m.X.map((x) => [x[0], x[1]] as Pt)] : m.Y;
  const fb = fitBox(allPts, W, H, 26);

  return (
    <Widget
      onReset={() => {
        st.reset();
        setPreset('plane');
      }}
      hint={en ? "Advance with the player or arrows and see what changes at each step. “Impossible distances” yield a negative eigenvalue." : "Avanza con el reproductor o con las flechas y fíjate en qué cambia en cada paso. En «Distancias imposibles» aparece un autovalor negativo."}
      controls={
        <>
          <Segmented
            label={en ? "Distance set" : "Conjunto de distancias"}
            value={preset}
            onChange={(v: Preset) => {
              setPreset(v);
              st.reset();
            }}
            options={[
              { value: 'line', label: (en ? 'On a line' : 'En una recta') },
              { value: 'plane', label: (en ? 'In the plane' : 'En el plano') },
              { value: 'bad', label: (en ? 'Impossible' : 'Imposibles') },
            ]}
          />
          <Player stepper={st} label={(s) => `${en ? "Step" : "Paso"} ${s + 1} ${en ? "of" : "de"} ${STEPS.length}: ${en ? titles[s] : STEPS[s].title}`} />
        </>
      }
      readouts={
        <>
          <Readout label={en ? "Trace of $\\mat{B}$ · $\\frac1n\\sum_{i<j}\\delta_{ij}^2$" : "Traza de $\\mat{B}$ · $\\frac1n\\sum_{i<j}\\delta_{ij}^2$"} value={`${num(m.trace, 3)} · ${num(m.D2.flat().reduce((s, v) => s + v, 0) / (2 * m.n), 3)}`} />
          <ValueList label={<RichText text={en ? "Eigenvalues of $\\mat{B}$" : "Autovalores de $\\mat{B}$"} />} values={m.lam.map((v) => ({ text: Math.abs(v) < 1e-9 ? '0' : num(v, 2), color: v < -1e-9 ? 'var(--viz-8)' : undefined, strong: v < -1e-9 }))} />
          <Callout tone={negMass > 1e-9 ? 'warn' : 'info'}>
            <RichText text={step >= 5 && negMass > 1e-9 ? (en ? `There is a negative eigenvalue (sum ${num(negMass, 3)}): no Euclidean configuration has these distances, so the map only approximates them.` : `Hay un autovalor negativo (suma ${num(negMass, 3)}): no existe ninguna configuración euclídea con estas distancias, y el mapa solo las aproxima.`) : en ? notes[step] : STEPS[step].note} />
          </Callout>
        </>
      }
    >
      <div style={{ minWidth: 0 }}>
        <LiveTex tex={String.raw`\text{${en ? "Step" : "Paso"} ${step + 1}.}\quad ${STEPS[step].tex}`} />
        <div style={{ display: 'grid', gridTemplateColumns: narrow ? 'minmax(0, 1fr)' : 'minmax(0, 1fr) minmax(0, 1fr)', gap: '0.8rem', alignItems: 'start', marginTop: '0.4rem' }}>
          <div style={{ minWidth: 0, overflowX: 'auto' }}>
            <div style={panel}>
              <RichText text={step < 5 ? (en ? titles[step] : STEPS[step].title) : (en ? '$\\mat{B}$ matrix from step 5' : 'Matriz $\\mat{B}$ del paso 5')} />
            </div>
            <table style={{ borderCollapse: 'collapse', fontFamily: 'var(--font-sans)', fontSize: '0.8rem', fontVariantNumeric: 'tabular-nums' }} aria-label={en ? "Current step matrix" : "Matriz del paso actual"}>
              <tbody>
                {mat.map((row, i) => (
                  <tr key={i}>
                    {row.map((v, j) => (
                      <td key={j} style={{ padding: '0.28rem 0.5rem', textAlign: 'right', background: step === 0 ? 'transparent' : heat(v, mx), color: 'var(--ink)', border: '1px solid var(--viz-grid)', minWidth: '3.1rem' }}>
                        {fmtc(v)}
                      </td>
                    ))}
                    {side && <td style={{ padding: '0.28rem 0.5rem', textAlign: 'right', color: 'var(--ink-2)', fontStyle: 'italic', borderLeft: '2px solid var(--viz-axis)' }}>{num(side[i], 2)}</td>}
                  </tr>
                ))}
              </tbody>
            </table>
            {side && (
              <div style={{ ...panel, fontWeight: 400, marginTop: '0.3rem' }}>
                <RichText text={step === 2 ? (en ? 'Gray column: each column mean, subtracted from the whole column.' : 'Columna gris: media de cada columna, restada a toda la columna.') : (en ? 'Gray column: each row mean (after the previous step), subtracted from the whole row.' : 'Columna gris: media de cada fila (ya tras el paso anterior), restada a toda la fila.')} />
              </div>
            )}
          </div>
          <div style={{ minWidth: 0 }}>
            {step < 5 ? (
              <div style={{ ...panel, fontWeight: 400, lineHeight: 1.5 }}>
                <RichText
                  text={
                    step === 0
                      ? `${en ? "Table of" : "Tabla de"} $n = ${m.n}$ ${en ? "points" : "puntos"}. ${preset === 'bad' ? (en ? 'Note: $\\delta_{13} = 3 > \\delta_{12} + \\delta_{23} = 2$.' : 'Ojo: $\\delta_{13} = 3 > \\delta_{12} + \\delta_{23} = 2$.') : (en ? 'It comes from coordinates unseen by the method.' : 'Sale de coordenadas que el método no ve.')}`
                      : step === 1
                        ? (en ? 'Each entry is the square of the previous one.' : 'Cada entrada es el cuadrado de la anterior.')
                        : step === 2
                          ? (en ? 'Positive values are blue and negative values red.' : 'Los valores positivos se colorean en azul y los negativos en rojo.')
                          : step === 3
                            ? (en ? 'The matrix is now symmetric and rows and columns sum to zero: $\\mat{J}\\mat{D}^{(2)}\\mat{J}\\,\\vb{1} = \\vb{0}$.' : 'La matriz ya es simétrica y sus filas y columnas suman cero: $\\mat{J}\\mat{D}^{(2)}\\mat{J}\\,\\vb{1} = \\vb{0}$.')
                            : (en ? 'Entry $(i, j)$ is now $\\vb{x}_i\\T\\vb{x}_j$ of centered coordinates, if they exist.' : 'Ahora la entrada $(i, j)$ es $\\vb{x}_i\\T\\vb{x}_j$ de las coordenadas centradas, si existen.')
                  }
                />
              </div>
            ) : step === 5 ? (
              <>
                <div style={panel}>
                  <RichText text={en ? "Eigenvalues of $\\mat{B}$" : "Autovalores de $\\mat{B}$"} />
                </div>
                <ChartFrame c={cS} xTicks={m.lam.map((_, i) => i + 1)} ariaLabel={en ? "Eigenvalues of B" : "Autovalores de B"}>
                  {m.lam.map((v, i) => {
                    const y0 = cS.sy(0);
                    const y1 = cS.sy(v);
                    return <rect key={i} x={r2(cS.sx(i + 1) - bw / 2)} width={r2(bw)} y={Math.min(y0, y1)} height={r2(Math.max(1, Math.abs(y1 - y0)))} fill={v < -1e-9 ? 'var(--viz-8)' : i < 2 ? 'var(--viz-1)' : 'var(--viz-3)'} fillOpacity={0.88} />;
                  })}
                </ChartFrame>
              </>
            ) : (
              <>
                <div style={panel}>{en ? "Recovered coordinates" : "Coordenadas recuperadas"}{m.X ? (en ? ' (points) and originals (rings)' : ' (puntos) y originales (aros)') : ''}</div>
                <div ref={wRef} style={{ minWidth: 0 }}>
                  <svg viewBox={`0 0 ${W} ${H}`} width={W} height={H} role="img" aria-label={en ? "Recovered configuration" : "Configuración recuperada"} style={{ display: 'block', maxWidth: '100%' }}>
                    {m.X &&
                      m.X.map((x, i) => (
                        <circle key={`o${i}`} cx={fb.sx(x[0])} cy={fb.sy(x[1])} r={8} fill="none" stroke="var(--ink-2)" strokeWidth={1.6} />
                      ))}
                    {m.Y.map((p, i) => (
                      <g key={i}>
                        <circle cx={fb.sx(p[0])} cy={fb.sy(p[1])} r={4.5} fill="var(--viz-1)" />
                        <text x={r2(fb.sx(p[0]) + 11)} y={r2(fb.sy(p[1]) - 9)} style={{ fontFamily: 'var(--font-sans)', fontSize: 12, fill: 'var(--viz-text)', paintOrder: 'stroke', stroke: 'var(--viz-surface)', strokeWidth: 3 }}>
                          {i + 1}
                        </text>
                      </g>
                    ))}
                  </svg>
                </div>
                <Legend
                  items={[
                    { label: (en ? 'MDS (rotated and reflected onto the originals)' : 'MDS (girado y reflejado sobre los originales)'), color: 'var(--viz-1)', kind: 'dot' },
                    ...(m.X ? [{ label: (en ? 'original points' : 'puntos originales'), color: 'var(--ink-2)', kind: 'dot' as const }] : []),
                  ]}
                />
              </>
            )}
          </div>
        </div>
      </div>
    </Widget>
  );
}

const panel = { fontFamily: 'var(--font-sans)', fontSize: '0.78rem', fontWeight: 600, color: 'var(--ink-2)', margin: '0.1rem 0 0.3rem 0.25rem', lineHeight: 1.35 } as const;
