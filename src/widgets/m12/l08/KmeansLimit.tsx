import { useMemo, useState } from 'react';
import { Widget, Plot, Polygon, Curve, PointMark, Draggable, usePlot, Slider, Segmented, Toggle, Readout, Callout, RichText, Legend } from '@/widgets/kit';
import { useWidth, useNarrow, num, pct, r2, clamp, rng, Chart, SvgText, panelTitle, COMP, logTicks } from './lib';
import { ellipse, emRun, initFromMeans, kmeansPP, lloyd, mixColor, rowEntropy, type P2 } from './core';
import { limitData, LIMIT_N } from './data';

/*
  Interactivo 5 de m12-l08: de EM a Lloyd.
  Pregunta: ¿qué le pasa a EM cuando las componentes son esféricas de varianza sigma^2 compartida y sigma baja hacia 0?
  Modelo explícito: 150 puntos de tres gaussianas esféricas de desviación 1 (data.ts, semilla 11). Se parte de los mismos tres centroides k-means++
  (la semilla la eliges tú). EM con covarianza fija sigma^2 I reestima pesos y medias (emRun con fixedVar, tol 1e-10 sobre la log-verosimilitud media);
  Lloyd es el de core.ts, que se detiene cuando la asignación no cambia. Las dos curvas de abajo recorren 28 valores de sigma entre 0.05 y 3 con los mismos centroides iniciales.
*/

const BOX: [number, number, number, number] = [-7, 7, -5, 5];
const K = 3;
const SMIN = 0.05;
const SMAX = 3;
const GRID = Array.from({ length: 28 }, (_, i) => Math.exp(Math.log(SMIN) + ((Math.log(SMAX) - Math.log(SMIN)) * i) / 27));
const FLOOR = 1e-4;

function Cloud({ X, n, resp }: { X: Float64Array; n: number; resp: Float64Array }) {
  const { sx, sy } = usePlot();
  const out = [];
  for (let i = 0; i < n; i++)
    out.push(<circle key={i} cx={r2(sx(X[2 * i]))} cy={r2(sy(X[2 * i + 1]))} r={3.5} fill={mixColor(resp, i * K, K, COMP)} stroke="var(--viz-surface)" strokeWidth={0.9} opacity={0.96} />);
  return <g>{out}</g>;
}

interface Cmp {
  gap: number;
  finalGap: number;
  hard: number;
  entropy: number;
  agree: number;
  emIters: number;
  run: ReturnType<typeof emRun>;
}

export default function KmeansLimit({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const narrow = useNarrow();
  const [ref, w] = useWidth<HTMLDivElement>(640, 280);
  const { X } = limitData();
  const n = LIMIT_N;
  const [logS, setLogS] = useState(0.176);
  const [seed, setSeed] = useState(4);
  const [own, setOwn] = useState<P2[] | null>(null);
  const [paths, setPaths] = useState(true);
  const s = 10 ** logS;

  const base = useMemo(() => {
    const C0 = own ?? kmeansPP(X, n, K, rng(seed));
    return { C0, L: lloyd(X, n, C0, 100) };
  }, [X, n, seed, own]);

  const compare = (sig: number): Cmp => {
    const run = emRun(X, n, initFromMeans(base.C0, sig * sig), 'spherical', { fixedVar: sig * sig, maxIter: 300, tol: 1e-10 });
    const L = base.L;
    let gap = 0;
    run.frames.forEach((fr, t) => {
      const lp = L.paths[Math.min(t, L.paths.length - 1)];
      fr.g.mu.forEach((m, k) => {
        gap = Math.max(gap, Math.hypot(m[0] - lp[k][0], m[1] - lp[k][1]));
      });
    });
    const f = run.frames[run.frames.length - 1];
    const lastL = L.paths[L.paths.length - 1];
    const finalGap = Math.max(...f.g.mu.map((m, k) => Math.hypot(m[0] - lastL[k][0], m[1] - lastL[k][1])));
    let hard = 0;
    let ent = 0;
    let agree = 0;
    for (let i = 0; i < n; i++) {
      let mx = 0;
      let am = 0;
      for (let k = 0; k < K; k++)
        if (f.resp[i * K + k] > mx) {
          mx = f.resp[i * K + k];
          am = k;
        }
      if (mx > 0.99) hard++;
      if (am === L.z[i]) agree++;
      ent += rowEntropy(f.resp, i, K);
    }
    return { gap, finalGap, hard: hard / n, entropy: ent / n, agree: agree / n, emIters: run.iters, run };
  };

  const cur = useMemo(() => compare(s), [s, base]); // eslint-disable-line react-hooks/exhaustive-deps
  const sweep = useMemo(() => GRID.map((g) => compare(g)), [base]); // eslint-disable-line react-hooks/exhaustive-deps
  const fin = cur.run.frames[cur.run.frames.length - 1];
  const mus = cur.run.frames.map((fr) => fr.g.mu);
  const lp = base.L.paths;

  const reset = () => {
    setLogS(0.176);
    setSeed(4);
    setOwn(null);
    setPaths(true);
  };

  let msg: string;
  if (s > 1.7) msg = `Con $\\sigma = ${num(s, 2)}$, mucho mayor que la desviación real de los grupos (1), cada componente cubre varios grupos: ninguna responsabilidad es dura y las medias se separan de las de Lloyd hasta ${num(cur.gap, 2)} unidades.`;
  else if (cur.gap > 0.25) msg = `Con $\\sigma = ${num(s, 2)}$, el ${pct(cur.hard, 0)} de los puntos tiene una responsabilidad mayor que 0.99; los demás siguen repartidos entre dos medias. Las medias de EM todavía se separan de las de Lloyd hasta ${num(cur.gap, 2)} unidades y necesitan ${cur.emIters} iteraciones frente a ${base.L.iters}.`;
  else if (cur.hard < 0.999) msg = `Con $\\sigma = ${num(s, 2)}$, el ${pct(cur.hard, 1)} de los puntos tiene una responsabilidad mayor que 0.99 y las trayectorias de EM ya casi coinciden con las de Lloyd (separación máxima ${num(cur.gap, 3)}). Los puntos próximos a una frontera siguen repartidos.`;
  else msg = `Con $\\sigma = ${num(s, 2)}$ las responsabilidades son duras (${pct(cur.hard, 1)} de los puntos por encima de 0.99) y las medias siguen la trayectoria de Lloyd con una separación máxima de ${num(cur.gap, 4)}. En el límite, EM es el algoritmo de Lloyd.`;

  if (en) {
    if (s > 1.7) msg = 'With σ = ' + num(s, 2) + ', much larger than the true group deviation (1), each component covers multiple groups: no responsibility is hard and EM means deviate from Lloyd by up to ' + num(cur.gap, 2) + ' units.';
    else if (cur.gap > 0.25) msg = 'With σ = ' + num(s, 2) + ', ' + pct(cur.hard, 0) + ' of points have responsibility above 0.99; others remain split between means. EM means differ from Lloyd by up to ' + num(cur.gap, 2) + ' units and need ' + cur.emIters + ' iterations versus ' + base.L.iters + '.';
    else if (cur.hard < 0.999) msg = 'With σ = ' + num(s, 2) + ', ' + pct(cur.hard, 1) + ' of points have responsibility above 0.99 and EM trajectories nearly coincide with Lloyd (maximum separation ' + num(cur.gap, 3) + '). Points near a boundary remain split.';
    else msg = 'With σ = ' + num(s, 2) + ', responsibilities are hard (' + pct(cur.hard, 1) + ' of points above 0.99) and means follow Lloyd’s path with maximum separation ' + num(cur.gap, 4) + '. In the limit, EM is Lloyd’s algorithm.';
  }

  const H = narrow ? 105 : 118;
  const xAxis = { domain: [SMIN, SMAX] as [number, number], log: true, ticks: logTicks(SMIN, SMAX, [1, 3]) };

  return (
    <Widget
      onReset={reset}
      hint={en ? "Lower σ: colors become pure and EM paths (solid) approach Lloyd paths (dashed). Drag the three initial centroids (rings) or change the seed: the result does not depend on it." : "Baja σ: los colores se vuelven puros y las trayectorias de EM (continuas) se pegan a las de Lloyd (discontinuas). Arrastra los tres centroides iniciales (aros) o cambia la siembra: el resultado no depende de ella."}
      controls={
        <>
          <Slider label={en ? "Common standard deviation $\\sigma$" : "Desviación común $\\sigma$"} value={logS} min={-1.3} max={0.48} step={0.01} onChange={setLogS} format={(v) => num(10 ** v, 3)} color="var(--viz-1)" />
          <Segmented<string> label={en ? "k-means++ seed" : "Siembra k-means++"} value={String(seed)} onChange={(v) => {
              setSeed(Number(v));
              setOwn(null);
            }} options={[1, 2, 3, 4, 5].map((v) => ({ value: String(v), label: String(v) }))} />
          <Toggle label={en ? "Show mean trajectories" : "Mostrar las trayectorias de las medias"} checked={paths} onChange={setPaths} />
        </>
      }
      readouts={
        <>
          <Readout label={en ? "Points with $\\max_k r_{ik} > 0.99$" : "Puntos con $\\max_k r_{ik} > 0.99$"} value={pct(cur.hard, 1)} emphasis color="var(--viz-1)" />
          <Readout label={en ? "Mean responsibility entropy (nats)" : "Entropía media de las responsabilidades (nats)"} value={num(cur.entropy, 3)} />
          <Readout label={en ? "Maximum EM–Lloyd mean separation across all iterations" : "Separación máxima de las medias EM y Lloyd, en todas las iteraciones"} value={num(cur.gap, 4)} color="var(--viz-5)" />
          <Readout label={en ? "Same hard assignment as Lloyd" : "Misma asignación dura que Lloyd"} value={pct(cur.agree, 1)} />
          <Readout label={en ? "Iterations: EM / Lloyd" : "Iteraciones: EM / Lloyd"} value={`${cur.emIters} / ${base.L.iters}`} />
          <Callout tone={cur.gap < 0.01 && cur.hard > 0.99 ? 'good' : 'info'}>
            <RichText text={msg} />
          </Callout>
        </>
      }
    >
      <div ref={ref} style={{ display: 'grid', gap: '0.45rem', minWidth: 0 }}>
        <div style={panelTitle}>
          <RichText text={en ? "EM with $\\Sigma_k = \\sigma^2\\mathbf I$ (circles of radius $2\\sigma$ at final means) and mean trajectories" : "EM con $\\Sigma_k = \\sigma^2\\mathbf I$ (círculos de radio $2\\sigma$ en las medias finales) y trayectorias de las medias"} />
        </div>
        <Plot x={[BOX[0], BOX[1]]} y={[BOX[2], BOX[3]]} grid={false} ticks={false} axes={false} margin={{ top: 4, right: 4, bottom: 4, left: 4 }} ariaLabel={en ? "Data colored by responsibilities, component circles and mean trajectories" : "Datos coloreados por responsabilidades, círculos de las componentes y trayectorias de las medias"}>
          {fin.g.mu.map((m, k) => (
            <Polygon key={k} points={ellipse(m, [s * s, 0, s * s], 2)} fill={COMP[k]} fillOpacity={0.07} stroke={COMP[k]} width={1.4} />
          ))}
          <Cloud X={X} n={n} resp={fin.resp} />
          {paths &&
            [0, 1, 2].map((k) => (
              <g key={`p${k}`}>
                <Curve points={lp.map((P) => P[k] as P2)} color="var(--ink)" width={3.4} dashed opacity={0.55} />
                <Curve points={mus.map((M) => M[k])} color={COMP[k]} width={2} />
                {mus.map((M, t) => (
                  <PointMark key={t} at={M[k]} color={COMP[k]} r={t === mus.length - 1 ? 0 : 2.4} />
                ))}
              </g>
            ))}
          {fin.g.mu.map((m, k) => (
            <PointMark key={`f${k}`} at={m} color={COMP[k]} r={7} />
          ))}
          {base.C0.map((c, k) => (
            <Draggable key={`d${k}`} value={c} onChange={(v) => setOwn(base.C0.map((q, i) => (i === k ? ([clamp(v[0], BOX[0] + 0.3, BOX[1] - 0.3), clamp(v[1], BOX[2] + 0.3, BOX[3] - 0.3)] as P2) : q)))} color={COMP[k]} r={6} name={`Centroide inicial ${k + 1}`} snap={0.05} />
          ))}
        </Plot>
        <div style={panelTitle}>
          <RichText text={en ? "Fraction of points with responsibility above 0.99 versus $\\sigma$" : "Fracción de puntos con responsabilidad mayor que 0.99, frente a $\\sigma$"} />
        </div>
        <Chart width={w} height={H} x={xAxis} y={{ domain: [0, 1], ticks: [0, 0.5, 1].map((v) => ({ v, label: String(v) })) }} ariaLabel={en ? "Fraction of hard-responsibility points versus sigma" : "Fracción de puntos con responsabilidad dura frente a sigma"}>
          {(c) => (
            <g>
              <path d={sweep.map((q, i) => `${i ? 'L' : 'M'}${c.sx(GRID[i])},${c.sy(q.hard)}`).join('')} fill="none" stroke="var(--viz-1)" strokeWidth={2} />
              <line x1={c.sx(s)} x2={c.sx(s)} y1={c.y0} y2={c.y1} stroke="var(--ink-2)" strokeWidth={1} strokeDasharray="3 3" />
              <circle cx={c.sx(s)} cy={c.sy(cur.hard)} r={5.5} fill="var(--viz-1)" stroke="var(--viz-surface)" strokeWidth={2} />
            </g>
          )}
        </Chart>
        <div style={panelTitle}>
          <RichText text={en ? "Maximum separation between EM and Lloyd means over all iterations (log scale; below $10^{-4}$ is plotted at $10^{-4}$)" : "Separación máxima entre las medias de EM y las de Lloyd en todas las iteraciones (escala logarítmica; por debajo de $10^{-4}$ se dibuja en $10^{-4}$)"} />
        </div>
        <Chart width={w} height={H + 24} x={{ ...xAxis, label: (en ? 'common standard deviation σ' : 'desviación común σ') }} y={{ domain: [FLOOR, 10], log: true, ticks: logTicks(FLOOR, 10, [1]) }} ariaLabel={en ? "Separation between EM and Lloyd versus sigma" : "Separación entre EM y Lloyd frente a sigma"}>
          {(c) => (
            <g>
              <path d={sweep.map((q, i) => `${i ? 'L' : 'M'}${c.sx(GRID[i])},${c.sy(Math.max(FLOOR, q.gap))}`).join('')} fill="none" stroke="var(--viz-5)" strokeWidth={2} />
              <line x1={c.sx(s)} x2={c.sx(s)} y1={c.y0} y2={c.y1} stroke="var(--ink-2)" strokeWidth={1} strokeDasharray="3 3" />
              <circle cx={c.sx(s)} cy={c.sy(Math.max(FLOOR, cur.gap))} r={5.5} fill="var(--viz-5)" stroke="var(--viz-surface)" strokeWidth={2} />
              <SvgText x={c.sx(0.45)} y={c.sy(FLOOR) - 6} size={10.5}>
                {en ? "Lloyd and EM coincide" : "Lloyd y EM coinciden"}
              </SvgText>
            </g>
          )}
        </Chart>
      </div>
      <Legend
        items={[
          { label: (en ? 'EM trajectories (component color)' : 'trayectorias de EM (color de su componente)'), color: 'var(--viz-1)', kind: 'line' },
          { label: (en ? 'Lloyd trajectory' : 'trayectoria de Lloyd'), color: 'var(--ink)', kind: 'dash' },
          { label: (en ? 'point shared across components: mixed color' : 'punto repartido entre componentes: color mezclado'), color: 'var(--ink-3)', kind: 'dot' },
        ]}
      />
    </Widget>
  );
}
