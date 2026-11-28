import { useMemo, useState } from 'react';
import {
  Widget,
  Plot,
  Contours,
  Curve,
  Segment,
  Polygon,
  PointMark,
  Draggable,
  Segmented,
  Toggle,
  Readout,
  Callout,
  RichText,
  LineChart,
  Player,
  useStepper,
  useNarrow,
  type Vec2,
} from '@/widgets/kit';
import { COL, constrainedMin, fQ, hullIdx, projPoly, runAway, runFW, runPGD, sci, clamp, type Where } from './lib';

/*
  Interactivo 1 de m06-l12: Frank-Wolfe frente a proyección.
  Pregunta: ¿cuándo es rápido cada método y por qué Frank-Wolfe zigzaguea?
  En un polígono convexo editable se minimiza f(x) = ½(x − c)ᵀQ(x − c). El gradiente proyectado (paso 1/L) salta fuera,
  se proyecta y se desliza por la frontera; Frank-Wolfe avanza hacia el vértice que minimiza el modelo lineal.
  El lector arrastra c (el mínimo sin restricciones) para llevar el óptimo restringido al interior, a una arista o a un
  vértice, cambia el paso de Frank-Wolfe y activa los pasos de alejamiento. Las iteraciones hasta 10⁻⁶ se miden
  ejecutando cada método, y el gráfico muestra f − f* junto al gap de Frank-Wolfe, que siempre queda por encima.
*/

const K = 200;
const TOL = 1e-6;
const V0: Vec2[] = [
  [-2.2, -1.2],
  [1.8, -1.6],
  [2.6, 0.8],
  [0.4, 2.2],
  [-2.0, 1.4],
];
const PRESET: Record<Where, Vec2> = {
  interior: [0.3, 0.2],
  arista: [0.6, -3.0],
  vertice: [3.9, 1.9],
};
const X0: Vec2 = [-1.3, 0.6];
const LEVELS = [0.05, 0.2, 0.5, 1, 2, 3.5, 5.5, 8, 11];
const WIN = { x: [-3, 4.4] as [number, number], y: [-3.3, 2.6] as [number, number] };
const WHERE_TEXT: Record<Where, string> = { interior: 'en el interior', arista: 'en una arista', vertice: 'en un vértice' };

const firstBelow = (fs: number[], fstar: number, f0: number) => {
  const i = fs.findIndex((v) => v - fstar <= TOL * Math.max(f0, 1e-12));
  return i < 0 ? `> ${K}` : String(i);
};

export default function FwVsProjection({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const [verts, setVerts] = useState<Vec2[]>(V0);
  const [c, setC] = useState<Vec2>(PRESET.arista);
  const [x0, setX0] = useState<Vec2>(X0);
  const [mode, setMode] = useState<'open' | 'ls'>('ls');
  const [away, setAway] = useState(false);
  const [showPre, setShowPre] = useState(true);
  const narrow = useNarrow();

  const poly = useMemo(() => hullIdx(verts).map((i) => verts[i]), [verts]);
  const start = useMemo(() => projPoly(x0, poly), [x0, poly]);
  const opt = useMemo(() => constrainedMin(c, poly), [c, poly]);
  const pgd = useMemo(() => runPGD(c, poly, start, K), [c, poly, start]);
  const fw = useMemo(() => runFW(c, poly, start, K, mode), [c, poly, start, mode]);
  const aw = useMemo(() => runAway(c, poly, start, K), [c, poly, start]);

  const stepper = useStepper(K + 1, { interval: 110, startAtEnd: true });
  const k = Math.min(stepper.step, K);
  const f0 = fQ(start, c) - opt.f;

  const clampWin = (p: Vec2): Vec2 => [clamp(p[0], WIN.x[0], WIN.x[1]), clamp(p[1], WIN.y[0], WIN.y[1])];
  const levels = useMemo(() => {
    const ls = LEVELS.filter((l) => Math.abs(l - opt.f) > 0.04);
    return opt.f > 0.02 ? [...ls, opt.f].sort((a, b) => a - b) : ls;
  }, [opt.f]);
  const fC = useMemo(() => (x: number, y: number) => fQ([x, y], c), [c]);

  const err = (v: number) => Math.max(v - opt.f, 0);
  const pos = (arr: number[]) => arr.map((v, i) => [i, v] as [number, number]).filter(([, v]) => v > 1e-13 && Number.isFinite(v));
  const series = [
    { name: en ? 'Projected gradient' : 'Gradiente proyectado', color: COL.pgd, points: pos(pgd.fs.map(err)) },
    { name: `Frank-Wolfe (${mode === 'open' ? '2/(k + 2)' : (en ? 'line search' : 'búsqueda lineal')})`, color: COL.fw, points: pos(fw.fs.map(err)) },
    { name: en ? 'Frank-Wolfe gap' : 'Gap de Frank-Wolfe', color: COL.fw, dashed: true, points: pos(fw.gaps) },
    ...(away ? [{ name: en ? 'With away steps' : 'Con pasos de alejamiento', color: COL.away, points: pos(aw.fs.map(err)) }] : []),
  ];

  const sK = fw.s[k];
  const xFw = fw.pts[k];
  const xPg = pgd.pts[k];
  const prePg = pgd.pre[k];
  const prevPg = pgd.pts[Math.max(0, k - 1)];
  const jumped = k > 0 && Math.hypot(prePg[0] - xPg[0], prePg[1] - xPg[1]) > 1e-6;

  let status: { tone: 'info' | 'good' | 'warn'; text: string };
  if (en) {
  if (opt.where === 'arista' && !away) {
    status = {
      tone: 'warn',
      text:
        mode === 'ls'
          ? 'Zigzag: the optimum is on an edge rather than a vertex. Frank-Wolfe can only move toward vertices, alternates between edge endpoints and its error falls as $1/k$. Projected gradient identifies the edge and converges linearly. Enable away steps.'
          : 'With the fixed $2/(k+2)$ step, error falls somewhat faster here than with line search, but remains a power of $k$, not linear: each iteration must move toward a vertex that is not the optimum. Enable away steps.',
    };
  } else if (opt.where === 'arista' && away) {
    status = { tone: 'good', text: 'Away steps remove weight from the obstructing vertex: the method stays on the correct edge and converges linearly, like projected gradient.' };
  } else if (opt.where === 'interior') {
    status =
      mode === 'ls'
        ? { tone: 'info', text: 'Interior optimum: with line search Frank-Wolfe converges linearly, with a rate that worsens as the optimum approaches the boundary. Move $\\vb{c}$ toward an edge and watch it slow down.' }
        : { tone: 'warn', text: 'Interior optimum and step $2/(k+2)$: each iteration travels that fixed fraction toward a vertex even near the optimum, so it oscillates around the optimum and converges only sublinearly.' };
  } else {
    status = { tone: 'good', text: 'Optimum at a vertex: the linear oracle identifies it immediately and Frank-Wolfe arrives in very few iterations. This is its most favorable case.' };
  }
  } else {
  if (opt.where === 'arista' && !away) {
    status = {
      tone: 'warn',
      text:
        mode === 'ls'
          ? 'Zigzag: el óptimo está en una arista y no en un vértice. Frank-Wolfe solo puede moverse hacia vértices, alterna entre los dos extremos de la arista y su error baja como $1/k$. El gradiente proyectado identifica la arista y converge linealmente. Activa los pasos de alejamiento.'
          : 'Con el paso prefijado $2/(k+2)$ el error baja aquí algo más deprisa que con búsqueda lineal, pero sigue siendo una potencia de $k$, nunca de forma lineal: cada iteración tiene que acercarse a un vértice que no es el óptimo. Activa los pasos de alejamiento.',
    };
  } else if (opt.where === 'arista' && away) {
    status = { tone: 'good', text: 'Los pasos de alejamiento retiran peso del vértice que estorba: el método se queda en la arista correcta y converge linealmente, como el gradiente proyectado.' };
  } else if (opt.where === 'interior') {
    status =
      mode === 'ls'
        ? { tone: 'info', text: 'Óptimo interior: con búsqueda lineal Frank-Wolfe converge linealmente, con una tasa que empeora cuanto más cerca del borde está el óptimo. Acerca $\\vb{c}$ a una arista y mira cómo se frena.' }
        : { tone: 'warn', text: 'Óptimo interior y paso $2/(k+2)$: en cada iteración el método recorre esa fracción prefijada del camino hacia algún vértice aunque ya esté cerca del óptimo, así que oscila alrededor del óptimo y solo converge de forma sublineal.' };
  } else {
    status = { tone: 'good', text: 'Óptimo en un vértice: el oráculo lineal lo señala enseguida y Frank-Wolfe llega en muy pocas iteraciones. Es el caso más favorable para él.' };
  }
  }

  const reset = () => {
    setVerts(V0);
    setC(PRESET.arista);
    setX0(X0);
    setMode('ls');
    setAway(false);
    setShowPre(true);
    stepper.setPlaying(false);
    stepper.setStep(K);
  };

  return (
    <Widget
      locale={locale}
      onReset={reset}
      hint={en ? "Drag $\\vb{c}$, the starting point, or the polygon vertices, and play to follow the iterations." : "Arrastra $\\vb{c}$, el punto de partida o los vértices del polígono, y reproduce para seguir las iteraciones."}
      controls={
        <>
          <Segmented<Where>
            label={en ? "Move the optimum" : "Llevar el óptimo"}
            value={opt.where}
            onChange={(w) => setC(PRESET[w])}
            options={[
              { value: 'interior', label: 'Interior' },
              { value: 'arista', label: en ? 'Edge' : 'Arista' },
              { value: 'vertice', label: en ? 'Vertex' : 'Vértice' },
            ]}
          />
          <Segmented<'open' | 'ls'>
            label={en ? "Frank-Wolfe step" : "Paso de Frank-Wolfe"}
            value={mode}
            onChange={setMode}
            options={[
              { value: 'open', label: '$2/(k+2)$' },
              { value: 'ls', label: en ? 'Line search' : 'Búsqueda lineal' },
            ]}
          />
          <Toggle label={en ? "Away steps" : "Pasos de alejamiento"} checked={away} onChange={setAway} color={COL.away} />
          <Toggle label={en ? "Step before projection" : "Paso antes de proyectar"} checked={showPre} onChange={setShowPre} color={COL.pgd} />
          <Player locale={locale} stepper={stepper} label={() => `k = ${k}`} />
        </>
      }
      readouts={
        <>
          <Readout label={en ? "Constrained optimum" : "Óptimo restringido"} value={en ? ({interior: 'in the interior', arista: 'on an edge', vertice: 'at a vertex'} as Record<Where, string>)[opt.where] : WHERE_TEXT[opt.where]} />
          <Readout label={en ? "Projected gradient: iterations to $10^{-6}$" : "Gradiente proyectado: iteraciones hasta $10^{-6}$"} value={firstBelow(pgd.fs, opt.f, f0)} color={COL.pgd} emphasis />
          <Readout label={en ? "Frank-Wolfe: iterations to $10^{-6}$" : "Frank-Wolfe: iteraciones hasta $10^{-6}$"} value={firstBelow(fw.fs, opt.f, f0)} color={COL.fw} emphasis />
          {away && <Readout label={en ? "With away steps" : "Con pasos de alejamiento"} value={firstBelow(aw.fs, opt.f, f0)} color={COL.away} emphasis />}
          <Readout label={`Frank-Wolfe ${en ? 'at' : 'en'} k = ${k}: $f - f^\\star$`} value={sci(err(fw.fs[k]))} color={COL.fw} />
          <Readout label={en ? "its gap, an upper bound" : "su gap, que lo acota"} value={sci(fw.gaps[k])} color={COL.fw} />
          <Callout tone={status.tone}>
            <RichText text={status.text} />
          </Callout>
        </>
      }
    >
      <div style={{ minWidth: 0 }}>
        <Plot x={WIN.x} y={WIN.y} height={narrow ? 300 : 400} grid={false} ticks={false} axes={false} ariaLabel={en ? "Feasible polygon, contours and trajectories of both methods" : "Polígono factible, curvas de nivel y trayectorias de los dos métodos"}>
          <Polygon points={poly} fill={COL.set} fillOpacity={0.1} stroke="var(--ink-2)" width={1.6} />
          <Contours f={fC} levels={levels} color={(l) => (Math.abs(l - opt.f) < 1e-9 ? 'var(--ink-2)' : COL.level)} width={1.1} />
          <Curve points={pgd.pts.slice(0, k + 1)} color={COL.pgd} width={2.2} />
          <Curve points={fw.pts.slice(0, k + 1)} color={COL.fw} width={2} />
          {away && <Curve points={aw.pts.slice(0, k + 1)} color={COL.away} width={2} dashed />}
          {showPre && jumped && (
            <>
              <Segment from={prevPg} to={prePg} color={COL.pgd} width={1.5} dashed opacity={0.85} />
              <Segment from={prePg} to={xPg} color={COL.pgd} width={1.2} dashed opacity={0.6} />
              <PointMark at={prePg} color={COL.pgd} r={3.5} hollow />
            </>
          )}
          <Segment from={xFw} to={poly[sK] ?? xFw} color={COL.fw} width={1.4} dashed opacity={0.8} />
          {poly[sK] && <PointMark at={poly[sK]} color={COL.fw} r={7} hollow />}
          <PointMark at={opt.x} color="var(--ink-2)" r={5.5} hollow />
          <PointMark at={xPg} color={COL.pgd} r={4.5} />
          <PointMark at={xFw} color={COL.fw} r={4.5} />
          {away && <PointMark at={aw.pts[k]} color={COL.away} r={4} />}
          {verts.map((v, i) => (
            <Draggable
              key={i}
              value={v}
              onChange={(p) => setVerts(verts.map((w, j) => (j === i ? clampWin(p) : w)))}
              constrain={clampWin}
              color="var(--ink-3)"
              r={5}
              name={`${en ? 'polygon vertex' : 'vértice'} ${i + 1}${en ? '' : ' del polígono'}`}
            />
          ))}
          <Draggable value={start} onChange={(p) => setX0(p)} constrain={(p) => projPoly(clampWin(p), poly)} color="var(--ink-2)" r={6} label="\vb{x}_0" labelOffset={[-4, -18]} name={en ? "starting point" : "punto de partida"} />
          <Draggable value={c} onChange={(p) => setC(clampWin(p))} constrain={clampWin} color="var(--ink)" r={6} label="\vb{c}" labelOffset={[12, -14]} name={en ? "unconstrained minimum c" : "mínimo sin restricciones c"} />
        </Plot>
      </div>
      <div style={{ minWidth: 0, marginTop: '0.5rem' }}>
        <LineChart height={narrow ? 210 : 240} marker={k} series={series} x={{ label: en ? 'iteration k' : 'iteración k', domain: [0, K] }} y={{ label: 'f − f*', log: true, domain: [1e-12, 30] }} />
      </div>
    </Widget>
  );
}
