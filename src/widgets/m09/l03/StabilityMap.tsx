import { Fragment, useMemo, useState } from 'react';
import { Widget, Plot, Segment, PointMark, Curve, Slider, Toggle, Legend, RichText, rng, num, useNarrow, type Vec2 } from '@/widgets/kit';
import { PlotText, sci, pow10, matrixWithCond, singularValues, gepp, solveByInverse32, solveNormal32, backwardError2, f32, norm2v, useMounted, type Mat } from './lib';

/*
  Interactivo 5 de m09-l03 (añadido al diseño): mapa de estabilidad.
  Pregunta: ¿cómo se distingue en la práctica un algoritmo estable hacia atrás de uno que solo es estable, o de uno
  inestable? Se generan 36 matrices 6×6 A = U diag(s) Vᵀ con valores singulares logarítmicamente espaciados entre 1 y
  1/κ (κ de 1 a 10^7.5), redondeadas a float32, y se resuelve A x = b en float32 exacto (Math.fround tras cada
  operación) con tres algoritmos: eliminación con pivoteo parcial, multiplicar por la inversa calculada y ecuaciones
  normales con Cholesky. Referencia: eliminación con pivoteo en doble sobre los mismos datos (error ~10⁻¹⁶ κ, que
  hasta κ = 10^7.5 queda por debajo de 4 × 10⁻⁹, muy por debajo de los errores de float32 que se miden).
  κ₂ se calcula con Jacobi de un lado sobre la matriz ya redondeada. El lector ve dos nubes: error hacia delante
  y error hacia atrás de Rigal-Gaches frente a κ.
*/

const N = 6;
const COUNT = 36;
const U32 = 2 ** -24;
type AlgKey = 'gepp' | 'inv' | 'ne';
const ALG: Record<AlgKey, { label: string; color: string }> = {
  gepp: { label: 'eliminación con pivoteo', color: 'var(--viz-1)' },
  inv: { label: 'multiplicar por la inversa', color: 'var(--viz-2)' },
  ne: { label: 'ecuaciones normales', color: 'var(--viz-8)' },
};
const EN_ALG: Record<AlgKey, string> = { gepp: 'elimination with pivoting', inv: 'multiply by inverse', ne: 'normal equations' };

interface Row {
  lk: number;
  res: Record<AlgKey, { fwd: number; eta: number } | null>;
}

function compute(): Row[] {
  const rows: Row[] = [];
  for (let i = 0; i < COUNT; i++) {
    const target = 10 ** ((7.5 * i) / (COUNT - 1));
    const A: Mat = matrixWithCond(N, target, 1000 + i);
    const R = rng(5000 + i);
    const xt = Array.from({ length: N }, () => R.normal());
    const b = A.map((row) => f32(row.reduce((s, a, j) => s + a * xt[j], 0)));
    const sv = singularValues(A);
    const kappa = sv[0] / sv[N - 1];
    const x = gepp(A, b, (v) => v); // referencia en doble
    const nx = norm2v(x);
    const evalSol = (xh: number[] | null) => {
      if (!xh || xh.some((v) => !Number.isFinite(v))) return null;
      return { fwd: norm2v(xh.map((v, j) => v - x[j])) / nx, eta: backwardError2(A, b, xh, sv[0]) };
    };
    rows.push({
      lk: Math.log10(kappa),
      res: { gepp: evalSol(gepp(A, b, f32)), inv: evalSol(solveByInverse32(A, b)), ne: evalSol(solveNormal32(A, b)) },
    });
  }
  return rows;
}

export default function StabilityMap({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const english = locale === 'en';
  const narrow = useNarrow();
  const mounted = useMounted();
  const rows = useMemo(() => (mounted ? compute() : []), [mounted]);
  const [show, setShow] = useState<Record<AlgKey, boolean>>({ gepp: true, inv: true, ne: true });
  const [sel, setSel] = useState(24);
  const cur = rows[sel];

  const yMin = -9;
  const yMax = 1;
  const xMax = 8;
  const ly = (v: number) => Math.max(yMin, Math.min(yMax, Math.log10(Math.max(v, 1e-30))));

  const panel = (kind: 'fwd' | 'eta', title: string) => (
    <div style={{ minWidth: 0 }}>
      <div style={{ font: '600 0.78rem var(--font-sans)', color: 'var(--ink-2)', margin: '0 0 0.1rem 0.25rem' }}>
        <RichText text={title} />
      </div>
      <Plot x={[-0.9, xMax + 0.2]} y={[yMin - 1, yMax + 0.3]} equal={false} height={narrow ? 200 : 240} grid={false} axes={false} ticks={false} margin={{ left: 28, right: 6, top: 6, bottom: 4 }} ariaLabel={title}>
        {[-8, -6, -4, -2, 0].map((e) => (
          <g key={e}>
            <Segment from={[0, e]} to={[xMax, e]} color="var(--viz-grid)" width={1} />
            <PlotText at={[0, e]} anchor="end" offset={[-4, 0]} style={{ fontWeight: 400, fontSize: 10.5, fill: 'var(--viz-text)' }}>
              {pow10(e)}
            </PlotText>
          </g>
        ))}
        {[0, 2, 4, 6, 8].map((e) => (
          <PlotText key={`x${e}`} at={[e, yMin - 0.5]} anchor={e === 8 ? 'end' : 'middle'} style={{ fontWeight: 400, fontSize: 10.5, fill: 'var(--viz-text)' }}>
            {e === 0 ? 'κ = 1' : pow10(e)}
          </PlotText>
        ))}
        <Segment from={[0, Math.log10(U32)]} to={[xMax, Math.log10(U32)]} color="var(--ink-3)" width={1.25} dashed />
        {kind === 'fwd' && (
          <>
            <Curve points={[[0, Math.log10(U32)], [yMax - Math.log10(U32), yMax]] as Vec2[]} color="var(--ink-2)" width={1.25} dashed />
            <Curve points={[[0, Math.log10(U32)], [(yMax - Math.log10(U32)) / 2, yMax]] as Vec2[]} color="var(--ink-3)" width={1} dashed opacity={0.6} />
          </>
        )}
        {cur && <Segment from={[cur.lk, yMin - 0.2]} to={[cur.lk, yMax + 0.2]} color="var(--ink-3)" width={1} />}
        {(Object.keys(ALG) as AlgKey[]).map((a) =>
          show[a]
            ? rows.map((r, i) => {
                const v = r.res[a];
                if (!v) return null;
                return <PointMark key={`${a}${i}`} at={[r.lk, ly(v[kind])]} color={ALG[a].color} r={i === sel ? 5.5 : 3.5} hollow={i !== sel} />;
              })
            : null,
        )}
        <PlotText at={[xMax, Math.log10(U32)]} anchor="end" offset={[0, 10]} style={{ fontWeight: 400, fontSize: 10.5 }}>
          u
        </PlotText>
        {kind === 'fwd' && (
          <PlotText at={[yMax - Math.log10(U32) - 0.2, yMax - 0.2]} anchor="end" offset={[0, 0]} style={{ fontWeight: 400, fontSize: 10.5 }}>
            κu
          </PlotText>
        )}
        {!mounted && (
          <PlotText at={[4, -4]} style={{ fontWeight: 400 }}>
            {english ? 'calculating…' : 'calculando…'}
          </PlotText>
        )}
      </Plot>
    </div>
  );

  if (!mounted) return <div style={{ minHeight: 560 }} aria-hidden="true" />;

  return (
    <Widget
      layout="bottom"
      locale={locale}
      onReset={() => {
        setShow({ gepp: true, inv: true, ne: true });
        setSel(24);
      }}
      hint={english ? 'Compare each algorithm’s two point clouds. Move the selector to read the errors for one matrix.' : 'Compara las dos nubes de cada algoritmo. Mueve el selector para leer los errores de una matriz concreta.'}
      controls={
        <>
          <Slider label={english ? 'Selected matrix' : 'Matriz seleccionada'} value={sel} min={0} max={COUNT - 1} step={1} onChange={(v) => setSel(Math.round(v))} format={(v) => (rows[Math.round(v)] ? `κ = ${sci(10 ** rows[Math.round(v)].lk, 2)}` : String(Math.round(v)))} />
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.25rem 1rem' }}>
            {(Object.keys(ALG) as AlgKey[]).map((a) => (
              <Toggle key={a} label={english ? EN_ALG[a] : ALG[a].label} checked={show[a]} onChange={(c) => setShow({ ...show, [a]: c })} color={ALG[a].color} />
            ))}
          </div>
        </>
      }
      readouts={
        <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1.6fr) minmax(0, 1fr) minmax(0, 1fr)', gap: '0.2rem 0.6rem', fontSize: '0.85rem', alignItems: 'baseline' }}>
          <span style={{ color: 'var(--ink-3)' }}>{english ? 'algorithm' : 'algoritmo'}</span>
          <span style={{ color: 'var(--ink-3)', textAlign: 'right' }}>{english ? 'forward' : 'delante'}</span>
          <span style={{ color: 'var(--ink-3)', textAlign: 'right' }}>{english ? 'backward' : 'atrás'}</span>
          {(Object.keys(ALG) as AlgKey[]).map((a) => {
            const v = cur?.res[a];
            return (
              <Fragment key={a}>
                <span style={{ minWidth: 0 }}>
                  <span style={{ display: 'inline-block', width: 9, height: 9, borderRadius: 2, background: ALG[a].color, marginRight: 6 }} />
                  {english ? EN_ALG[a] : ALG[a].label}
                </span>
                {cur && !v ? (
                  <span style={{ gridColumn: 'span 2', textAlign: 'right', color: 'var(--ink-2)' }}>{english ? 'Cholesky fails' : 'Cholesky falla'}</span>
                ) : (
                  <>
                    <span style={{ textAlign: 'right', fontVariantNumeric: 'tabular-nums', fontFamily: 'var(--font-mono)' }}>{v ? sci(v.fwd, 1) : '…'}</span>
                    <span style={{ textAlign: 'right', fontVariantNumeric: 'tabular-nums', fontFamily: 'var(--font-mono)' }}>{v ? `${num(v.eta / U32, v.eta / U32 < 10 ? 2 : 0)} u` : '…'}</span>
                  </>
                )}
              </Fragment>
            );
          })}
        </div>
      }
    >
      <div style={{ display: 'grid', gridTemplateColumns: narrow ? 'minmax(0, 1fr)' : 'minmax(0, 1fr) minmax(0, 1fr)', gap: '0.75rem' }}>
        {panel('fwd', english ? 'Forward error $\\norm{\\hat{\\vb{x}} - \\vb{x}}/\\norm{\\vb{x}}$' : 'Error hacia delante $\\norm{\\hat{\\vb{x}} - \\vb{x}}/\\norm{\\vb{x}}$')}
        {panel('eta', english ? 'Rigal-Gaches backward error $\\eta$' : 'Error hacia atrás $\\eta$ de Rigal-Gaches')}
      </div>
      <div style={{ marginTop: '0.35rem' }}>
        <Legend
          items={[
            ...(Object.keys(ALG) as AlgKey[]).map((a) => ({ label: english ? EN_ALG[a] : ALG[a].label, color: ALG[a].color, kind: 'dot' as const })),
            { label: english ? '$u = 2^{-24}$, $\\kappa u$ and $\\kappa^2 u$' : '$u = 2^{-24}$, $\\kappa u$ y $\\kappa^2 u$', color: 'var(--ink-2)', kind: 'dash' as const },
          ]}
        />
      </div>
    </Widget>
  );
}
