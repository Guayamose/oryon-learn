import { useMemo, useState } from 'react';
import { Widget, Slider, Segmented, Readout, Button, Callout, RichText, useNarrow } from '@/widgets/kit';
import LogChart from './LogChart';
import {
  U53,
  cgs,
  mgs,
  cgs2,
  householderQR,
  formQ,
  triuR,
  applyQt,
  backSolve,
  matmul,
  transpose,
  eye,
  norm2,
  normalEq,
  cholesky,
  normalGen,
  zeros,
  sci,
  pow10,
  type Mat,
  type QRPair,
  ClientOnly,
} from './lib';

/*
  Interactivo 2 de m09-l05: pérdida de ortogonalidad frente a κ.
  Pregunta: ¿cuánto se aleja de ser ortogonal la Q que calcula cada algoritmo, y de qué depende?
  Modelo explícito: A = U diag(σ) Vᵀ de 60 × 15, con U, V ortonormales aleatorias (semilla elegible) y σ en
  progresión geométrica de 1 a 1/κ. Para 33 valores de κ entre 1 y 10¹⁶ se calcula en doble precisión
  (la de JavaScript, igual que float64) la QR por CGS, MGS, CGS2 y Householder, y se mide
  ‖I − QᵀQ‖₂, ‖A − QR‖₂/‖A‖₂ o el error de x en un problema de mínimos cuadrados con residuo nulo.
  El lector mueve κ y lee las pendientes: uκ² (CGS), uκ (MGS), u (CGS2 y Householder); la reconstrucción es
  buena para todos; en mínimos cuadrados, MGS con Q̂ᵀb pierde, MGS sobre [A b] no.
*/

const M = 60;
const N = 15;
const EXPS = Array.from({ length: 33 }, (_, i) => i * 0.5);

type Metric = 'orto' | 'recon' | 'ls';
const COL = { cgs: 'var(--viz-8)', mgs: 'var(--viz-2)', cgs2: 'var(--viz-3)', hh: 'var(--viz-1)', mgsa: 'var(--viz-7)', ne: 'var(--viz-5)' };

function orthonormal(m: number, n: number, g: () => number): Mat {
  const G = Array.from({ length: m }, () => Array.from({ length: n }, () => g()));
  return formQ(householderQR(G));
}

function buildData(seed: number) {
  const g = normalGen(seed);
  const U = orthonormal(M, N, g);
  const V = orthonormal(N, N, g);
  const xTrue = Array.from({ length: N }, () => g());
  const I = eye(N);
  const rows: { e: number; orto: Record<string, number>; recon: Record<string, number>; ls: Record<string, number> }[] = [];
  for (const e of EXPS) {
    const s = Array.from({ length: N }, (_, i) => 10 ** ((-e * i) / (N - 1)));
    const US = U.map((r) => r.map((v, j) => v * s[j]));
    const A = matmul(US, transpose(V));
    const nA = s[0];
    const b = A.map((r) => r.reduce((acc, v, j) => acc + v * xTrue[j], 0));
    const h = householderQR(A);
    const res: Record<string, QRPair> = { cgs: cgs(A), mgs: mgs(A), cgs2: cgs2(A), hh: { Q: formQ(h), R: triuR(h) } };
    const orto: Record<string, number> = {};
    const recon: Record<string, number> = {};
    for (const [k, { Q, R }] of Object.entries(res)) {
      const QtQ = matmul(transpose(Q), Q);
      orto[k] = norm2(QtQ.map((r, i) => r.map((v, j) => I[i][j] - v)));
      const QR = matmul(Q, R);
      recon[k] = norm2(A.map((r, i) => r.map((v, j) => v - QR[i][j]))) / nA;
    }
    const err = (x: number[]) => {
      let d = 0;
      let t = 0;
      for (let i = 0; i < N; i++) {
        d += (x[i] - xTrue[i]) ** 2;
        t += xTrue[i] ** 2;
      }
      return Math.sqrt(d / t);
    };
    const qtb = (Q: Mat) => Q[0].map((_, j) => Q.reduce((acc, r, i) => acc + r[j] * b[i], 0));
    const ls: Record<string, number> = {};
    ls.cgs = err(backSolve(res.cgs.R, qtb(res.cgs.Q)));
    ls.mgs = err(backSolve(res.mgs.R, qtb(res.mgs.Q)));
    ls.cgs2 = err(backSolve(res.cgs2.R, qtb(res.cgs2.Q)));
    ls.hh = err(backSolve(res.hh.R, applyQt(h, b).slice(0, N)));
    const Ra = mgs(A.map((r, i) => [...r, b[i]])).R;
    ls.mgsa = err(
      backSolve(
        Ra.slice(0, N).map((r) => r.slice(0, N)),
        Ra.slice(0, N).map((r) => r[N]),
      ),
    );
    const { G, h: hv } = normalEq(A, b);
    const L = cholesky(G);
    if (L) {
      const n = N;
      const z = new Array(n).fill(0);
      for (let i = 0; i < n; i++) {
        let t = hv[i];
        for (let j = 0; j < i; j++) t -= L[i][j] * z[j];
        z[i] = t / L[i][i];
      }
      const Lt = zeros(n, n).map((r, i) => r.map((_, j) => L[j][i]));
      ls.ne = err(backSolve(Lt, z));
    } else ls.ne = NaN;
    rows.push({ e, orto, recon, ls });
  }
  return rows;
}

function OrthogonalityLossInner({ locale }: { locale: 'es' | 'en' }) {
  const english = locale === 'en';
  const [seed, setSeed] = useState(11);
  const [le, setLe] = useState(8);
  const [metric, setMetric] = useState<Metric>('orto');
  const narrow = useNarrow();
  const rows = useMemo(() => buildData(seed), [seed]);
  const at = rows.reduce((best, r) => (Math.abs(r.e - le) < Math.abs(best.e - le) ? r : best), rows[0]);
  const kap = 10 ** le;
  const pts = (key: string) => rows.map((r) => [10 ** r.e, Math.max(r[metric][key], 1e-18)] as [number, number]);
  const guide = (f: (k: number) => number) => rows.map((r) => [10 ** r.e, f(10 ** r.e)] as [number, number]);

  const series =
    metric === 'ls'
      ? [
          { name: 'CGS, Q̂ᵀb', points: pts('cgs'), color: COL.cgs },
          { name: 'MGS, Q̂ᵀb', points: pts('mgs'), color: COL.mgs },
          { name: english ? 'MGS on [A b]' : 'MGS sobre [A b]', points: pts('mgsa'), color: COL.mgsa },
          { name: 'CGS2', points: pts('cgs2'), color: COL.cgs2 },
          { name: 'Householder', points: pts('hh'), color: COL.hh },
          { name: english ? 'normal equations' : 'ecuaciones normales', points: rows.map((r) => [10 ** r.e, r.ls.ne] as [number, number]), color: COL.ne },
          { name: english ? 'uκ and uκ²' : 'uκ y uκ²', points: guide((k) => U53 * k), color: 'var(--ink-3)', kind: 'dash' as const },
          { name: ' ', points: guide((k) => U53 * k * k), color: 'var(--ink-3)', kind: 'dash' as const },
        ]
      : [
          { name: 'CGS', points: pts('cgs'), color: COL.cgs },
          { name: 'MGS', points: pts('mgs'), color: COL.mgs },
          { name: 'CGS2', points: pts('cgs2'), color: COL.cgs2 },
          { name: 'Householder', points: pts('hh'), color: COL.hh },
          ...(metric === 'orto'
            ? [
                { name: english ? 'uκ² and uκ' : 'uκ² y uκ', points: guide((k) => U53 * k * k), color: 'var(--ink-3)', kind: 'dash' as const },
                { name: ' ', points: guide((k) => U53 * k), color: 'var(--ink-3)', kind: 'dash' as const },
              ]
            : []),
        ];

  const ylab = metric === 'orto' ? '‖I − QᵀQ‖₂' : metric === 'recon' ? '‖A − QR‖₂ / ‖A‖₂' : '‖x̂ − x‖ / ‖x‖';
  const v = at[metric];
  const fmt = (t: number) => (Number.isNaN(t) ? (english ? 'Cholesky fails' : 'Cholesky falla') : sci(t));
  const cgsDigits = Math.floor(-Math.log10(v.cgs));
  const cgsText = v.cgs >= 0.1 ? 'ya no es ortogonal en ninguna cifra' : `solo conserva ${cgsDigits} cifra${cgsDigits === 1 ? '' : 's'} de ortogonalidad`;
  const msg = english
    ? metric === 'orto'
      ? at.e >= 7
        ? `With $\\kappa = ${pow10(at.e).replace('×', '\\times')}$ the CGS $\\mat{Q}$ ${v.cgs >= 0.1 ? 'is no longer orthogonal to any digit' : `retains only ${cgsDigits} orthogonality digit${cgsDigits === 1 ? '' : 's'}`}; MGS has lost about ${Math.max(0, Math.round(Math.log10(v.mgs / U53)))} of its 16 digits; CGS2 and Householder remain at the $u$ level.`
        : 'All four start at the $u$ level. Increase $\\kappa$: CGS separates with slope 2 on the log scale, MGS with slope 1.'
      : metric === 'recon'
        ? 'The residual $\\mat{A} - \\mat{Q}\\mat{R}$ is of order $u$ for all four, regardless of $\\kappa$: Gram-Schmidt fails in orthogonality, not reconstruction.'
        : 'With zero residual, a backward-stable algorithm gives error of order $u\\kappa$. MGS with $\\hat{\\mat{Q}}\\T\\vb{b}$ moves toward $u\\kappa^2$ and beyond; applied to $[\\mat{A}\\ \\vb{b}]$ it behaves like Householder.'
    : metric === 'orto'
      ? at.e >= 7
        ? `Con $\\kappa = ${pow10(at.e).replace('×', '\\times')}$ la $\\mat{Q}$ de CGS ${cgsText}; la de MGS ha perdido unas ${Math.max(0, Math.round(Math.log10(v.mgs / U53)))} de sus 16 cifras; CGS2 y Householder siguen al nivel de $u$.`
        : 'Las cuatro empiezan al nivel de $u$. Sube $\\kappa$: CGS se separa con pendiente 2 en la escala logarítmica, MGS con pendiente 1.'
      : metric === 'recon'
        ? 'El residuo $\\mat{A} - \\mat{Q}\\mat{R}$ es del orden de $u$ para los cuatro, sea cual sea $\\kappa$: Gram-Schmidt no falla en la reconstrucción, falla en la ortogonalidad.'
        : 'Con residuo nulo, un algoritmo estable hacia atrás da un error del orden de $u\\kappa$. MGS con $\\hat{\\mat{Q}}\\T\\vb{b}$ se va hacia $u\\kappa^2$ y más allá; aplicado a $[\\mat{A}\\ \\vb{b}]$ se comporta como Householder.';

  return (
    <Widget
      layout="bottom"
      locale={locale}
      onReset={() => {
        setSeed(11);
        setLe(8);
        setMetric('orto');
      }}
      hint={english ? 'Move κ and change the metric. Dashed lines are the guides uκ² and uκ (and u at the floor).' : 'Mueve κ y cambia de medida. Las rectas discontinuas son las guías uκ² y uκ (y u en el suelo).'}
      controls={
        <>
          <Segmented
            label={english ? 'Metric' : 'Medida'}
            value={metric}
            options={[
              { value: 'orto', label: english ? 'Orthogonality' : 'Ortogonalidad' },
              { value: 'recon', label: english ? 'Reconstruction' : 'Reconstrucción' },
              { value: 'ls', label: english ? 'Least squares' : 'Mínimos cuadrados' },
            ]}
            onChange={(m) => setMetric(m as Metric)}
          />
          <Slider label={english ? 'Condition number $\\kappa_2(\\mat{A})$' : 'Número de condición $\\kappa_2(\\mat{A})$'} value={le} min={0} max={16} step={0.5} onChange={setLe} format={(t) => pow10(t)} />
          <Button onClick={() => setSeed((s) => s + 1)}>{english ? 'Another random matrix' : 'Otra matriz aleatoria'}</Button>
        </>
      }
      readouts={
        <>
          <Readout label="CGS" value={fmt(v.cgs)} color={COL.cgs} />
          <Readout label="MGS" value={fmt(v.mgs)} color={COL.mgs} />
          {metric === 'ls' && <Readout label={english ? 'MGS on $[\\mat{A}\\ \\vb{b}]$' : 'MGS sobre $[\\mat{A}\\ \\vb{b}]$'} value={fmt(v.mgsa)} color={COL.mgsa} />}
          <Readout label="CGS2" value={fmt(v.cgs2)} color={COL.cgs2} />
          <Readout label="Householder" value={fmt(v.hh)} color={COL.hh} emphasis />
          {metric === 'ls' && <Readout label={english ? 'Normal equations' : 'Ecuaciones normales'} value={fmt(v.ne)} color={COL.ne} />}
          <Readout label="$u\kappa$ · $u\kappa^2$" value={`${sci(U53 * kap)} · ${sci(U53 * kap * kap)}`} />
          <Callout tone={metric === 'orto' && at.e >= 7 ? 'warn' : 'info'}>
            <RichText text={msg} />
          </Callout>
        </>
      }
    >
      <LogChart
        height={narrow ? 280 : 340}
        ariaLabel={english ? 'Error metric versus condition number, log-log scale' : 'Medida de error frente al número de condición, escala log-log'}
        x={{ domain: [1, 1e16], label: 'κ₂(A)', log: true }}
        y={{ domain: metric === 'ls' ? [1e-17, 1e3] : [1e-17, 1e1], label: ylab, step: 2 }}
        marker={kap}
        series={series}
        rules={[{ at: U53, dir: 'h', label: 'u ≈ 1.1 × 10⁻¹⁶' }]}
      />
      <div style={{ font: '0.78rem var(--font-sans)', color: 'var(--ink-3)', marginTop: '0.3rem' }}>
        <RichText text={english ? `$\\mat{A} = \\mat{U}\\diag(\\sigma)\\mat{V}\\T$ of ${M} × ${N}, $\\sigma_i$ from 1 to $1/\\kappa$ in geometric progression. Seed ${seed}.` : `$\\mat{A} = \\mat{U}\\diag(\\sigma)\\mat{V}\\T$ de ${M} × ${N}, $\\sigma_i$ de 1 a $1/\\kappa$ en progresión geométrica. Semilla ${seed}.`} />
      </div>
    </Widget>
  );
}

export default function OrthogonalityLoss({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  return (
    <ClientOnly minHeight={640}>
      <OrthogonalityLossInner locale={locale} />
    </ClientOnly>
  );
}
