import type { Locale } from '@/lib/i18n';
import { useWidgetLocale } from '@/widgets/kit/locale';
import { useEffect, useMemo, useState } from 'react';
import { Widget, Slider, Toggle, Button, Readout, Legend, RichText, Callout } from '@/widgets/kit';
import {
  Frame,
  SvgText,
  useNarrow,
  useWidth,
  rng,
  panelTitle,
  twoCols,
  scaleOf,
  linearTicks,
  linePath,
  histDensity,
  symEigvals,
  gram,
  gramRows,
  mpDensity,
  mpEdges,
  mpQuantile,
  sig,
  fix,
} from './lib';

/*
  Interactivo 2 de m04-l24: el ruido parece estructura.
  Pregunta: si todos los autovalores verdaderos de Σ valen 1, ¿qué autovalores tiene la covarianza muestral cuando la
  dimensión d es comparable al número de datos n?
  n = 400 datos gaussianos con Σ = I y d = γn. Izquierda: histograma de los autovalores de Σ̂ = ZᵀZ/n frente a la
  densidad de Marchenko-Pastur y la recta x = 1 de los verdaderos. Derecha: el «gráfico de sedimentación» de PCA
  (autovalores ordenados) junto a los cuantiles de Marchenko-Pastur y la verdad plana. Con γ = 0.5 los autovalores van
  de 0.09 a 2.9 y las primeras componentes «explican» mucha más varianza de la que les toca: puro ruido.
*/

const N = 400;

interface Result {
  key: string;
  eig: Float64Array; // d autovalores ascendentes (con d − n ceros si d > n)
  d: number;
}

function simulate(g: number, seed: number): Omit<Result, 'key'> {
  const d = Math.max(2, Math.round(g * N));
  const r = rng(9001 + seed * 101 + d);
  const Z = new Float64Array(N * d);
  for (let i = 0; i < Z.length; i++) Z[i] = r.normal();
  if (d <= N) return { eig: symEigvals(gram(Z, N, d), d), d };
  const nz = symEigvals(gramRows(Z, N, d), N);
  const eig = new Float64Array(d);
  eig.set(nz, d - N);
  return { eig, d };
}

/** Cuantil q de la ley de los autovalores de ZᵀZ/n (d×d) con γ = d/n, incluido el átomo en 0 si γ > 1. */
function quantileAll(g: number, q: number): number {
  if (g <= 1) return mpQuantile(g, q);
  const atom = 1 - 1 / g;
  if (q <= atom) return 0;
  // los no nulos: γ · MP(1/γ)
  return g * mpQuantile(1 / g, (q - atom) / (1 - atom));
}

export default function NoiseLooksLikeStructure({ locale: localeOverride }: { locale?: Locale } = {}) {
  const en = useWidgetLocale(localeOverride) === 'en';
  const narrow = useNarrow();
  const [g, setG] = useState(0.5);
  const [seed, setSeed] = useState(1);
  const [showMP, setShowMP] = useState(true);
  const [res, setRes] = useState<Result | null>(null);
  const [refA, wA] = useWidth<HTMLDivElement>(440, 240);
  const [refB, wB] = useWidth<HTMLDivElement>(320, 220);
  const key = `${g}-${seed}`;

  useEffect(() => {
    if (res?.key === key) return;
    const id = window.setTimeout(() => setRes({ key, ...simulate(g, seed) }), 40);
    return () => window.clearTimeout(id);
  }, [key, res, g, seed]);

  const ready = res?.key === key ? res : null;
  const [lm, lp] = mpEdges(g);
  const xMax = Math.max(1.6, Math.ceil(lp * 1.12 * 2) / 2);

  const curve = useMemo(() => {
    const xs: number[] = [];
    const ys: number[] = [];
    const K = 400;
    for (let i = 0; i <= K; i++) {
      const x = lm + ((lp - lm) * i) / K;
      xs.push(x);
      ys.push(mpDensity(x, g));
    }
    return { xs, ys };
  }, [g, lm, lp]);
  const peak = useMemo(() => {
    let m = 0;
    for (let i = 0; i < curve.xs.length; i++) if (curve.xs[i] > lm + 0.04 * (lp - lm) + 0.01) m = Math.max(m, curve.ys[i]);
    return m;
  }, [curve, lm, lp]);
  const yMax = Math.min(3, Math.max(0.8, peak * 1.2));

  const BINS = Math.max(20, Math.min(48, Math.round((ready?.d ?? 200) / 6)));
  const nonzero = useMemo(() => (ready ? ready.eig.filter((x) => x > 1e-9) : null), [ready]);
  const hist = useMemo(() => (nonzero && ready ? histDensity(nonzero, 0, xMax, BINS, ready.d) : null), [nonzero, ready, xMax]);

  // estadísticos
  const stats = useMemo(() => {
    if (!ready || !nonzero) return null;
    const d = ready.d;
    const e = ready.eig;
    const lmax = e[d - 1];
    const lmin = nonzero[0];
    let tot = 0;
    for (let i = 0; i < d; i++) tot += e[i];
    const k = Math.max(1, Math.ceil(0.1 * d));
    let top = 0;
    for (let i = 0; i < k; i++) top += e[d - 1 - i];
    return { lmax, lmin, cond: lmax / lmin, topFrac: top / tot, k };
  }, [ready, nonzero]);

  // gráfico de sedimentación: autovalores en orden decreciente y cuantiles teóricos
  const scree = useMemo(() => {
    if (!ready) return null;
    const d = ready.d;
    const idx = Array.from({ length: d }, (_, i) => (i + 0.5) / d);
    const emp = Array.from({ length: d }, (_, i) => ready.eig[d - 1 - i]);
    return { idx, emp };
  }, [ready]);
  const screeTheory = useMemo(() => {
    const ps = Array.from({ length: 101 }, (_, i) => 0.0025 + (0.995 * i) / 100);
    return { ps, qs: ps.map((p) => quantileAll(g, 1 - p)) };
  }, [g]);

  /* ---------- panel A ---------- */
  const hA = narrow ? 240 : 300;
  const mA = { l: 36, r: 10, t: 14, b: 34 };
  const sxA = scaleOf(0, xMax, mA.l, wA - mA.r);
  const syA = scaleOf(0, yMax, hA - mA.b, mA.t);

  /* ---------- panel B ---------- */
  const hB = narrow ? 220 : 300;
  const mB = { l: 36, r: 10, t: 14, b: 34 };
  const sxB = scaleOf(0, 1, mB.l, wB - mB.r);
  const syB = scaleOf(0, xMax, hB - mB.b, mB.t);

  const atom = g > 1 ? 1 - 1 / g : 0;
  const d = Math.max(2, Math.round(g * N));

  const reset = () => {
    setG(0.5);
    setShowMP(true);
  };

  return (
    <Widget locale={localeOverride}
      layout="bottom"
      onReset={reset}
      hint={en ? "All true eigenvalues are 1 (vertical line). Move $\\gamma = d/n$ and observe the sample covariance eigenvalues spread, and how a pure-noise scree plot “finds” dominant components." : "Todos los autovalores verdaderos valen 1 (la recta vertical). Mueve $\\gamma = d/n$ y mira cuánto se dispersan los de la covarianza muestral, y cómo el gráfico de sedimentación de puro ruido «encuentra» componentes dominantes."}
      controls={
        <>
          <Slider label={en ? "Ratio $\\gamma = d/n$" : "Cociente $\\gamma = d/n$"} value={g} min={0.05} max={2} step={0.05} onChange={setG} format={(v) => fix(v, 2)} />
          <Toggle label={en ? "Show Marchenko–Pastur" : "Mostrar Marchenko-Pastur"} checked={showMP} onChange={setShowMP} />
          <Button onClick={() => setSeed((s) => s + 1)}>{en ? "New sample" : "Otra muestra"}</Button>
        </>
      }
      readouts={
        <>
          <Readout label={en ? "Data and dimension" : "Datos y dimensión"} value={`n = ${N}, d = ${d}`} />
          <Readout label={en ? "Largest eigenvalue; edge $(1 + \\sqrt\\gamma)^2$" : "Mayor autovalor; borde $(1 + \\sqrt\\gamma)^2$"} value={stats ? `${fix(stats.lmax, 3)};  ${fix(lp, 3)}` : '…'} emphasis color="var(--viz-1)" />
          <Readout label={en ? "Smallest nonzero; edge $(1 - \\sqrt\\gamma)^2$" : "Menor no nulo; borde $(1 - \\sqrt\\gamma)^2$"} value={stats ? `${fix(stats.lmin, 3)};  ${fix(lm, 3)}` : '…'} />
          <Readout label={en ? "Condition number (true value: 1)" : "Número de condición (verdadero: 1)"} value={stats ? sig(stats.cond, 3) : '…'} />
          <Readout label={`${en ? "Variance explained by top 10%" : "Varianza «explicada» por el 10 % superior"} (${stats ? stats.k : '…'} ${en ? "components" : "componentes"})`} value={stats ? `${fix(100 * stats.topFrac, 1)} % (${en ? "truth" : "verdad"}: 10 %)` : '…'} />
          {g > 1 && (
            <Callout tone="info">
              <RichText text={en ? `With $d > n$, $\\hat{\\mat{\\Sigma}}$ has rank $n$: there are $d - n = ${d - N}$ zero eigenvalues, a mass $1 - 1/\\gamma = ${fix(atom, 2)}$ at 0.` : `Con $d > n$, $\\hat{\\mat{\\Sigma}}$ tiene rango $n$: hay $d - n = ${d - N}$ autovalores nulos, una masa $1 - 1/\\gamma = ${fix(atom, 2)}$ en el 0.`} />
            </Callout>
          )}
          {g > 0.85 && g < 1.2 && (
            <Callout tone="warn">
              <RichText text={en ? "Near $\\gamma = 1$ the lower edge reaches 0: $\\hat{\\mat{\\Sigma}}$ is nearly singular and its inverse explodes. This is the double-descent peak." : "Cerca de $\\gamma = 1$ el borde inferior toca el 0: $\\hat{\\mat{\\Sigma}}$ está casi singular y su inversa explota. Es el pico del double descent."} />
            </Callout>
          )}
        </>
      }
    >
      <div style={twoCols(narrow, 1.25)}>
        <div style={{ minWidth: 0 }}>
          <div style={panelTitle}>
            <RichText text={en ? "Eigenvalues of sample covariance $\\hat{\\mat{\\Sigma}}$ with $\\mat{\\Sigma} = \\mat{I}$" : "Autovalores de la covarianza muestral $\\hat{\\mat{\\Sigma}}$ con $\\mat{\\Sigma} = \\mat{I}$"} />
          </div>
          <div ref={refA} style={{ minWidth: 0 }}>
            <Frame width={wA} height={hA} m={mA} sx={sxA} sy={syA} xTicks={linearTicks(0, xMax, 6)} yTicks={linearTicks(0, yMax, 4)} xLabel={en ? "eigenvalue" : "autovalor"} ariaLabel={en ? "Sample covariance eigenvalue histogram versus Marchenko–Pastur" : "Histograma de autovalores de la covarianza muestral frente a Marchenko-Pastur"}>
              {hist &&
                hist.dens.map((dv, k) => {
                  const x0 = sxA(k * hist.w);
                  const x1 = sxA((k + 1) * hist.w);
                  const top = Math.max(mA.t - 2, syA(dv));
                  return dv > 0 ? <rect key={k} x={x0 + 0.4} y={top} width={Math.max(0.5, x1 - x0 - 0.8)} height={Math.max(0, syA(0) - top)} fill="var(--viz-1)" opacity={0.7} /> : null;
                })}
              {showMP && <path d={linePath(curve.xs, curve.ys, sxA, syA)} fill="none" stroke="var(--ink-2)" strokeWidth={2} />}
              {showMP &&
                [lm, lp].map((x, i) => (
                  <line key={i} x1={sxA(x)} x2={sxA(x)} y1={mA.t} y2={hA - mA.b} stroke="var(--ink-3)" strokeWidth={1.2} strokeDasharray="4 4" />
                ))}
              <line x1={sxA(1)} x2={sxA(1)} y1={mA.t} y2={hA - mA.b} stroke="var(--viz-2)" strokeWidth={2.2} />
              <SvgText x={sxA(1) + 5} y={mA.t + 12} color="var(--viz-2)">{en ? "truth: all equal 1" : "\n                verdad: todos valen 1\n              "}</SvgText>
              {g > 1 && (
                <g>
                  <line x1={sxA(0) + 3} x2={sxA(0) + 3} y1={hA - mA.b} y2={mA.t + 30} stroke="var(--viz-5)" strokeWidth={3} />
                  <SvgText x={sxA(0) + 9} y={mA.t + 40} color="var(--viz-5)">
                    {`${en ? "atom at 0" : "átomo en 0"}: ${fix(atom, 2)}`}
                  </SvgText>
                </g>
              )}
              {!ready && (
                <SvgText x={(mA.l + wA - mA.r) / 2} y={hA / 2} anchor="middle" color="var(--ink-3)">{en ? "calculating…" : "\n                  calculando…\n                "}</SvgText>
              )}
            </Frame>
          </div>
          <div style={{ marginTop: '0.3rem' }}>
            <Legend
              items={[
                { label: (en ? "eigenvalues of $\\hat{\\mat{\\Sigma}}$" : 'autovalores de $\\hat{\\mat{\\Sigma}}$'), color: 'var(--viz-1)', kind: 'area' },
                { label: (en ? "true (all 1)" : 'verdaderos (todos 1)'), color: 'var(--viz-2)', kind: 'line' },
                ...(showMP
                  ? [
                      { label: 'Marchenko-Pastur', color: 'var(--ink-2)', kind: 'line' as const },
                      { label: (en ? "edges $(1 \\pm \\sqrt\\gamma)^2$" : 'bordes $(1 \\pm \\sqrt\\gamma)^2$'), color: 'var(--ink-3)', kind: 'dash' as const },
                    ]
                  : []),
              ]}
            />
          </div>
        </div>
        <div style={{ minWidth: 0 }}>
          <div style={panelTitle}>
            <RichText text={en ? "Scree plot: ordered eigenvalues" : "Gráfico de sedimentación: autovalores ordenados"} />
          </div>
          <div ref={refB} style={{ minWidth: 0 }}>
            <Frame
              width={wB}
              height={hB}
              m={mB}
              sx={sxB}
              sy={syB}
              xTicks={[0, 0.25, 0.5, 0.75, 1].map((v) => ({ v, label: `${Math.round(v * 100)} %` }))}
              yTicks={linearTicks(0, xMax, 5)}
              xLabel={en ? "position i/d (largest to smallest)" : "posición i/d (de mayor a menor)"}
              ariaLabel={en ? "Eigenvalues sorted largest to smallest versus Marchenko–Pastur quantiles" : "Autovalores ordenados de mayor a menor frente a los cuantiles de Marchenko-Pastur"}
            >
              <line x1={sxB(0)} x2={sxB(1)} y1={syB(1)} y2={syB(1)} stroke="var(--viz-2)" strokeWidth={2.2} />
              {scree && <path d={linePath(scree.idx, scree.emp, sxB, syB)} fill="none" stroke="var(--viz-1)" strokeWidth={3.2} opacity={0.75} />}
              {showMP && <path d={linePath(screeTheory.ps, screeTheory.qs, sxB, syB)} fill="none" stroke="var(--ink)" strokeWidth={1.5} strokeDasharray="5 4" />}
              {scree && <circle cx={sxB(scree.idx[0])} cy={syB(scree.emp[0])} r={4} fill="var(--viz-1)" stroke="var(--viz-surface)" strokeWidth={1.5} />}
              {scree && (
                <SvgText x={sxB(scree.idx[0]) + 8} y={syB(scree.emp[0]) + 4} color="var(--viz-1)">
                  {`${en ? "first component" : "«primera componente»"}: ${fix(scree.emp[0], 2)}`}
                </SvgText>
              )}
            </Frame>
          </div>
          <div style={{ marginTop: '0.3rem' }}>
            <Legend
              items={[
                { label: (en ? "eigenvalues of $\\hat{\\mat{\\Sigma}}$, largest to smallest" : 'autovalores de $\\hat{\\mat{\\Sigma}}$, de mayor a menor'), color: 'var(--viz-1)', kind: 'line' },
                { label: (en ? "flat truth" : 'verdad plana'), color: 'var(--viz-2)', kind: 'line' },
                ...(showMP ? [{ label: (en ? "Marchenko–Pastur quantiles" : 'cuantiles de Marchenko-Pastur'), color: 'var(--ink)', kind: 'dash' as const }] : []),
              ]}
            />
          </div>
        </div>
      </div>
    </Widget>
  );
}
