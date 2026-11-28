import { useMemo, useState } from 'react';
import { Widget, Segmented, Slider, Readout, Callout, RichText, Legend } from '@/widgets/kit';
import {
  useNarrow,
  useWidth,
  num,
  pct,
  sn,
  Frame,
  SvgText,
  scaleOf,
  linearTicks,
  panelTitle,
  pathOf,
  fTrue,
  sample1D,
  boost1D,
  evalStages,
  type LossCfg,
  type LossKind,
} from './lib';

/*
  Interactivo 2 de m11-l17: qué ve el árbol con cada pérdida.
  Pregunta: ¿qué pseudo-residuos recibe el árbol con L2, L1, Huber y cuantil, y por qué unas pérdidas son robustas?
  Modelo explícito (lo describe el pie de figura): n = 80, x ~ U[0, 1], y = f(x) + 0.25 ε, y con probabilidad 0.12
  cada punto se contamina sumándole 2.5 + 1.5 U (semilla 5: salen 9 contaminados). Gradient boosting con ν = 0.1 y árboles de
  profundidad 2. El lector elige la pérdida (y τ) y la iteración m; arriba ve F_m frente a f y al objetivo
  poblacional de la pérdida (f + c, con c calculado exactamente para este modelo de ruido); abajo, los residuos
  brutos, los pseudo-residuos que verá el árbol m+1, la partición que este elige y, por hoja, la media de los
  pseudo-residuos (lo que predice el árbol) frente al valor óptimo γ que realmente se suma.
*/

const SIG = 0.25;
const POUT = 0.12;
const DATA = sample1D(5, 80, SIG, POUT);
const NU = 0.1;
const DEPTH = 2;
const MMAX = 150;
const GRID = 201;
const TGRID = Float64Array.from({ length: GRID }, (_, j) => j / (GRID - 1));

/** Φ(x) con la aproximación de erf de Abramowitz y Stegun 7.1.26 (error absoluto < 1.5e-7). */
function normCdf(x: number): number {
  const z = Math.abs(x) / Math.SQRT2;
  const t = 1 / (1 + 0.3275911 * z);
  const y = 1 - ((((1.061405429 * t - 1.453152027) * t + 1.421413741) * t - 0.284496736) * t + 0.254829592) * t * Math.exp(-z * z);
  return x >= 0 ? 0.5 * (1 + y) : 0.5 * (1 - y);
}

/** Función de distribución del ruido e = y − f(x): mezcla 0.88·N(0, σ²) + 0.12·(N(0, σ²) + 2.5 + 1.5U). */
function noiseCdf(c: number): number {
  let s = 0;
  const K = 200;
  for (let k = 0; k < K; k++) s += normCdf((c - 2.5 - (1.5 * (k + 0.5)) / K) / SIG);
  return (1 - POUT) * normCdf(c / SIG) + (POUT * s) / K;
}

/** Cuantil τ del ruido por bisección: el objetivo poblacional de la pérdida pinball es f(x) + c_τ. */
function noiseQuantile(tau: number): number {
  let lo = -3;
  let hi = 6;
  for (let it = 0; it < 60; it++) {
    const mid = (lo + hi) / 2;
    if (noiseCdf(mid) < tau) lo = mid;
    else hi = mid;
  }
  return (lo + hi) / 2;
}

const LOSS_LABEL: Record<LossKind, string> = { l2: 'L2', l1: 'L1', huber: 'Huber', quantile: 'Cuantil' };

export default function LossGallery({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const lossLabels: Record<LossKind, string> = en ? { l2: 'L2', l1: 'L1', huber: 'Huber', quantile: 'Quantile' } : LOSS_LABEL;
  const narrow = useNarrow();
  const [ref, w] = useWidth<HTMLDivElement>(640, 260);
  const [kind, setKind] = useState<LossKind>('l2');
  const [tau, setTau] = useState(0.9);
  const [alpha, setAlpha] = useState(0.9);
  const [m, setM] = useState(40);
  const cfg: LossCfg = useMemo(() => ({ kind, tau, alpha }), [kind, tau, alpha]);

  const run = useMemo(() => boost1D(DATA, cfg, NU, DEPTH, MMAX), [cfg]);
  const curves = useMemo(() => evalStages(run, NU, TGRID, MMAX), [run]);
  const target = useMemo(() => {
    if (kind === 'l2') return POUT * 3.25; // media del ruido: 0.12 · E[2.5 + 1.5U]
    if (kind === 'l1') return noiseQuantile(0.5);
    if (kind === 'quantile') return noiseQuantile(tau);
    return NaN;
  }, [kind, tau]);

  const stage = run.stages[m];
  const tree = stage.tree;
  const Fm = curves[m];
  const n = DATA.x.length;
  let below = 0;
  for (let i = 0; i < n; i++) if (DATA.y[i] < stage.F[i]) below++;
  let nOut = 0;
  let clipped = 0;
  let clippedOut = 0;
  for (let i = 0; i < n; i++) {
    const big = Math.abs(DATA.y[i] - stage.F[i]) > stage.delta;
    if (DATA.outlier[i]) nOut++;
    if (big) clipped++;
    if (big && DATA.outlier[i]) clippedOut++;
  }
  let shift = 0;
  for (let j = 0; j < GRID; j++) shift += (Fm[j] - fTrue(TGRID[j])) / GRID;

  const W = Math.max(260, w);
  const mg = { l: 34, r: 10, t: 10, b: 24 };
  const H1 = narrow ? 240 : 270;
  const H2 = narrow ? 190 : 210;
  const sx = scaleOf(0, 1, mg.l, W - mg.r);
  const sy1 = scaleOf(-1.4, 4.4, H1 - mg.b, mg.t);
  const resid = Array.from(DATA.y, (y, i) => y - stage.F[i]);
  const lo2 = Math.min(-1.2, ...resid) - 0.15;
  const hi2 = Math.max(1.2, ...resid) + 0.15;
  const sy2 = scaleOf(lo2, hi2, H2 - mg.b, mg.t);

  const curve = (F: ArrayLike<number>, off = 0) => pathOf(Array.from({ length: GRID }, (_, j) => [sx(TGRID[j]), sy1(F[j] + off)]));
  const fArr = Array.from(TGRID, (t) => fTrue(t));
  const seg = (L: { lo: number; hi: number }, v: number) => `M${sx(Math.max(0, L.lo))},${sy2(v)}L${sx(Math.min(1, L.hi))},${sy2(v)}`;

  const reset = () => {
    setKind('l2');
    setTau(0.9);
    setAlpha(0.9);
    setM(40);
  };

  const text: Record<LossKind, string> = {
    l2: (en ? "With L2 the pseudo-residual is the entire residual: outliers contribute arrows of 3 or 4 units and the tree chases them. $F_m$ targets the conditional mean, shifted upward by contamination." : "Con L2 el pseudo-residuo es el residuo entero: los outliers aportan flechas de 3 o 4 unidades y el árbol las persigue. $F_m$ apunta a la media condicional, que está desplazada hacia arriba por la contaminación."),
    l1: (en ? "With L1 the tree sees only signs: an outlier weighs as much as any point above. The leaf adds the median residual (amber), not the mean sign (teal), in $y$ units." : "Con L1 el árbol solo ve signos: un outlier pesa lo mismo que cualquier punto que quede por encima. La hoja no suma la media de los signos (aguamarina) sino la mediana de los residuos (ámbar), en unidades de $y$."),
    huber:
      clippedOut < nOut
        ? (en ? `Only ${clippedOut} of ${nOut} contaminated points fall outside $\\pm\\delta_m$ (dashed lines): with $\\alpha = ${num(alpha, 2)}$ the threshold falls among outliers, and those inside push with their full residual as in L2. Try lowering $\\alpha$.` : `Solo ${clippedOut} de los ${nOut} contaminados quedan fuera de $\\pm\\delta_m$ (líneas discontinuas): con $\\alpha = ${num(alpha, 2)}$ el umbral cae entre los outliers, y los que quedan dentro empujan con todo su residuo, como en L2. Prueba a bajar $\\alpha$.`)
        : (en ? `All ${nOut} contaminated points fall outside $\\pm\\delta_m$ (dashed lines) and push only by $\\pm\\delta_m$, as in L1; normal points are treated as in L2.` : `Los ${nOut} contaminados quedan fuera de $\\pm\\delta_m$ (líneas discontinuas) y empujan solo con $\\pm\\delta_m$, como en L1; los puntos normales se tratan como en L2.`),
    quantile: (en ? `With quantile loss the tree sees only two values, $\\tau$ and $\\tau - 1$. The fit stabilizes when fraction $\\tau$ of points lies below $F_m$.` : `Con la pérdida cuantil el árbol ve solo dos valores, $\\tau$ y $\\tau - 1$. El ajuste se estabiliza cuando una fracción $\\tau$ de los puntos queda por debajo de $F_m$.`),
  };

  return (
    <Widget
      onReset={reset}
      hint={en ? "Change the loss at the same iteration $m$ and inspect the lower panel: it is all the next tree knows about the data." : "Cambia de pérdida con la misma iteración $m$ y mira el panel de abajo: es todo lo que el árbol siguiente sabe de los datos."}
      controls={
        <>
          <Segmented
            label={en ? "Loss" : "Pérdida"}
            value={kind}
            onChange={setKind}
            options={(['l2', 'l1', 'huber', 'quantile'] as LossKind[]).map((k) => ({ value: k, label: lossLabels[k] }))}
          />
          {kind === 'huber' && <Slider label={en ? "Quantile $\\alpha$ setting $\\delta$" : "Cuantil $\\alpha$ que fija $\\delta$"} value={alpha} min={0.5} max={0.95} step={0.05} onChange={setAlpha} format={(v) => num(v, 2)} />}
          {kind === 'quantile' && <Slider label={en ? "Quantile $\\tau$" : "Cuantil $\\tau$"} value={tau} min={0.05} max={0.95} step={0.05} onChange={setTau} format={(v) => num(v, 2)} />}
          <Slider label={en ? "Iteration $m$" : "Iteración $m$"} value={m} min={0} max={MMAX} step={1} onChange={setM} format={(v) => String(v)} />
        </>
      }
      readouts={
        <>
          <Readout label={en ? "Mean training loss" : "Pérdida media de entrenamiento"} value={num(stage.loss, 4)} />
          {kind === 'huber' && <Readout label={en ? "$\\delta_m$ ($\\alpha$ quantile of $\\lvert y_i - F_m(x_i) \\rvert$)" : "$\\delta_m$ (cuantil $\\alpha$ de $\\lvert y_i - F_m(x_i) \\rvert$)"} value={num(stage.delta, 3)} color="var(--viz-7)" />}
          {kind === 'huber' && <Readout label={en ? "Clipped residuals (contaminated among them)" : "Residuos recortados (de ellos, contaminados)"} value={`${clipped} (${clippedOut} ${en ? 'of' : 'de'} ${nOut})`} />}
          <Readout label={en ? "Points below $F_m$" : "Puntos por debajo de $F_m$"} value={`${below} ${en ? 'of' : 'de'} ${n} (${pct(below / n, 0)})`} emphasis={kind === 'quantile' || kind === 'l1'} />
          <Readout label={en ? "Mean shift $\\overline{F_m - f}$" : "Desplazamiento medio $\\overline{F_m - f}$"} value={sn(shift, 3)} color="var(--viz-2)" emphasis />
          {Number.isFinite(target) && <Readout label={en ? "Population shift $c$" : "Desplazamiento poblacional $c$"} value={sn(target, 3)} />}
          <Callout tone={kind === 'l2' || (kind === 'huber' && clippedOut < nOut) ? 'warn' : 'good'}>
            <RichText text={text[kind]} />
          </Callout>
        </>
      }
    >
      <div ref={ref} style={{ minWidth: 0 }}>
        <div style={panelTitle}>
          <RichText text={en ? `Data (hollow: contaminated), $F_m$ with ${lossLabels[kind]} loss${kind === 'quantile' ? ` and $\\tau = ${num(tau, 2)}$` : ''}` : `Datos (huecos: contaminados), $F_m$ con pérdida ${lossLabels[kind]}${kind === 'quantile' ? ` y $\\tau = ${num(tau, 2)}$` : ''}`} />
        </div>
        <Frame width={W} height={H1} m={mg} sx={sx} sy={sy1} xTicks={linearTicks(0, 1, 5)} yTicks={linearTicks(-1, 4, 5)} ariaLabel={en ? "Contaminated data and gradient boosting fit" : "Datos contaminados y ajuste de gradient boosting"}>
          <path d={curve(fArr)} fill="none" stroke="var(--ink-2)" strokeWidth={1.6} strokeDasharray="5 4" />
          {Number.isFinite(target) && <path d={curve(fArr, target)} fill="none" stroke="var(--ink-3)" strokeWidth={1.4} />}
          {Array.from(DATA.x, (xi, i) =>
            DATA.outlier[i] ? (
              <circle key={i} cx={sx(xi)} cy={sy1(DATA.y[i])} r={4} fill="none" stroke="var(--viz-1)" strokeWidth={1.8} />
            ) : (
              <circle key={i} cx={sx(xi)} cy={sy1(DATA.y[i])} r={3.2} fill="var(--viz-1)" stroke="var(--viz-surface)" strokeWidth={1} />
            ),
          )}
          <path d={curve(Fm)} fill="none" stroke="var(--viz-2)" strokeWidth={2.6} />
        </Frame>
        <div style={{ ...panelTitle, marginTop: '0.4rem' }}>
          <RichText text={(en ? `What tree $m + 1$ receives: pseudo-residuals $r_i$ (red) versus residuals $y_i - F_m(x_i)$ (gray)` : `Lo que recibe el árbol $m + 1$: pseudo-residuos $r_i$ (rojo) frente a residuos $y_i - F_m(x_i)$ (gris)`)} />
        </div>
        <Frame width={W} height={H2} m={mg} sx={sx} sy={sy2} xTicks={linearTicks(0, 1, 5)} yTicks={linearTicks(lo2, hi2, 4)} ariaLabel={en ? "Residuals, pseudo-residuals and leaf values" : "Residuos, pseudo-residuos y valores de hoja"}>
          <line x1={sx(0)} x2={sx(1)} y1={sy2(0)} y2={sy2(0)} stroke="var(--viz-axis)" strokeWidth={1} />
          {kind === 'huber' && (
            <>
              <line x1={sx(0)} x2={sx(1)} y1={sy2(stage.delta)} y2={sy2(stage.delta)} stroke="var(--viz-7)" strokeWidth={1.2} strokeDasharray="5 4" />
              <line x1={sx(0)} x2={sx(1)} y1={sy2(-stage.delta)} y2={sy2(-stage.delta)} stroke="var(--viz-7)" strokeWidth={1.2} strokeDasharray="5 4" />
            </>
          )}
          {tree.slice(1).map((L, k) => (
            <line key={`c${k}`} x1={sx(L.lo)} x2={sx(L.lo)} y1={mg.t} y2={H2 - mg.b} stroke="var(--ink-3)" strokeWidth={1} strokeDasharray="2 3" />
          ))}
          {Array.from(DATA.x, (xi, i) => (
            <circle key={`u${i}`} cx={sx(xi)} cy={sy2(resid[i])} r={2.6} fill="var(--ink-3)" opacity={0.55} />
          ))}
          {Array.from(DATA.x, (xi, i) => (
            <g key={`r${i}`}>
              <line x1={sx(xi)} x2={sx(xi)} y1={sy2(0)} y2={sy2(stage.r[i])} stroke="var(--viz-8)" strokeWidth={1.4} opacity={0.8} />
              <circle cx={sx(xi)} cy={sy2(stage.r[i])} r={2.3} fill="var(--viz-8)" />
            </g>
          ))}
          {tree.map((L, k) => (
            <g key={`l${k}`}>
              <path d={seg(L, L.mean)} stroke="var(--viz-3)" strokeWidth={2.4} fill="none" />
              <path d={seg(L, L.gamma)} stroke="var(--viz-4)" strokeWidth={2.6} strokeDasharray={kind === 'l2' ? '6 5' : undefined} fill="none" />
            </g>
          ))}
          {kind === 'huber' && (
            <SvgText x={W - mg.r - 4} y={sy2(stage.delta) - 4} anchor="end" size={10} color="var(--viz-7)">
              +δ
            </SvgText>
          )}
        </Frame>
      </div>
      <Legend
        items={[
          { label: en ? 'data point (hollow: contaminated)' : 'dato (hueco: contaminado)', color: 'var(--viz-1)', kind: 'dot' },
          { label: en ? 'truth $f$' : 'verdad $f$', color: 'var(--ink-2)', kind: 'dash' },
          ...(Number.isFinite(target) ? [{ label: en ? 'population target $f + c$' : 'objetivo poblacional $f + c$', color: 'var(--ink-3)', kind: 'line' as const }] : []),
          { label: '$F_m$', color: 'var(--viz-2)', kind: 'line' },
          { label: en ? 'residual $y_i - F_m(x_i)$' : 'residuo $y_i - F_m(x_i)$', color: 'var(--ink-3)', kind: 'dot' },
          { label: en ? 'pseudo-residual $r_i$' : 'pseudo-residuo $r_i$', color: 'var(--viz-8)', kind: 'line' },
          { label: en ? 'mean $r_i$ in leaf (tree)' : 'media de $r_i$ en la hoja (árbol)', color: 'var(--viz-3)', kind: 'line' },
          { label: en ? 'optimal leaf value $\\gamma$' : 'valor óptimo $\\gamma$ de la hoja', color: 'var(--viz-4)', kind: kind === 'l2' ? 'dash' : 'line' },
        ]}
      />
    </Widget>
  );
}
