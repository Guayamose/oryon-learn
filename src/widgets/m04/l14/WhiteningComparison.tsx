import { useMemo, useState } from 'react';
import { Widget, Plot, Curve, Slider, Segmented, Readout, Legend, Callout, RichText, type Vec2 } from '@/widgets/kit';
import { PointCloud, Region2, panelTitle, useNarrow, num, mmul, mapply, minv, chol2, sqrtm2, eigSym2, ellipsePoints, stdSample2, sectorColor, type M2 } from './lib';

/*
  Interactivo 4 de m04-l14: tres formas de blanquear.
  Datos X con covarianza muestral Σ̂ (se estima de los propios puntos, como en la práctica). Una matriz W blanquea si
  W Σ̂ Wᵀ = I. Todas son W = Q Σ̂^{-1/2} con Q ortogonal:
    PCA       W = Λ^{-1/2} Uᵀ     (gira a la base de autovectores)
    ZCA       W = Σ̂^{-1/2}        (simétrica: la única que minimiza E‖WX − X‖²)
    Cholesky  W = L⁻¹             (triangular: z₁ depende solo de x₁, z₂ de x₁ y x₂...)
  Sobre los datos hay una rejilla con un color por sector angular: se ve a dónde va cada región.
  El deslizador t interpola (1 − t) I + t W.
*/

const N = 360;
const SX = 1.4;
const SPACING = 0.6;
const LIM = 4.6;

type Order = 'a' | 'b';

const swap: M2 = [0, 1, 1, 0];

export default function WhiteningComparison({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const tr = (es: string, en: string) => locale === 'en' ? en : es;
  const narrow = useNarrow();
  const [rho, setRho] = useState(0.8);
  const [sy, setSy] = useState(0.7);
  const [t, setT] = useState(1);
  const [order, setOrder] = useState<Order>('a');

  const z = useMemo(() => stdSample2(N, 21), []);
  // datos: X = L_true Z con Σ = [[σx², ρσxσy], [ρσxσy, σy²]]
  const Ltrue = chol2([SX * SX, rho * SX * sy, rho * SX * sy, sy * sy]);
  const X = useMemo(() => z.map((p) => mapply(Ltrue, p)), [z, rho, sy]); // eslint-disable-line react-hooks/exhaustive-deps

  // covarianza muestral y las tres matrices de blanqueado
  const { S, mean } = useMemo(() => {
    let mx = 0;
    let my = 0;
    for (const p of X) {
      mx += p[0];
      my += p[1];
    }
    mx /= N;
    my /= N;
    let a = 0;
    let b = 0;
    let c = 0;
    for (const p of X) {
      a += (p[0] - mx) ** 2;
      b += (p[0] - mx) * (p[1] - my);
      c += (p[1] - my) ** 2;
    }
    return { S: [a / N, b / N, b / N, c / N] as M2, mean: [mx, my] as Vec2 };
  }, [X]);

  const W = useMemo(() => {
    const e = eigSym2(S[0], S[1], S[3]);
    const co = Math.cos(e.phi);
    const si = Math.sin(e.phi);
    const i1 = 1 / Math.sqrt(e.l1);
    const i2 = 1 / Math.sqrt(Math.max(e.l2, 1e-9));
    const pca: M2 = [i1 * co, i1 * si, -i2 * si, i2 * co];
    const zca = minv(sqrtm2(S)) as M2;
    const Sp = mmul(swap, mmul(S, swap));
    const Lp = chol2(Sp);
    const cholA = minv(chol2(S)) as M2;
    const cholB = mmul(minv(Lp) as M2, swap);
    return { pca, zca, chol: order === 'a' ? cholA : cholB };
  }, [S, order]);

  const blend = (M: M2): M2 => [(1 - t) + t * M[0], t * M[1], t * M[2], (1 - t) + t * M[3]];
  const center = (p: Vec2): Vec2 => [p[0] - mean[0], p[1] - mean[1]];

  // rejilla incrustada: líneas y vértices coloreados por sector angular (de los datos centrados)
  const lattice = useMemo(() => {
    const K = 3;
    const verts: { p: Vec2; color: string }[] = [];
    const rows: Vec2[][] = [];
    const cols: Vec2[][] = [];
    for (let i = -K; i <= K; i++) {
      const r: Vec2[] = [];
      const c: Vec2[] = [];
      for (let j = -K; j <= K; j++) {
        r.push([j * SPACING, i * SPACING * 0.75]);
        c.push([i * SPACING, j * SPACING * 0.75]);
      }
      rows.push(r);
      cols.push(c);
    }
    for (let i = -K; i <= K; i++)
      for (let j = -K; j <= K; j++) if (i !== 0 || j !== 0) verts.push({ p: [i * SPACING, j * SPACING * 0.75], color: sectorColor([i, j]) });
    return { verts, rows, cols };
  }, []);

  const cloudColors = useMemo(() => X.map((p) => sectorColor(center(p))), [X, mean]); // eslint-disable-line react-hooks/exhaustive-deps

  const methods: { key: string; label: string; M: M2 }[] = [
    { key: 'orig', label: tr("Datos originales", "Original data"), M: [1, 0, 0, 1] },
    { key: 'pca', label: String.raw`PCA: $\mat{\Lambda}^{-1/2}\mat{U}\T$`, M: W.pca },
    { key: 'zca', label: String.raw`ZCA: $\mat{\Sigma}^{-1/2}$`, M: W.zca },
    { key: 'chol', label: order === 'a' ? String.raw`Cholesky: $\mat{L}\inv$` : tr(String.raw`Cholesky, $x_2$ primero`, String.raw`Cholesky, $x_2$ first`), M: W.chol },
  ];

  // métricas con t = 1
  const outCov = (M: M2): M2 => {
    let a = 0;
    let b = 0;
    let c = 0;
    for (const p of X) {
      const q = mapply(M, center(p));
      a += q[0] * q[0];
      b += q[0] * q[1];
      c += q[1] * q[1];
    }
    return [a / N, b / N, b / N, c / N];
  };
  const distortion = (M: M2) => {
    // E‖WX − X‖² sobre la muestra (centrada)
    let acc = 0;
    for (const p of X) {
      const q = center(p);
      const w = mapply(M, q);
      acc += (w[0] - q[0]) ** 2 + (w[1] - q[1]) ** 2;
    }
    return acc / N;
  };
  const turn = (M: M2) => {
    let acc = 0;
    let n = 0;
    for (const p of X) {
      const q = center(p);
      if (Math.hypot(q[0], q[1]) < 0.3) continue;
      const w = mapply(M, q);
      let d = Math.atan2(w[1], w[0]) - Math.atan2(q[1], q[0]);
      d = Math.atan2(Math.sin(d), Math.cos(d));
      acc += Math.abs(d);
      n++;
    }
    return ((acc / Math.max(1, n)) * 180) / Math.PI;
  };
  const dist = { pca: distortion(W.pca), zca: distortion(W.zca), chol: distortion(W.chol) };
  const turns = { pca: turn(W.pca), zca: turn(W.zca), chol: turn(W.chol) };
  const errI = Math.max(
    ...[W.pca, W.zca, W.chol].map((M) => {
      const C = outCov(M);
      return Math.max(Math.abs(C[0] - 1), Math.abs(C[1]), Math.abs(C[3] - 1));
    }),
  );
  const minKey = dist.zca <= dist.pca && dist.zca <= dist.chol ? 'ZCA' : dist.pca <= dist.chol ? 'PCA' : 'Cholesky';

  const plotH = narrow ? 150 : 200;

  return (
    <Widget
      locale={locale}
      layout="bottom"
      onReset={() => {
        setRho(0.8);
        setSy(0.7);
        setT(1);
        setOrder('a');
      }}
      hint={tr("Cambia la correlación y avanza $t$ de 0 a 1 (cada panel aplica $(1 - t)\\mat{I} + t\\mat{W}$). Las tres versiones acaban con covarianza $\\mat{I}$ (circunferencia de radio 1), pero cada una coloca la rejilla de forma distinta.", "Change correlation and move $t$ from 0 to 1 (each panel applies $(1 - t)\\mat{I} + t\\mat{W}$). All three end with covariance $\\mat{I}$ (radius-1 circle), but place the grid differently.")}
      controls={
        <>
          <Slider label={tr("Correlación $\\rho$ de los datos", "Data correlation $\\rho$")} value={rho} min={-0.95} max={0.95} step={0.01} onChange={setRho} format={(v) => num(v, 2)} />
          <Slider label={tr("Cociente $\\sigma_2/\\sigma_1$", "Ratio $\\sigma_2/\\sigma_1$")} value={sy / SX} min={0.15} max={1.1} step={0.01} onChange={(v) => setSy(v * SX)} format={(v) => num(v, 2)} />
          <Slider label={tr("Blanqueado parcial $t$", "Partial whitening $t$")} value={t} min={0} max={1} step={0.01} onChange={setT} format={(v) => num(v, 2)} />
          <Segmented label={tr("Orden en Cholesky", "Cholesky order")} value={order} options={[{ value: 'a', label: tr("$x_1$ primero", "$x_1$ first") }, { value: 'b', label: tr("$x_2$ primero", "$x_2$ first") }]} onChange={setOrder} />
        </>
      }
      readouts={
        <>
          <Readout label={tr("Error de $\\operatorname{Cov}(\\mat{W}\\vb{X})$ frente a $\\mat{I}$ (las tres, $t = 1$)", "Error of $\\operatorname{Cov}(\\mat{W}\\vb{X})$ versus $\\mat{I}$ (all three, $t = 1$)")} value={num(errI, 4)} emphasis />
          <Readout label={tr("Distorsión $\\mathbb{E}\\norm{\\mat{W}\\vb{X} - \\vb{X}}^2$: PCA, ZCA, Cholesky", "Distortion $\\mathbb{E}\\norm{\\mat{W}\\vb{X} - \\vb{X}}^2$: PCA, ZCA, Cholesky")} value={`${num(dist.pca, 2)},  ${num(dist.zca, 2)},  ${num(dist.chol, 2)}`} />
          <Readout label={tr("Giro angular medio de cada punto: PCA, ZCA, Cholesky", "Mean angular rotation per point: PCA, ZCA, Cholesky")} value={`${num(turns.pca, 0)}°,  ${num(turns.zca, 0)}°,  ${num(turns.chol, 0)}°`} />
          <Callout tone="info">
            <RichText text={(locale === 'en' ? `Least distortion: ${minKey}. All three whiten and differ by a rotation: $\\mat{W} = \\mat{Q}\\mat{\\Sigma}^{-1/2}$ with $\\mat{Q}$ orthogonal.` : `Menor distorsión: ${minKey}. Las tres blanquean y se diferencian en un giro: $\\mat{W} = \\mat{Q}\\mat{\\Sigma}^{-1/2}$ con $\\mat{Q}$ ortogonal.`)} />
          </Callout>
        </>
      }
    >
      <div style={{ display: 'grid', gridTemplateColumns: narrow ? 'repeat(2, minmax(0, 1fr))' : 'repeat(4, minmax(0, 1fr))', gap: '0.4rem 0.6rem' }}>
        {methods.map((m) => {
          const M = blend(m.M);
          const cloud = X.map((p) => mapply(M, center(p)));
                    return (
            <div key={m.key} style={{ minWidth: 0 }}>
              <div style={{ ...panelTitle, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                <RichText text={m.label} />
              </div>
              <Plot x={[-LIM, LIM]} y={[-LIM, LIM]} height={plotH} grid={false} axes={false} ticks={false} margin={{ left: 4, bottom: 4, top: 4, right: 4 }} ariaLabel={(locale === 'en' ? `Data and grid: ${m.key}` : `Datos y rejilla: ${m.key}`)}>
                {[1, 2, 3].map((k) => (
                  <Region2 key={k} points={ellipsePoints([1, 0, 0, 1], k, 72)} fill="var(--ink-3)" fillOpacity={0} stroke="var(--ink-3)" width={k === 1 ? 1.25 : 0.75} dashed opacity={k === 1 ? 0.85 : 0.45} />
                ))}
                <PointCloud points={cloud} r={1.8} colors={cloudColors} opacity={0.4} stroke="none" />
                {[...lattice.rows, ...lattice.cols].map((line, i) => (
                  <Curve key={i} points={line.map((p) => mapply(M, p))} color="var(--ink-2)" width={0.9} opacity={0.5} />
                ))}
                <PointCloud points={lattice.verts.map((v) => mapply(M, v.p))} colors={lattice.verts.map((v) => v.color)} r={3.1} opacity={1} stroke="var(--viz-surface)" />
              </Plot>
            </div>
          );
        })}
      </div>
      <div style={{ marginTop: '0.35rem' }}>
        <Legend
          items={[
            { label: tr("rejilla: un color por sector angular de los datos originales", "grid: one color per angular sector of original data"), color: 'var(--viz-2)', kind: 'dot' },
            { label: tr("circunferencias de radio 1, 2 y 3", "circles of radii 1, 2 and 3"), color: 'var(--ink-3)', kind: 'dash' },
          ]}
        />
      </div>
    </Widget>
  );
}
