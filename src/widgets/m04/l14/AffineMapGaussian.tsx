import { useMemo, useState } from 'react';
import { Widget, Plot, Arrow, Draggable, Segment, Select, Slider, Toggle, Button, Readout, LiveTex, Legend, Callout, RichText, ROLE, type Vec2 } from '@/widgets/kit';
import { PointCloud, Region2, useNarrow, num, bmat2, mmul, mT, mdet, rot2, mapply, ellipsePoints, eigSym2, chol2, sqrtm2, pcaRoot2, stdSample2, sectorColor, type M2 } from './lib';

/*
  Interactivo 2 de m04-l14: transformar una gaussiana estándar.
  Pregunta: si Z ~ N(0, I) y X = A Z, ¿qué ley tiene X y qué parte de A importa?
  El lector arrastra las dos columnas de A (imágenes de e₁ y e₂). La nube de N(0, I) (gris) y la circunferencia
  unidad se transforman en la nube de N(0, AAᵀ) y en su elipse de Mahalanobis de radio 1. Con el deslizador gira
  la entrada por Q (X = A Q Z): cada punto se mueve, pero la ley, la elipse y Σ = AAᵀ no cambian. Los botones
  reescriben A como Cholesky, raíz simétrica o autovectores escalados de la misma Σ: tres matrices distintas, una ley.
  Cuando las columnas se alinean, la nube colapsa en una recta: gaussiana degenerada, sin densidad.
*/

const N = 520;
const DEG = Math.PI / 180;

const PRESETS: Record<string, { label: string; A: M2 }> = {
  shear: { label: 'Cizalla', A: [1, 0.9, 0, 0.6] },
  stretch: { label: 'Estirar los ejes', A: [1.7, 0, 0, 0.55] },
  rot: { label: 'Rotación de 40° (Σ = I)', A: [Math.cos(40 * DEG), -Math.sin(40 * DEG), Math.sin(40 * DEG), Math.cos(40 * DEG)] },
  id: { label: 'Identidad', A: [1, 0, 0, 1] },
  rank1: { label: 'Columnas alineadas (rango 1)', A: [1.2, -0.6, 0.6, -0.3] },
};

const toVec = (A: M2) => ({ a1: [A[0], A[2]] as Vec2, a2: [A[1], A[3]] as Vec2 });
const fromCols = (a1: Vec2, a2: Vec2): M2 => [a1[0], a2[0], a1[1], a2[1]];

export default function AffineMapGaussian() {
  const narrow = useNarrow();
  const [preset, setPreset] = useState('shear');
  const [A, setA] = useState<M2>(PRESETS.shear.A);
  const [theta, setTheta] = useState(0);
  const [showStd, setShowStd] = useState(true);
  const [showRings, setShowRings] = useState(true);

  const z = useMemo(() => stdSample2(N, 40), []); // semilla con covarianza muestral ≈ I: las lecturas muestrales se parecen a AAᵀ
  const colors = useMemo(() => z.map(sectorColor), [z]);
  const Q = rot2(theta * DEG);
  const B = mmul(A, Q); // la matriz que actúa de verdad: X = A Q Z
  const pts = useMemo(() => z.map((p) => mapply(B, p)), [z, B[0], B[1], B[2], B[3]]); // eslint-disable-line react-hooks/exhaustive-deps

  const Sigma = mmul(A, mT(A)); // = B Bᵀ
  const det = mdet(A);
  const eig = eigSym2(Sigma[0], Sigma[1], Sigma[3]);
  const s1 = Math.sqrt(eig.l1);
  const s2 = Math.sqrt(eig.l2);
  const degenerate = s2 < 0.06;

  // covarianza muestral de la nube transformada (segundos momentos, media teórica 0)
  const emp = useMemo(() => {
    let a = 0;
    let b = 0;
    let c = 0;
    for (const p of pts) {
      a += p[0] * p[0];
      b += p[0] * p[1];
      c += p[1] * p[1];
    }
    return [a / N, b / N, b / N, c / N] as M2;
  }, [pts]);

  const { a1, a2 } = toVec(A);
  const b1: Vec2 = [B[0], B[2]];
  const b2: Vec2 = [B[1], B[3]];
  const LIM = 4.2;
  const clampCol = (p: Vec2): Vec2 => {
    const n = Math.hypot(p[0], p[1]);
    return n > 3.3 ? [(p[0] * 3.3) / n, (p[1] * 3.3) / n] : p;
  };

  const load = (k: string) => {
    setPreset(k);
    setA(PRESETS[k].A);
    setTheta(0);
  };
  const rewrite = (F: M2) => {
    setA(F);
    setTheta(0);
  };

  return (
    <Widget
      layout="side"
      onReset={() => {
        load('shear');
        setShowStd(true);
        setShowRings(true);
      }}
      hint="Arrastra las puntas de $\vb{a}_1$ (naranja) y $\vb{a}_2$ (aguamarina). Gira la entrada con $\mat{Q}$ ($\vb{X} = \mat{A}\mat{Q}\vb{\eps}$) y reescribe $\mat{A}$: la nube cambia punto a punto, pero no su ley."
      controls={
        <>
          <Select label="Matriz" value={preset} options={Object.entries(PRESETS).map(([k, p]) => ({ value: k, label: p.label }))} onChange={load} />
          <Slider label="Giro $\mat{Q}$ de la entrada" value={theta} min={-180} max={180} step={1} onChange={setTheta} format={(v) => `${Math.round(v)}°`} />
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.4rem' }}>
            <Button onClick={() => rewrite(chol2(Sigma))} title="Factor triangular inferior L con L Lᵀ = Σ">
              A → Cholesky
            </Button>
            <Button onClick={() => rewrite(sqrtm2(Sigma))} title="Raíz simétrica Σ^{1/2}">
              A → raíz simétrica
            </Button>
            <Button onClick={() => rewrite(pcaRoot2(Sigma))} title="Autovectores escalados por la raíz de los autovalores">
              A → autovectores
            </Button>
          </div>
          <Toggle label="Mostrar $\mathcal{N}(\vb{0}, \mat{I})$ original" checked={showStd} onChange={setShowStd} />
          <Toggle label="Elipses de Mahalanobis (radio 1 y 2)" checked={showRings} onChange={setShowRings} />
        </>
      }
      readouts={
        <>
          <LiveTex tex={String.raw`\mat{A} = ${bmat2(A, 2)}`} />
          <LiveTex tex={String.raw`\mat{A}\mat{A}\T = ${bmat2(Sigma, 2)}`} />
          <Readout label="$\det\mat{A}$" value={num(det, 3)} emphasis />
          <Readout label="Desviaciones principales $\sigma_1,\ \sigma_2$" value={`${num(s1, 3)},  ${num(s2, 3)}`} />
          <Readout label="Muestral $\hat\Sigma_{11},\ \hat\Sigma_{12},\ \hat\Sigma_{22}$" value={`${num(emp[0], 2)},  ${num(emp[1], 2)},  ${num(emp[3], 2)}`} />
          {degenerate && (
            <Callout tone="warn">
              <RichText text="$\det\mat{A} \approx 0$: las columnas están alineadas y toda la masa cae sobre una recta. Es una gaussiana degenerada: $\mat{\Sigma}$ es singular y no existe densidad respecto de la medida de Lebesgue del plano." />
            </Callout>
          )}
          {!degenerate && Math.abs(theta) > 0.5 && (
            <Callout tone="good">
              <RichText text="$(\mat{A}\mat{Q})(\mat{A}\mat{Q})\T = \mat{A}\mat{A}\T$: cada punto se ha movido, pero la elipse y $\mat{\Sigma}$ son las mismas." />
            </Callout>
          )}
        </>
      }
    >
      <Plot x={[-LIM, LIM]} y={[-LIM * 0.8, LIM * 0.8]} height={narrow ? 320 : 400} grid="major" xStep={1} yStep={1} ticks={false} ariaLabel="Nube gaussiana transformada por una matriz A y elipses de Mahalanobis">
        {showStd && <PointCloud points={z} r={2} color="var(--ink-3)" opacity={0.2} stroke="none" />}
        {showStd && <Region2 points={ellipsePoints([1, 0, 0, 1], 1)} fill="var(--ink-3)" fillOpacity={0} stroke="var(--ink-3)" width={1.25} dashed />}
        {showRings && !degenerate && <Region2 points={ellipsePoints(B, 2)} fill="var(--viz-1)" fillOpacity={0.05} stroke="var(--viz-1)" width={1.25} opacity={0.55} />}
        {!degenerate && <Region2 points={ellipsePoints(B, 1)} fill="var(--viz-1)" fillOpacity={0.1} stroke="var(--viz-1)" width={2.25} />}
        {degenerate && <Segment from={[-3 * s1 * Math.cos(eig.phi), -3 * s1 * Math.sin(eig.phi)]} to={[3 * s1 * Math.cos(eig.phi), 3 * s1 * Math.sin(eig.phi)]} color="var(--viz-1)" width={2} dashed opacity={0.8} />}
        <PointCloud points={pts} r={2.5} colors={colors} opacity={0.8} stroke="none" />
        {Math.abs(theta) > 0.5 && (
          <>
            <Arrow to={b1} color={ROLE.e1} width={1.75} dashed opacity={0.6} />
            <Arrow to={b2} color={ROLE.e2} width={1.75} dashed opacity={0.6} />
          </>
        )}
        <Arrow to={a1} color={ROLE.e1} width={3} />
        <Arrow to={a2} color={ROLE.e2} width={3} />
        <Draggable value={a1} onChange={(p) => setA(fromCols(clampCol(p), a2))} color={ROLE.e1} r={7} label="\vb{a}_1" labelOffset={[12, -12]} name="primera columna de A" snap={0.05} />
        <Draggable value={a2} onChange={(p) => setA(fromCols(a1, clampCol(p)))} color={ROLE.e2} r={7} label="\vb{a}_2" labelOffset={[12, -12]} name="segunda columna de A" snap={0.05} />
      </Plot>
      <div style={{ marginTop: '0.3rem' }}>
        <Legend
          items={[
            { label: 'columnas de $\\mat{A}$', color: ROLE.e1, kind: 'arrow' },
            { label: 'elipse de radio 1 (imagen de la circunferencia)', color: 'var(--viz-1)', kind: 'line' },
            { label: '$\\mathcal{N}(\\vb{0}, \\mat{I})$ y circunferencia unidad', color: 'var(--ink-3)', kind: 'dash' },
          ]}
        />
      </div>
    </Widget>
  );
}
