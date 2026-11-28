import { useMemo, useState } from 'react';
import { Widget, Segmented, Slider, Readout, Legend, RichText, Callout, Player, useStepper, rng } from '@/widgets/kit';
import { Frame, SvgText, useNarrow, useMounted, useWidth, panelTitle, scaleOf, logScaleOf, linearTicks, decadeTicks, linePath, f2, sci, irlsPath, irlsStep, logitState, gdPath, type LogitData, type Tick } from './lib';

/*
  Interactivo 2 de m05-l20: IRLS paso a paso.
  Pregunta: ¿por qué el ajuste de una regresión logística converge en cinco o seis pasos?
  Cada iteración de IRLS es una regresión lineal ponderada: con los coeficientes actuales se calculan la respuesta de
  trabajo z = η + (y − μ)/(μ(1 − μ)) y los pesos w = μ(1 − μ), y los nuevos coeficientes son los de mínimos cuadrados
  ponderados de z sobre X. A la izquierda, los datos en el plano con el tamaño de cada punto proporcional a √w y la frontera
  μ = 0.5 de cada iteración. Arriba a la derecha, la regresión de trabajo (z frente al nuevo η, con la recta z = η que ajusta).
  Abajo a la derecha, la norma de la puntuación frente a la iteración, en escala log-log, para IRLS y para descenso por
  gradiente con el paso elegido. Con datos separables el EMV no existe: los coeficientes crecen sin límite.
*/

type DataKey = 'overlap' | 'nearsep' | 'sep';
const DATASETS: Record<DataKey, { label: string; beta: [number, number, number]; separable?: boolean; iters: number }> = {
  overlap: { label: 'solapadas', beta: [-0.4, 1.4, -1.0], iters: 8 },
  nearsep: { label: 'casi separables', beta: [-1.2, 4.2, -3.0], iters: 10 },
  sep: { label: 'separables', beta: [-0.4, 1.4, -1.0], separable: true, iters: 14 },
};
const N = 70;
const GD_MAX = 20000;
const TOL = 1e-6;
const LRS = [0.5, 1, 2, 4, 8];
const C1 = 'var(--viz-1)';
const C0 = 'var(--viz-2)';
const C_IRLS = 'var(--viz-5)';
const C_GD = 'var(--viz-3)';
const ZCLIP = 9;
const CX = 1;
const CY = 0.5;

function makeData(k: DataKey): LogitData {
  const S = DATASETS[k];
  const g = rng(k === 'nearsep' ? 31 : 17);
  const x1 = new Float64Array(N);
  const x2 = new Float64Array(N);
  const y = new Float64Array(N);
  for (let i = 0; i < N; i++) {
    // predictores correlados (ρ = 0.85) y no centrados, como suelen ser los reales: la hessiana queda mal
    // condicionada, lo que frena al gradiente y no a IRLS
    const z1 = g.normal();
    const z2 = g.normal();
    x1[i] = CX + z1;
    x2[i] = CY + 0.85 * z1 + 0.527 * z2;
    const e = S.beta[0] + S.beta[1] * x1[i] + S.beta[2] * x2[i];
    if (S.separable) {
      // deja un pasillo vacío alrededor de la frontera para que la separación se vea
      if (Math.abs(e) < 0.35) {
        x1[i] += Math.sign(e || 1) * 0.35;
      }
      y[i] = S.beta[0] + S.beta[1] * x1[i] + S.beta[2] * x2[i] > 0 ? 1 : 0;
    } else y[i] = g.uniform() < 1 / (1 + Math.exp(-e)) ? 1 : 0;
  }
  return { x1, x2, y };
}

/** Segmento de la recta b0 + b1 x1 + b2 x2 = c dentro de la caja [CX − X, CX + X] × [CY − 3, CY + 3]. */
function lineInBox(b: number[], c: number, X: number): [number, number, number, number] | null {
  const pts: [number, number][] = [];
  const [b0, b1, b2] = b;
  if (Math.abs(b2) > 1e-12) {
    for (const x of [CX - X, CX + X]) {
      const yv = (c - b0 - b1 * x) / b2;
      if (yv >= CY - 3 && yv <= CY + 3) pts.push([x, yv]);
    }
  }
  if (Math.abs(b1) > 1e-12) {
    for (const yv of [CY - 3, CY + 3]) {
      const x = (c - b0 - b2 * yv) / b1;
      if (x >= CX - X && x <= CX + X) pts.push([x, yv]);
    }
  }
  if (pts.length < 2) return null;
  return [pts[0][0], pts[0][1], pts[1][0], pts[1][1]];
}

export default function IrlsStepper({ locale = 'es' }: { locale?: 'es' | 'en' } = {}) {
  const en = locale === 'en';
  const narrow = useNarrow();
  const mounted = useMounted();
  const [dk, setDk] = useState<DataKey>('overlap');
  const [lrIdx, setLrIdx] = useState(2);
  const [refA, wA] = useWidth<HTMLDivElement>(460, 260);
  const [refB, wB] = useWidth<HTMLDivElement>(340, 240);

  const data = useMemo(() => makeData(dk), [dk]);
  const path = useMemo(() => irlsPath(data, DATASETS[dk].iters), [data, dk]);
  const lr = LRS[lrIdx];
  const gd = useMemo(() => gdPath(data, lr, GD_MAX, TOL), [data, lr]);
  const stepper = useStepper(path.length, { interval: 1100 });
  const t = Math.min(stepper.step, path.length - 1);
  const S = path[t];
  const next = useMemo(() => logitState(data, irlsStep(data, S)), [data, S]);
  const irlsHit = path.findIndex((s) => s.grad < TOL);
  const sep = !!DATASETS[dk].separable;

  /* panel A: el plano */
  const hA = narrow ? 300 : 360;
  const mA = { l: 30, r: 10, t: 10, b: 34 };
  const XH = (3 * (wA - mA.l - mA.r)) / (hA - mA.t - mA.b);
  const sxA = scaleOf(CX - XH, CX + XH, mA.l, wA - mA.r);
  const syA = scaleOf(CY - 3, CY + 3, hA - mA.b, mA.t);
  const boundary = (b: number[], c: number) => lineInBox(b, c, XH);

  /* panel B: regresión de trabajo */
  const hB = narrow ? 200 : 170;
  const mB = { l: 30, r: 10, t: 10, b: 32 };
  let eLo = -4;
  let eHi = 4;
  for (let i = 0; i < N; i++) {
    eLo = Math.min(eLo, next.eta[i]);
    eHi = Math.max(eHi, next.eta[i]);
  }
  eLo = Math.max(eLo, -40);
  eHi = Math.min(eHi, 40);
  const zR = Math.max(ZCLIP, Math.min(40, Math.max(Math.abs(eLo), Math.abs(eHi))));
  const sxB = scaleOf(eLo, eHi, mB.l, wB - mB.r);
  const syB = scaleOf(-zR, zR, hB - mB.b, mB.t);

  /* panel C: convergencia */
  const hC = narrow ? 200 : 170;
  const mC = { l: 40, r: 10, t: 10, b: 32 };
  const sxC = logScaleOf(1, GD_MAX, mC.l, wB - mC.r);
  const gLo = 1e-16;
  const syC = logScaleOf(gLo, 1, hC - mC.b, mC.t);
  const ks: number[] = [];
  const gs: number[] = [];
  for (let k = 1; k <= GD_MAX; k = Math.max(k + 1, Math.round(k * 1.04))) {
    ks.push(k);
    gs.push(Math.max(gd.grad[k], gLo));
  }
  const xTicksC: Tick[] = decadeTicks(1, GD_MAX, (e) => (e === 0 ? '1' : e === 1 ? '10' : `10${['⁰', '¹', '²', '³', '⁴', '⁵'][e]}`));
  const yTicksC: Tick[] = [1e-16, 1e-12, 1e-8, 1e-4, 1].map((v) => ({ v, label: v === 1 ? '1' : `1e−${Math.round(-Math.log10(v))}` }));
  const irK: number[] = [];
  const irG: number[] = [];
  for (let k = 1; k < path.length; k++) {
    irK.push(k);
    irG.push(Math.max(path[k].grad, gLo));
  }

  const rOf = (w: number) => 1.6 + (narrow ? 5 : 6.5) * Math.sqrt(Math.min(1, w / 0.25));

  const msg = sep
    ? `Datos separables: la desviación tiende a 0 y $\\lVert\\hat{\\vb{\\beta}}\\rVert$ crece sin límite (paso ${t}: ${f2(Math.hypot(S.beta[1], S.beta[2]), 1)}). El EMV no existe; los pesos se anulan y $(\\mat{X}\\T\\mat{W}\\mat{X})^{-1}$ explota. Ojo: la puntuación también tiende a 0, así que un criterio de parada basado solo en ella o en la desviación declara convergencia; lo que delata el problema son los coeficientes.`
    : irlsHit >= 0
      ? `IRLS lleva la puntuación por debajo de $10^{-6}$ en ${irlsHit} pasos; ${gd.hit >= 0 ? `el descenso por gradiente con paso ${lr} necesita ${gd.hit}` : `con paso ${lr}, el descenso por gradiente no llega en ${GD_MAX} iteraciones: el paso es demasiado largo para la curvatura y oscila`}. Cerca del óptimo, IRLS dobla las cifras correctas en cada paso (convergencia cuadrática).`
      : 'IRLS aún no ha convergido en las iteraciones mostradas.';
  const msgEn = sep
    ? `Separable data: deviance tends to 0 and $\\lVert\\hat{\\vb{\\beta}}\\rVert$ grows without bound (step ${t}: ${f2(Math.hypot(S.beta[1], S.beta[2]), 1)}). The MLE does not exist; weights vanish and $(\\mat{X}\\T\\mat{W}\\mat{X})^{-1}$ explodes. The score also tends to 0, so a stopping rule based only on it or on deviance declares convergence; the coefficients reveal the problem.`
    : irlsHit >= 0
      ? `IRLS takes the score below $10^{-6}$ in ${irlsHit} steps; ${gd.hit >= 0 ? `gradient descent with step size ${lr} needs ${gd.hit}` : `with step size ${lr}, gradient descent does not reach it in ${GD_MAX} iterations: the step is too large for the curvature and oscillates`}. Near the optimum, IRLS doubles the correct digits at each step (quadratic convergence).`
      : 'IRLS has not yet converged in the iterations shown.';

  const ghost = path.slice(0, t).map((s, i) => {
    const seg = boundary(s.beta, 0);
    return seg ? <line key={i} x1={sxA(seg[0])} y1={syA(seg[1])} x2={sxA(seg[2])} y2={syA(seg[3])} stroke="var(--ink-3)" strokeWidth={1} strokeOpacity={0.25 + (0.4 * (i + 1)) / Math.max(1, t)} /> : null;
  });
  const cur = boundary(S.beta, 0);
  const c10 = boundary(S.beta, -2.1972);
  const c90 = boundary(S.beta, 2.1972);

  return (
    <Widget
      locale={locale}
      layout="bottom"
      onReset={() => {
        setDk('overlap');
        setLrIdx(2);
        stepper.reset();
      }}
      hint={en ? 'Advance step by step. Each point’s size is its weight $w_i = \\mu_i(1-\\mu_i)$: well-classified points far from the boundary barely count.' : 'Avanza paso a paso. El tamaño de cada punto es su peso $w_i = \\mu_i(1-\\mu_i)$: los puntos bien clasificados y lejos de la frontera apenas cuentan.'}
      controls={
        <>
          <Player locale={locale} stepper={stepper} label={(s) => en ? `iteration ${s}` : `iteración ${s}`} />
          <Segmented
            label={en ? 'Data' : 'Datos'}
            value={dk}
            options={(Object.keys(DATASETS) as DataKey[]).map((k) => ({ value: k, label: en ? ({ overlap: 'overlapping', nearsep: 'nearly separable', sep: 'separable' } as Record<DataKey, string>)[k] : DATASETS[k].label }))}
            onChange={(k) => {
              setDk(k);
              stepper.reset();
            }}
          />
          <Slider label={en ? 'Gradient descent step size' : 'Paso del descenso por gradiente'} value={lrIdx} min={0} max={LRS.length - 1} step={1} onChange={(v) => setLrIdx(Math.round(v))} format={(v) => String(LRS[Math.round(v)])} color={C_GD} />
        </>
      }
      readouts={
        <>
          <Readout label={en ? `Iteration ${t}: $\\hat\\beta_0, \\hat\\beta_1, \\hat\\beta_2$` : `Iteración ${t}: $\\hat\\beta_0, \\hat\\beta_1, \\hat\\beta_2$`} value={`${f2(S.beta[0], 3)},  ${f2(S.beta[1], 3)},  ${f2(S.beta[2], 3)}`} />
          <Readout label={en ? 'Deviance $D$' : 'Desviación $D$'} value={f2(S.deviance, 4)} />
          <Readout label="$\lVert\mat{X}\T(\vb{y}-\vb{\mu})\rVert / n$" value={sci(S.grad, 1)} color={C_IRLS} />
          <Readout label={en ? 'Iterations to $10^{-6}$: IRLS | gradient' : 'Iteraciones hasta $10^{-6}$: IRLS | gradiente'} value={`${sep ? (en ? 'β diverges' : 'β diverge') : irlsHit >= 0 ? irlsHit : (en ? 'not converged' : 'no converge')} | ${gd.hit >= 0 ? gd.hit : `> ${GD_MAX}`}`} />
          <Callout tone={sep ? 'warn' : 'good'}>
            <RichText text={en ? msgEn : msg} />
          </Callout>
        </>
      }
    >
      <div style={{ display: 'grid', gridTemplateColumns: narrow ? 'minmax(0, 1fr)' : 'minmax(0, 1.2fr) minmax(0, 1fr)', gap: '0.6rem 1.1rem' }}>
        <div style={{ minWidth: 0 }}>
          <div style={panelTitle}>
            <RichText text={en ? `Data, weights $w_i$ (size), and boundary $\\hat\\mu = 0.5$ at iteration ${t}` : `Datos, pesos $w_i$ (tamaño) y frontera $\\hat\\mu = 0.5$ en la iteración ${t}`} />
          </div>
          <div ref={refA} style={{ minWidth: 0 }}>
            <Frame width={wA} height={hA} m={mA} sx={sxA} sy={syA} xTicks={linearTicks(CX - XH, CX + XH, narrow ? 4 : 6)} yTicks={linearTicks(CY - 3, CY + 3, 6)} xLabel="x₁" yLabel="x₂" ariaLabel={en ? 'Two-class data with the boundary at each IRLS iteration' : 'Datos de dos clases con la frontera de cada iteración de IRLS'}>
              {ghost}
              {c10 && <line x1={sxA(c10[0])} y1={syA(c10[1])} x2={sxA(c10[2])} y2={syA(c10[3])} stroke={C_IRLS} strokeWidth={1.2} strokeDasharray="5 4" strokeOpacity={0.7} />}
              {c90 && <line x1={sxA(c90[0])} y1={syA(c90[1])} x2={sxA(c90[2])} y2={syA(c90[3])} stroke={C_IRLS} strokeWidth={1.2} strokeDasharray="5 4" strokeOpacity={0.7} />}
              {cur && <line x1={sxA(cur[0])} y1={syA(cur[1])} x2={sxA(cur[2])} y2={syA(cur[3])} stroke={C_IRLS} strokeWidth={2.6} />}
              {Array.from({ length: N }, (_, i) => (
                <circle key={i} cx={sxA(data.x1[i])} cy={syA(data.x2[i])} r={p2r(rOf(S.w[i]))} fill={data.y[i] > 0.5 ? C1 : C0} fillOpacity={0.78} stroke="var(--viz-surface)" strokeWidth={0.8} />
              ))}
            </Frame>
          </div>
          <div style={{ marginTop: '0.3rem' }}>
            <Legend
              items={[
                { label: 'y = 1', color: C1, kind: 'dot' },
                { label: 'y = 0', color: C0, kind: 'dot' },
                { label: en ? 'current boundary' : 'frontera actual', color: C_IRLS, kind: 'line' },
                { label: en ? '$\\hat\\mu = 0.1$ and $0.9$' : '$\\hat\\mu = 0.1$ y $0.9$', color: C_IRLS, kind: 'dash' },
                { label: en ? 'previous iterations' : 'iteraciones previas', color: 'var(--ink-3)', kind: 'line' },
              ]}
            />
          </div>
        </div>
        <div style={{ minWidth: 0 }} ref={refB}>
          <div style={panelTitle}>
            <RichText text={en ? 'Working regression: $z_i$ versus the new $\\eta_i$ (size $\\propto \\sqrt{w_i}$)' : 'Regresión de trabajo: $z_i$ frente al nuevo $\\eta_i$ (tamaño $\\propto \\sqrt{w_i}$)'} />
          </div>
          <Frame
            width={wB}
            height={hB}
            m={mB}
            sx={sxB}
            sy={syB}
            xTicks={linearTicks(eLo, eHi, narrow ? 4 : 5)}
            yTicks={linearTicks(-zR, zR, 4)}
            xLabel={en ? `η at iteration ${t + 1}` : `η de la iteración ${t + 1}`}
            ariaLabel={en ? 'Working response versus linear predictor fitted by weighted least squares' : 'Respuesta de trabajo frente al predictor lineal ajustado por mínimos cuadrados ponderados'}
          >
            <line x1={sxB(eLo)} y1={syB(eLo)} x2={sxB(eHi)} y2={syB(eHi)} stroke={C_IRLS} strokeWidth={2} />
            {Array.from({ length: N }, (_, i) => {
              const z = S.z[i];
              const clipped = Math.abs(z) > zR;
              const zz = Math.max(-zR * 0.97, Math.min(zR * 0.97, z));
              return <circle key={i} cx={sxB(Math.max(eLo, Math.min(eHi, next.eta[i])))} cy={syB(zz)} r={p2r(clipped ? 1.6 : 0.6 + 0.85 * rOf(S.w[i]))} fill={data.y[i] > 0.5 ? C1 : C0} fillOpacity={clipped ? 0.35 : 0.75} />;
            })}
            <SvgText x={wB - mB.r - 4} y={mB.t + 12} anchor="end" size={10.5} color="var(--ink-3)">
              {en ? 'z = η (weighted fit)' : 'z = η (ajuste ponderado)'}
            </SvgText>
          </Frame>
          <div style={{ ...panelTitle, marginTop: '0.5rem' }}>
            <RichText text={en ? 'Mean score norm versus iteration (log-log)' : 'Norma de la puntuación media frente a la iteración (log-log)'} />
          </div>
          <Frame width={wB} height={hC} m={mC} sx={sxC} sy={syC} xTicks={xTicksC} yTicks={yTicksC} xLabel={en ? 'iteration' : 'iteración'} ariaLabel={en ? 'Convergence of IRLS and gradient descent' : 'Convergencia de IRLS y del descenso por gradiente'}>
            <line x1={mC.l} x2={wB - mC.r} y1={syC(TOL)} y2={syC(TOL)} stroke="var(--ink-3)" strokeDasharray="4 3" />
            {mounted && <path d={linePath(ks, gs, sxC, syC)} fill="none" stroke={C_GD} strokeWidth={2.2} />}
            {mounted && <path d={linePath(irK, irG, sxC, syC)} fill="none" stroke={C_IRLS} strokeWidth={2.2} />}
            {mounted &&
              irK.map((k, i) => <circle key={k} cx={sxC(k)} cy={syC(irG[i])} r={k === t ? 5 : 3} fill={C_IRLS} stroke={k === t ? 'var(--ink)' : 'none'} strokeWidth={1.2} />)}
          </Frame>
          <div style={{ marginTop: '0.3rem' }}>
            <Legend
              items={[
                { label: 'IRLS', color: C_IRLS, kind: 'line' },
                { label: en ? `gradient (step ${lr})` : `gradiente (paso ${lr})`, color: C_GD, kind: 'line' },
                { label: en ? 'tolerance $10^{-6}$' : 'tolerancia $10^{-6}$', color: 'var(--ink-3)', kind: 'dash' },
              ]}
            />
          </div>
        </div>
      </div>
    </Widget>
  );
}

const p2r = (v: number) => Math.round(v * 100) / 100;
