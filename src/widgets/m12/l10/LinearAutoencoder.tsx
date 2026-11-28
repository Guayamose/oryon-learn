import { useMemo, useRef, useState } from 'react';
import { Widget, Slider, Button, Readout, Legend, Callout, RichText, rng, useAnimationFrame } from '@/widgets/kit';
import { ChartFrame, useChart, pathOf } from './chart';
import { centerM, covOfCentered, eigSym, fx, matVec, num, panelTitle, rot3, useNarrow, type Mat } from './lib';

/*
  Interactivo 6 de m12-l10: el autoencoder lineal aprende el plano, no los ejes.
  Datos: 300 puntos 3D, x = R(40°, −25°, 15°) diag(1.5, 0.8, 0.3) z con z ~ N(0, I) de rng(21), centrados. C = covarianza empírica (divisor n).
  Modelo: x̂ = D E x con E (2x3) y D (3x2). Pérdida exacta sobre la muestra: L = tr((I − M) C (I − M)ᵀ), M = D E.
  Descenso de gradiente con gradientes analíticos: ∂L/∂D = 2 (M − I) C Eᵀ, ∂L/∂E = 2 Dᵀ (M − I) C, tasa 0.01, 5000 pasos.
  Se muestra además G = E V_2 (puntuaciones → códigos) y el desequilibrio ‖DᵀD − EEᵀ‖_F, que el flujo de gradiente conserva.
  Óptimo (Eckart-Young): L* = λ3, el último autovalor de C. Todo lo que se dibuja sale de esta simulación.
*/

const N = 300;
const T = 5000;
const EVERY = 10;
const LR = 0.01;
const X: Mat = (() => {
  const g = rng(21);
  const R = rot3(40, -25, 15);
  const sig = [1.5, 0.8, 0.3];
  return centerM(Array.from({ length: N }, () => matVec(R, sig.map((s) => g.normal(0, s)))));
})();
const C = covOfCentered(X);
const EIG = eigSym(C);
const V = EIG.vectors;
const LSTAR = EIG.values[2];
const SCORES = X.map((x) => [0, 1].map((j) => V[j][0] * x[0] + V[j][1] * x[1] + V[j][2] * x[2]));
const SHOW = 120;

interface Run {
  gap: number[];
  dist: number[];
  E: number[][][];
  D: number[][][];
}

function simulate(seed: number, scale: number): Run {
  const g = rng(seed * 7 + 1);
  let D: number[][] = Array.from({ length: 3 }, () => [g.normal(0, scale), g.normal(0, scale)]);
  let E: number[][] = Array.from({ length: 2 }, () => [g.normal(0, scale), g.normal(0, scale), g.normal(0, scale)]);
  const gap: number[] = [];
  const dist: number[] = [];
  const Es: number[][][] = [];
  const Ds: number[][][] = [];
  const PV = [0, 1, 2].map((i) => [0, 1, 2].map((j) => V[0][i] * V[0][j] + V[1][i] * V[1][j]));
  const record = () => {
    const M = [0, 1, 2].map((i) => [0, 1, 2].map((j) => D[i][0] * E[0][j] + D[i][1] * E[1][j]));
    const A = [0, 1, 2].map((i) => [0, 1, 2].map((j) => (i === j ? 1 : 0) - M[i][j])); // I − M
    const AC = A.map((row) => [0, 1, 2].map((j) => row[0] * C[0][j] + row[1] * C[1][j] + row[2] * C[2][j]));
    let L = 0;
    for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) L += AC[i][j] * A[i][j];
    gap.push(Math.log10(Math.max(L - LSTAR, 1e-14)));
    // proyector sobre col(D) (Gram-Schmidt)
    const d1 = [D[0][0], D[1][0], D[2][0]];
    const d2 = [D[0][1], D[1][1], D[2][1]];
    const n1 = Math.hypot(d1[0], d1[1], d1[2]) || 1;
    const q1 = d1.map((v) => v / n1);
    const pr = q1[0] * d2[0] + q1[1] * d2[1] + q1[2] * d2[2];
    const r = d2.map((v, i) => v - pr * q1[i]);
    const n2 = Math.hypot(r[0], r[1], r[2]) || 1;
    const q2 = r.map((v) => v / n2);
    let f = 0;
    for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) f += (q1[i] * q1[j] + q2[i] * q2[j] - PV[i][j]) ** 2;
    dist.push(Math.log10(Math.max(Math.sqrt(f / 2), 1e-14)));
    Es.push(E.map((r0) => r0.slice()));
    Ds.push(D.map((r0) => r0.slice()));
  };
  record();
  for (let t = 1; t <= T; t++) {
    const M = [0, 1, 2].map((i) => [0, 1, 2].map((j) => D[i][0] * E[0][j] + D[i][1] * E[1][j]));
    const A = [0, 1, 2].map((i) => [0, 1, 2].map((j) => M[i][j] - (i === j ? 1 : 0))); // M − I
    const G = A.map((row) => [0, 1, 2].map((j) => 2 * (row[0] * C[0][j] + row[1] * C[1][j] + row[2] * C[2][j]))); // dL/dM
    const dD = [0, 1, 2].map((i) => [0, 1].map((a) => G[i][0] * E[a][0] + G[i][1] * E[a][1] + G[i][2] * E[a][2]));
    const dE = [0, 1].map((a) => [0, 1, 2].map((j) => D[0][a] * G[0][j] + D[1][a] * G[1][j] + D[2][a] * G[2][j]));
    D = D.map((row, i) => row.map((v, a) => v - LR * dD[i][a]));
    E = E.map((row, a) => row.map((v, j) => v - LR * dE[a][j]));
    if (t % EVERY === 0) record();
  }
  return { gap, dist, E: Es, D: Ds };
}

const angleDeg = (a: number[], b: number[]) => {
  const c = Math.abs(a[0] * b[0] + a[1] * b[1] + a[2] * b[2]) / (Math.hypot(a[0], a[1], a[2]) * Math.hypot(b[0], b[1], b[2]) || 1);
  return (Math.acos(Math.min(1, c)) * 180) / Math.PI;
};

export default function LinearAutoencoder({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const [seed, setSeed] = useState(1);
  const [scale, setScale] = useState(0.7);
  const [step, setStep] = useState(T / EVERY);
  const [playing, setPlaying] = useState(false);
  const acc = useRef(T / EVERY);
  const narrow = useNarrow();

  const run = useMemo(() => simulate(seed, scale), [seed, scale]);
  const K = T / EVERY;
  useAnimationFrame((_, dt) => {
    acc.current = Math.min(K, acc.current + 60 * dt);
    const nk = Math.floor(acc.current);
    setStep(nk);
    if (nk >= K) setPlaying(false);
  }, playing);

  const i = Math.min(K, Math.max(0, step));
  const E = run.E[i];
  const D = run.D[i];
  const d1 = [D[0][0], D[1][0], D[2][0]];
  const d2 = [D[0][1], D[1][1], D[2][1]];
  const angV1 = angleDeg(d1, V[0]);
  const angV2 = angleDeg(d2, V[1]);
  const codes = X.slice(0, SHOW).map((x) => [E[0][0] * x[0] + E[0][1] * x[1] + E[0][2] * x[2], E[1][0] * x[0] + E[1][1] * x[1] + E[1][2] * x[2]]);
  const lim = Math.max(1, ...codes.map((c) => Math.max(Math.abs(c[0]), Math.abs(c[1]))), ...SCORES.slice(0, SHOW).map((c) => Math.max(Math.abs(c[0]), Math.abs(c[1])))) * 1.1;
  // G = E V_k (2x2): lleva las puntuaciones de PCA a los códigos (en el mínimo, E x = G s). Si fuera una rotación, sus valores singulares serían 1.
  const G = [0, 1].map((a) => [0, 1].map((j) => E[a][0] * V[j][0] + E[a][1] * V[j][1] + E[a][2] * V[j][2]));
  const gtg = [
    [G[0][0] ** 2 + G[1][0] ** 2, G[0][0] * G[0][1] + G[1][0] * G[1][1]],
    [G[0][0] * G[0][1] + G[1][0] * G[1][1], G[0][1] ** 2 + G[1][1] ** 2],
  ];
  const half = (gtg[0][0] + gtg[1][1]) / 2;
  const disc = Math.sqrt(Math.max(0, ((gtg[0][0] - gtg[1][1]) / 2) ** 2 + gtg[0][1] ** 2));
  const sv = [Math.sqrt(half + disc), Math.sqrt(Math.max(0, half - disc))];
  // Desequilibrio D^T D − E E^T (2x2), que el flujo de gradiente conserva.
  const imbOf = (Dm: number[][], Em: number[][]) => {
    let f = 0;
    for (let a = 0; a < 2; a++)
      for (let b = 0; b < 2; b++) {
        let dtd = 0;
        let eet = 0;
        for (let r = 0; r < 3; r++) {
          dtd += Dm[r][a] * Dm[r][b];
          eet += Em[a][r] * Em[b][r];
        }
        f += (dtd - eet) ** 2;
      }
    return Math.sqrt(f);
  };
  const imb = imbOf(D, E);
  const imb0 = imbOf(run.D[0], run.E[0]);
  const RC = 1.5;
  const circle = Array.from({ length: 73 }, (_, j) => [RC * Math.cos((j * Math.PI) / 36), RC * Math.sin((j * Math.PI) / 36)] as [number, number]);
  const ellipse = circle.map(([a, b]) => [G[0][0] * a + G[0][1] * b, G[1][0] * a + G[1][1] * b] as [number, number]);

  const c1 = useChart([0, T], [-5, 0.5], 160, { l: 40, r: 10, t: 8, b: 28 });
  const c2 = useChart([-lim, lim], [-lim, lim], narrow ? 230 : 250, { l: 34, r: 10, t: 8, b: 26 });
  const xsI = Array.from({ length: K + 1 }, (_, j) => j * EVERY);
  const gapPts = xsI.slice(0, i + 1).map((t, j) => [t, Math.max(-5, run.gap[j])] as [number, number]);
  const distPts = xsI.slice(0, i + 1).map((t, j) => [t, Math.max(-5, run.dist[j])] as [number, number]);
  const loss = LSTAR + 10 ** run.gap[i];

  return (
    <Widget
      onReset={() => {
        setSeed(1);
        setScale(0.7);
        setStep(T / EVERY);
        acc.current = T / EVERY;
        setPlaying(false);
      }}
      hint={en ? "Press Train to repeat training from scratch and change the seed: the plane is always principal, but axes within it vary with initialization." : "Pulsa Entrenar para repetir el entrenamiento desde cero y cambia la semilla: el plano siempre es el principal, pero los ejes dentro del plano cambian con cada inicialización."}
      controls={
        <>
          <Button
            variant="primary"
            onClick={() => {
              if (!playing) {
                acc.current = i >= K ? 0 : i;
                setStep(Math.floor(acc.current));
              }
              setPlaying((p) => !p);
            }}
          >
            {playing ? (en ? 'Pause' : 'Pausa') : i >= K ? (en ? 'Replay' : 'Repetir') : (en ? 'Train' : 'Entrenar')}
          </Button>
          <Slider label={en ? "Training step" : "Paso de entrenamiento"} value={i * EVERY} min={0} max={T} step={EVERY} onChange={(v) => { setPlaying(false); acc.current = v / EVERY; setStep(v / EVERY); }} format={(v) => String(v)} />
          <Slider label={en ? "Initialization seed" : "Semilla de la inicialización"} value={seed} min={1} max={8} step={1} onChange={(v) => { setSeed(v); }} format={(v) => String(v)} />
          <Slider label={en ? "Initialization scale" : "Escala de la inicialización"} value={scale} min={0.02} max={1} step={0.01} onChange={setScale} format={(v) => num(v, 2)} />
        </>
      }
      readouts={
        <>
          <Readout label={en ? "Loss $L$ (and optimum $\\lambda_3$)" : "Pérdida $L$ (y el óptimo $\\lambda_3$)"} value={`${fx(loss, 4)}  (${fx(LSTAR, 4)})`} emphasis />
          <Readout label={en ? "Distance between subspaces $\\operatorname{col}(\\mathbf{D})$ and principal plane" : "Distancia entre subespacios $\\operatorname{col}(\\mathbf{D})$ y el plano principal"} value={fx(10 ** run.dist[i], 4)} color="var(--viz-1)" />
          <Readout label={en ? "Angle of first column of $\\mathbf{D}$ to $\\mathbf{v}_1$" : "Ángulo de la 1.ª columna de $\\mathbf{D}$ con $\\mathbf{v}_1$"} value={`${num(angV1, 1)}°`} color="var(--viz-2)" />
          <Readout label={en ? "Angle of second column of $\\mathbf{D}$ to $\\mathbf{v}_2$" : "Ángulo de la 2.ª columna de $\\mathbf{D}$ con $\\mathbf{v}_2$"} value={`${num(angV2, 1)}°`} color="var(--viz-3)" />
          <Readout label={en ? "Singular values of $\\mathbf{E}\\mathbf{V}_2$ (1 and 1 for a rotation)" : "Valores singulares de $\\mathbf{E}\\mathbf{V}_2$ (1 y 1 si fuera un giro)"} value={`${num(sv[0], 2)}, ${num(sv[1], 2)}`} color="var(--viz-7)" />
          <Readout label={en ? "Imbalance $\\lVert\\mathbf{D}^\\top\\mathbf{D} - \\mathbf{E}\\mathbf{E}^\\top\\rVert_F$" : "Desequilibrio $\\lVert\\mathbf{D}^\\top\\mathbf{D} - \\mathbf{E}\\mathbf{E}^\\top\\rVert_F$"} value={fx(imb, 3)} />
          <Callout tone={i >= K ? 'good' : 'info'}>
            <RichText
              text={
                i >= K
                  ? (en ? `Loss reaches the Eckart–Young optimum and the plane matches the principal plane, but columns of $\\mathbf{D}$ are not $\\mathbf{v}_1$ and $\\mathbf{v}_2$. Imbalance barely changes during training (${fx(imb0, 3)} initially): lower initialization scale and the ellipse becomes a circle.` : `La pérdida toca el óptimo de Eckart-Young y el plano coincide con el principal, pero las columnas de $\\mathbf{D}$ no son $\\mathbf{v}_1$ y $\\mathbf{v}_2$. El desequilibrio apenas cambia durante el entrenamiento (${fx(imb0, 3)} al empezar): baja la escala de la inicialización y verás que la elipse se vuelve un círculo.`)
                  : (en ? 'Initially $\\mathbf{D}\\mathbf{E}$ knows almost nothing. Loss decreases and the plane aligns; its axes remain where initialization places them, and imbalance stays unchanged.' : 'Al principio $\\mathbf{D}\\mathbf{E}$ casi no sabe nada. La pérdida baja y el plano se alinea; los ejes dentro del plano quedan donde los deje la inicialización, y el desequilibrio no se mueve.')
              }
            />
          </Callout>
        </>
      }
    >
      <div style={{ display: 'grid', gridTemplateColumns: narrow ? 'minmax(0, 1fr)' : 'minmax(0, 1fr) minmax(0, 1fr)', gap: '0.9rem', alignItems: 'start' }}>
        <div style={{ minWidth: 0 }}>
          <div style={panelTitle}>
            <RichText text={en ? "Loss gap and subspace distance (logarithmic scale)" : "Hueco de pérdida y distancia entre subespacios (escala logarítmica)"} />
          </div>
          <ChartFrame c={c1} xLabel={en ? "step" : "paso"} xTicks={[0, 1000, 2000, 3000, 4000, 5000]} ariaLabel={en ? "Loss gap and subspace distance versus training step" : "Hueco de pérdida y distancia entre subespacios frente al paso de entrenamiento"} fmtY={(v) => (v === 0 ? '1' : `10${String(v).replace('-', '⁻').replace(/\d/g, (ch) => '⁰¹²³⁴⁵⁶⁷⁸⁹'[Number(ch)])}`)}>
            <path d={pathOf(gapPts, c1.sx, c1.sy)} fill="none" stroke="var(--viz-8)" strokeWidth={2.2} />
            <path d={pathOf(distPts, c1.sx, c1.sy)} fill="none" stroke="var(--viz-1)" strokeWidth={2.2} />
            <line x1={c1.sx(i * EVERY)} x2={c1.sx(i * EVERY)} y1={c1.sy(-5)} y2={c1.sy(0.5)} stroke="var(--ink)" strokeWidth={1.2} strokeDasharray="4 4" />
          </ChartFrame>
          <Legend
            items={[
              { label: '$L - L^\\star$', color: 'var(--viz-8)' },
              { label: (en ? 'subspace distance' : 'distancia entre subespacios'), color: 'var(--viz-1)' },
            ]}
          />
        </div>
        <div style={{ minWidth: 0 }}>
          <div style={panelTitle}>
            <RichText text={en ? "Autoencoder codes $\\mathbf{E}\\mathbf{x}$ versus PCA scores" : "Códigos $\\mathbf{E}\\mathbf{x}$ del autoencoder frente a las puntuaciones de PCA"} />
          </div>
          <ChartFrame c={c2} xLabel={en ? "1st coordinate" : "1.ª coordenada"} yLabel={en ? "2nd" : "2.ª"} ariaLabel={en ? "Autoencoder codes and PCA scores for 120 points" : "Códigos del autoencoder y puntuaciones de PCA para 120 puntos"}>
            {SCORES.slice(0, SHOW).map((s, j) => (
              <circle key={`s${j}`} cx={c2.sx(s[0])} cy={c2.sy(s[1])} r={3} style={{ fill: 'var(--ink-3)', opacity: 0.55 }} />
            ))}
            {codes.map((c, j) => (
              <circle key={`c${j}`} cx={c2.sx(c[0])} cy={c2.sy(c[1])} r={3} style={{ fill: 'var(--viz-2)', opacity: 0.75 }} />
            ))}
            <path d={pathOf(circle, c2.sx, c2.sy)} fill="none" stroke="var(--ink-2)" strokeWidth={1.6} strokeDasharray="5 4" />
            <path d={pathOf(ellipse, c2.sx, c2.sy)} fill="none" stroke="var(--viz-7)" strokeWidth={2.4} />
          </ChartFrame>
          <Legend
            items={[
              { label: (en ? 'PCA scores' : 'puntuaciones de PCA'), color: 'var(--ink-3)', kind: 'dot' },
              { label: (en ? 'autoencoder codes' : 'códigos del autoencoder'), color: 'var(--viz-2)', kind: 'dot' },
              { label: (en ? 'radius-1.5 circle in scores' : 'círculo de radio 1.5 en las puntuaciones'), color: 'var(--ink-2)', kind: 'dash' },
              { label: (en ? 'its image in the codes' : 'su imagen en los códigos'), color: 'var(--viz-7)' },
            ]}
          />
        </div>
      </div>
    </Widget>
  );
}
