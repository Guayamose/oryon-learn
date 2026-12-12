import type { Locale } from '@/lib/i18n';
import { useMemo, useState } from 'react';
import { Widget, Plot, Arrow, DraggableVector, Draggable, Slider, Toggle, Readout, Legend, RichText, Callout } from '@/widgets/kit';
import { ChartFrame, useChart, pathOf } from './chart';
import { lassoCD, fx, panelTitle, useNarrow } from './lib';

/*
  Interactivo 3 de m12-l14: qué átomos se encienden.
  Diccionario sobrecompleto D = [d1 d2 d3] ∈ R^{2×3} y un objetivo x ∈ R². Para cada λ se resuelve exactamente
  (descenso por coordenadas hasta 1e-12, arranque caliente desde λ_max) el lasso min ½‖x − Dz‖² + λ‖z‖₁.
  Las barras muestran |d_jᵀ r| con r = x − Dz: las condiciones de optimalidad dicen que vale λ en los átomos activos
  y como mucho λ en los demás.
*/

type V2 = [number, number];
const COLORS = ['var(--viz-2)', 'var(--viz-3)', 'var(--viz-7)'];
const NAMES = ['d₁', 'd₂', 'd₃'];
const INIT_D: V2[] = [
  [1, 0],
  [0.8, 0.6],
  [0, 1],
];
const INIT_X: V2 = [0.6, 1.6];
const q4 = (v: number) => Math.round(v * 1e4) / 1e4;
const unit = (p: V2): V2 => {
  const n = Math.hypot(p[0], p[1]) || 1;
  return [q4(p[0] / n), q4(p[1] / n)];
};

export default function LassoAtoms({ locale = 'es' }: { locale?: Locale }) {
  const en = locale === 'en';
  const [D, setD] = useState<V2[]>(INIT_D);
  const [x, setX] = useState<V2>(INIT_X);
  const [frac, setFrac] = useState(0.55);
  const [normalize, setNormalize] = useState(true);
  const narrow = useNarrow();

  const G = D.map((a) => D.map((b) => a[0] * b[0] + a[1] * b[1]));
  const c = D.map((a) => a[0] * x[0] + a[1] * x[1]);
  const lmax = Math.max(...c.map(Math.abs));
  const lam = frac * lmax;

  const path = useMemo(() => {
    const out: { lam: number; z: number[] }[] = [];
    let z = [0, 0, 0];
    const N = 140;
    for (let i = 0; i <= N; i++) {
      const l = lmax * (1 - i / N) ** 1.6 + lmax * 0.002;
      z = lassoCD(G, c, l, z, 3000);
      out.push({ lam: l, z: z.slice() });
    }
    return out;
  }, [D, x]); // eslint-disable-line react-hooks/exhaustive-deps

  const z = useMemo(() => lassoCD(G, c, lam, undefined, 20000), [D, x, lam]); // eslint-disable-line react-hooks/exhaustive-deps
  const Dz: V2 = [0, 1].map((p) => D.reduce((s, d, j) => s + z[j] * d[p], 0)) as V2;
  const r: V2 = [x[0] - Dz[0], x[1] - Dz[1]];
  const corr = D.map((d) => Math.abs(d[0] * r[0] + d[1] * r[1]));
  const active = z.map((v) => Math.abs(v) > 1e-9);
  const loss = 0.5 * (r[0] ** 2 + r[1] ** 2);
  const l1 = z.reduce((s, v) => s + Math.abs(v), 0);
  const norms = D.map((d) => Math.hypot(d[0], d[1]));

  // cadena de átomos activos, cabeza con cola, para ver Dz como suma
  const chain: { from: V2; to: V2; j: number }[] = [];
  let cur: V2 = [0, 0];
  z.forEach((v, j) => {
    if (!active[j]) return;
    const nxt: V2 = [q4(cur[0] + v * D[j][0]), q4(cur[1] + v * D[j][1])];
    chain.push({ from: cur, to: nxt, j });
    cur = nxt;
  });

  const zmax = Math.max(0.5, ...path.flatMap((p) => p.z.map(Math.abs)));
  const c1 = useChart([0, lmax], [-zmax * 1.08, zmax * 1.08], narrow ? 190 : 200, { l: 40, r: 10, t: 8, b: 30 });
  const barMax = Math.max(lmax, ...corr) * 1.1;

  const setAtom = (j: number) => (p: V2) => {
    const q: V2 = normalize ? unit(p) : [q4(p[0]), q4(p[1])];
    if (Math.hypot(q[0], q[1]) < 0.15) return;
    setD((old) => old.map((d, i) => (i === j ? q : d)));
  };

  return (
    <Widget locale={locale}
      onReset={() => {
        setD(INIT_D);
        setX(INIT_X);
        setFrac(0.55);
        setNormalize(true);
      }}
      hint={en ? "Lower λ from its maximum. The atom most correlated with x activates first. Move x or the atoms. Turn off normalization and lengthen an atom. Which activates first now?" : "Baja λ desde su valor máximo: el átomo más correlacionado con x se enciende primero. Mueve x o los átomos. Desactiva la normalización y alarga un átomo: ¿cuál se enciende ahora?"}
      controls={
        <>
          <Slider label="$\lambda / \lambda_{\max}$" value={frac} min={0} max={1} step={0.005} onChange={setFrac} format={(v) => v.toFixed(3)} color="var(--viz-5)" />
          <Toggle
            label={en ? "Unit-norm atoms" : "Átomos de norma 1"}
            checked={normalize}
            onChange={(v) => {
              setNormalize(v);
              if (v) setD((old) => old.map(unit));
            }}
          />
        </>
      }
      readouts={
        <>
          <Readout label="$\lambda$ y $\lambda_{\max} = \lVert \mathbf{D}^\top\mathbf{x} \rVert_\infty$" value={`${fx(lam, 3)} / ${fx(lmax, 3)}`} />
          {z.map((v, j) => (
            <Readout key={j} label={`$z_${j + 1}$ (${en ? 'atom' : 'átomo'} $\\mathbf{d}_${j + 1}$)`} value={fx(v, 3)} color={COLORS[j]} emphasis={active[j]} />
          ))}
          <Readout label={en ? "Active atoms" : "Átomos activos"} value={active.some(Boolean) ? NAMES.filter((_, j) => active[j]).join(', ') : (en ? "none" : 'ninguno')} />
          <Readout label={en ? "$\\tfrac12\\lVert\\mathbf{x} - \\mathbf{D}\\mathbf{z}\\rVert^2$ and $\\lVert\\mathbf{z}\\rVert_1$" : "$\\tfrac12\\lVert\\mathbf{x} - \\mathbf{D}\\mathbf{z}\\rVert^2$ y $\\lVert\\mathbf{z}\\rVert_1$"} value={`${fx(loss, 4)}  |  ${fx(l1, 3)}`} />
          {!normalize && (
            <Readout label={en ? "Atom norms" : "Normas de los átomos"} value={norms.map((n) => fx(n, 2)).join(', ')} />
          )}
          {active.filter(Boolean).length === 3 && (
            <Callout tone="warn">
              <RichText text={en ? "All three atoms are active. This can only happen when they are outside general position, for example, if two are parallel. In general position the unique solution uses at most two." : "Los tres átomos activos a la vez: solo puede pasar si los átomos no están en posición general (por ejemplo, dos paralelos); en posición general la solución es única y usa como mucho dos."} />
            </Callout>
          )}
        </>
      }
    >
      <div style={{ display: 'grid', gridTemplateColumns: narrow ? 'minmax(0, 1fr)' : 'minmax(0, 1fr) minmax(0, 1fr)', gap: '0.9rem', alignItems: 'start' }}>
        <div style={{ minWidth: 0 }}>
          <div style={panelTitle}>
            <RichText text={en ? "Atoms, target $\\mathbf{x}$, and reconstruction $\\mathbf{D}\\mathbf{z}$ (sum of scaled atoms)" : "Átomos, objetivo $\\mathbf{x}$ y reconstrucción $\\mathbf{D}\\mathbf{z}$ (suma de átomos escalados)"} />
          </div>
          <Plot x={[-1.6, 2.2]} y={[-1.2, 2.3]} height={narrow ? 290 : 320}>
            {chain.map((s, i) => (
              <Arrow key={i} from={s.from} to={s.to} color={COLORS[s.j]} width={3} opacity={0.55} />
            ))}
            {chain.length > 0 && <Arrow to={[q4(Dz[0]), q4(Dz[1])]} color="var(--viz-5)" width={2.5} dashed />}
            {D.map((d, j) => (
              <DraggableVector key={j} value={d} onChange={setAtom(j)} color={COLORS[j]} label={NAMES[j]} />
            ))}
            <Draggable value={x} onChange={(p) => setX([q4(Math.max(-2, Math.min(2, p[0]))), q4(Math.max(-1.2, Math.min(2.2, p[1])))])} color="var(--viz-1)" label="x" name={en ? "target x" : "objetivo x"} />
          </Plot>
          <Legend
            items={[
              { label: (en ? "target x (draggable)" : 'objetivo x (arrastrable)'), color: 'var(--viz-1)', kind: 'dot' },
              { label: 'Dz', color: 'var(--viz-5)', kind: 'dash' },
              { label: (en ? "zⱼ dⱼ for active atoms" : 'zⱼ dⱼ de los activos'), color: 'var(--ink-3)' },
            ]}
          />
        </div>
        <div style={{ minWidth: 0 }}>
          <div style={panelTitle}>
            <RichText text={en ? "Solution path $z_j(\\lambda)$" : "Camino de soluciones $z_j(\\lambda)$"} />
          </div>
          <ChartFrame c={c1} xLabel="λ" ariaLabel={en ? "Lasso path of coefficients versus lambda" : "Camino del lasso: coeficientes frente a lambda"}>
            <line x1={c1.sx(0)} x2={c1.sx(lmax)} y1={c1.sy(0)} y2={c1.sy(0)} stroke="var(--viz-axis)" strokeWidth={1} />
            {[0, 1, 2].map((j) => (
              <path key={j} d={pathOf(path.map((p) => [q4(p.lam), q4(p.z[j])] as [number, number]), c1.sx, c1.sy)} fill="none" stroke={COLORS[j]} strokeWidth={2.2} strokeDasharray={[undefined, '7 4', '2 3'][j]} />
            ))}
            <line x1={c1.sx(lam)} x2={c1.sx(lam)} y1={c1.sy(-zmax * 1.08)} y2={c1.sy(zmax * 1.08)} stroke="var(--viz-5)" strokeWidth={1.4} strokeDasharray="5 4" />
          </ChartFrame>
          <ul style={{ display: 'flex', flexWrap: 'wrap', gap: '0.5rem 1rem', padding: 0, listStyle: 'none' }}>
            {[0, 1, 2].map((j) => <li key={j} style={{ display: 'flex', alignItems: 'center', gap: '0.35rem' }}>
              <svg width="28" height="12" aria-hidden="true"><line x1="0" y1="6" x2="28" y2="6" stroke={COLORS[j]} strokeWidth="2.2" strokeDasharray={[undefined, '7 4', '2 3'][j]} /></svg>
              <span>{NAMES[j]} ({j === 0 ? (en ? 'solid' : 'continua') : j === 1 ? (en ? 'dashes' : 'guiones') : (en ? 'dots' : 'puntos')})</span>
            </li>)}
          </ul>
          <div style={{ ...panelTitle, marginTop: '0.6rem' }}>
            <RichText text={en ? "Correlation with the residual $\\lvert\\mathbf{d}_j^\\top\\mathbf{r}\\rvert$ versus $\\lambda$ (line)" : "Correlación con el residuo $\\lvert\\mathbf{d}_j^\\top\\mathbf{r}\\rvert$ frente a $\\lambda$ (línea)"} />
          </div>
          <svg viewBox="0 0 300 92" width="100%" role="img" aria-label={en ? "Correlation of each atom with the residual" : "Correlaciones de cada átomo con el residuo"} style={{ display: 'block', maxWidth: 420 }}>
            {corr.map((v, j) => {
              const w = Math.max(0, (v / barMax) * 230);
              return (
                <g key={j}>
                  <text x={4} y={20 + j * 26} style={{ fontSize: 12, fill: COLORS[j], fontFamily: 'var(--font-sans)', fontWeight: 600 }}>
                    {NAMES[j]}
                  </text>
                  <rect x={30} y={8 + j * 26} width={Math.round(w * 100) / 100} height={16} rx={3} style={{ fill: COLORS[j], opacity: active[j] ? 0.95 : 0.4 }} />
                  <text x={Math.round((34 + w) * 100) / 100} y={20 + j * 26} style={{ fontSize: 11, fill: 'var(--ink-2)', fontFamily: 'var(--font-sans)', fontVariantNumeric: 'tabular-nums' }}>
                    {fx(v, 3)}
                  </text>
                </g>
              );
            })}
            <line x1={Math.round((30 + (lam / barMax) * 230) * 100) / 100} x2={Math.round((30 + (lam / barMax) * 230) * 100) / 100} y1={2} y2={86} stroke="var(--viz-5)" strokeWidth={1.6} strokeDasharray="4 3" />
          </svg>
        </div>
      </div>
    </Widget>
  );
}
