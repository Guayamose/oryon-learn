import type { Locale } from '@/lib/i18n';
import { useMemo, useState } from 'react';
import { Widget, Plot, Curve, Segment, Draggable, Label, Slider, Segmented, Toggle, Readout, Legend, Callout, RichText, LineChart, useNarrow, num, fmtCount, ROLE, type Vec2 } from '@/widgets/kit';
import { cgDiag, residualPoly, cgBound, cgBoundIters, poissonEigs } from './lib';
import { IC0_EIGS, SAS_EIGS } from './data';

/*
  Interactivo 2 de m09-l07: diseña el espectro y mira converger a CG.
  Pregunta: ¿qué decide de verdad cuántas iteraciones necesita CG? ¿κ o la forma del espectro?
  Modelo: CG sobre A = diag(λ_1, ..., λ_n), b con todas las componentes iguales a 1 en la base de autovectores, x₀ = 0.
  Arriba, los autovalores en escala logarítmica y el polinomio residual R_k(λ) de la iteración k (e_k = R_k(A) e_0,
  R_k(0) = 1): CG coloca sus raíces sobre los grupos. Abajo, ‖e_k‖_A/‖e_0‖_A frente a la cota 2((√κ−1)/(√κ+1))^k.
  Datos: grupos, repartido (nodos de Chebyshev) y atípicos son modelos explícitos; «Poisson» usa los autovalores exactos de la matriz de 5
  puntos en una malla 24 × 24, y los espectros precondicionado (IC(0)) y mal escalado salen de la celda de la lección
  que genera data.ts.
*/

type Mode = 'grupos' | 'repartido' | 'atipicos' | 'poisson';
type Prec = 'ninguno' | 'jacobi' | 'ic0';

const XMIN = -3.3;
const XMAX = 4.6;
const PER_CLUSTER = 12;
const POISSON = poissonEigs(24);
const DEFAULT_CENTERS = [0, 1.5, 3, 3.6, 2.2];
const DEFAULT_OUT = [2, 3, 3.5, 4];

const log10 = (v: number) => Math.log(v) / Math.LN10;

export default function CgSpectrumDesigner({ locale = 'es' }: { locale?: Locale }) {
  const tr = (es: string, en: string) => locale === 'en' ? en : es;
  const narrow = useNarrow();
  const [mode, setMode] = useState<Mode>('grupos');
  const [k, setK] = useState(3);
  const [centers, setCenters] = useState<number[]>(DEFAULT_CENTERS);
  const [spread, setSpread] = useState(0.01);
  const [logKappa, setLogKappa] = useState(2.5);
  const [nOut, setNOut] = useState(3);
  const [outs, setOuts] = useState<number[]>(DEFAULT_OUT);
  const [prec, setPrec] = useState<Prec>('ninguno');
  const [scaled, setScaled] = useState(false);
  const [step, setStep] = useState(6);

  const lams = useMemo(() => {
    if (mode === 'grupos') {
      const out: number[] = [];
      for (let c = 0; c < k; c++)
        for (let i = 0; i < PER_CLUSTER; i++) out.push(10 ** (centers[c] + spread * (2 * (i / (PER_CLUSTER - 1)) - 1)));
      return out;
    }
    if (mode === 'repartido') {
      // 500 autovalores en los nodos de Chebyshev de [1, κ]: llenan el intervalo y se apiñan en los extremos
      const kap = 10 ** logKappa;
      return Array.from({ length: 500 }, (_, i) => (kap + 1) / 2 - ((kap - 1) / 2) * Math.cos((Math.PI * (i + 0.5)) / 500));
    }
    if (mode === 'atipicos') {
      const base = Array.from({ length: 200 }, (_, i) => 1 + i / 199);
      return base.concat(outs.slice(0, nOut).map((o) => 10 ** o));
    }
    // Poisson 24 × 24
    if (prec === 'ic0') return IC0_EIGS; // IC(0) de S A S es S L: el espectro precondicionado no cambia
    if (prec === 'jacobi') return POISSON.map((l) => l / 4); // D^{-1/2} (S A S) D^{-1/2} = A / 4 con o sin S
    return scaled ? SAS_EIGS : POISSON;
  }, [mode, k, centers, spread, logKappa, nOut, outs, prec, scaled]);

  const run = useMemo(() => cgDiag(lams, 600, 1e-8, 1e-13), [lams]);
  const lmin = Math.min(...lams);
  const lmax = Math.max(...lams);
  const kappa = lmax / lmin;
  const boundIt = cgBoundIters(kappa);
  const kShow = Math.min(step, run.alphas.length);

  // polinomio residual R_k(λ) en escala logarítmica, partido donde se sale de [−1.3, 1.3]
  const polySegs = useMemo(() => {
    const segs: Vec2[][] = [];
    let cur: Vec2[] = [];
    for (let i = 0; i <= 500; i++) {
      const x = XMIN + ((XMAX - XMIN) * i) / 500;
      const y = residualPoly(run, kShow, 10 ** x);
      if (Math.abs(y) <= 1.3) cur.push([x, y]);
      else if (cur.length) {
        cur.push([x, Math.sign(y) * 1.3]);
        segs.push(cur);
        cur = [];
      }
    }
    if (cur.length) segs.push(cur);
    return segs;
  }, [run, kShow]);

  const maxOnSpec = useMemo(() => lams.reduce((m, l) => Math.max(m, Math.abs(residualPoly(run, kShow, l))), 0), [lams, run, kShow]);

  const nIter = run.errA.length - 1;
  const xMax = Math.max(10, Math.min(600, Math.max(nIter, run.iters ?? 0) + 2));
  const series = [
    { name: 'CG: ‖e_k‖_A / ‖e_0‖_A', points: run.errA.map((e, i) => [i, Math.max(e, 1e-13)] as [number, number]), color: ROLE.u },
    {
      name: tr("cota 2((√κ−1)/(√κ+1))^k", "bound 2((√κ−1)/(√κ+1))^k"),
      points: Array.from({ length: 61 }, (_, j) => {
        const it = (xMax * j) / 60;
        return [it, Math.max(1e-13, Math.min(2, cgBound(kappa, it)))] as [number, number];
      }),
      color: 'var(--ink-2)',
      dashed: true,
    },
  ];

  const reset = () => {
    setMode('grupos');
    setK(3);
    setCenters(DEFAULT_CENTERS);
    setSpread(0.01);
    setLogKappa(2.5);
    setNOut(3);
    setOuts(DEFAULT_OUT);
    setPrec('ninguno');
    setScaled(false);
    setStep(6);
  };

  const handleY = -0.9;
  const ticks = [-3, -2, -1, 0, 1, 2, 3, 4];
  const supTex = (e: number) => (e === 0 ? '1' : e === 1 ? '10' : `10^{${e}}`);

  const status = (() => {
    if (locale === 'en') {
      if (run.iters === null) return { tone: 'warn' as const, text: `CG does not reach $10^{-8}$ in 600 iterations; the $\\sqrt{\\kappa}$ bound requires ${boundIt}. Try a preconditioner.` };
      if (run.iters * 4 < boundIt) return { tone: 'good' as const, text: `CG needs ${run.iters} iterations; the $\\sqrt{\\kappa}$ bound predicts ${boundIt}. Spectrum shape matters more than $\\kappa$.` };
      if (run.iters >= 0.9 * boundIt) return { tone: 'info' as const, text: `CG needs ${run.iters} iterations and the bound predicts ${boundIt}: with the spectrum spread across the interval, the $\\sqrt{\\kappa}$ bound is nearly right.` };
      return { tone: 'info' as const, text: `CG needs ${run.iters} iterations and the $\\sqrt{\\kappa}$ bound predicts ${boundIt}.` };
    }
    if (run.iters === null) return { tone: 'warn' as const, text: `CG no llega a $10^{-8}$ en 600 iteraciones; la cota en $\\sqrt{\\kappa}$ pide ${boundIt}. Prueba un precondicionador.` };
    if (run.iters * 4 < boundIt) return { tone: 'good' as const, text: `CG necesita ${run.iters} iteraciones; la cota en $\\sqrt{\\kappa}$ predice ${boundIt}. La forma del espectro importa más que $\\kappa$.` };
    if (run.iters >= 0.9 * boundIt) return { tone: 'info' as const, text: `CG necesita ${run.iters} iteraciones y la cota predice ${boundIt}: con el espectro repartido por todo el intervalo, la cota en $\\sqrt{\\kappa}$ casi acierta.` };
    return { tone: 'info' as const, text: `CG necesita ${run.iters} iteraciones y la cota en $\\sqrt{\\kappa}$ predice ${boundIt}.` };
  })();

  return (
    <Widget locale={locale}
      layout="bottom"
      onReset={reset}
      hint={tr("Arrastra los tiradores de los grupos (o de los atípicos) y mueve el paso $k$: el polinomio residual pone sus raíces donde están los autovalores.", "Drag the cluster (or outlier) handles and move step $k$: the residual polynomial places its roots where the eigenvalues are.")}
      controls={
        <>
          <Segmented
            label={tr("Espectro", "Spectrum")}
            value={mode}
            options={[
              { value: 'grupos', label: tr("Grupos", "Clusters") },
              { value: 'repartido', label: tr("Repartido", "Spread") },
              { value: 'atipicos', label: tr("Atípicos", "Outliers") },
              { value: 'poisson', label: 'Poisson 2D' },
            ]}
            onChange={(m) => {
              setMode(m);
              setStep(m === 'grupos' ? 2 * k : m === 'atipicos' ? 4 : 6);
            }}
          />
          {mode === 'grupos' && (
            <>
              <Slider label={tr("Número de grupos", "Number of clusters")} value={k} min={1} max={5} step={1} onChange={(v) => { setK(v); setStep(2 * v); }} format={(v) => String(v)} />
              <Slider label={tr("Anchura de cada grupo (décadas)", "Width of each cluster (decades)")} value={spread} min={0} max={0.5} step={0.01} onChange={setSpread} format={(v) => `± ${num(v, 2)}`} />
            </>
          )}
          {mode === 'repartido' && <Slider label={tr("$\\kappa$ (500 autovalores en los nodos de Chebyshev de $[1, \\kappa]$)", "$\\kappa$ (500 eigenvalues at Chebyshev nodes of $[1, \\kappa]$)")} value={logKappa} min={1} max={3} step={0.1} onChange={setLogKappa} format={(v) => fmtCount(10 ** v)} />}
          {mode === 'atipicos' && <Slider label={tr("Atípicos sobre 200 autovalores en $[1, 2]$", "Outliers above 200 eigenvalues in $[1, 2]$")} value={nOut} min={0} max={4} step={1} onChange={setNOut} format={(v) => String(v)} />}
          {mode === 'poisson' && (
            <>
              <Segmented
                label={tr("Precondicionador", "Preconditioner")}
                value={prec}
                options={[
                  { value: 'ninguno', label: tr("Ninguno", "None") },
                  { value: 'jacobi', label: 'Jacobi' },
                  { value: 'ic0', label: 'IC(0)' },
                ]}
                onChange={setPrec}
              />
              <Toggle label={tr("Matriz mal escalada $\\mat{S}\\mat{A}\\mat{S}$", "Poorly scaled matrix $\\mat{S}\\mat{A}\\mat{S}$")} checked={scaled} onChange={setScaled} />
            </>
          )}
          <Slider label={tr("Paso $k$ del polinomio", "Polynomial step $k$")} value={kShow} min={0} max={Math.max(1, Math.min(60, run.alphas.length))} step={1} onChange={setStep} format={(v) => String(v)} />
        </>
      }
      readouts={
        <>
          <Readout label={tr("$n$ autovalores", "$n$ eigenvalues")} value={String(lams.length)} />
          <Readout label="$\kappa = \lambda_{\max}/\lambda_{\min}$" value={kappa < 1e4 ? num(kappa, 1) : kappa.toExponential(2).replace('e+', '·10^')} />
          <Readout label={tr("CG: iteraciones hasta $10^{-8}$", "CG: iterations to $10^{-8}$")} value={run.iters === null ? tr("más de 600", "more than 600") : String(run.iters)} color={ROLE.u} emphasis />
          <Readout label={tr("Cota en $\\sqrt{\\kappa}$: iteraciones", "$\\sqrt{\\kappa}$ bound: iterations")} value={String(boundIt)} />
          <Readout label="$\max_i \abs{R_k(\lambda_i)}$" value={maxOnSpec < 1e-3 ? maxOnSpec.toExponential(1) : num(maxOnSpec, 3)} />
          {status && (
            <Callout tone={status.tone}>
              <RichText text={status.text} />
            </Callout>
          )}
        </>
      }
    >
      <Plot x={[XMIN, XMAX]} y={[-1.45, 1.35]} equal={false} height={narrow ? 210 : 250} grid={false} axes={false} ticks={false} ariaLabel={tr("Autovalores en escala logarítmica y polinomio residual de CG", "Eigenvalues on a log scale and CG residual polynomial")}>
        {ticks.map((t) => (
          <g key={t}>
            <Segment from={[t, -1.3]} to={[t, 1.3]} color="var(--viz-grid)" width={1} />
            <Label at={[t, -1.3]} tex={supTex(t)} offset={[-8, 2]} size={11} />
          </g>
        ))}
        <Segment from={[XMIN, 0]} to={[XMAX, 0]} color="var(--viz-axis)" width={1.25} />
        <Segment from={[XMIN, 1]} to={[XMAX, 1]} color="var(--viz-grid)" width={1} dashed />
        {polySegs.map((s, i) => (
          <Curve key={i} points={s} color={ROLE.w} width={2} />
        ))}
        {lams.map((l, i) => (
          <Segment key={i} from={[log10(l), -0.13]} to={[log10(l), 0.13]} color={ROLE.u} width={2} opacity={0.85} />
        ))}
        {mode === 'grupos' &&
          centers.slice(0, k).map((c, i) => (
            <Draggable
              key={i}
              value={[c, handleY]}
              onChange={(p) => setCenters((cs) => cs.map((v, j) => (j === i ? Math.max(-3, Math.min(4.3, Math.round(p[0] * 20) / 20)) : v)))}
              constrain={(p) => [p[0], handleY]}
              color={ROLE.u}
              r={7}
              name={`${tr('centro del grupo', 'cluster center')} ${i + 1}`}
            />
          ))}
        {mode === 'atipicos' &&
          outs.slice(0, nOut).map((c, i) => (
            <Draggable
              key={i}
              value={[c, handleY]}
              onChange={(p) => setOuts((cs) => cs.map((v, j) => (j === i ? Math.max(0.5, Math.min(4.3, Math.round(p[0] * 20) / 20)) : v)))}
              constrain={(p) => [p[0], handleY]}
              color={ROLE.v}
              r={7}
              name={`${tr('autovalor atípico', 'outlier eigenvalue')} ${i + 1}`}
            />
          ))}
        <Label at={[XMIN, 1.3]} tex={`R_{${kShow}}(\\lambda)`} offset={[4, -2]} size={12} color={ROLE.w} />
      </Plot>
      <Legend
        items={[
          { label: tr('autovalores $\\lambda_i$ (escala logarítmica)', 'eigenvalues $\\lambda_i$ (log scale)'), color: ROLE.u, kind: 'line' },
          { label: `${tr('polinomio residual', 'residual polynomial')} $R_k(\\lambda)$, $R_k(0) = 1$`, color: ROLE.w, kind: 'line' },
        ]}
      />
      <div style={{ marginTop: '0.5rem' }}>
        <LineChart
          series={series}
          height={narrow ? 210 : 240}
          marker={kShow}
          x={{ label: tr("iteración k", "iteration k"), domain: [0, xMax] }}
          y={{ label: tr("error relativo en norma A", "relative error in A-norm"), log: true, domain: [1e-12, 2] }}
        />
      </div>
    </Widget>
  );
}
