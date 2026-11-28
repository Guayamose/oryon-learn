import { useEffect, useMemo, useState } from 'react';
import { Widget, Plot, Curve, Segment, PointMark, Draggable, Label, Slider, Select, Readout, Legend, Callout, RichText, Player, useStepper, useNarrow, num, VIZ, type Vec2 } from '@/widgets/kit';
import { annealIB, entropy, fromXY, logspace, maxCorr2, mutualInfo, toXY, PlotText, useMounted } from './lib';

/*
  Interactivo 1 de m07-l19: la curva del cuello de botella y sus transiciones de fase.
  Pregunta: ¿qué representación T elige el information bottleneck para cada β, y cómo cambia al subir β?
  Ocho valores de x, cada uno con su p(y | x) sobre tres etiquetas: un punto del triángulo (símplex), arrastrable,
  con área proporcional a p(x). El algoritmo iterativo de Tishby, Pereira y Bialek con recocido determinista
  (hasta 8 clusters) recorre β de 0.5 a 300. Para el β elegido se ven los centroides p(y | t) y a qué cluster va
  cada x; a la derecha, la curva de información I(T; Y) frente a I(X; T) que traza el recocido, con la recta de
  pendiente 1/β que la toca en la solución actual, y el número de clusters frente a β con el umbral previsto
  1/ρ²_m (correlación máxima). Al cruzarlo, el cluster único se divide.
*/

type PresetKey = 'tres' | 'jerarquia' | 'ruido';
const PRESETS: Record<PresetKey, { label: string; pyx: number[][]; px: number[] }> = {
  tres: {
    label: 'Tres grupos y dos ambiguos',
    pyx: [
      [0.8, 0.15, 0.05],
      [0.7, 0.2, 0.1],
      [0.1, 0.8, 0.1],
      [0.15, 0.7, 0.15],
      [0.05, 0.15, 0.8],
      [0.1, 0.1, 0.8],
      [0.4, 0.4, 0.2],
      [0.3, 0.3, 0.4],
    ],
    px: new Array(8).fill(1 / 8),
  },
  jerarquia: {
    label: 'Jerarquía: dos grupos que se subdividen',
    pyx: [
      [0.84, 0.1, 0.06],
      [0.78, 0.08, 0.14],
      [0.8, 0.14, 0.06],
      [0.12, 0.62, 0.26],
      [0.16, 0.58, 0.26],
      [0.1, 0.3, 0.6],
      [0.14, 0.26, 0.6],
      [0.45, 0.3, 0.25],
    ],
    px: [0.16, 0.14, 0.12, 0.12, 0.1, 0.12, 0.14, 0.1],
  },
  ruido: {
    label: 'Casi independientes',
    pyx: [
      [0.45, 0.3, 0.25],
      [0.42, 0.33, 0.25],
      [0.26, 0.46, 0.28],
      [0.3, 0.43, 0.27],
      [0.27, 0.28, 0.45],
      [0.3, 0.27, 0.43],
      [0.36, 0.36, 0.28],
      [0.33, 0.31, 0.36],
    ],
    px: new Array(8).fill(1 / 8),
  },
};

const BETAS = logspace(0.5, 300, 150);
const LB0 = Math.log10(BETAS[0]);
const LB1 = Math.log10(BETAS[BETAS.length - 1]);
const START = BETAS.findIndex((b) => b >= 4);
const colorOf = (members: number[]) => VIZ((Math.min(...members) % 8) + 1);

export default function IbAnnealing({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const narrow = useNarrow();
  const mounted = useMounted();
  const [preset, setPreset] = useState<PresetKey>('tres');
  const [pyx, setPyx] = useState<number[][]>(PRESETS.tres.pyx);
  const pxv = PRESETS[preset].px;
  const stepper = useStepper(BETAS.length, { interval: 110 });
  const { setStep } = stepper;
  useEffect(() => setStep(START), [setStep]);
  const k = stepper.step;

  const path = useMemo(() => (mounted ? annealIB(pxv, pyx, BETAS, { iters: 150, tol: 0.06 }) : null), [mounted, pxv, pyx]);
  const pxy = pyx.map((r, x) => r.map((v) => v * pxv[x]));
  const Ixy = mutualInfo(pxy);
  const Hx = entropy(pxv);
  const py = [0, 1, 2].map((y) => pxy.reduce((s, r) => s + r[y], 0));
  const rho2 = maxCorr2(pxv, pyx);
  const betaC = rho2 > 1e-9 ? 1 / rho2 : Infinity;

  const reset = (key: PresetKey = 'tres') => {
    setPreset(key);
    setPyx(PRESETS[key].pyx);
    stepper.setPlaying(false);
    stepper.setStep(START);
  };

  const cur = path ? path[Math.min(k, path.length - 1)] : null;
  const firstSplit = path ? path.findIndex((s) => s.groups.length > 1) : -1;
  // transiciones: índices en los que cambia el número de grupos
  const trans = path ? path.map((s, i) => (i > 0 && s.groups.length !== path[i - 1].groups.length ? i : -1)).filter((i) => i >= 0) : [];
  const yMax = Math.max(0.05, Ixy * 1.18);
  const xMax = Hx * 1.04;

  const note = (() => {
    if (!cur) return null;
    if (cur.groups.length === 1)
      return { tone: 'warn' as const, text: en ? `At $\\beta = ${num(cur.beta, 2)}$, below the threshold, the solution is trivial: all centroids match $p(y)$, $T$ is independent of $X$ and $I(X;T) = I(T;Y) = 0$.` : `Con $\\beta = ${num(cur.beta, 2)}$, por debajo del umbral, la solución es trivial: todos los centroides coinciden con $p(y)$, $T$ es independiente de $X$ y $I(X;T) = I(T;Y) = 0$.` };
    if (cur.iy > 0.97 * Ixy)
      return { tone: 'good' as const, text: en ? `At $\\beta = ${num(cur.beta, 1)}$ the representation retains ${num((100 * cur.iy) / Ixy, 0)}% of $I(X;Y)$: nearly a sufficient statistic. It merges only $x$ with practically identical $p(y \\mid x)$.` : `Con $\\beta = ${num(cur.beta, 1)}$ la representación conserva el ${num((100 * cur.iy) / Ixy, 0)} % de $I(X;Y)$: casi un estadístico suficiente. Solo funde las $x$ con $p(y \\mid x)$ prácticamente iguales.` };
    return { tone: 'info' as const, text: en ? `${cur.groups.length} clusters: each $x$ is softly assigned to the nearest centroid $p(y \\mid t)$ in KL, weighted by $p(t)$. Keep increasing $\\beta$ to see the next split.` : `${cur.groups.length} clusters: cada $x$ se asigna (de forma blanda) al centroide $p(y \\mid t)$ más cercano en KL, ponderado por $p(t)$. Sigue subiendo $\\beta$ para ver la siguiente división.` };
  })();

  const bTicks = [1, 10, 100];

  return (
    <Widget
      layout="bottom"
      onReset={() => reset()}
      hint={en ? "Set β to 0.5 and press play for the full path, or move it manually. Drag triangle points to change p(y | x): annealing is recomputed." : "Lleva β a 0.5 y pulsa reproducir para ver el recorrido completo, o muévelo a mano. Arrastra los puntos del triángulo para cambiar p(y | x): el recocido se recalcula."}
      controls={
        <>
          <Select label={en ? "Joint distribution" : "Distribución conjunta"} value={preset} options={(Object.keys(PRESETS) as PresetKey[]).map((key) => ({ value: key, label: en ? ({tres:'Three groups and two ambiguous',jerarquia:'Hierarchy: two groups subdivide',ruido:'Nearly independent'} as Record<PresetKey,string>)[key] : PRESETS[key].label }))} onChange={(key) => reset(key)} />
          <Slider label={en ? "$\\beta$ (logarithmic scale)" : "$\\beta$ (escala logarítmica)"} value={k} min={0} max={BETAS.length - 1} step={1} onChange={(v) => stepper.setStep(Math.round(v))} format={(i) => num(BETAS[Math.round(i)], BETAS[Math.round(i)] < 10 ? 2 : 1)} color="var(--viz-5)" />
          <Player stepper={stepper} label={(i) => `β = ${num(BETAS[i], BETAS[i] < 10 ? 2 : 1)}`} />
        </>
      }
      readouts={
        <>
          <Readout label="$I(X;T)$" value={cur ? `${num(cur.ix, 3)} bits` : '…'} emphasis />
          <Readout label="$I(T;Y)$" value={cur ? `${num(cur.iy, 3)} bits` : '…'} emphasis color="var(--viz-5)" />
          <Readout label={en ? "$I(X;Y)$, the ceiling" : "$I(X;Y)$, el techo"} value={`${num(Ixy, 3)} bits`} />
          <Readout label={en ? "Lagrangian $I(X;T) - \\beta I(T;Y)$" : "Lagrangiano $I(X;T) - \\beta I(T;Y)$"} value={cur ? `${num(cur.ix - cur.beta * cur.iy, 3)} bits` : '…'} />
          <Readout label={en ? "Distinct clusters" : "Clusters distintos"} value={cur ? String(cur.groups.length) : '…'} />
          <Readout label={en ? "Predicted threshold $1/\\rho_m^2$" : "Umbral previsto $1/\\rho_m^2$"} value={Number.isFinite(betaC) ? num(betaC, 2) : '∞'} />
          <Readout label={en ? "First observed split" : "Primera división observada"} value={path && firstSplit >= 0 ? `β = ${num(BETAS[firstSplit], 2)}` : '…'} />
          {note && (
            <Callout tone={note.tone}>
              <RichText text={note.text} />
            </Callout>
          )}
        </>
      }
    >
      <div style={{ display: 'grid', gridTemplateColumns: narrow ? 'minmax(0, 1fr)' : 'minmax(0, 1fr) minmax(0, 1fr)', gap: '0.75rem', alignItems: 'start' }}>
        <div style={{ minWidth: 0 }}>
          <div style={{ font: '600 0.78rem var(--font-sans)', color: 'var(--ink-2)', margin: '0 0 0.2rem 0.25rem' }}>
            <RichText text={en ? "Each point is an $x$ in the $p(y \\mid x)$ simplex; rings are centroids $p(y \\mid t)$" : "Cada punto es una $x$ en el símplex de $p(y \\mid x)$; los anillos son los centroides $p(y \\mid t)$"} />
          </div>
          <Plot x={[-0.08, 1.08]} y={[-0.11, 0.95]} height={narrow ? 300 : 360} grid={false} axes={false} ticks={false} ariaLabel={en ? "p(y|x) distributions in the three-label simplex and information bottleneck centroids" : "Distribuciones p(y|x) en el símplex de tres etiquetas y centroides del information bottleneck"}>
            <Curve points={[toXY([1, 0, 0]), toXY([0, 1, 0]), toXY([0, 0, 1])]} closed color="var(--ink-3)" width={1.25} fill="var(--viz-surface)" />
            <Label at={toXY([1, 0, 0])} tex="y_1" offset={[-16, 4]} color="var(--ink-2)" size={13} />
            <Label at={toXY([0, 1, 0])} tex="y_2" offset={[6, 4]} color="var(--ink-2)" size={13} />
            <Label at={toXY([0, 0, 1])} tex="y_3" offset={[8, -10]} color="var(--ink-2)" size={13} />
            {cur &&
              pyx.map((p, x) => {
                const g = cur.groups[cur.assign[x]];
                return g ? <Segment key={`s${x}`} from={toXY(p)} to={toXY(g.centroid)} color={colorOf(g.members)} width={1.5} opacity={0.55} /> : null;
              })}
            <PointMark at={toXY(py)} color="var(--ink-2)" r={3.5} />
            <PlotText at={toXY(py)} offset={[0, 14]} style={{ fontSize: 11 }}>
              p(y)
            </PlotText>
            {cur &&
              cur.groups.map((g, i) => (
                <PointMark key={`c${i}`} at={toXY(g.centroid)} color={colorOf(g.members)} r={Math.round((6 + 14 * Math.sqrt(g.weight)) * 10) / 10} hollow />
              ))}
            {pyx.map((p, x) => {
              const g = cur ? cur.groups[cur.assign[x]] : null;
              return (
                <Draggable
                  key={`d${x}`}
                  value={toXY(p)}
                  onChange={(q: Vec2) => {
                    const np = fromXY(q);
                    setPyx((prev) => prev.map((r, i) => (i === x ? np : r)));
                  }}
                  color={g ? colorOf(g.members) : 'var(--viz-1)'}
                  r={Math.round((4 + 22 * Math.sqrt(pxv[x] / 2)) * 10) / 10}
                  name={`${en ? 'distribution' : 'distribución'} p(y | x${x + 1})`}
                />
              );
            })}
          </Plot>
        </div>
        <div style={{ minWidth: 0 }}>
          <div style={{ font: '600 0.78rem var(--font-sans)', color: 'var(--ink-2)', margin: '0 0 0.2rem 0.25rem' }}>
            <RichText text={en ? "Information curve traced by annealing" : "Curva de información que traza el recocido"} />
          </div>
          <Plot x={[0, xMax]} y={[0, yMax]} equal={false} height={narrow ? 210 : 230} grid="major" margin={{ left: 44, bottom: 36, top: 8, right: 10 }} xLabel="I(X;T) (bits)" yLabel="I(T;Y)" ariaLabel={en ? "Information curve I(T;Y) versus I(X;T)" : "Curva de información I(T;Y) frente a I(X;T)"}>
            <Segment from={[0, 0]} to={[Math.min(Ixy, xMax), Math.min(Ixy, xMax)]} color="var(--ink-3)" width={1} dashed />
            <Segment from={[0, Ixy]} to={[xMax, Ixy]} color="var(--ink-2)" width={1.25} dashed />
            {path && <Curve points={path.map((s) => [s.ix, s.iy] as Vec2)} color="var(--viz-1)" width={2} />}
            {path && trans.map((i) => <PointMark key={`t${i}`} at={[path[i].ix, path[i].iy]} color="var(--viz-1)" r={3} hollow />)}
            {cur && cur.beta > 0 && (
              <Segment
                from={[Math.max(0, cur.ix - 0.6 * xMax), cur.iy - (Math.min(cur.ix, 0.6 * xMax)) / cur.beta]}
                to={[Math.min(xMax, cur.ix + 0.6 * xMax), cur.iy + (Math.min(xMax - cur.ix, 0.6 * xMax)) / cur.beta]}
                color="var(--viz-5)"
                width={1.25}
                dashed
              />
            )}
            {cur && <PointMark at={[cur.ix, cur.iy]} color="var(--viz-5)" r={6} />}
            <PlotText at={[xMax, Ixy]} anchor="end" offset={[-4, -9]} style={{ fontSize: 11 }}>
              I(X;Y)
            </PlotText>
          </Plot>
          <div style={{ font: '600 0.78rem var(--font-sans)', color: 'var(--ink-2)', margin: '0.5rem 0 0.2rem 0.25rem' }}>
            <RichText text={en ? "Distinct clusters versus $\\beta$ and predicted threshold $1/\\rho_m^2$" : "Clusters distintos según $\\beta$ y umbral previsto $1/\\rho_m^2$"} />
          </div>
          <Plot x={[LB0 - 0.12, LB1]} y={[-2.2, 9]} equal={false} height={narrow ? 130 : 140} grid={false} axes={false} ticks={false} margin={{ left: 6, bottom: 4, top: 6, right: 10 }} ariaLabel={en ? "Number of clusters versus β" : "Número de clusters frente a β"}>
            {[1, 2, 4, 8].map((c) => (
              <g key={c}>
                <Segment from={[LB0, c]} to={[LB1, c]} color="var(--viz-grid)" width={1} />
                <PlotText at={[LB0, c]} anchor="end" offset={[-4, 0]} style={{ fontSize: 10.5 }}>
                  {String(c)}
                </PlotText>
              </g>
            ))}
            {bTicks.map((b) => (
              <PlotText key={b} at={[Math.log10(b), -1.2]} style={{ fontSize: 10.5 }}>
                {`β = ${b}`}
              </PlotText>
            ))}
            <Segment from={[LB0, 0]} to={[LB1, 0]} color="var(--viz-axis)" width={1} />
            {Number.isFinite(betaC) && Math.log10(betaC) < LB1 && <Segment from={[Math.log10(betaC), 0]} to={[Math.log10(betaC), 9]} color="var(--ink-2)" width={1.25} dashed />}
            {path && (
              <Curve
                points={path.flatMap((s, i) => {
                  const lb = Math.log10(s.beta);
                  const nb = i + 1 < path.length ? Math.log10(path[i + 1].beta) : lb;
                  return [[lb, s.groups.length] as Vec2, [nb, s.groups.length] as Vec2];
                })}
                color="var(--viz-1)"
                width={2}
              />
            )}
            {cur && <Segment from={[Math.log10(cur.beta), 0]} to={[Math.log10(cur.beta), 9]} color="var(--viz-5)" width={1.5} />}
          </Plot>
        </div>
      </div>
      <div style={{ marginTop: '0.4rem' }}>
        <Legend
          items={[
            { label: en ? 'information curve (annealing)' : 'curva de información (recocido)', color: 'var(--viz-1)', kind: 'line' },
            { label: en ? 'current solution and line of slope $1/\\beta$' : 'solución actual y recta de pendiente $1/\\beta$', color: 'var(--viz-5)', kind: 'dash' },
            { label: en ? 'bounds $I(T;Y) \\le I(X;T)$ and $I(T;Y) \\le I(X;Y)$; threshold $1/\\rho_m^2$' : 'cotas $I(T;Y) \\le I(X;T)$ y $I(T;Y) \\le I(X;Y)$; umbral $1/\\rho_m^2$', color: 'var(--ink-2)', kind: 'dash' },
          ]}
        />
      </div>
    </Widget>
  );
}
