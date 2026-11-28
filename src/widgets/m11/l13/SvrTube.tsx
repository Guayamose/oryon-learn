import { useMemo, useState } from 'react';
import { Widget, Slider, Readout, Callout, RichText, Legend, LineChart } from '@/widgets/kit';
import { useNarrow, useWidth, useMounted, makeRng, gram, rbf, fitSVR, r2, num, pct, fmtPow, sn, panelTitle, TXT, type P2 } from './lib';

/*
  Interactivo 5 de m11-l13 (añadido al diseño): el tubo de la regresión con vectores soporte.
  Pregunta: ¿qué puntos determinan la SVR y cómo actúan ε, C y γ?
  El lector mueve ε, C y γ y ve la función ajustada, el tubo f ± ε y la clasificación de cada punto según su
  coeficiente dual βᵢ = αᵢ − αᵢ*: dentro del tubo (βᵢ = 0, no cuentan), sobre el borde (0 < |βᵢ| < C) o fuera
  (|βᵢ| = C). Debajo, el número de vectores soporte frente a ε con C y γ actuales.
  Descubre que solo los puntos en el borde o fuera del tubo entran en la solución, que ensanchar el tubo la vuelve
  más dispersa, que C limita cuánto tira cada punto atípico y que γ fija la escala de la curva.
  Datos: modelo explícito y = sin(1.5x) + ruido N(0, 0.2²) con x uniforme en [−3, 3] (40 puntos, semilla fija);
  la SVR se resuelve aquí con el SMO de LIBSVM sobre las 2n variables (α, α*).
*/

const XR: [number, number] = [-3.2, 3.2];
const YR: [number, number] = [-2, 2];
const N = 40;
const INIT = { eps: 0.2, lc: 1, lg: -0.3 };
const truth = (x: number) => Math.sin(1.5 * x);

function makeData() {
  const g = makeRng(31);
  const xs: number[] = [];
  const ys: number[] = [];
  for (let i = 0; i < N; i++) {
    const x = -3 + 6 * g.uniform();
    xs.push(x);
    ys.push(truth(x) + 0.2 * g.normal());
  }
  // un punto atípico para ver el efecto de C
  xs.push(0.6);
  ys.push(-1.4);
  return { xs, ys };
}

export default function SvrTube({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const narrow = useNarrow();
  const [ref, w] = useWidth<HTMLDivElement>(620, 260);
  const mounted = useMounted();
  const [eps, setEps] = useState(INIT.eps);
  const [lc, setLc] = useState(INIT.lc);
  const [lg, setLg] = useState(INIT.lg);
  const data = useMemo(makeData, []);
  const n = data.xs.length;
  const P = useMemo(() => data.xs.map((x) => [x, 0] as P2), [data]);
  const g = 10 ** lg;
  const C = 10 ** lc;
  const K = useMemo(() => gram(P, (a, b) => rbf(a, b, g)), [P, g]);
  const model = useMemo(() => fitSVR(K, data.ys, C, eps), [K, data, C, eps]);
  const f = (x: number) => {
    let s = model.b;
    for (let i = 0; i < n; i++) if (model.beta[i] !== 0) s += model.beta[i] * Math.exp(-g * (data.xs[i] - x) ** 2);
    return s;
  };
  const tolB = 1e-6 * C;
  const cat = data.xs.map((_, i) => {
    const b = Math.abs(model.beta[i]);
    return b <= tolB ? 'in' : b >= C - tolB ? 'out' : 'edge';
  });
  const nIn = cat.filter((c) => c === 'in').length;
  const nEdge = cat.filter((c) => c === 'edge').length;
  const nOut = cat.filter((c) => c === 'out').length;
  const sumBeta = Array.from(model.beta).reduce((s, v) => s + v, 0);
  let se = 0;
  const M = 200;
  for (let k = 0; k <= M; k++) {
    const x = -3 + (6 * k) / M;
    se += (f(x) - truth(x)) ** 2;
  }
  const rmse = Math.sqrt(se / (M + 1));

  const sweep = useMemo(() => {
    const out: [number, number][] = [];
    for (let k = 0; k <= 20; k++) {
      const e = 0.04 * k;
      const m = fitSVR(K, data.ys, C, e);
      out.push([e, Array.from(m.beta).filter((b) => Math.abs(b) > 1e-6 * C).length]);
    }
    return out;
  }, [K, data, C]);

  const W = Math.max(240, w);
  const H = narrow ? 250 : 300;
  const mg = { l: 30, r: 8, t: 8, b: 22 };
  const sx = (x: number) => r2(mg.l + ((x - XR[0]) / (XR[1] - XR[0])) * (W - mg.l - mg.r));
  const sy = (y: number) => r2(mg.t + ((YR[1] - y) / (YR[1] - YR[0])) * (H - mg.t - mg.b));
  const xsGrid = Array.from({ length: 161 }, (_, k) => XR[0] + ((XR[1] - XR[0]) * k) / 160);
  const fv = xsGrid.map(f);
  const path = (vals: number[]) => vals.map((v, k) => `${k ? 'L' : 'M'}${sx(xsGrid[k])} ${sy(Math.max(YR[0] - 1, Math.min(YR[1] + 1, v)))}`).join('');
  const band = `${path(fv.map((v) => v + eps))}${fv
    .map((v, k) => [k, v] as const)
    .reverse()
    .map(([k, v]) => `L${sx(xsGrid[k])} ${sy(Math.max(YR[0] - 1, Math.min(YR[1] + 1, v - eps)))}`)
    .join('')}Z`;

  const msg = (() => {
    const frac = (nEdge + nOut) / n;
    if (eps >= 0.6) return (en ? `With such a wide tube almost all points fall inside: only ${nEdge + nOut} of ${n} support the solution, and the curve flattens.` : `Con un tubo tan ancho casi todos los puntos caen dentro: solo ${nEdge + nOut} de ${n} sostienen la solución, y la curva se aplana.`);
    if (eps <= 0.02) return (en ? `With $\\varepsilon \\approx 0$ almost all points lie on or outside the edge: ${pct(frac, 0)} are support vectors and the solution is no longer sparse.` : `Con $\\varepsilon \\approx 0$ casi todos los puntos quedan en el borde o fuera: ${pct(frac, 0)} son vectores soporte y la solución deja de ser dispersa.`);
    if (lc <= -0.5) return (en ? `With small $C$ each point can pull at most $C = ${fmtPow(lc)}$: many remain outside the tube with $|\\beta_i| = C$ and the curve does not reach the data.` : `Con $C$ pequeño cada punto puede tirar como mucho $C = ${fmtPow(lc)}$: muchos quedan fuera del tubo con $|\\beta_i| = C$ y la curva no llega a los datos.`);
    return (en ? `Only the ${nEdge + nOut} points on or outside the tube have $\\beta_i \\neq 0$; the ${nIn} inside could be removed without changing $f$.` : `Solo los ${nEdge + nOut} puntos en el borde o fuera del tubo tienen $\\beta_i \\neq 0$; los ${nIn} de dentro podrían borrarse sin cambiar $f$.`);
  })();

  return (
    <Widget
      onReset={() => {
        setEps(INIT.eps);
        setLc(INIT.lc);
        setLg(INIT.lg);
      }}
      hint={en ? "Widen and narrow the tube with $\\varepsilon$; lower $C$ and watch the outlier at $x = 0.6$; change $\\gamma$." : "Ensancha y estrecha el tubo con $\\varepsilon$; baja $C$ y mira el punto atípico de $x = 0.6$; cambia $\\gamma$."}
      controls={
        <>
          <Slider label={en ? "$\\varepsilon$ (tube width)" : "$\\varepsilon$ (anchura del tubo)"} value={eps} min={0} max={0.8} step={0.01} onChange={setEps} color="var(--viz-3)" />
          <Slider label={en ? "$C$ (log scale)" : "$C$ (escala logarítmica)"} value={lc} min={-1.5} max={3} step={0.05} onChange={setLc} format={fmtPow} color="var(--viz-7)" />
          <Slider label={en ? "$\\gamma$ (log scale)" : "$\\gamma$ (escala logarítmica)"} value={lg} min={-1.5} max={1.5} step={0.05} onChange={setLg} format={fmtPow} color="var(--viz-5)" />
        </>
      }
      readouts={
        <>
          <Readout label={en ? "Support vectors (edge + outside)" : "Vectores soporte (borde + fuera)"} value={`${nEdge} + ${nOut} = ${nEdge + nOut} ${en ? 'of' : 'de'} ${n}`} emphasis />
          <Readout label={en ? "Inside tube, $\\beta_i = 0$" : "Dentro del tubo, $\\beta_i = 0$"} value={String(nIn)} />
          <Readout label={en ? "$\\sum_i \\beta_i$ (must be 0)" : "$\\sum_i \\beta_i$ (debe ser 0)"} value={sn(sumBeta, 6)} />
          <Readout label={en ? "Root mean squared error against $\\sin(1.5x)$" : "Raíz del error cuadrático medio frente a $\\sin(1.5x)$"} value={num(rmse, 3)} color="var(--viz-5)" />
          <Callout tone="info">
            <RichText text={msg} />
          </Callout>
        </>
      }
    >
      <div style={panelTitle}>
        <RichText text={en ? `SVR with RBF kernel: $f(x) = \\sum_i \\beta_i k(x_i, x) + b$ and tube $f \\pm \\varepsilon$` : `SVR con kernel RBF: $f(x) = \\sum_i \\beta_i k(x_i, x) + b$ y el tubo $f \\pm \\varepsilon$`} />
      </div>
      <div ref={ref} style={{ minWidth: 0, width: '100%' }}>
        <svg viewBox={`0 0 ${W} ${H}`} width={W} height={H} style={{ display: 'block', maxWidth: '100%' }} role="img" aria-label={en ? "Support vector regression: fitted curve, tube and points" : "Regresión con vectores soporte: curva ajustada, tubo y puntos"}>
          {[-2, -1, 0, 1, 2].map((v) => (
            <g key={`y${v}`}>
              <line x1={mg.l} x2={W - mg.r} y1={sy(v)} y2={sy(v)} stroke={v === 0 ? 'var(--viz-axis)' : 'var(--viz-grid)'} strokeWidth={1} />
              <text x={mg.l - 5} y={r2(sy(v) + 3.5)} textAnchor="end" style={TXT}>
                {sn(v, 0)}
              </text>
            </g>
          ))}
          {[-3, -2, -1, 0, 1, 2, 3].map((v) => (
            <text key={`x${v}`} x={sx(v)} y={H - 6} textAnchor="middle" style={TXT}>
              {sn(v, 0)}
            </text>
          ))}
          <defs>
            <clipPath id="svr-clip">
              <rect x={mg.l} y={mg.t} width={W - mg.l - mg.r} height={H - mg.t - mg.b} />
            </clipPath>
          </defs>
          {mounted && <g clipPath="url(#svr-clip)">
            <path d={band} fill="var(--viz-3)" opacity={0.16} stroke="none" />
            <path d={path(fv.map((v) => v + eps))} stroke="var(--viz-3)" strokeWidth={1} fill="none" opacity={0.8} />
            <path d={path(fv.map((v) => v - eps))} stroke="var(--viz-3)" strokeWidth={1} fill="none" opacity={0.8} />
            <path d={path(xsGrid.map(truth))} stroke="var(--ink-3)" strokeWidth={1.3} strokeDasharray="5 4" fill="none" />
            <path d={path(fv)} stroke="var(--viz-5)" strokeWidth={2.4} fill="none" />
            {data.xs.map((x, i) => {
              const k = cat[i];
              const cx = sx(x);
              const cy = sy(data.ys[i]);
              if (k === 'in') return <circle key={i} cx={cx} cy={cy} r={3.6} fill="var(--viz-surface)" stroke="var(--ink-3)" strokeWidth={1.3} />;
              if (k === 'edge') return <circle key={i} cx={cx} cy={cy} r={4.4} fill="var(--viz-1)" stroke="var(--viz-surface)" strokeWidth={1.2} />;
              return (
                <g key={i}>
                  <circle cx={cx} cy={cy} r={7.5} fill="none" stroke="var(--viz-8)" strokeWidth={1.5} />
                  <circle cx={cx} cy={cy} r={4.4} fill="var(--viz-8)" stroke="var(--viz-surface)" strokeWidth={1.2} />
                </g>
              );
            })}
          </g>}
        </svg>
      </div>
      <Legend
        items={[
          { label: '$f(x)$', color: 'var(--viz-5)', kind: 'line' },
          { label: en ? 'tube $f \\pm \\varepsilon$' : 'tubo $f \\pm \\varepsilon$', color: 'var(--viz-3)', kind: 'area' },
          { label: en ? 'true function' : 'función verdadera', color: 'var(--ink-3)', kind: 'dash' },
          { label: en ? 'inside: $\\beta_i = 0$' : 'dentro: $\\beta_i = 0$', color: 'var(--ink-3)', kind: 'dot' },
          { label: en ? 'at edge: $0 < |\\beta_i| < C$' : 'en el borde: $0 < |\\beta_i| < C$', color: 'var(--viz-1)', kind: 'dot' },
          { label: en ? 'outside: $|\\beta_i| = C$' : 'fuera: $|\\beta_i| = C$', color: 'var(--viz-8)', kind: 'dot' },
        ]}
      />
      <div style={{ marginTop: '0.4rem' }}>
        <div style={panelTitle}>
          <RichText text={en ? "Number of support vectors versus $\\varepsilon$, with current $C$ and $\\gamma$" : "Número de vectores soporte frente a $\\varepsilon$, con $C$ y $\\gamma$ actuales"} />
        </div>
        <LineChart
          height={narrow ? 160 : 180}
          marker={eps}
          endDots={false}
          x={{ label: 'ε', domain: [0, 0.8] }}
          y={{ label: (en ? 'support vectors' : 'vectores soporte'), domain: [0, n] }}
          series={[{ name: (en ? 'support vectors' : 'vectores soporte'), points: sweep, color: 'var(--viz-1)' }]}
        />
      </div>
    </Widget>
  );
}
