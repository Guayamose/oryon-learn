import type { Locale } from '@/lib/i18n';
import { useMemo, useState } from 'react';
import { Widget, Plot, Draggable, PointMark, Polygon, Segment, usePlot, Segmented, Button, Readout, Callout, RichText, Legend, Player, useStepper, rng } from '@/widgets/kit';
import { useWidth, num, clamp, r2, Frame, SvgText, scaleOf, logScaleOf, panelTitle, CL } from './lib';
import { blobs, lloydTrace, bestOf, assign, randomInit, voronoiCells } from './core';

/*
  Interactivo 1 de m12-l02: Lloyd paso a paso sobre las celdas de Voronoi.
  Pregunta: ¿qué hace exactamente cada medio paso de Lloyd y por qué la inercia no puede subir?
  Modelo explícito: 70 puntos de tres gaussianas (dos grupos próximos a la izquierda y uno lejano a la derecha), k = 3.
  El historial sale de lloydTrace (core.ts): asignar a la celda de Voronoi, actualizar a la media, y repetir hasta que la asignación no cambia.
  La referencia J* es la mejor inercia de 30 siembras k-means++ sobre los mismos puntos (no es un óptimo demostrado).
*/

const BOX: [number, number, number, number] = [-10, 10, -5, 5];
const BASE = blobs(rng(2101), [
  { c: [-6, 1.7], s: 0.8, n: 22 },
  { c: [-6, -1.7], s: 0.8, n: 22 },
  { c: [5, 0], s: 0.9, n: 26 },
]);
const K = 3;

type Preset = 'spread' | 'same' | 'corner' | 'random' | 'own';
type P2 = [number, number];
const PRESETS: Record<Exclude<Preset, 'random' | 'own'>, P2[]> = {
  spread: [
    [-1, 4],
    [1, -4],
    [8, 4],
  ],
  same: [
    [-6, 0],
    [5, 2],
    [5, -2],
  ],
  corner: [
    [8, 4.5],
    [8, -4.5],
    [3, 0],
  ],
};

function Cloud({ X, n, z, moved }: { X: ArrayLike<number>; n: number; z: Int32Array | null; moved: Set<number> }) {
  const { sx, sy } = usePlot();
  const out = [];
  for (let i = 0; i < n; i++) {
    const m = moved.has(i);
    out.push(
      <circle
        key={i}
        cx={r2(sx(X[2 * i]))}
        cy={r2(sy(X[2 * i + 1]))}
        r={m ? 4.6 : 3.6}
        fill={z ? CL(z[i]) : 'var(--ink-3)'}
        stroke={m ? 'var(--ink)' : 'var(--viz-surface)'}
        strokeWidth={m ? 1.8 : 1}
        opacity={0.95}
      />,
    );
  }
  return <g>{out}</g>;
}

function Chart({ J, step, jstar, locale }: { J: (number | null)[]; step: number; jstar: number; locale: Locale }) {
  const en = locale === 'en';
  const [ref, w] = useWidth<HTMLDivElement>(560, 240);
  const H = 150;
  const mg = { l: 44, r: 12, t: 10, b: 30 };
  const W = Math.max(240, w);
  const vals = J.filter((v): v is number => v !== null);
  // escala logarítmica: la inercia cae varios órdenes de magnitud y los últimos escalones también tienen que verse
  const ymax = Math.max(...vals, jstar) * 1.25;
  const ymin = Math.max(1e-9, Math.min(...vals, jstar) * 0.8);
  const sx = scaleOf(1, Math.max(J.length - 1, 2), mg.l, W - mg.r);
  const sy = logScaleOf(ymin, ymax, H - mg.b, mg.t);
  const yTicks: { v: number; label: string }[] = [];
  for (let e = Math.floor(Math.log10(ymin)); e <= Math.ceil(Math.log10(ymax)); e++)
    for (const f of [1, 2, 5]) {
      const v = f * 10 ** e;
      if (v >= ymin && v <= ymax) yTicks.push({ v, label: String(v) });
    }
  const nx = Math.max(J.length - 1, 2);
  const stepx = Math.ceil(nx / 8);
  const xTicks = Array.from({ length: Math.floor((nx - 1) / stepx) + 1 }, (_, i) => ({ v: 1 + i * stepx, label: String(1 + i * stepx) }));
  // la escala usa toda la traza (ejes estables), pero solo se dibuja lo recorrido hasta el medio paso actual
  const pts = J.map((v, s) => (v === null || s > step ? null : { s, v })).filter(Boolean) as { s: number; v: number }[];
  const path = pts.map((p, i) => `${i ? 'L' : 'M'}${sx(p.s)},${sy(p.v)}`).join(' ');
  return (
    <div ref={ref} style={{ minWidth: 0 }}>
      <Frame width={W} height={H} m={mg} sx={sx} sy={sy} xTicks={xTicks} yTicks={yTicks} xLabel={en ? "half-step (1 assign, 2 update, 3 assign, …)" : "medio paso (1 asignar, 2 actualizar, 3 asignar, ...)"} yLabel={en ? "inertia J (log scale)" : "inercia J (escala log.)"} ariaLabel={en ? "Inertia at each Lloyd half-step" : "Inercia en cada medio paso de Lloyd"}>
        <line x1={mg.l} x2={W - mg.r} y1={sy(jstar)} y2={sy(jstar)} stroke="var(--ink-2)" strokeWidth={1.4} strokeDasharray="4 3" />
        <SvgText x={W - mg.r - 4} y={sy(jstar) - 5} anchor="end" size={10.5}>
          mejor conocida
        </SvgText>
        <path d={path} fill="none" stroke="var(--viz-1)" strokeWidth={1.6} opacity={0.5} />
        {pts.map((p) => (
          <circle key={p.s} cx={sx(p.s)} cy={sy(p.v)} r={p.s === step ? 5.5 : 3.4} fill={p.s % 2 === 1 ? 'var(--viz-1)' : 'var(--viz-3)'} stroke={p.s === step ? 'var(--ink)' : 'var(--viz-surface)'} strokeWidth={p.s === step ? 2 : 1} />
        ))}
      </Frame>
    </div>
  );
}

export default function LloydVoronoiStepper({ locale = 'es' }: { locale?: Locale }) {
  const en = locale === 'en';
  const [preset, setPreset] = useState<Preset>('same');
  const [c0, setC0] = useState<P2[]>(PRESETS.same);
  const [extra, setExtra] = useState<P2[]>([]);
  const [rseed, setRseed] = useState(0);

  const data = useMemo(() => {
    const n = BASE.n + extra.length;
    const X = new Float64Array(n * 2);
    X.set(BASE.X);
    extra.forEach((p, i) => {
      X[2 * (BASE.n + i)] = p[0];
      X[2 * (BASE.n + i) + 1] = p[1];
    });
    return { X, n };
  }, [extra]);

  const trace = useMemo(() => lloydTrace(data.X, data.n, 2, c0.flat(), K), [data, c0]);
  const jstar = useMemo(() => bestOf(data.X, data.n, 2, K, rng(1), 30).J, [data]);
  const st = useStepper(trace.length, { interval: 750 });
  const step = Math.min(st.step, trace.length - 1);
  const f = trace[step];
  const prevF = step > 0 ? trace[step - 1] : null;

  const cents: P2[] = Array.from({ length: K }, (_, c) => [f.C[2 * c], f.C[2 * c + 1]]);
  const cells = useMemo(() => voronoiCells(cents, BOX), [f]); // eslint-disable-line react-hooks/exhaustive-deps

  // puntos que cambian de grupo: en una asignación, respecto a la anterior; tras actualizar, los que ya no están en su celda
  const moved = useMemo(() => {
    const s = new Set<number>();
    if (!f.z) return s;
    if (f.phase === 'assign' && prevF && prevF.z) {
      for (let i = 0; i < data.n; i++) if (f.z[i] !== prevF.z[i]) s.add(i);
    } else if (f.phase === 'update') {
      const tmp = new Int32Array(data.n);
      assign(data.X, data.n, 2, f.C, K, tmp, f.z);
      for (let i = 0; i < data.n; i++) if (tmp[i] !== f.z[i]) s.add(i);
    }
    return s;
  }, [f, prevF, data]);

  const reset = (p: Preset, c: P2[]) => {
    setPreset(p);
    setC0(c);
    st.reset();
  };
  const choose = (p: Preset) => {
    if (p === 'random') {
      const r = rng(900 + rseed);
      const C = randomInit(data.X, data.n, 2, K, r);
      setRseed(rseed + 1);
      reset('random', [0, 1, 2].map((c) => [C[2 * c], C[2 * c + 1]] as P2));
    } else if (p !== 'own') reset(p, PRESETS[p]);
  };
  const onDrag = (c: number, v: P2) => {
    const next = c0.map((q, i) => (i === c ? ([clamp(v[0], BOX[0] + 0.3, BOX[1] - 0.3), clamp(v[1], BOX[2] + 0.3, BOX[3] - 0.3)] as P2) : q));
    setPreset('own');
    setC0(next);
  };

  const t = Math.ceil(step / 2);
  const phaseLabel = step === 0 ? (en ? "initial state" : 'estado inicial') : f.final ? (en ? "assignment unchanged, finished" : 'asignar: nada cambia, fin') : f.phase === 'assign' ? (en ? "assign to cell" : 'asignar a la celda') : (en ? "update to the mean" : 'actualizar a la media');
  const ratio = f.J !== null ? f.J / jstar : null;
  const fin = !!f.final;

  return (
    <Widget locale={locale}
      onReset={() => {
        setExtra([]);
        reset('same', PRESETS.same);
      }}
      hint={en ? "Drag the three centroids in the initial state. Click the background to add points. Press play or use the arrows to move one half-step at a time." : "En el estado inicial puedes arrastrar los tres centroides. Haz clic en el fondo para añadir puntos. Reproduce o avanza medio paso con las flechas."}
      controls={
        <>
          <Segmented
            label={en ? "Initial centroids" : "Centroides iniciales"}
            value={preset}
            onChange={choose}
            options={[
              { value: 'spread', label: (en ? "Spread out" : 'Repartidos') },
              { value: 'same', label: (en ? "Two in one cluster" : 'Dos en un grupo') },
              { value: 'corner', label: (en ? "From one corner" : 'Desde un rincón') },
              { value: 'random', label: (en ? "Random" : 'Al azar') },
            ]}
          />
          <Button onClick={() => { setExtra([]); st.reset(); }} disabled={extra.length === 0}>
            {en ? 'Remove added points' : 'Quitar los puntos añadidos'} ({extra.length})
          </Button>
        </>
      }
      readouts={
        <>
          <Readout label={en ? "Iteration" : "Iteración"} value={String(t)} />
          <Readout label={en ? "Step" : "Paso"} value={phaseLabel} />
          <Readout label={en ? "Inertia $J$" : "Inercia $J$"} value={f.J === null ? (en ? "n/a" : 'n/d') : num(f.J, 1)} emphasis color="var(--viz-1)" />
          <Readout label={en ? "$J^\\star$ (best of 30 k-means++ initializations)" : "$J^\\star$ (mejor de 30 siembras k-means++)"} value={num(jstar, 1)} />
          <Readout label={en ? "Points that change cluster" : "Puntos que cambian de grupo"} value={step === 0 ? (en ? "n/a" : 'n/d') : String(moved.size)} />
          <Callout tone={fin ? (ratio! < 1.01 ? 'good' : 'warn') : 'info'}>
            <RichText
              text={
                step === 0
                  ? (en ? "Only the centroids are shown. Each cell contains points closer to its centroid than any other." : 'Solo hay centroides. Cada celda es el conjunto de puntos del plano más cerca de su centroide.')
                  : fin
                    ? ratio! < 1.01
                      ? (en ? `Fixed point. Assignments no longer change and $J$ matches the best known value.` : `Punto fijo: la asignación ya no cambia. $J$ coincide con la mejor conocida.`)
                      : (en ? `Fixed point, but $J$ is ${num(ratio!, 2)} times the best known value. The algorithm is at a local optimum it cannot leave on its own.` : `Punto fijo, pero $J$ es ${num(ratio!, 2)} veces la mejor conocida: un óptimo local. El algoritmo no puede salir por sí solo.`)
                    : f.phase === 'assign'
                      ? (en ? `Assign each point to the nearest centroid. With centroids fixed, $J$ falls to ${num(f.J!, 1)}.` : `Cada punto pasa a la celda de su centroide más cercano: $J$ baja a ${num(f.J!, 1)} con los centroides quietos.`)
                      : (en ? `Move each centroid to the mean of its points. $J$ falls to ${num(f.J!, 1)}. Thick outlines mark points now outside the cell to which they are assigned.` : `Cada centroide salta a la media de sus puntos: $J$ baja a ${num(f.J!, 1)}. Los puntos con borde grueso quedan en una celda que ya no es la suya.`)
              }
            />
          </Callout>
        </>
      }
    >
      <div style={panelTitle}>
        <RichText text={en ? "Points, centroids and Voronoi cells" : "Puntos, centroides y celdas de Voronoi"} />
      </div>
      <Plot x={[BOX[0], BOX[1]]} y={[BOX[2], BOX[3]]} grid={false} ticks={false} axes={false} margin={{ top: 4, right: 4, bottom: 4, left: 4 }} onClick={(p) => {
          setExtra((e) => [...e, [clamp(p[0], BOX[0] + 0.2, BOX[1] - 0.2), clamp(p[1], BOX[2] + 0.2, BOX[3] - 0.2)] as P2]);
          st.reset();
        }} ariaLabel={en ? "Points colored by cluster, centroids and Voronoi cells" : "Puntos coloreados por grupo, centroides y celdas de Voronoi"}>
        {cells.map((poly, c) => (
          <Polygon key={c} points={poly} fill={CL(c)} fillOpacity={0.1} stroke={CL(c)} width={1.2} />
        ))}
        {step > 0 && f.phase === 'update' && prevF && cents.map((c, i) => <Segment key={i} from={[prevF.C[2 * i], prevF.C[2 * i + 1]]} to={c} color={CL(i)} width={2} dashed />)}
        <Cloud X={data.X} n={data.n} z={f.z} moved={moved} />
        {step === 0
          ? cents.map((c, i) => <Draggable key={i} value={c} onChange={(v) => onDrag(i, v)} color={CL(i)} r={8} name={(en ? `Centroid ${i + 1}` : `Centroide ${i + 1}`)} snap={0.1} />)
          : cents.map((c, i) => <PointMark key={i} at={c} color={CL(i)} r={8} />)}
      </Plot>
      <div style={{ margin: '0.45rem 0' }}>
        <Player locale={locale} stepper={st} label={(s) => (s === 0 ? (en ? "start" : 'inicio') : (en ? `iteration ${Math.ceil(s / 2)}, ${trace[s].phase === "assign" ? "assign" : "update"}` : `iteración ${Math.ceil(s / 2)}, ${trace[s].phase === 'assign' ? 'asignar' : 'actualizar'}`))} />
      </div>
      <div style={panelTitle}>
        <RichText text={en ? "Inertia $J$ after each half-step. Blue shows assignment and green shows update." : "Inercia $J$ tras cada medio paso (azul: asignar; verde: actualizar)"} />
      </div>
      <Chart locale={locale} J={trace.map((x) => x.J)} step={step} jstar={jstar} />
      <Legend
        items={[
          { label: (en ? "after assignment" : 'tras asignar'), color: 'var(--viz-1)', kind: 'dot' },
          { label: (en ? "after update" : 'tras actualizar'), color: 'var(--viz-3)', kind: 'dot' },
          { label: (en ? "best known $J^\\star$" : 'mejor conocida $J^\\star$'), color: 'var(--ink-2)', kind: 'dash' },
        ]}
      />
    </Widget>
  );
}
