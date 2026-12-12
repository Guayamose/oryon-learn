import { useMemo, useState } from 'react';
import { Widget, Plot, Curve, PointMark, Contours, Segment, Slider, Segmented, Button, Readout, Callout, Legend, RichText, num, type Vec2 } from '@/widgets/kit';
import { AxesGrid, PlotText, decadeTicks, niceTicks, clamp, linspace, gdPath, norm, gPL, type Tick, type Vec } from './lib';

/*
  Interactivo 4 de m06-l08: funciones PL no convexas.
  Pregunta: ¿puede GD converger linealmente sin convexidad, y qué mide la condición de Polyak-Łojasiewicz?
  Tres paisajes: (1) x² + 3 sin² x en una variable; (2) un valle curvo de mínimos no aislados, f = ½(y − a sin x)², que es
  PL con μ = 1 para cualquier amplitud a (a = 0 es convexa, a > 0 no); (3) el anillo ¼(x² + y² − 1)², que NO es PL: el
  cociente ½‖∇f‖²/(f − f*) cae a 0 en el origen. Haz clic para lanzar GD desde un punto y mira (a) la trayectoria, (b) el
  cociente PL a lo largo del camino, que debe quedar por encima de μ, y (c) f − f* en semilog frente a la cota (1 − ημ(2 − Lη))^k.
*/

type Mode = 'g1d' | 'valley' | 'ring';

interface Prob {
  dim: 1 | 2;
  f: (v: Vec) => number;
  grad: (v: Vec) => Vec;
  L: number;
  mu: number;
  dom: [[number, number], [number, number]];
  K: number;
  starts: Vec[];
}

const MODE_LABEL: Record<Mode, string> = { g1d: 'x² + 3 sin² x', valley: 'Valle curvo', ring: 'Anillo (no PL)' };
const RUN_COLORS = ['var(--viz-1)', 'var(--viz-2)', 'var(--viz-3)', 'var(--viz-5)', 'var(--viz-7)'];
const C_BOUND = 'var(--viz-8)';
const MAX_RUNS = 5;
const EPS_RATIO = 1e-10; // por debajo de este f − f*, el cociente PL es ruido numérico

function eigMaxAbs(a: number, b: number, d: number): number {
  const m = (a + d) / 2;
  const r = Math.hypot((a - d) / 2, b);
  return Math.max(Math.abs(m + r), Math.abs(m - r));
}

function buildProb(mode: Mode, amp: number): Prob {
  if (mode === 'g1d') {
    let mu = Infinity;
    for (const x of linspace(-7, 7, 4001)) {
      if (Math.abs(x) < 1e-4) continue;
      mu = Math.min(mu, (0.5 * gPL.d1(x) ** 2) / gPL.f(x));
    }
    return { dim: 1, f: (v) => gPL.f(v[0]), grad: (v) => [gPL.d1(v[0])], L: gPL.L, mu, dom: [[-6, 6], [0, 0]], K: 250, starts: [[3.9], [-5.4], [1.7]] };
  }
  if (mode === 'valley') {
    const f = (v: Vec) => 0.5 * (v[1] - amp * Math.sin(v[0])) ** 2;
    const grad = (v: Vec) => {
      const r = v[1] - amp * Math.sin(v[0]);
      return [-r * amp * Math.cos(v[0]), r];
    };
    let L = 0;
    let mu = Infinity;
    for (const x of linspace(-4, 4, 81)) {
      for (const y of linspace(-3.4, 3.4, 69)) {
        const r = y - amp * Math.sin(x);
        L = Math.max(L, eigMaxAbs(amp * amp * Math.cos(x) ** 2 + amp * r * Math.sin(x), -amp * Math.cos(x), 1));
        if (r * r > 1e-12) mu = Math.min(mu, (0.5 * (r * r * (1 + amp * amp * Math.cos(x) ** 2))) / (0.5 * r * r));
      }
    }
    return { dim: 2, f, grad, L, mu, dom: [[-4, 4], [-3.4, 3.4]], K: 250, starts: [[-3, 2.6], [0.8, -2.6], [3.1, 1.8]] };
  }
  const f = (v: Vec) => 0.25 * (v[0] * v[0] + v[1] * v[1] - 1) ** 2;
  const grad = (v: Vec) => {
    const s = v[0] * v[0] + v[1] * v[1] - 1;
    return [s * v[0], s * v[1]];
  };
  let L = 0;
  let mu = Infinity;
  for (const x of linspace(-1.4, 1.4, 57)) {
    for (const y of linspace(-1.4, 1.4, 57)) {
      const s = x * x + y * y - 1;
      L = Math.max(L, eigMaxAbs(s + 2 * x * x, 2 * x * y, s + 2 * y * y));
      const fv = f([x, y]);
      if (fv > 1e-12) mu = Math.min(mu, (0.5 * norm(grad([x, y])) ** 2) / fv);
    }
  }
  return { dim: 2, f, grad, L, mu, dom: [[-1.4, 1.4], [-1.4, 1.4]], K: 400, starts: [[0.05, 0.03], [-1.2, 0.5], [0.6, -1.25]] };
}

const fmtE = (v: number) => (v === 0 ? '0' : v.toExponential(1).replace('e-', 'e−').replace('e+', 'e'));

export default function PLLandscape({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const [mode, setMode] = useState<Mode>('g1d');
  const [c, setC] = useState(0.6);
  const [amp, setAmp] = useState(1.2);
  const [starts, setStarts] = useState<Vec[]>(() => buildProb('g1d', 1.2).starts);

  const P = useMemo(() => buildProb(mode, amp), [mode, amp]);
  const eta = c / P.L;

  const runs = useMemo(() => {
    return starts.map((s) => {
      const path = gdPath(P.grad, s, eta, P.K, 1e6);
      const fv = path.map((p) => P.f(p));
      const ratio = path.map((p, i) => (fv[i] > EPS_RATIO ? (0.5 * norm(P.grad(p)) ** 2) / fv[i] : NaN));
      return { path, fv, ratio };
    });
  }, [starts, P, eta]);

  const pickMode = (m: Mode) => {
    setMode(m);
    setStarts(buildProb(m, amp).starts);
  };

  const addStart = (v: Vec) => {
    setStarts((s) => [...s.slice(-(MAX_RUNS - 1)), v]);
  };

  /* comparación con constantes muestreadas y factor empírico (última trayectoria) */
  const rhoB = 1 - eta * P.mu * (2 - P.L * eta);
  const last = runs[runs.length - 1];
  const rhoEmp = useMemo(() => {
    if (!last) return NaN;
    const f0 = last.fv[0];
    let s = 0;
    let n = 0;
    for (let i = 0; i + 1 < last.fv.length; i++) {
      if (last.fv[i] < 1e-2 * f0 && last.fv[i + 1] > 1e-12 && last.fv[i] > 1e-12) {
        s += Math.log(last.fv[i + 1] / last.fv[i]);
        n++;
      }
    }
    return n >= 3 ? Math.exp(s / n) : NaN;
  }, [last]);
  const minRatio = useMemo(() => {
    let m = Infinity;
    for (const r of runs) for (const v of r.ratio) if (Number.isFinite(v)) m = Math.min(m, v);
    return m;
  }, [runs]);

  /* ------------------------- paneles inferiores ------------------------- */
  const K = P.K;
  const xT: Tick[] = niceTicks(0, K, 5);
  const L10 = (v: number, f = 1e-16) => Math.log10(Math.max(v, f));

  const ratioPts = runs.map((r) => r.ratio.map((v, k) => [k, Number.isFinite(v) ? Math.log10(v) : NaN] as Vec2));
  const ratioVals = ratioPts.flat().map((p) => p[1]).filter(Number.isFinite);
  const rLo = Math.floor(Math.min(ratioVals.length ? Math.min(...ratioVals) : -1, Number.isFinite(P.mu) && P.mu > 0 ? Math.log10(P.mu) : 0, 0) - 0.3);
  const rHi = Math.ceil(Math.max(ratioVals.length ? Math.max(...ratioVals) : 1, Number.isFinite(P.mu) ? Math.log10(Math.max(P.mu, 1e-3)) : 0) + 0.3);

  const fPts = runs.map((r) => r.fv.map((v, k) => [k, L10(v)] as Vec2));
  const f0max = Math.max(...runs.map((r) => r.fv[0]), 1e-6);
  const fHi = Math.ceil(Math.log10(f0max) + 0.3);
  const fLo = -14;

  const boundPts: Vec2[] | null = useMemo(() => {
    if (!last || !(P.mu > 1e-6) || rhoB >= 1 || rhoB <= 0) return null;
    const f0 = last.fv[0];
    return Array.from({ length: 120 }, (_, i) => {
      const k = (i * K) / 119;
      return [k, Math.log10(f0) + k * Math.log10(rhoB)] as Vec2;
    });
  }, [last, P.mu, rhoB, K]);

  /* ------------------------------ panel principal ------------------------------ */
  const [[x0, x1], [y0, y1]] = P.dom;
  let main;
  if (P.dim === 1) {
    const xs = linspace(x0, x1, 401);
    main = (
      <Plot x={[x0, x1]} y={[-2, 42]} equal={false} height={250} grid="major" xStep={2} yStep={10} onClick={(p) => addStart([clamp(p[0], x0 + 0.1, x1 - 0.1)])} margin={{ left: 34, right: 12, top: 8, bottom: 22 }} ariaLabel={en ? "Graph of x² + 3 sin² x with GD iterates" : "Gráfica de x² + 3 sin² x con los iterados de GD"}>
        <Curve points={xs.map((x) => [x, gPL.f(x)] as Vec2)} color="var(--ink-2)" width={3} />
        {runs.map((r, i) => (
          <g key={i}>
            <Curve points={r.path.map((p) => [p[0], P.f(p)] as Vec2)} color={RUN_COLORS[i % 5]} width={1.5} opacity={0.6} />
            <PlotText at={[r.path[0][0], P.f(r.path[0])]} offset={[8, -9]} style={{ fill: 'var(--ink)', fontSize: 12, fontWeight: 700 }}>{String(i + 1)}</PlotText>
            {r.path.slice(0, 40).map((p, k) => (
              <PointMark key={k} at={[p[0], P.f(p)]} color={RUN_COLORS[i % 5]} r={k === 0 ? 5.5 : 3} />
            ))}
          </g>
        ))}
        <PlotText at={[0, 0]} offset={[0, -14]} style={{ fill: 'var(--ink-3)', fontSize: 11 }}>{'x* = 0'}</PlotText>
      </Plot>
    );
  } else {
    const levels = mode === 'valley' ? [0.05, 0.2, 0.5, 1, 2, 4, 8] : [0.01, 0.04, 0.1, 0.25, 0.5, 1, 2, 4];
    const zero: Vec2[] =
      mode === 'valley'
        ? linspace(x0, x1, 200).map((x) => [x, amp * Math.sin(x)] as Vec2)
        : linspace(0, 2 * Math.PI, 160).map((t) => [Math.cos(t), Math.sin(t)] as Vec2);
    main = (
      <Plot x={[x0, x1]} y={[y0, y1]} height={300} grid={false} axes={false} ticks={false} onClick={(p) => addStart([clamp(p[0], x0 + 0.05, x1 - 0.05), clamp(p[1], y0 + 0.05, y1 - 0.05)])} margin={{ left: 8, right: 8, top: 8, bottom: 8 }} ariaLabel={en ? "Contours and GD trajectories" : "Curvas de nivel y trayectorias de GD"}>
        <Contours f={(x, y) => P.f([x, y])} levels={levels} color="var(--ink-3)" width={1} resolution={110} />
        <Curve points={zero} color="var(--viz-6)" width={3} closed={mode === 'ring'} />
        {runs.map((r, i) => (
          <g key={i}>
            <Curve points={r.path.map((p) => [p[0], p[1]] as Vec2)} color={RUN_COLORS[i % 5]} width={2.25} />
            <PointMark at={[r.path[0][0], r.path[0][1]]} color={RUN_COLORS[i % 5]} r={5} hollow />
            <PlotText at={[r.path[0][0], r.path[0][1]]} offset={[8, -9]} style={{ fill: 'var(--ink)', fontSize: 12, fontWeight: 700 }}>{String(i + 1)}</PlotText>
            <PointMark at={[r.path[r.path.length - 1][0], r.path[r.path.length - 1][1]]} color={RUN_COLORS[i % 5]} r={4.5} />
          </g>
        ))}
      </Plot>
    );
  }

  const yTr = decadeTicks(rLo, rHi, 5);
  const yTf = decadeTicks(fLo, fHi, 7);

  /* ------------------------------ mensaje ------------------------------ */
  let tone: 'info' | 'good' | 'warn' = 'info';
  let msg: string;
  if (en) {
  if (mode === 'g1d') {
    msg = `The function $f(x) = x^2 + 3\\sin^2 x$ is nonconvex. A valid analytic PL constant is $1/32$; the minimum ratio on the grid is approximately ${num(P.mu, 4)}$, which does not certify the global constant.`;
  } else if (mode === 'valley') {
    msg = `$f = \\tfrac12(y - ${num(amp, 2)}\\sin x)^2$ vanishes on **the entire green curve**: there is no isolated minimum, and different starts can approach different points on it. Yet the PL ratio is $1 + a^2\\cos^2 x \\ge 1$: $\\mu = 1$ for any amplitude, and $L \\approx ${num(P.L, 1)}$ in this window.`;
  } else {
    tone = 'warn';
    msg = 'Near the origin $\\nabla f \\approx -\\vb{x}$ is tiny while $f \\approx 1/4$: the PL ratio tends to 0 and **no constant exists** $\\mu > 0$. The trajectory starting at $(0.05, 0.03)$ takes dozens of steps to leave the origin before converging to the ring: the global PL condition does not hold.';
  }
  } else {
  if (mode === 'g1d') {
    msg = `La función $f(x) = x^2 + 3\\sin^2 x$ no es convexa. Una constante PL analítica válida es $1/32$; el mínimo del cociente en la rejilla es aproximadamente ${num(P.mu, 4)}$, pero no certifica la constante global.`;
  } else if (mode === 'valley') {
    msg = `$f = \\tfrac12(y - ${num(amp, 2)}\\sin x)^2$ se anula en **toda la curva verde**: no hay mínimo aislado, y distintos inicios pueden acercarse a puntos diferentes de ella. Aun así el cociente PL vale $1 + a^2\\cos^2 x \\ge 1$: $\\mu = 1$ para cualquier amplitud, y $L \\approx ${num(P.L, 1)}$ en esta ventana.`;
  } else {
    tone = 'warn';
    msg = 'Cerca del origen $\\nabla f \\approx -\\vb{x}$ es diminuto mientras $f \\approx 1/4$: el cociente PL tiende a 0 y **no existe ninguna constante** $\\mu > 0$. La trayectoria que empieza en $(0.05, 0.03)$ dedica decenas de pasos a salir del origen antes de converger al anillo: la condición PL global no vale.';
  }
  }

  return (
    <Widget
      locale={locale}
      onReset={() => {
        setMode('g1d');
        setC(0.6);
        setAmp(1.2);
        setStarts(buildProb('g1d', 1.2).starts);
      }}
      hint={en ? "Click the landscape to start GD (up to 5 trajectories). Compare each path's PL ratio and error with the grid-based reference; sampled constants do not certify a bound." : "Haz clic en el paisaje para lanzar GD (hasta 5 trayectorias). Compara el cociente PL y el error de cada camino con la referencia calculada en rejilla; las constantes muestreadas no certifican una cota."}
      controls={
        <>
          <Segmented<Mode> label={en ? "Landscape" : "Paisaje"} value={mode} onChange={pickMode} options={(Object.keys(MODE_LABEL) as Mode[]).map((m) => ({ value: m, label: en ? ({g1d: 'x² + 3 sin² x', valley: 'Curved valley', ring: 'Ring (not PL)'} as Record<Mode, string>)[m] : MODE_LABEL[m] }))} />
          <Slider label={en ? "Step, in units of 1/L" : "Paso, en unidades de 1/L"} value={c} min={0.1} max={1} step={0.05} onChange={setC} format={(v) => num(v, 2)} />
          {mode === 'valley' && (
            <Slider
              label={en ? "Valley amplitude a" : "Amplitud a del valle"}
              value={amp}
              min={0}
              max={2}
              step={0.1}
              onChange={(v) => {
                setAmp(v);
                setStarts(buildProb('valley', v).starts);
              }}
              format={(v) => num(v, 1)}
            />
          )}
          <Button onClick={() => setStarts([])}>{en ? 'Clear trajectories' : 'Quitar trayectorias'}</Button>
        </>
      }
      readouts={
        <>
          <Readout label={en ? String.raw`$\mu$ (grid minimum of $\tfrac12\|\nabla f\|^2/(f - f^\star)$)` : String.raw`$\mu$ (mínimo en rejilla de $\tfrac12\|\nabla f\|^2/(f - f^\star)$)`} value={P.mu > 1e-6 ? num(P.mu, 4) : '0'} color="var(--ink-2)" emphasis />
          <Readout label={en ? '$L$ (analytic in 1D; grid estimate otherwise)' : '$L$ (analítico en 1D; estimado en rejilla en los demás)'} value={num(P.L, 2)} />
          <Readout label={en ? "factor using sampled constants" : "factor con constantes muestreadas"} value={P.mu > 1e-6 ? num(rhoB, 4) : (en ? 'not shown' : 'no mostrado')} color={C_BOUND} />
          <Readout label={en ? "observed per-step factor" : "factor por paso observado"} value={Number.isFinite(rhoEmp) ? num(rhoEmp, 4) : (en ? 'n/a' : 'n/d')} color={last ? RUN_COLORS[(runs.length - 1) % 5] : undefined} />
          <Readout label={en ? "minimum observed PL ratio" : "cociente PL mínimo visto"} value={Number.isFinite(minRatio) ? num(minRatio, 4) : (en ? 'n/a' : 'n/d')} emphasis />
          <Callout tone={tone}>
            <RichText text={msg} />
          </Callout>
        </>
      }
    >
      {main}
      <div style={{ font: '600 0.78rem var(--font-sans)', color: 'var(--ink-2)', margin: '0.5rem 0 0 0.25rem' }}>
        <RichText text={String.raw`${en ? 'PL ratio' : 'Cociente PL'} $\tfrac12\|\nabla f(x_k)\|^2 / (f(x_k) - f^\star)$ ${en ? 'per iteration' : 'por iteración'}`} />
      </div>
      {ratioPts.map((pts, i) => <div key={i}>
      <p>{en ? `Trajectory ${i + 1}` : `Trayectoria ${i + 1}`}</p>
      <Plot x={[0, K]} y={[rLo, rHi]} equal={false} height={150} grid={false} axes={false} ticks={false} margin={{ left: 48, right: 14, top: 8, bottom: 24 }} ariaLabel={en ? `Polyak–Łojasiewicz ratio, trajectory ${i + 1}` : `Cociente de Polyak-Łojasiewicz, trayectoria ${i + 1}`}>
        <AxesGrid xTicks={xT} yTicks={yTr} />
        {P.mu > 1e-6 && <Segment from={[0, Math.log10(P.mu)]} to={[K, Math.log10(P.mu)]} color="var(--ink-2)" width={1.75} dashed />}
        {P.mu > 1e-6 && <PlotText at={[K, Math.log10(P.mu)]} anchor="end" offset={[-4, -10]} style={{ fill: 'var(--ink-2)', fontSize: 11 }}>{'μ'}</PlotText>}
        <Curve points={pts} color={RUN_COLORS[i % 5]} width={2} />
      </Plot>
      </div>)}
      <div style={{ font: '600 0.78rem var(--font-sans)', color: 'var(--ink-2)', margin: '0.35rem 0 0 0.25rem' }}>
        <RichText text={String.raw`Error $f(x_k) - f^\star$ ${en ? '(log scale) and sampled reference' : '(escala log) y referencia muestreada'} $(1 - \eta\mu(2 - L\eta))^k f(x_0)$ ${en ? 'of the last trajectory' : 'de la última trayectoria'}`} />
      </div>
      {fPts.map((pts, i) => <div key={i}>
      <p>{en ? `Trajectory ${i + 1}` : `Trayectoria ${i + 1}`}</p>
      <Plot x={[0, K]} y={[fLo, fHi]} equal={false} height={170} grid={false} axes={false} ticks={false} margin={{ left: 48, right: 14, top: 8, bottom: 34 }} ariaLabel={en ? `GD error, trajectory ${i + 1}` : `Error de GD, trayectoria ${i + 1}`}>
        <AxesGrid xTicks={xT} yTicks={yTf} xLabel={en ? "iteration k" : "iteración k"} />
        {i === fPts.length - 1 && boundPts && <Curve points={boundPts.map((p) => [p[0], clamp(p[1], fLo - 1, fHi + 1)] as Vec2)} color={C_BOUND} width={2.25} dashed />}
        <Curve points={pts} color={RUN_COLORS[i % 5]} width={2.5} />
      </Plot>
      </div>)}
      <div style={{ margin: '0.35rem 0' }}>
        <Legend
          items={[
            { label: en ? 'GD trajectory in each numbered panel' : 'trayectoria de GD en cada panel numerado', color: RUN_COLORS[0], kind: 'line' },
            { label: en ? 'sampled reference' : 'referencia muestreada', color: C_BOUND, kind: 'dash' },
            ...(P.dim === 2 ? [{ label: en ? 'set of minima' : 'conjunto de mínimos', color: 'var(--viz-6)', kind: 'line' as const }] : []),
          ]}
        />
      </div>
    </Widget>
  );
}
