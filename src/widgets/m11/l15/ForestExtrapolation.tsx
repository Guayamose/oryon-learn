import { useMemo, useState } from 'react';
import { Widget, Slider, Toggle, Readout, Callout, RichText, Legend, Button, ControlGroup } from '@/widgets/kit';
import { useWidth, useNarrow, sn, num, makeRng, sample1D, f1D, bootstrap, growRTree, rtreeAt, Frame, SvgText, scaleOf, linearTicks, pathOf, panelTitle, type RTree } from './lib';

/*
  Interactivo 4 de m11-l15: suavidad y extrapolación de los bosques.
  Pregunta: ¿qué forma tiene la media de muchos árboles, y qué predice fuera del rango de entrenamiento?
  Datos: modelo explícito de lib.ts, x ~ U[0, 1], y = 1.6x + 0.35 sin(2πx) + σ ε, n = 60 puntos.
  Modelos (todos calculados aquí, deterministas): un árbol de regresión sin podar, bagging de 200 árboles
  (bootstrap, corte óptimo) y Extra Trees de 200 árboles (sin bootstrap, umbral uniforme entre el mínimo y el
  máximo del nodo), los tres con el mismo tamaño mínimo de hoja, la recta de mínimos cuadrados como contraste y
  la interpolación lineal de los datos, que es el límite de Extra Trees con hojas de una fila (lo deduce el texto).
  Lecturas: predicción en x = 1.35 frente a f(1.35), máximo de las etiquetas, error cuadrático medio frente a f
  en [0, 1] (rejilla de 1001 puntos), variación total de la curva en [0, 1] y mayor salto entre puntos
  consecutivos de esa rejilla (Δx = 0.001).
*/

const N = 60;
const B = 200;
const XLO = -0.35;
const XHI = 1.35;
const NG = 341;

type Key = 'tree' | 'bag' | 'et' | 'ols' | 'lin';
const COLOR: Record<Key, string> = { tree: 'var(--ink-3)', bag: 'var(--viz-5)', et: 'var(--viz-7)', ols: 'var(--viz-6)', lin: 'var(--viz-4)' };
const LABEL: Record<Key, string> = { tree: 'un árbol', bag: 'bagging', et: 'Extra Trees', ols: 'recta MCO', lin: 'interpolación lineal' };
const LEAF0 = 3;

export default function ForestExtrapolation({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const labels: Record<Key, string> = en ? { tree: 'one tree', bag: 'bagging', et: 'Extra Trees', ols: 'OLS line', lin: 'linear interpolation' } : LABEL;
  const narrow = useNarrow();
  const [ref, w] = useWidth<HTMLDivElement>(640, 260);
  const [sigma, setSigma] = useState(0.25);
  const [minLeaf, setMinLeaf] = useState(LEAF0);
  const [seed, setSeed] = useState(3);
  const [show, setShow] = useState<Record<Key, boolean>>({ tree: true, bag: true, et: true, ols: false, lin: false });

  const data = useMemo(() => sample1D(N, sigma, seed), [sigma, seed]);

  const models = useMemo(() => {
    const g = makeRng(104729 + seed);
    const all = Array.from({ length: N }, (_, i) => i);
    const single = growRTree(data.x, data.y, all, minLeaf, false, g);
    const bag: RTree[] = [];
    const et: RTree[] = [];
    for (let b = 0; b < B; b++) bag.push(growRTree(data.x, data.y, bootstrap(N, g), minLeaf, false, g));
    for (let b = 0; b < B; b++) et.push(growRTree(data.x, data.y, all, minLeaf, true, g));
    // recta de mínimos cuadrados
    let sx = 0;
    let sy = 0;
    for (let i = 0; i < N; i++) {
      sx += data.x[i];
      sy += data.y[i];
    }
    const mx = sx / N;
    const my = sy / N;
    let sxy = 0;
    let sxx = 0;
    for (let i = 0; i < N; i++) {
      sxy += (data.x[i] - mx) * (data.y[i] - my);
      sxx += (data.x[i] - mx) ** 2;
    }
    const beta = sxy / sxx;
    // interpolación lineal de los puntos ordenados por x (constante fuera del rango)
    const ord = all.slice().sort((a, b) => data.x[a] - data.x[b]);
    const lin = (t: number) => {
      if (t <= data.x[ord[0]]) return data.y[ord[0]];
      let lo = 0;
      let hi = N - 1;
      if (t >= data.x[ord[hi]]) return data.y[ord[hi]];
      while (hi - lo > 1) {
        const mid = (lo + hi) >> 1;
        if (data.x[ord[mid]] <= t) lo = mid;
        else hi = mid;
      }
      const xa = data.x[ord[lo]];
      const xb = data.x[ord[hi]];
      return data.y[ord[lo]] + ((data.y[ord[hi]] - data.y[ord[lo]]) * (t - xa)) / (xb - xa);
    };
    const pred: Record<Key, (t: number) => number> = {
      tree: (t) => rtreeAt(single, t),
      bag: (t) => bag.reduce((a, T) => a + rtreeAt(T, t), 0) / B,
      et: (t) => et.reduce((a, T) => a + rtreeAt(T, t), 0) / B,
      ols: (t) => my + beta * (t - mx),
      lin,
    };
    const grid = Array.from({ length: NG }, (_, i) => XLO + ((XHI - XLO) * i) / (NG - 1));
    const curves = Object.fromEntries((Object.keys(pred) as Key[]).map((k) => [k, grid.map((t) => pred[k](t))])) as Record<Key, number[]>;
    // error integrado y variación total en [0, 1]
    const stats = Object.fromEntries(
      (Object.keys(pred) as Key[]).map((k) => {
        let ise = 0;
        let tv = 0;
        let jump = 0;
        let prev = pred[k](0);
        for (let i = 0; i <= 1000; i++) {
          const t = i / 1000;
          const v = pred[k](t);
          ise += (v - f1D(t)) ** 2;
          if (i > 0) {
            tv += Math.abs(v - prev);
            jump = Math.max(jump, Math.abs(v - prev));
          }
          prev = v;
        }
        return [k, { ise: ise / 1001, tv, jump, end: pred[k](XHI) }];
      }),
    ) as Record<Key, { ise: number; tv: number; jump: number; end: number }>;
    return { grid, curves, stats, leaves: single.val.length };
  }, [data, minLeaf, seed]);

  const ymax = Math.max(...Array.from(data.y));
  const ymin = Math.min(...Array.from(data.y));
  let tvTrue = 0;
  let jumpTrue = 0;
  for (let i = 1; i <= 1000; i++) {
    const d = Math.abs(f1D(i / 1000) - f1D((i - 1) / 1000));
    tvTrue += d;
    jumpTrue = Math.max(jumpTrue, d);
  }

  const W = Math.max(260, w);
  const H = narrow ? 280 : 330;
  const mg = { l: 40, r: 12, t: 10, b: 34 };
  const sxs = scaleOf(XLO, XHI, mg.l, W - mg.r);
  const lo = Math.min(-0.9, ymin - 0.2);
  const hi = Math.max(2.4, ymax + 0.2);
  const sys = scaleOf(lo, hi, H - mg.b, mg.t);
  const path = (arr: number[]) => pathOf(models.grid.map((t, i) => [sxs(t), sys(arr[i])]));
  const truth = pathOf(models.grid.map((t) => [sxs(t), sys(f1D(t))]));

  const reset = () => {
    setSigma(0.25);
    setMinLeaf(LEAF0);
    setSeed(3);
    setShow({ tree: true, bag: true, et: true, ols: false, lin: false });
  };

  const st = models.stats;
  const extrap = (en ? `At $x = ${XHI}$ the trend is ${sn(f1D(XHI), 2)}, but bagging predicts ${sn(st.bag.end, 2)} and Extra Trees ${sn(st.et.end, 2)}: never above the largest observed label (${sn(ymax, 2)}).` : `En $x = ${XHI}$ la tendencia vale ${sn(f1D(XHI), 2)}, pero bagging predice ${sn(st.bag.end, 2)} y Extra Trees ${sn(st.et.end, 2)}: nunca más que la mayor etiqueta vista (${sn(ymax, 2)}).`);
  const smooth =
    minLeaf === 1
      ? (en ? `With single-row leaves each Extra Trees tree passes through every point and the forest nearly linearly interpolates the data (enable its curve): continuous, but copies noise. Total variation on $[0, 1]$: ${num(st.et.tv, 2)} versus ${num(st.bag.tv, 2)} for bagging and ${num(tvTrue, 2)} for truth.` : `Con hojas de una fila, cada árbol de Extra Trees pasa por todos los puntos y el bosque es casi la interpolación lineal de los datos (activa su curva): continuo, pero copia el ruido. Variación total en $[0, 1]$: ${num(st.et.tv, 2)} frente a ${num(st.bag.tv, 2)} de bagging y ${num(tvTrue, 2)} de la verdadera.`)
      : st.et.tv < st.bag.tv
        ? (en ? `Within $[0, 1]$, Extra Trees is smoother: total variation ${num(st.et.tv, 2)} versus ${num(st.bag.tv, 2)} for bagging (truth: ${num(tvTrue, 2)}) and largest jump ${num(st.et.jump, 3)} versus ${num(st.bag.jump, 3)}.` : `Dentro de $[0, 1]$, Extra Trees es la curva más suave: variación total ${num(st.et.tv, 2)} frente a ${num(st.bag.tv, 2)} de bagging (verdadera: ${num(tvTrue, 2)}) y mayor salto ${num(st.et.jump, 3)} frente a ${num(st.bag.jump, 3)}.`)
        : (en ? `Total variation on $[0, 1]$: Extra Trees ${num(st.et.tv, 2)}, bagging ${num(st.bag.tv, 2)}, truth ${num(tvTrue, 2)}.` : `Variación total en $[0, 1]$: Extra Trees ${num(st.et.tv, 2)}, bagging ${num(st.bag.tv, 2)}, verdadera ${num(tvTrue, 2)}.`);
  const msg = `${extrap} ${smooth}`;

  return (
    <Widget
      layout="bottom"
      onReset={reset}
      hint={en ? "Compare curves inside and outside the shaded range. Lower minimum leaf size to 1 and enable linear interpolation; also try more noise." : "Compara las curvas dentro y fuera del rango sombreado. Baja el tamaño mínimo de hoja a 1 y activa la interpolación lineal; prueba también con más ruido."}
      controls={
        <>
          <ControlGroup title={en ? "Curves" : "Curvas"}>
            {(Object.keys(LABEL) as Key[]).map((k) => (
              <Toggle key={k} label={labels[k]} checked={show[k]} color={COLOR[k]} onChange={(v) => setShow({ ...show, [k]: v })} />
            ))}
          </ControlGroup>
          <Slider label={en ? "Minimum leaf size" : "Tamaño mínimo de hoja"} value={minLeaf} min={1} max={15} step={1} onChange={setMinLeaf} />
          <Slider label={en ? "Noise $\\sigma$" : "Ruido $\\sigma$"} value={sigma} min={0.05} max={0.6} step={0.05} onChange={setSigma} format={(v) => num(v, 2)} />
          <Button onClick={() => setSeed((s) => s + 1)}>{en ? 'Other data' : 'Otros datos'}</Button>
        </>
      }
      readouts={
        <>
          <Readout label={en ? `$f(${XHI})$, trend` : `$f(${XHI})$, la tendencia`} value={sn(f1D(XHI), 2)} color="var(--ink-2)" />
          <Readout label={en ? "Largest training label" : "Mayor etiqueta de entrenamiento"} value={sn(ymax, 2)} />
          <Readout label={en ? `Prediction at $x = ${XHI}$: bagging / Extra Trees` : `Predicción en $x = ${XHI}$: bagging / Extra Trees`} value={`${sn(st.bag.end, 2)} / ${sn(st.et.end, 2)}`} emphasis />
          <Readout label={en ? "MSE against $f$ on $[0, 1]$: tree / bagging / ET" : "ECM frente a $f$ en $[0, 1]$: árbol / bagging / ET"} value={`${num(st.tree.ise, 3)} / ${num(st.bag.ise, 3)} / ${num(st.et.ise, 3)}`} />
          <Readout label={en ? "Total variation on $[0, 1]$: bagging / ET ($f$)" : "Variación total en $[0, 1]$: bagging / ET ($f$)"} value={`${num(st.bag.tv, 2)} / ${num(st.et.tv, 2)} (${num(tvTrue, 2)})`} />
          <Readout label={en ? "Largest jump ($\\Delta x = 0.001$): bagging / ET ($f$)" : "Mayor salto ($\\Delta x = 0.001$): bagging / ET ($f$)"} value={`${num(st.bag.jump, 3)} / ${num(st.et.jump, 3)} (${num(jumpTrue, 3)})`} />
          <Callout tone="info">
            <RichText text={msg} />
          </Callout>
        </>
      }
    >
      <div ref={ref} style={{ minWidth: 0 }}>
        <div style={panelTitle}>
          <RichText text={en ? `$n = ${N}$ points in $[0, 1]$ (shaded); forests of ${B} trees. Dashed: trend $f$` : `$n = ${N}$ puntos en $[0, 1]$ (sombreado); bosques de ${B} árboles. Discontinua: la tendencia $f$`} />
        </div>
        <Frame width={W} height={H} m={mg} sx={sxs} sy={sys} xTicks={linearTicks(XLO, XHI, 6)} yTicks={linearTicks(lo, hi, 5)} xLabel="x" ariaLabel={en ? "Tree, bagging and Extra Trees predictions inside and outside the training range" : "Predicciones de un árbol, bagging y Extra Trees dentro y fuera del rango de entrenamiento"}>
          <rect x={sxs(0)} y={mg.t} width={sxs(1) - sxs(0)} height={H - mg.b - mg.t} fill="var(--viz-1)" opacity={0.07} />
          <line x1={mg.l} x2={W - mg.r} y1={sys(ymax)} y2={sys(ymax)} stroke="var(--ink-3)" strokeWidth={1} strokeDasharray="2 3" />
          <path d={truth} fill="none" stroke="var(--ink-2)" strokeWidth={1.6} strokeDasharray="6 4" />
          {Array.from(data.x).map((x, i) => (
            <circle key={i} cx={sxs(x)} cy={sys(data.y[i])} r={2.6} fill="var(--viz-1)" opacity={0.75} />
          ))}
          {(['ols', 'lin', 'tree', 'bag', 'et'] as Key[])
            .filter((k) => show[k])
            .map((k) => (
              <path key={k} d={path(models.curves[k])} fill="none" stroke={COLOR[k]} strokeWidth={k === 'tree' ? 1.4 : k === 'lin' ? 1.6 : 2.4} strokeDasharray={k === 'lin' ? '3 3' : undefined} />
            ))}
          <SvgText x={sxs(XLO) + 4} y={sys(ymax) - 4} size={10} weight={500}>
            mayor etiqueta
          </SvgText>
          <SvgText x={sxs(0.5)} y={mg.t + 12} anchor="middle" size={10} weight={500}>
            rango de entrenamiento
          </SvgText>
        </Frame>
        <Legend
          items={[
            ...(Object.keys(LABEL) as Key[]).filter((k) => show[k]).map((k) => ({ label: labels[k], color: COLOR[k], kind: (k === 'lin' ? 'dash' : 'line') as 'dash' | 'line' })),
            { label: en ? 'trend $f$' : 'tendencia $f$', color: 'var(--ink-2)', kind: 'dash' as const },
            { label: en ? 'data' : 'datos', color: 'var(--viz-1)', kind: 'dot' as const },
          ]}
        />
      </div>
    </Widget>
  );
}
