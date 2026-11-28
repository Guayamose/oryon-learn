import { useEffect, useMemo, useState } from 'react';
import { Widget, Segmented, Readout, Callout, RichText, Legend, Player, useStepper } from '@/widgets/kit';
import {
  useNarrow,
  useWidth,
  num,
  pct,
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
  treeAt,
  type LossCfg,
} from './lib';

/*
  Interactivo 1 de m11-l17: gradient boosting en 1D.
  Pregunta: ¿qué hace cada iteración del gradient boosting y qué cambia con la tasa de aprendizaje ν?
  Modelo explícito (lo describe el pie de figura): x ~ U[0, 1], y = f(x) + 0.35 ε con f(x) = sin(2πx) + 0.6x,
  n = 50 de entrenamiento (semilla 7) y 400 de validación (semilla 1007). Pérdida cuadrática, árboles de
  profundidad elegible. En cada paso m se ven F_m, los pseudo-residuos (aquí, residuos) como flechas, el árbol
  h_{m+1} ajustado a ellos y el paso ν h_{m+1}; abajo, el error de entrenamiento y de validación en función de m.
  Todo se calcula en el navegador con el mismo algoritmo que la celda de la lección.
*/

const M = 200;
const NU_OPTS = ['1', '0.5', '0.2', '0.1', '0.05'] as const;
type NuKey = (typeof NU_OPTS)[number];
const DEPTH_OPTS = ['1', '2', '3'] as const;
type DepthKey = (typeof DEPTH_OPTS)[number];
const L2: LossCfg = { kind: 'l2', tau: 0.5, alpha: 0.9 };
const GRID = 241;
const TGRID = Float64Array.from({ length: GRID }, (_, j) => j / (GRID - 1));

const TRAIN = sample1D(7, 50, 0.35);
const VAL = sample1D(1007, 400, 0.35);

const mse = (y: Float64Array, F: Float64Array) => {
  let s = 0;
  for (let i = 0; i < y.length; i++) s += (y[i] - F[i]) ** 2;
  return s / y.length;
};

export default function FunctionalGD1D({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const narrow = useNarrow();
  const [ref, w] = useWidth<HTMLDivElement>(640, 260);
  const [nuK, setNuK] = useState<NuKey>('0.1');
  const [depthK, setDepthK] = useState<DepthKey>('2');
  const nu = Number(nuK);
  const depth = Number(depthK);
  const st = useStepper(M + 1, { interval: 160 });
  const m = st.step;

  const run = useMemo(() => boost1D(TRAIN, L2, nu, depth, M), [nu, depth]);
  const curves = useMemo(() => evalStages(run, nu, TGRID, M), [run, nu]);
  const { trainErr, valErr, best } = useMemo(() => {
    const vs = evalStages(run, nu, VAL.x, M);
    const trainErr = run.stages.map((s) => mse(TRAIN.y, s.F));
    const valErr = vs.map((F) => mse(VAL.y, F));
    let best = 0;
    for (let k = 1; k <= M; k++) if (valErr[k] < valErr[best]) best = k;
    return { trainErr, valErr, best };
  }, [run, nu]);

  // al cambiar ν o la profundidad, se vuelve al principio
  useEffect(() => {
    st.reset();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [nu, depth]);

  const stage = run.stages[m];
  const tree = stage.tree;
  // fracción de ‖r‖² que capta el árbol: ‖h‖² / ‖r‖² (proyección ortogonal sobre las indicadoras de las hojas)
  let rr = 0;
  let hh = 0;
  for (let i = 0; i < stage.r.length; i++) {
    rr += stage.r[i] ** 2;
    const hv = treeAt(tree, TRAIN.x[i], 'mean');
    hh += hv * hv;
  }
  const captured = rr > 0 ? hh / rr : 0;

  const W = Math.max(260, w);
  const mg = { l: 34, r: 10, t: 10, b: 24 };
  const H1 = narrow ? 230 : 260;
  const H2 = narrow ? 150 : 170;
  const H3 = narrow ? 160 : 175;
  const sx = scaleOf(0, 1, mg.l, W - mg.r);
  const sy1 = scaleOf(-1.6, 2.2, H1 - mg.b, mg.t);
  const rMax = Math.max(0.4, ...Array.from(stage.r, (v) => Math.abs(v))) * 1.1;
  const sy2 = scaleOf(-rMax, rMax, H2 - mg.b, mg.t);
  const lx = (k: number) => Math.log10(1 + k);
  const sx3 = scaleOf(0, lx(M), mg.l, W - mg.r);
  const eMax = Math.max(0.6, trainErr[0], valErr[0]) * 1.05;
  const mg3 = { ...mg, b: 34 };
  const sy3 = scaleOf(0, eMax, H3 - mg3.b, mg3.t);

  const Fm = curves[m];
  const Fnext = m < M ? curves[m + 1] : null;
  const curvePath = (F: Float64Array) => pathOf(Array.from(F, (v, j) => [sx(TGRID[j]), sy1(Math.max(-2, Math.min(2.6, v)))]));
  const truthPath = pathOf(Array.from(TGRID, (t) => [sx(t), sy1(fTrue(t))]));
  // escalones del árbol en el panel de residuos
  const stepPath = (use: 'mean' | 'gamma', scale: number) => {
    const pts: [number, number][] = [];
    tree.forEach((L) => {
      const a = Math.max(0, L.lo);
      const b = Math.min(1, L.hi);
      const v = (use === 'mean' ? L.mean : L.gamma) * scale;
      pts.push([sx(a), sy2(v)], [sx(b), sy2(v)]);
    });
    return pathOf(pts);
  };
  const errPath = (e: number[]) => pathOf(e.map((v, k) => [sx3(lx(k)), sy3(Math.min(eMax, v))]));
  const mTicks = [0, 1, 3, 10, 30, 100, 200].map((v) => ({ v: lx(v), label: String(v) }));

  const reset = () => {
    setNuK('0.1');
    setDepthK('2');
    st.reset();
  };

  const past = m > best + 3 && valErr[m] > valErr[best] * 1.03;
  const status = past
    ? { tone: 'warn' as const, text: (en ? `Validation error reached its minimum at $m = ${best}$ (${num(valErr[best], 3)}) and is now ${num(valErr[m], 3)}: new trees fit noise in the 50 points. Training error keeps falling.` : `El error de validación tocó fondo en $m = ${best}$ (${num(valErr[best], 3)}) y ahora vale ${num(valErr[m], 3)}: los árboles nuevos ajustan el ruido de los 50 puntos. El de entrenamiento sigue bajando.`) }
    : m === 0
      ? { tone: 'info' as const, text: (en ? '$F_0$ is the mean of $y_i$: the best constant for squared loss. Arrows show the pseudo-residuals seen by the first tree.' : '$F_0$ es la media de las $y_i$: la mejor constante para la pérdida cuadrática. Las flechas son los pseudo-residuos que verá el primer árbol.') }
      : { tone: 'good' as const, text: (en ? `Each tree can draw only ${2 ** depth} steps, but adding steps of size $\\nu$ brings the curve closer to the data.` : `Cada árbol solo puede dibujar ${2 ** depth} escalones, pero sumando pasos de tamaño $\\nu$ la curva se acerca a los datos.`) };

  return (
    <Widget
      onReset={reset}
      hint={en ? "Play or step through the animation. Compare $\\nu = 1$ with $\\nu = 0.1$: see when and where validation reaches its minimum." : "Reproduce la animación o avanza paso a paso. Compara $\\nu = 1$ con $\\nu = 0.1$: mira cuándo toca fondo la curva de validación y a qué altura."}
      controls={
        <>
          <Segmented label={en ? "Learning rate $\\nu$" : "Tasa de aprendizaje $\\nu$"} value={nuK} onChange={setNuK} options={NU_OPTS.map((v) => ({ value: v, label: v }))} />
          <Segmented label={en ? "Tree depth" : "Profundidad del árbol"} value={depthK} onChange={setDepthK} options={DEPTH_OPTS.map((v) => ({ value: v, label: `${v} (${2 ** Number(v)} ${en ? 'leaves' : 'hojas'})` }))} />
          <Player stepper={st} label={(s) => `m = ${s}`} />
        </>
      }
      readouts={
        <>
          <Readout label={en ? "Iteration $m$" : "Iteración $m$"} value={String(m)} />
          <Readout label={en ? "Training MSE of $F_m$" : "ECM de entrenamiento de $F_m$"} value={num(trainErr[m], 4)} color="var(--viz-7)" />
          <Readout label={en ? "Validation MSE of $F_m$" : "ECM de validación de $F_m$"} value={num(valErr[m], 4)} color="var(--viz-5)" emphasis />
          <Readout label={en ? "Validation minimum" : "Mínimo de validación"} value={`${num(valErr[best], 4)} ${en ? 'at' : 'en'} m = ${best}`} />
          <Readout label={en ? "Fraction of $\\lVert \\vb{r} \\rVert^2$ captured by $h_{m+1}$" : "Fracción de $\\lVert \\vb{r} \\rVert^2$ que capta $h_{m+1}$"} value={pct(captured, 1)} />
          <Callout tone={status.tone}>
            <RichText text={status.text} />
          </Callout>
        </>
      }
    >
      <div ref={ref} style={{ minWidth: 0 }}>
        <div style={panelTitle}>
          <RichText text={(en ? `Data, $F_m$ and the next step $F_{m+1} = F_m + \\nu\\, h_{m+1}$` : `Datos, $F_m$ y el paso siguiente $F_{m+1} = F_m + \\nu\\, h_{m+1}$`)} />
        </div>
        <Frame width={W} height={H1} m={mg} sx={sx} sy={sy1} xTicks={linearTicks(0, 1, 5)} yTicks={linearTicks(-1, 2, 3)} ariaLabel={en ? "Data, current model and next step" : "Datos, modelo actual y paso siguiente"}>
          <path d={truthPath} fill="none" stroke="var(--ink-2)" strokeWidth={1.6} strokeDasharray="5 4" />
          {Array.from(TRAIN.x, (xi, i) => {
            const y0 = sy1(stage.F[i]);
            const y1 = sy1(TRAIN.y[i]);
            const up = y1 < y0;
            const len = Math.abs(y1 - y0);
            return (
              <g key={i}>
                <line x1={sx(xi)} x2={sx(xi)} y1={y0} y2={y1} stroke="var(--viz-8)" strokeWidth={1.3} opacity={0.8} />
                {len > 6 && (
                  <path
                    d={`M${sx(xi) - 3},${y1 + (up ? 5 : -5)}L${sx(xi)},${y1}L${sx(xi) + 3},${y1 + (up ? 5 : -5)}`}
                    fill="none"
                    stroke="var(--viz-8)"
                    strokeWidth={1.3}
                  />
                )}
              </g>
            );
          })}
          {Fnext && <path d={curvePath(Fnext)} fill="none" stroke="var(--viz-2)" strokeWidth={1.6} strokeDasharray="4 3" opacity={0.85} />}
          <path d={curvePath(Fm)} fill="none" stroke="var(--viz-2)" strokeWidth={2.6} />
          {Array.from(TRAIN.x, (xi, i) => (
            <circle key={`p${i}`} cx={sx(xi)} cy={sy1(TRAIN.y[i])} r={3.4} fill="var(--viz-1)" stroke="var(--viz-surface)" strokeWidth={1} />
          ))}
        </Frame>
        <div style={{ ...panelTitle, marginTop: '0.4rem' }}>
          <RichText text={(en ? `Pseudo-residuals $r_i = y_i - F_m(x_i)$ and tree $h_{m+1}$ fitted to them (${tree.length} leaves)` : `Pseudo-residuos $r_i = y_i - F_m(x_i)$ y el árbol $h_{m+1}$ ajustado a ellos (${tree.length} hojas)`)} />
        </div>
        <Frame width={W} height={H2} m={mg} sx={sx} sy={sy2} xTicks={linearTicks(0, 1, 5)} yTicks={linearTicks(-rMax, rMax, 4)} ariaLabel={en ? "Pseudo-residuals and fitted tree" : "Pseudo-residuos y árbol ajustado"}>
          <line x1={sx(0)} x2={sx(1)} y1={sy2(0)} y2={sy2(0)} stroke="var(--viz-axis)" strokeWidth={1} />
          {tree.slice(1).map((L, k) => (
            <line key={`c${k}`} x1={sx(L.lo)} x2={sx(L.lo)} y1={mg.t} y2={H2 - mg.b} stroke="var(--ink-3)" strokeWidth={1} strokeDasharray="2 3" />
          ))}
          {Array.from(TRAIN.x, (xi, i) => (
            <g key={i}>
              <line x1={sx(xi)} x2={sx(xi)} y1={sy2(0)} y2={sy2(stage.r[i])} stroke="var(--viz-8)" strokeWidth={1.3} opacity={0.75} />
              <circle cx={sx(xi)} cy={sy2(stage.r[i])} r={2.6} fill="var(--viz-8)" />
            </g>
          ))}
          <path d={stepPath('mean', nu) + `L${sx(1)},${sy2(0)}L${sx(0)},${sy2(0)}Z`} fill="var(--viz-3)" opacity={0.22} stroke="none" />
          <path d={stepPath('mean', 1)} fill="none" stroke="var(--viz-3)" strokeWidth={2.4} />
        </Frame>
        <div style={{ ...panelTitle, marginTop: '0.4rem' }}>
          <RichText text={en ? "Mean squared error versus $m$ (log scale on $1 + m$)" : "Error cuadrático medio frente a $m$ (escala logarítmica en $1 + m$)"} />
        </div>
        <Frame width={W} height={H3} m={mg3} sx={sx3} sy={sy3} xTicks={mTicks} yTicks={linearTicks(0, eMax, 3)} xLabel="m" ariaLabel={en ? "Training and validation error versus iterations" : "Error de entrenamiento y de validación frente a las iteraciones"}>
          <line x1={mg.l} x2={W - mg.r} y1={sy3(0.1225)} y2={sy3(0.1225)} stroke="var(--ink-3)" strokeWidth={1} strokeDasharray="3 3" />
          <path d={errPath(trainErr)} fill="none" stroke="var(--viz-7)" strokeWidth={2} />
          <path d={errPath(valErr)} fill="none" stroke="var(--viz-5)" strokeWidth={2.2} />
          <circle cx={sx3(lx(best))} cy={sy3(valErr[best])} r={4.5} fill="none" stroke="var(--viz-5)" strokeWidth={1.8} />
          <line x1={sx3(lx(m))} x2={sx3(lx(m))} y1={mg3.t} y2={H3 - mg3.b} stroke="var(--ink-2)" strokeWidth={1.2} />
          <SvgText x={mg.l + 6} y={sy3(0.1225) - 5} anchor="start" size={10} weight={500}>
            σ² = 0.1225
          </SvgText>
        </Frame>
      </div>
      <Legend
        items={[
          { label: en ? 'training data' : 'datos de entrenamiento', color: 'var(--viz-1)', kind: 'dot' },
          { label: en ? 'truth $f(x) = \\sin 2\\pi x + 0.6x$' : 'verdad $f(x) = \\sin 2\\pi x + 0.6x$', color: 'var(--ink-2)', kind: 'dash' },
          { label: en ? '$F_m$ (and dashed $F_{m+1}$)' : '$F_m$ (y $F_{m+1}$ discontinua)', color: 'var(--viz-2)', kind: 'line' },
          { label: en ? 'pseudo-residual $r_i$' : 'pseudo-residuo $r_i$', color: 'var(--viz-8)', kind: 'arrow' },
          { label: en ? 'tree $h_{m+1}$ (area: $\\nu h_{m+1}$)' : 'árbol $h_{m+1}$ (área: $\\nu h_{m+1}$)', color: 'var(--viz-3)', kind: 'line' },
          { label: en ? 'training MSE' : 'ECM de entrenamiento', color: 'var(--viz-7)', kind: 'line' },
          { label: en ? 'validation MSE (circle: minimum)' : 'ECM de validación (círculo: mínimo)', color: 'var(--viz-5)', kind: 'line' },
        ]}
      />
    </Widget>
  );
}
