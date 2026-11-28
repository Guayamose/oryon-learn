import { useMemo, useState } from 'react';
import { Widget, Slider, Button, Readout, Legend, RichText, Callout } from '@/widgets/kit';
import {
  Frame,
  SvgText,
  useNarrow,
  useWidth,
  num,
  sig,
  rng,
  panelTitle,
  twoCols,
  scaleOf,
  linearTicks,
  normalsOf,
  standardize,
  identityPerm,
  pickWithoutReplacement,
  densityOf,
  densityPaths,
  linePath,
  varOf,
  divColor,
} from './lib';

/*
  Interactivo 3 de m05-l03: conglomerados y tamaño muestral efectivo.
  Pregunta: si los miembros de un mismo equipo se parecen, ¿cuánta información real aporta cada persona encuestada?
  K = 60 equipos de M = 20 personas con correlación intraclase ρ exacta (la población se construye con medias de equipo y
  varianza intra-equipo fijadas). Se muestrean k equipos y m personas por equipo (diseño bietápico). Se comparan, con la
  fórmula exacta y con 2000 simulaciones, el error típico del diseño con el de un MAS del mismo tamaño n = k·m.
*/

const K = 60;
const M = 20;
const NN = K * M;
const GC = 10; // equipos por fila en el mapa
const REPS = 2000;
const C_SRS = 'var(--ink-3)';
const C_CL = 'var(--viz-1)';

const BASE_A = normalsOf(rng(777), K);
const BASE_E: number[][] = Array.from({ length: K }, (_, i) => normalsOf(rng(900 + i), M));

function buildPop(rho: number): Float64Array {
  const s1 = (1 + (M - 1) * rho) / M; // varianza entre medias de equipo
  const s2w = 1 - rho; // varianza intra-equipo
  const a = standardize(BASE_A);
  const y = new Float64Array(NN);
  for (let i = 0; i < K; i++) {
    const e = standardize(BASE_E[i]);
    for (let j = 0; j < M; j++) y[i * M + j] = Math.sqrt(s1) * a[i] + Math.sqrt(s2w) * e[j];
  }
  return y;
}

interface Theory {
  S2: number;
  s1: number;
  s2w: number;
  vSrs: number;
  vCl: number;
  deff: number;
}

function theory(y: Float64Array, k: number, m: number): Theory {
  const S2 = varOf(y, 1);
  const means: number[] = [];
  let sw = 0;
  for (let i = 0; i < K; i++) {
    const seg = y.subarray(i * M, (i + 1) * M);
    let s = 0;
    for (let j = 0; j < M; j++) s += seg[j];
    means.push(s / M);
    sw += varOf(seg, 1);
  }
  const s1 = varOf(means, 1);
  const s2w = sw / K;
  const n = k * m;
  const vCl = ((1 - k / K) * s1) / k + ((1 - m / M) * s2w) / n;
  const vSrs = ((1 - n / NN) * S2) / n;
  return { S2, s1, s2w, vSrs, vCl, deff: vSrs > 1e-15 ? vCl / vSrs : 1 }; // n = N: censo, ambos diseños sin varianza
}

interface Draw {
  cl: Int32Array;
  inS: Uint8Array;
}

function drawSample(seed: number, k: number, m: number): Draw {
  const g = rng(seed * 6271 + k * 13 + m);
  const bc = identityPerm(K);
  pickWithoutReplacement(g, bc, k);
  const inS = new Uint8Array(NN);
  const cl = new Int32Array(k);
  for (let c = 0; c < k; c++) {
    cl[c] = bc[c];
    const bm = identityPerm(M);
    pickWithoutReplacement(g, bm, m);
    for (let j = 0; j < m; j++) inS[bc[c] * M + bm[j]] = 1;
  }
  return { cl, inS };
}

function simulate(y: Float64Array, k: number, m: number, seed: number) {
  const g = rng(seed * 104729 + k * 101 + m * 7);
  const bc = identityPerm(K);
  const bm = identityPerm(M);
  const ball = identityPerm(NN);
  const n = k * m;
  const cl = new Float64Array(REPS);
  const srs = new Float64Array(REPS);
  for (let r = 0; r < REPS; r++) {
    pickWithoutReplacement(g, bc, k);
    let s = 0;
    for (let c = 0; c < k; c++) {
      pickWithoutReplacement(g, bm, m);
      let t = 0;
      for (let j = 0; j < m; j++) t += y[bc[c] * M + bm[j]];
      s += t / m;
    }
    cl[r] = s / k;
    pickWithoutReplacement(g, ball, n);
    let u = 0;
    for (let i = 0; i < n; i++) u += y[ball[i]];
    srs[r] = u / n;
  }
  return { cl, srs, seCl: Math.sqrt(varOf(cl)), seSrs: Math.sqrt(varOf(srs)) };
}

export default function ClusterDesignEffect({ locale = 'es' }: { locale?: 'es' | 'en' } = {}) {
  const en = locale === 'en';
  const narrow = useNarrow();
  const [rho, setRho] = useState(0.15);
  const [k, setK] = useState(12);
  const [m, setM] = useState(10);
  const [cost, setCost] = useState(10);
  const [seed, setSeed] = useState(1);
  const [refA, wA] = useWidth<HTMLDivElement>(420, 240);
  const [refB, wB] = useWidth<HTMLDivElement>(420, 240);

  const y = useMemo(() => buildPop(rho), [rho]);
  const th = useMemo(() => theory(y, k, m), [y, k, m]);
  const smp = useMemo(() => drawSample(seed, k, m), [seed, k, m]);
  const sim = useMemo(() => simulate(y, k, m, seed), [y, k, m, seed]);

  const n = k * m;
  const deffNom = 1 + (m - 1) * rho;
  const nEff = n / th.deff;
  const mOpt = rho > 0 ? Math.min(M, Math.max(1, Math.sqrt((cost * (1 - rho)) / rho))) : M;
  const mu = y.reduce((a, b) => a + b, 0) / NN;

  /* ---------- panel A: el mapa de equipos ---------- */
  const cw = wA / GC;
  const rowsC = Math.ceil(K / GC);
  const hA = Math.round(rowsC * cw + 4);
  const dcols = 5;
  const drows = 4;
  const gx = (cw - 6) / dcols;
  const inCl = new Uint8Array(K);
  smp.cl.forEach((c) => (inCl[c] = 1));

  /* ---------- panel B: distribuciones ---------- */
  const hB = narrow ? 220 : 240;
  const mB = { l: 12, r: 12, t: 10, b: 36 };
  const half = Math.max(3.6 * Math.max(Math.sqrt(th.vCl), Math.sqrt(th.vSrs)), 0.01);
  const lo = mu - half;
  const hi = mu + half;
  const dS = densityOf(sim.srs, lo, hi, 56);
  const dC = densityOf(sim.cl, lo, hi, 56);
  const ymaxB = 1.12 * Math.max(...dS.ys, ...dC.ys);
  const sxB = scaleOf(lo, hi, mB.l, wB - mB.r);
  const syB = scaleOf(0, ymaxB, hB - mB.b, mB.t);
  const pS = densityPaths(dS.xs, dS.ys, sxB, syB);
  const pC = densityPaths(dC.xs, dC.ys, sxB, syB);

  /* ---------- panel C: n efectivo frente a ρ ---------- */
  const hC = narrow ? 210 : 230;
  const mC = { l: 40, r: 40, t: 12, b: 36 };
  const wC = wB;
  const sxC = scaleOf(0, 0.6, mC.l, wC - mC.r);
  const syC = scaleOf(0, n, hC - mC.b, mC.t);
  const rhos = Array.from({ length: 61 }, (_, i) => (0.6 * i) / 60);
  const curve = (mm: number) => linePath(rhos, rhos.map((r) => n / (1 + (mm - 1) * r)), sxC, syC);
  const refMs = [2, 5, 20].filter((v) => v !== m);

  const reset = () => {
    setRho(0.15);
    setK(12);
    setM(10);
    setCost(10);
    setSeed(1);
  };

  return (
    <Widget locale={locale}
      layout="bottom"
      onReset={reset}
      hint={en ? 'Increase $\\rho$ with $k = 12$ and $m = 10$ and watch $n_{\\text{ef}}$ collapse. Then keep $n = k\\cdot m = 120$ fixed while changing allocation: few large teams or many small teams.' : 'Sube $\\rho$ con $k = 12$ y $m = 10$ y mira cómo $n_{\\text{ef}}$ se desploma. Después deja $n = k\\cdot m = 120$ fijo cambiando el reparto: pocos equipos con muchas personas, o muchos equipos con pocas.'}
      controls={
        <>
          <Slider label={en ? 'Intraclass correlation $\\rho$' : 'Correlación intraclase $\\rho$'} value={rho} min={0} max={0.6} step={0.01} onChange={setRho} format={(v) => num(v, 2)} color="var(--viz-1)" />
          <Slider label={en ? 'Teams sampled $k$ (of 60)' : 'Equipos muestreados $k$ (de 60)'} value={k} min={2} max={K} step={1} onChange={setK} format={(v) => String(v)} />
          <Slider label={en ? 'People per team $m$ (of 20)' : 'Personas por equipo $m$ (de 20)'} value={m} min={1} max={M} step={1} onChange={setM} format={(v) => String(v)} />
          <Slider label={en ? 'Relative cost $c_1/c_2$ (team versus person)' : 'Coste relativo $c_1/c_2$ (equipo frente a persona)'} value={cost} min={1} max={60} step={1} onChange={setCost} format={(v) => String(v)} />
          <Button onClick={() => setSeed((s) => s + 1)}>{en ? 'Another sample' : 'Otra muestra'}</Button>
        </>
      }
      readouts={
        <>
          <Readout label={en ? 'People surveyed $n = k\\,m$' : 'Personas encuestadas $n = k\\,m$'} value={String(n)} />
          <Readout label={en ? 'Design effect: exact and $1 + (m-1)\\rho$' : 'Efecto de diseño: exacto y $1 + (m-1)\\rho$'} value={`${num(th.deff, 2)} ${en ? 'and' : 'y'} ${num(deffNom, 2)}`} color={C_CL} emphasis />
          <Readout label={en ? 'Effective size $n/\\text{deff}$: exact and approximate' : 'Tamaño efectivo $n/\\text{deff}$: exacto y aproximado'} value={`${sig(nEff, 3)} ${en ? 'and' : 'y'} ${sig(n / deffNom, 3)}`} color={C_CL} emphasis />
          <Readout label={en ? 'SRS and cluster standard error (theory)' : 'Error típico MAS y conglomerados (teoría)'} value={`${sig(Math.sqrt(th.vSrs))} ${en ? 'and' : 'y'} ${sig(Math.sqrt(th.vCl))}`} />
          <Readout label={en ? 'Simulated SRS and cluster standard error' : 'Error típico simulado MAS y conglomerados'} value={`${sig(sim.seSrs)} ${en ? 'and' : 'y'} ${sig(sim.seCl)}`} />
          <Readout label={en ? 'Optimal $m$ at this cost: $\\sqrt{(c_1/c_2)(1-\\rho)/\\rho}$' : '$m$ óptimo para ese coste: $\\sqrt{(c_1/c_2)(1-\\rho)/\\rho}$'} value={rho > 0 ? num(mOpt, 1) : '≥ 20'} />
          <Callout tone={th.deff > 1.8 ? 'warn' : 'info'}>
            <RichText
              text={
                th.deff > 1.8
                  ? (en ? `Every ${num(th.deff, 1)} respondents are worth one. Using $\\sigma/\\sqrt{n}$ would make standard error ${num(Math.sqrt(th.deff), 2)} times too small and a 95 % interval cover much less.` : `Cada ${num(th.deff, 1)} personas encuestadas valen como una. Usar $\\sigma/\\sqrt{n}$ daría un error típico ${num(Math.sqrt(th.deff), 2)} veces demasiado pequeño y un intervalo del 95 % que cubriría mucho menos.`)
                  : rho < 0.02
                    ? (en ? 'With $\\rho \\approx 0$, team members are no more alike than arbitrary people: cluster sampling costs no precision.' : 'Con $\\rho \\approx 0$ los equipos no se parecen más entre sí que dos personas cualesquiera: encuestar por conglomerados no cuesta precisión.')
                    : (en ? 'Moderate design effect: people on the same team repeat some information, but not much yet.' : 'Efecto de diseño moderado: las personas del mismo equipo repiten algo de información, pero todavía no mucho.')
              }
            />
          </Callout>
        </>
      }
    >
      <div style={twoCols(narrow, 1)}>
        <div style={{ minWidth: 0 }}>
          <div style={panelTitle}>
            <RichText text={en ? `60 teams of 20 people, colored by value. Sample: ${k} teams, ${m} people each` : `60 equipos de 20 personas, coloreadas por su valor. Muestra: ${k} equipos, ${m} personas en cada uno`} />
          </div>
          <div ref={refA} style={{ minWidth: 0 }}>
            <svg viewBox={`0 0 ${wA} ${hA}`} width={wA} height={hA} role="img" aria-label={en ? 'Map of sampled teams and people' : 'Mapa de equipos y personas muestreadas'} style={{ display: 'block', maxWidth: '100%' }}>
              {Array.from({ length: K }, (_, c) => {
                const x0 = (c % GC) * cw;
                const y0 = Math.floor(c / GC) * cw + 2;
                const sel = inCl[c] === 1;
                return (
                  <g key={c} opacity={sel ? 1 : 0.55}>
                    <rect
                      x={Math.round((x0 + 1.5) * 100) / 100}
                      y={Math.round((y0 + 1.5) * 100) / 100}
                      width={Math.round((cw - 3) * 100) / 100}
                      height={Math.round((cw - 3) * 100) / 100}
                      rx={4}
                      fill="none"
                      stroke={sel ? 'var(--ink)' : 'var(--viz-axis)'}
                      strokeWidth={sel ? 1.6 : 1}
                    />
                    {Array.from({ length: M }, (_, j) => {
                      const cx = x0 + 3 + ((j % dcols) + 0.5) * gx;
                      const cy = y0 + 3 + (Math.floor(j / dcols) + 0.5) * ((cw - 6) / drows);
                      const on = smp.inS[c * M + j] === 1;
                      return (
                        <circle
                          key={j}
                          cx={Math.round(cx * 100) / 100}
                          cy={Math.round(cy * 100) / 100}
                          r={Math.round(gx * (on ? 0.4 : 0.3) * 100) / 100}
                          fill={divColor(y[c * M + j] / 1.5)}
                          stroke={on ? 'var(--ink)' : 'none'}
                          strokeWidth={on ? 1.2 : 0}
                          opacity={sel && !on ? 0.55 : 1}
                        />
                      );
                    })}
                  </g>
                );
              })}
            </svg>
          </div>
          <div style={panelTitle}>
            <RichText text={en ? 'Actual information: $n_{\\text{ef}} = n/(1 + (m-1)\\rho)$ versus $\\rho$, for different $m$ and the same $n$ (point: your design)' : 'Cuánta información real hay: $n_{\\text{ef}} = n/(1 + (m-1)\\rho)$ frente a $\\rho$, para distintos $m$ y el mismo $n$ (el punto es tu diseño)'} />
          </div>
          <div style={{ minWidth: 0 }}>
            <Frame width={wC} height={hC} m={mC} sx={sxC} sy={syC} xTicks={linearTicks(0, 0.6, 6)} yTicks={linearTicks(0, n, 4)} xLabel={en ? 'intraclass correlation ρ' : 'correlación intraclase ρ'} ariaLabel={en ? 'Effective sample size versus intraclass correlation' : 'Tamaño muestral efectivo frente a la correlación intraclase'}>
              {refMs.map((mm) => (
                <path key={mm} d={curve(mm)} fill="none" stroke="var(--ink-3)" strokeWidth={1.2} opacity={0.7} />
              ))}
              <path d={curve(m)} fill="none" stroke={C_CL} strokeWidth={2.6} />
              <circle cx={sxC(rho)} cy={syC(n / deffNom)} r={5.5} fill={C_CL} stroke="var(--viz-surface)" strokeWidth={1.5} />
              {refMs.map((mm) => (
                <SvgText key={mm} x={wC - mC.r - 3} y={syC(n / (1 + (mm - 1) * 0.6)) - 4} anchor="end" size={10} color="var(--ink-3)">
                  {`m = ${mm}`}
                </SvgText>
              ))}
              <SvgText x={wC - mC.r - 3} y={mC.t + 12} anchor="end" size={10.5} color="var(--ink-2)">
                {`${en ? 'ceiling' : 'techo'}: n = ${n} (ρ = 0)`}
              </SvgText>
            </Frame>
          </div>
        </div>
        <div style={{ minWidth: 0 }}>
          <div style={panelTitle}>
            <RichText text={en ? 'Distribution of estimated mean in 2000 samples of equal size $n$' : 'Distribución de la media estimada en 2000 muestras del mismo tamaño $n$'} />
          </div>
          <div ref={refB} style={{ minWidth: 0 }}>
            <Frame width={wB} height={hB} m={mB} sx={sxB} sy={syB} xTicks={linearTicks(lo, hi, narrow ? 4 : 5)} yTicks={[]} xLabel={en ? 'estimated population mean' : 'estimación de la media poblacional'} ariaLabel={en ? 'Estimator distribution with SRS and clusters' : 'Distribución del estimador con MAS y con conglomerados'}>
              <path d={pS.area} fill={C_SRS} opacity={0.14} />
              <path d={pS.line} fill="none" stroke={C_SRS} strokeWidth={2} />
              <path d={pC.area} fill={C_CL} opacity={0.2} />
              <path d={pC.line} fill="none" stroke={C_CL} strokeWidth={2.4} />
              <line x1={sxB(mu)} x2={sxB(mu)} y1={mB.t} y2={hB - mB.b} stroke="var(--ink)" strokeWidth={1.4} />
            </Frame>
          </div>
          <Legend
            items={[
              { label: en ? 'SRS of $n$ people' : 'MAS de $n$ personas', color: C_SRS, kind: 'line' },
              { label: en ? `${k} teams × ${m} people` : `${k} equipos × ${m} personas`, color: C_CL, kind: 'line' },
              { label: en ? 'population mean' : 'media poblacional', color: 'var(--ink)', kind: 'line' },
            ]}
          />
          <div style={{ marginTop: '0.5rem', fontSize: '0.82rem', color: 'var(--ink-2)', lineHeight: 1.5 }}>
            <RichText
              text={en ? `Variance between team means $S_1^2 = ${num(th.s1, 4)}$ and within-team variance $S_2^2 = ${num(th.s2w, 4)}$. The design pays $S_1^2/k$ for the first stage and only $S_2^2/(km)$ for the second: adding people to an included team does not reduce the first term. The exact design effect differs from $1 + (m-1)\\rho$ because a substantial fraction of teams is sampled ($k/K = ${num(k / K, 2)}$): the approximation assumes $k/K \\approx 0$.` : `Varianza entre medias de equipo $S_1^2 = ${num(th.s1, 4)}$ y varianza dentro de equipo $S_2^2 = ${num(th.s2w, 4)}$. El diseño paga $S_1^2/k$ por el primer escalón y solo $S_2^2/(km)$ por el segundo: añadir personas a un equipo ya incluido no reduce el primer término. Si el efecto de diseño exacto se separa de $1 + (m-1)\\rho$ es porque se muestrea una fracción apreciable de los equipos ($k/K = ${num(k / K, 2)}$): la aproximación supone $k/K \\approx 0$.`}
            />
          </div>
        </div>
      </div>
    </Widget>
  );
}
