import type { Locale } from '@/lib/i18n';
import { useMemo, useState } from 'react';
import {
  Widget,
  Plot,
  Parametric,
  Curve,
  PointMark,
  Label,
  Slider,
  Readout,
  Legend,
  Callout,
  RichText,
  LineChart,
  Player,
  useStepper,
  useNarrow,
  num,
  r2,
  type Vec2,
} from '@/widgets/kit';
import { householderQR, matmul, transpose, matvec, solve, dot, norm, digits, type Mat } from './lib';
import { useMounted } from './useMounted';

/*
  Interactivo 1 de m09-l06: carrera hacia un autovector.
  Pregunta: ¿qué decide lo rápido que convergen la potencia, la iteración inversa con desplazamiento y la del cociente
  de Rayleigh, y hacia qué autovector va cada una?
  Modelo explícito: A = Q diag(λ₁, λ₂, λ₃) Qᵀ (simétrica 3×3) con Q ortogonal fija y λᵢ elegidos por el lector.
  Las tres iteraciones se calculan de verdad en float64 desde el mismo x₀ y se miden en la base de autovectores.
  Izquierda: la esfera unidad vista desde la dirección (1, 1, 1) de la base propia, con los autovectores como vértices
  y la estela de cada método. Derecha: cifras correctas del autovector (−log₁₀ sen∠) frente a la iteración.
*/

const K = 30;
const COL = { pow: 'var(--viz-1)', inv: 'var(--viz-2)', rqi: 'var(--viz-5)' };
const Q: Mat = householderQR([
  [0.9, -0.4, 0.3],
  [0.5, 0.8, -0.2],
  [0.2, 0.3, 0.95],
]).Q;
const C0 = (() => {
  const c = [0.3, 0.6, 0.74];
  const s = norm(c);
  return c.map((t) => t / s);
})();
const X0 = matvec(Q, C0);

// proyección ortográfica de la esfera vista desde d = (1, 1, 1)/√3 en coordenadas propias
const PA = [0, 1 / Math.SQRT2, -1 / Math.SQRT2];
const PB = [2 / Math.sqrt(6), -1 / Math.sqrt(6), -1 / Math.sqrt(6)];
function project(c: number[]): Vec2 {
  const s = c[0] + c[1] + c[2] >= 0 ? 1 : -1;
  return [s * dot(c, PA), s * dot(c, PB)];
}
const E: number[][] = [
  [1, 0, 0],
  [0, 1, 0],
  [0, 0, 1],
];

type Run = { xs: number[][]; rho: number[] };

function iterate(A: Mat, kind: 'pow' | 'inv' | 'rqi', sigma: number): Run {
  const n = 3;
  let x = X0.slice();
  const xs = [x];
  const rho = [dot(x, matvec(A, x))];
  const normA = Math.max(...A.map((r) => r.reduce((s, a) => s + Math.abs(a), 0)));
  let done = false;
  for (let k = 0; k < K; k++) {
    let y: number[] | null;
    if (done) y = x;
    else if (kind === 'pow') y = matvec(A, x);
    else {
      const mu = kind === 'inv' ? sigma : rho[rho.length - 1];
      const Ax = matvec(A, x);
      const res = norm(Ax.map((a, i) => a - mu * x[i]));
      if (kind === 'rqi' && res <= 1e-15 * normA) {
        done = true;
        y = x;
      } else {
        const S = A.map((r, i) => r.map((a, j) => (i === j ? a - mu : a)));
        y = solve(S, x);
      }
    }
    const ny = y ? norm(y) : 0;
    if (!y || !Number.isFinite(ny) || ny === 0) {
      done = true;
      y = x;
    }
    const nyy = norm(y);
    x = y.map((t) => t / nyy);
    // signo estable: que la mayor componente sea positiva (la dirección es lo que importa)
    let big = 0;
    for (let i = 1; i < n; i++) if (Math.abs(x[i]) > Math.abs(x[big])) big = i;
    if (x[big] < 0) x = x.map((t) => -t);
    xs.push(x);
    rho.push(dot(x, matvec(A, x)));
  }
  return { xs, rho };
}

/** seno del ángulo entre x (unitario) y v (unitario), calculado sin cancelación */
const sinAngle = (x: number[], v: number[]) => {
  const p = dot(x, v);
  return norm(x.map((t, i) => t - p * v[i]));
};

export default function PowerIterationRace({ locale = 'es' }: { locale?: Locale }) {
  const tr = (es: string, en: string) => locale === 'en' ? en : es;
  const [lam, setLam] = useState<[number, number, number]>([2, 1.8, 0.5]);
  const [sigma, setSigma] = useState(1.75);
  const stepper = useStepper(K + 1, { interval: 450, startAtEnd: true });
  const narrow = useNarrow();
  const mounted = useMounted();
  const k = stepper.step;

  const A = useMemo(() => matmul(matmul(Q, [[lam[0], 0, 0], [0, lam[1], 0], [0, 0, lam[2]]]), transpose(Q)), [lam]);
  const V = useMemo(() => [0, 1, 2].map((j) => Q.map((r) => r[j])), []);

  const runs = useMemo(
    () => ({ pow: iterate(A, 'pow', sigma), inv: iterate(A, 'inv', sigma), rqi: iterate(A, 'rqi', sigma) }),
    [A, sigma],
  );

  // objetivos
  const absl = lam.map(Math.abs);
  const order = [0, 1, 2].sort((a, b) => absl[b] - absl[a]);
  const powTie = Math.abs(absl[order[0]] - absl[order[1]]) < 1e-9;
  const powTarget = order[0];
  const powRate = absl[order[0]] === 0 ? NaN : absl[order[1]] / absl[order[0]];
  const dist = lam.map((l) => Math.abs(l - sigma));
  const dorder = [0, 1, 2].sort((a, b) => dist[a] - dist[b]);
  const invTie = Math.abs(dist[dorder[0]] - dist[dorder[1]]) < 1e-9;
  const invTarget = dorder[0];
  const invRate = dist[dorder[1]] === 0 ? NaN : dist[dorder[0]] / dist[dorder[1]];
  const lastRqi = runs.rqi.xs[K];
  const rqiTarget = [0, 1, 2].reduce((b, j) => (Math.abs(dot(lastRqi, V[j])) > Math.abs(dot(lastRqi, V[b])) ? j : b), 0);

  const digitSeries = (run: Run, target: number, tie: boolean): [number, number][] =>
    run.xs.map((x, i) => {
      const s = tie ? Math.min(...V.map((v) => sinAngle(x, v))) : sinAngle(x, V[target]);
      return [i, r2(digits(s))];
    });
  const dPow = mounted ? digitSeries(runs.pow, powTarget, powTie) : [];
  const dInv = mounted ? digitSeries(runs.inv, invTarget, invTie) : [];
  const dRqi = mounted ? digitSeries(runs.rqi, rqiTarget, false) : [];
  const firstFull = (d: [number, number][]) => {
    const i = d.findIndex((p) => p[1] >= 14);
    return i < 0 ? `${tr('más de', 'more than')} ${K}` : String(i);
  };

  const trail = (run: Run) => run.xs.slice(0, k + 1).map((x) => project(matvec(transpose(Q), x)));
  const tPow = trail(runs.pow);
  const tInv = trail(runs.inv);
  const tRqi = trail(runs.rqi);

  const arcs = useMemo(() => {
    const out: Vec2[][] = [];
    for (const [i, j] of [
      [0, 1],
      [1, 2],
      [2, 0],
    ]) {
      const pts: Vec2[] = [];
      for (let t = 0; t <= 40; t++) {
        const th = (t / 40) * (Math.PI / 2);
        const c = E[i].map((a, q) => Math.cos(th) * a + Math.sin(th) * E[j][q]);
        pts.push(project(c));
      }
      out.push(pts);
    }
    return out;
  }, []);

  const status = locale === 'en' ? (powTie ? { tone: 'warn' as const, text: 'Two eigenvalues have equal magnitude: power iteration has no dominant eigenvector and does not converge (with $\\lambda_2 = -\\lambda_1$ it oscillates between two directions).' } : invTie ? { tone: 'warn' as const, text: '$\\sigma$ is equidistant from two eigenvalues: inverse iteration has no preference and does not converge.' } : dist[invTarget] < 1e-6 ? { tone: 'info' as const, text: '$\\sigma$ is (nearly) an eigenvalue: $\\mat{A} - \\sigma\\mat{I}$ is almost singular and yet one step yields the eigenvector. The system error points in the right direction.' } : null) : powTie
    ? { tone: 'warn' as const, text: 'Dos autovalores con el mismo módulo: la potencia no tiene un autovector dominante y no converge (con $\\lambda_2 = -\\lambda_1$ oscila entre dos direcciones).' }
    : invTie
      ? { tone: 'warn' as const, text: '$\\sigma$ equidista de dos autovalores: la iteración inversa no tiene preferencia y no converge.' }
      : dist[invTarget] < 1e-6
        ? { tone: 'info' as const, text: '$\\sigma$ es (casi) un autovalor: $\\mat{A} - \\sigma\\mat{I}$ es casi singular y, aun así, un solo paso da el autovector. El error del sistema va en la dirección buena.' }
        : null;

  const fmtRate = (r: number) => (Number.isFinite(r) ? `${num(r, 3)}  (${num(-Math.log10(Math.max(r, 1e-16)), 2)} ${tr('cifras/paso', 'digits/step')})` : '−');
  const label = (i: number) => `\\vb{v}_{${i + 1}}`;
  const R = 1.08;

  return (
    <Widget locale={locale}
      layout="bottom"
      onReset={() => {
        setLam([2, 1.8, 0.5]);
        setSigma(1.75);
        stepper.setPlaying(false);
        stepper.setStep(K);
      }}
      hint={tr("Pulsa reproducir y mira la carrera. Acerca $\\lambda_2$ a $\\lambda_1$, lleva $\\sigma$ junto a cualquier autovalor y compara cuántas cifras gana cada método por paso.", "Press play and watch the race. Bring $\\lambda_2$ near $\\lambda_1$, move $\\sigma$ near any eigenvalue and compare the digits each method gains per step.")}
      controls={
        <>
          <Slider label="$\lambda_1$" value={lam[0]} min={-3} max={3} step={0.05} onChange={(v) => setLam([v, lam[1], lam[2]])} format={(v) => num(v, 2)} />
          <Slider label="$\lambda_2$" value={lam[1]} min={-3} max={3} step={0.05} onChange={(v) => setLam([lam[0], v, lam[2]])} format={(v) => num(v, 2)} />
          <Slider label="$\lambda_3$" value={lam[2]} min={-3} max={3} step={0.05} onChange={(v) => setLam([lam[0], lam[1], v])} format={(v) => num(v, 2)} />
          <Slider label={tr("Desplazamiento $\\sigma$", "Shift $\\sigma$")} value={sigma} min={-3} max={3} step={0.01} onChange={setSigma} format={(v) => num(v, 2)} color={COL.inv} />
          <Player stepper={stepper} label={(s) => `k = ${s}`} />
        </>
      }
      readouts={!mounted ? <Readout label={tr("Calculando", "Computing")} value="…" /> :
        <>
          <Readout label={tr("Potencia: va a", "Power: tends to")} value={powTie ? tr("ninguno", "none") : `v${powTarget + 1} (λ = ${num(lam[powTarget], 2)})`} color={COL.pow} />
          <Readout label={tr("Potencia: factor $|\\lambda_{(2)}/\\lambda_{(1)}|$", "Power: factor $|\\lambda_{(2)}/\\lambda_{(1)}|$")} value={fmtRate(powRate)} />
          <Readout label={tr("Inversa: va a", "Inverse: tends to")} value={invTie ? tr("ninguno", "none") : `v${invTarget + 1} (λ = ${num(lam[invTarget], 2)})`} color={COL.inv} />
          <Readout label={tr("Inversa: factor $|\\lambda_J - \\sigma| / |\\lambda_K - \\sigma|$", "Inverse: factor $|\\lambda_J - \\sigma| / |\\lambda_K - \\sigma|$")} value={fmtRate(invRate)} />
          <Readout label={tr("Rayleigh: va a", "Rayleigh: tends to")} value={`v${rqiTarget + 1} (λ = ${num(lam[rqiTarget], 2)})`} color={COL.rqi} />
          <Readout label={`${tr('Cifras en', 'Digits at')} k = ${k}: ${tr('potencia · inversa · Rayleigh', 'power · inverse · Rayleigh')}`} value={`${num(dPow[k][1], 1)} · ${num(dInv[k][1], 1)} · ${num(dRqi[k][1], 1)}`} emphasis />
          <Readout label={tr("$\\rho(\\vb{x}_k)$: potencia · inversa · Rayleigh", "$\\rho(\\vb{x}_k)$: power · inverse · Rayleigh")} value={`${num(runs.pow.rho[k], 6)} · ${num(runs.inv.rho[k], 6)} · ${num(runs.rqi.rho[k], 6)}`} />
          <Readout label={tr("Pasos hasta 14 cifras: potencia · inversa · Rayleigh", "Steps to 14 digits: power · inverse · Rayleigh")} value={`${firstFull(dPow)} · ${firstFull(dInv)} · ${firstFull(dRqi)}`} />
          {status && (
            <Callout tone={status.tone}>
              <RichText text={status.text} />
            </Callout>
          )}
        </>
      }
    >
      <div style={{ display: 'grid', gridTemplateColumns: narrow ? 'minmax(0, 1fr)' : 'minmax(0, 0.85fr) minmax(0, 1.15fr)', gap: '0.75rem', alignItems: 'center' }}>
        <div style={{ minWidth: 0, maxWidth: narrow ? 330 : undefined, margin: narrow ? '0 auto' : undefined, width: '100%' }}>
          <Plot x={[-1.42, 1.42]} y={[-R, R]} ticks={false} grid={false} axes={false} ariaLabel={tr("Iterados sobre la esfera unidad, vista desde la dirección (1, 1, 1) de la base de autovectores", "Iterates on the unit sphere viewed from direction (1, 1, 1) of the eigenvector basis")}>
            <Parametric f={(t) => [Math.cos(t), Math.sin(t)]} t={[0, 2 * Math.PI]} color="var(--ink-3)" width={1} />
            {arcs.map((a, i) => (
              <Curve key={i} points={a} color="var(--ink-3)" width={1} dashed opacity={0.6} />
            ))}
            {[tPow, tInv, tRqi].map((t, i) => (
              <Curve key={`c${i}`} points={t} color={[COL.pow, COL.inv, COL.rqi][i]} width={1.6} opacity={0.75} />
            ))}
            {[0, 1, 2].map((i) => {
              const p = project(E[i]);
              return <PointMark key={`e${i}`} at={p} color="var(--ink)" r={4.5} hollow />;
            })}
            {[0, 1, 2].map((i) => {
              const p = project(E[i]);
              const off: Vec2 = i === 0 ? [0, -20] : i === 1 ? [30, 18] : [-30, 18];
              return <Label key={`l${i}`} at={p} tex={`${label(i)}\\;(${num(lam[i], 2).replace('−', '-')})`} offset={off} />;
            })}
            <PointMark at={tPow[tPow.length - 1]} color={COL.pow} r={5.5} />
            <PointMark at={tInv[tInv.length - 1]} color={COL.inv} r={5.5} />
            <PointMark at={tRqi[tRqi.length - 1]} color={COL.rqi} r={5.5} />
          </Plot>
        </div>
        <div style={{ minWidth: 0 }}>
          <LineChart
            height={narrow ? 220 : 270}
            marker={k}
            series={[
              { name: tr("potencia", "power"), points: dPow, color: COL.pow },
              { name: tr("inversa con σ", "inverse with σ"), points: dInv, color: COL.inv },
              { name: tr("cociente de Rayleigh", "Rayleigh quotient"), points: dRqi, color: COL.rqi },
            ]}
            x={{ label: tr("iteración k", "iteration k"), domain: [0, K] }}
            y={{ label: tr("cifras correctas del autovector", "correct eigenvector digits"), domain: [0, 16.5] }}
          />
        </div>
      </div>
      <div style={{ marginTop: '0.4rem' }}>
        <Legend
          items={[
            { label: tr('autovectores $\\vb{v}_i$ (vértices)', 'eigenvectors $\\vb{v}_i$ (vertices)'), color: 'var(--ink)', kind: 'dot' },
          ]}
        />
      </div>
    </Widget>
  );
}
