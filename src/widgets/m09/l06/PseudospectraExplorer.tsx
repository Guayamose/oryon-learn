import type { Locale } from '@/lib/i18n';
import { useCallback, useMemo, useState } from 'react';
import { Widget, Plot, Contours, Parametric, PointMark, Slider, Segmented, Readout, Legend, Callout, RichText, useNarrow, usePlot, rng, num, r2, type Vec2 } from '@/widgets/kit';
import { eigvalsComplex, sigminTriangular, svdJacobi, type C, type CMat, type Mat } from './lib';
import { useMounted } from './useMounted';

/*
  Interactivo 3 de m09-l06: pseudoespectros.
  Pregunta: ¿cuánto se mueven los autovalores al perturbar la matriz con ‖E‖ ≤ ε, y por qué depende de la matriz?
  Modelo explícito: cuatro matrices triangulares superiores n×n (n = 4, 8, 12):
    - normal: diag(d) con d equiespaciados en [−0.8, 0.8];
    - triangular: diag(d) + unos en la superdiagonal (mismos autovalores, no normal);
    - bloque de Jordan J_n(0);
    - Toeplitz triangular con unos en las dos primeras superdiagonales (símbolo z + z²).
  Curvas: niveles de σ_min(zI − A) = ε para ε = 10⁻¹, …, 10⁻¹² (fronteras de los ε-pseudoespectros), calculados
  con iteración inversa sobre (zI − A)ᴴ(zI − A). Puntos: autovalores de A + E para 160 perturbaciones complejas
  gaussianas con ‖E‖_F = ε (luego ‖E‖₂ ≤ ε), calculados con QR con desplazamientos de Wilkinson en float64.
*/

type Kind = 'normal' | 'tri' | 'jordan' | 'toeplitz';
const SAMPLES = 160;
const LEVELS = [-1, -2, -3, -4, -5, -6, -7, -8, -9, -10, -11, -12];

function build(kind: Kind, n: number): Mat {
  const d = Array.from({ length: n }, (_, i) => (n === 1 ? 0 : -0.8 + (1.6 * i) / (n - 1)));
  return Array.from({ length: n }, (_, i) =>
    Array.from({ length: n }, (_, j) => {
      if (kind === 'normal') return i === j ? d[i] : 0;
      if (kind === 'tri') return i === j ? d[i] : j === i + 1 ? 1 : 0;
      if (kind === 'jordan') return j === i + 1 ? 1 : 0;
      return j === i + 1 || j === i + 2 ? 1 : 0;
    }),
  );
}

/** autovectores de una triangular con diagonal distinta (sustitución hacia atrás), columnas normalizadas */
function triEigvecs(A: Mat): Mat {
  const n = A.length;
  const V: Mat = Array.from({ length: n }, () => new Array(n).fill(0));
  for (let k = 0; k < n; k++) {
    const lam = A[k][k];
    const v = new Array(n).fill(0);
    v[k] = 1;
    for (let i = k - 1; i >= 0; i--) {
      let s = 0;
      for (let j = i + 1; j <= k; j++) s += A[i][j] * v[j];
      v[i] = s / (lam - A[i][i]);
    }
    const nv = Math.hypot(...v);
    for (let i = 0; i < n; i++) V[i][k] = v[i] / nv;
  }
  return V;
}

const DOMAINS: Record<Kind, { x: [number, number]; y: [number, number] }> = {
  normal: { x: [-1.5, 1.5], y: [-1.1, 1.1] },
  tri: { x: [-1.5, 1.5], y: [-1.1, 1.1] },
  jordan: { x: [-1.5, 1.5], y: [-1.1, 1.1] },
  toeplitz: { x: [-1.6, 2.4], y: [-1.9, 1.9] },
};

export default function PseudospectraExplorer({ locale = 'es' }: { locale?: Locale }) {
  const tr = (es: string, en: string) => locale === 'en' ? en : es;
  const [kind, setKind] = useState<Kind>('jordan');
  const [n, setN] = useState(8);
  const [logEps, setLogEps] = useState(-6);
  const narrow = useNarrow();
  const mounted = useMounted();
  const eps = 10 ** logEps;

  const A = useMemo(() => build(kind, n), [kind, n]);
  const lam = useMemo(() => A.map((r, i) => r[i]), [A]);

  // σ_min(zI − A) en log10, con caché: las dos capas de curvas muestrean la misma rejilla
  const f = useMemo(() => {
    const cache = new Map<string, number>();
    return (x: number, y: number) => {
      const key = `${x.toFixed(6)},${y.toFixed(6)}`;
      let v = cache.get(key);
      if (v === undefined) {
        v = Math.log10(Math.max(1e-300, sigminTriangular(A, [x, y], 12)));
        cache.set(key, v);
      }
      return v;
    };
  }, [A]);
  const fStable = useCallback((x: number, y: number) => f(x, y), [f]);
  const selLevel = useMemo(() => [logEps], [logEps]);

  const cloud = useMemo(() => {
    if (!mounted) return { pts: [] as Vec2[], dmax: 0 };
    const g = rng(97 + n);
    const pts: Vec2[] = [];
    let dmax = 0;
    for (let s = 0; s < SAMPLES; s++) {
      const E: C[][] = Array.from({ length: n }, () => Array.from({ length: n }, () => [g.normal(), g.normal()] as C));
      const fro = Math.sqrt(E.reduce((acc, r) => acc + r.reduce((a, z) => a + z[0] * z[0] + z[1] * z[1], 0), 0));
      const M: CMat = A.map((r, i) => r.map((a, j) => [a + (eps * E[i][j][0]) / fro, (eps * E[i][j][1]) / fro] as C));
      for (const z of eigvalsComplex(M)) {
        pts.push([z[0], z[1]]);
        const d = Math.min(...lam.map((l) => Math.hypot(z[0] - l, z[1])));
        dmax = Math.max(dmax, d);
      }
    }
    return { pts, dmax };
  }, [A, lam, eps, n, mounted]);

  const kappaV = useMemo(() => {
    if (kind === 'normal') return 1;
    if (kind !== 'tri') return Infinity;
    const s = svdJacobi(triEigvecs(A));
    return s[0] / s[s.length - 1];
  }, [A, kind]);

  const dom = DOMAINS[kind];
  const bfBound = Number.isFinite(kappaV) ? kappaV * eps : Infinity;
  const defective = kind === 'jordan' || kind === 'toeplitz';
  const fmtE = (v: number) => (v === 0 ? '0' : v >= 0.01 && v < 1000 ? num(v, 3) : v.toExponential(1).replace('-', '−').replace('e+', 'e'));

  return (
    <Widget locale={locale}
      layout="side"
      onReset={() => {
        setKind('jordan');
        setN(8);
        setLogEps(-6);
      }}
      hint={tr("Mueve $\\varepsilon$ y compara las cuatro matrices. Las curvas son las fronteras de los $\\varepsilon$-pseudoespectros; la naranja, la del $\\varepsilon$ elegido. Los puntos son autovalores de $\\mat{A} + \\mat{E}$ con $\\|\\mat{E}\\| \\le \\varepsilon$.", "Move $\\varepsilon$ and compare the four matrices. Curves are boundaries of $\\varepsilon$-pseudospectra; orange is the selected $\\varepsilon$. Points are eigenvalues of $\\mat{A} + \\mat{E}$ with $\\|\\mat{E}\\| \\le \\varepsilon$.")}
      controls={
        <>
          <Segmented<Kind>
            label={tr("Matriz", "Matrix")}
            value={kind}
            onChange={setKind}
            options={[
              { value: 'normal', label: 'Normal' },
              { value: 'tri', label: 'Triangular' },
              { value: 'jordan', label: 'Jordan' },
              { value: 'toeplitz', label: 'Toeplitz' },
            ]}
          />
          <Segmented<'4' | '8' | '12'> label={tr("Tamaño $n$", "Size $n$")} value={String(n) as '4' | '8' | '12'} onChange={(v) => setN(Number(v))} options={[{ value: '4', label: '4' }, { value: '8', label: '8' }, { value: '12', label: '12' }]} />
          <Slider label="$\log_{10}\varepsilon$" value={logEps} min={-12} max={-1} step={0.25} onChange={setLogEps} format={(v) => num(v, 2)} color="var(--viz-2)" />
        </>
      }
      readouts={!mounted ? <Readout label={tr("Calculando", "Computing")} value="…" /> :
        <>
          <Readout label="$\varepsilon$" value={fmtE(eps)} />
          <Readout label={tr("Mayor desplazamiento observado", "Largest observed displacement")} value={fmtE(cloud.dmax)} color="var(--viz-1)" emphasis />
          <Readout label={tr("Desplazamiento / $\\varepsilon$", "Displacement / $\\varepsilon$")} value={fmtE(cloud.dmax / eps)} />
          <Readout label="Bauer-Fike: $\kappa_2(\mat{V})\,\varepsilon$" value={defective ? tr("no aplica", "not applicable") : fmtE(bfBound)} />
          <Readout label="$\kappa_2(\mat{V})$" value={defective ? '∞' : fmtE(kappaV)} />
          {defective && <Readout label={tr("Escala $\\varepsilon^{1/n}$", "Scale $\\varepsilon^{1/n}$")} value={fmtE(eps ** (1 / n))} />}
          {kind === 'normal' && (
            <Callout tone="good">
              <RichText text={tr("Normal: $\\sigma_\\varepsilon(\\mat{A})$ es la unión de discos de radio $\\varepsilon$ y ningún autovalor se mueve más que $\\varepsilon$.", "Normal: $\\sigma_\\varepsilon(\\mat{A})$ is the union of disks of radius $\\varepsilon$, and no eigenvalue moves more than $\\varepsilon$.")} />
            </Callout>
          )}
          {defective && (
            <Callout tone="warn">
              <RichText text={kind === 'jordan' ? tr('Un solo bloque de Jordan: una perturbación $\\varepsilon$ mueve los autovalores del orden de $\\varepsilon^{1/n}$.', 'A single Jordan block: an $\\varepsilon$ perturbation moves eigenvalues on the order of $\\varepsilon^{1/n}$.') : tr('Nilpotente de rango $n - 1$: también es un solo bloque de Jordan, pero sus pseudoespectros siguen la forma de la curva símbolo.', 'Nilpotent of rank $n - 1$: also a single Jordan block, but its pseudospectra follow the symbol curve.')} />
            </Callout>
          )}
        </>
      }
    >
      <div style={{ maxWidth: narrow ? 360 : undefined, margin: '0 auto' }}>
        <Plot x={dom.x} y={dom.y} ticks grid="major" ariaLabel={tr("Pseudoespectros y autovalores perturbados en el plano complejo", "Pseudospectra and perturbed eigenvalues in the complex plane")}>
          {mounted && <Contours f={fStable} levels={LEVELS} color="var(--ink-3)" width={0.8} resolution={narrow ? 70 : 90} />}
          {mounted && <Contours f={fStable} levels={selLevel} color="var(--viz-2)" width={2.4} resolution={narrow ? 70 : 90} />}
          {kind === 'toeplitz' && <Parametric f={(t) => [Math.cos(t) + Math.cos(2 * t), Math.sin(t) + Math.sin(2 * t)]} t={[0, 2 * Math.PI]} color="var(--ink-2)" width={1.2} dashed />}
          <Cloud pts={cloud.pts} />
          {lam.map((l, i) => (
            <PointMark key={`l${i}`} at={[l, 0]} color="var(--ink)" r={3.5} />
          ))}
        </Plot>
      </div>
      <div style={{ marginTop: '0.4rem' }}>
        <Legend
          items={[
            { label: tr('autovalores de $\\mat{A}$', 'eigenvalues of $\\mat{A}$'), color: 'var(--ink)', kind: 'dot' },
            { label: tr('autovalores de $\\mat{A} + \\mat{E}$', 'eigenvalues of $\\mat{A} + \\mat{E}$'), color: 'var(--viz-1)', kind: 'dot' },
            { label: `${tr('frontera de', 'boundary of')} $\\sigma_\\varepsilon$, $\\varepsilon = 10^{${String(logEps)}}$`, color: 'var(--viz-2)', kind: 'line' },
            { label: '$\\varepsilon = 10^{-1}, \\dots, 10^{-12}$', color: 'var(--ink-3)', kind: 'line' },
            ...(kind === 'toeplitz' ? [{ label: tr('curva símbolo $e^{i\\theta} + e^{2i\\theta}$', 'symbol curve $e^{i\\theta} + e^{2i\\theta}$'), color: 'var(--ink-2)', kind: 'dash' as const }] : []),
          ]}
        />
      </div>
    </Widget>
  );
}

function Cloud({ pts }: { pts: Vec2[] }) {
  const { sx, sy } = usePlot();
  return (
    <g>
      {pts.map((p, i) => (
        <circle key={i} cx={r2(sx(p[0]))} cy={r2(sy(p[1]))} r={1.7} fill="var(--viz-1)" opacity={0.55} />
      ))}
    </g>
  );
}
