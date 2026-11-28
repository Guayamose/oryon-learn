import { useMemo, useRef, useState, type PointerEvent, type ReactElement } from 'react';
import { Widget, Segmented, Button, Readout, Legend, Player, useStepper, RichText, useWidth, useNarrow, VIZ } from '@/widgets/kit';
import {
  LETTERS,
  adversarialWeights,
  analyze,
  bruteWeighted,
  deadlineOracle,
  forestOracle,
  greedyMatroid,
  matchingOracle,
  popcount,
  prng,
  px,
  setText,
  vectorOracle,
  weightOf,
  type Edge,
} from './lib';

/*
  Interactivo 3 de m08-l14: ¿es un matroide?
  Cuatro sistemas de conjuntos (bosques y emparejamientos del mismo grafo, vectores del plano, tareas con plazos) con su
  oráculo de independencia. Se enumeran todos los subconjuntos: se comprueba el axioma de aumento y, si falla, se muestra un
  par (A, B) que lo viola. En el segundo modo se ejecuta el voraz con pesos editables y se compara con el óptimo; el botón de
  Rado-Edmonds construye los pesos de la demostración del recíproco, con los que el voraz falla en un sistema que no es matroide.
*/

type Sys = 'forest' | 'matching' | 'vectors' | 'tasks';
type View = 'axiom' | 'greedy';
interface E {
  u: number;
  v: number;
  w: number;
}
interface Vc {
  x: number; // en medios
  y: number;
  w: number;
}
interface Tk {
  d: number;
  w: number;
}

const NV = [
  [0.13, 0.2],
  [0.5, 0.09],
  [0.87, 0.2],
  [0.13, 0.8],
  [0.5, 0.91],
  [0.87, 0.8],
  [0.5, 0.5],
];
const EDGES0: E[] = [
  { u: 0, v: 1, w: 6 },
  { u: 1, v: 2, w: 3 },
  { u: 2, v: 5, w: 7 },
  { u: 5, v: 4, w: 4 },
  { u: 4, v: 3, w: 8 },
  { u: 3, v: 0, w: 2 },
  { u: 1, v: 6, w: 5 },
  { u: 6, v: 4, w: 9 },
];
const VECS0: Vc[] = [
  { x: 6, y: 0, w: 4 },
  { x: -3, y: 0, w: 7 },
  { x: 0, y: 4, w: 3 },
  { x: 4, y: 4, w: 6 },
  { x: -2, y: -2, w: 5 },
  { x: 2, y: -4, w: 2 },
];
const TASKS0: Tk[] = [
  { d: 2, w: 60 },
  { d: 1, w: 40 },
  { d: 2, w: 50 },
  { d: 3, w: 30 },
  { d: 1, w: 70 },
  { d: 4, w: 20 },
  { d: 4, w: 10 },
];
const MAXE = 10;
const MAXD = 6;

const SYS_LABEL: Record<Sys, string> = {
  forest: 'Bosques de un grafo',
  matching: 'Emparejamientos del mismo grafo',
  vectors: 'Vectores del plano',
  tasks: 'Tareas con plazos',
};

function NumField({ label, value, min, max, onChange, title }: { label: string; value: number; min: number; max: number; onChange: (v: number) => void; title?: string }) {
  return (
    <label title={title} style={{ display: 'inline-flex', alignItems: 'center', gap: 4, font: '600 0.8rem var(--font-sans)', color: 'var(--ink-2)' }}>
      {label}
      <input
        type="number"
        value={value}
        min={min}
        max={max}
        onChange={(e) => {
          const n = Math.round(Number(e.target.value));
          if (Number.isFinite(n)) onChange(Math.max(min, Math.min(max, n)));
        }}
        style={{ width: '3.4em', padding: '0.15rem 0.3rem', borderRadius: 6, border: '1px solid var(--viz-axis)', background: 'var(--surface)', color: 'var(--ink)', font: '0.8rem var(--font-sans)' }}
      />
    </label>
  );
}

export default function MatroidChecker({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const sysLabel = (key: Sys) => en ? ({ forest: 'Forests of a graph', matching: 'Matchings of the same graph', vectors: 'Plane vectors', tasks: 'Jobs with deadlines' } as Record<Sys, string>)[key] : SYS_LABEL[key];
  const [sys, setSys] = useState<Sys>('forest');
  const [view, setView] = useState<View>('axiom');
  const [edges, setEdges] = useState<E[]>(EDGES0);
  const [vecs, setVecs] = useState<Vc[]>(VECS0);
  const [tasks, setTasks] = useState<Tk[]>(TASKS0);
  const [vi, setVi] = useState(0);
  const [selV, setSelV] = useState<number | null>(null);
  const [seed, setSeed] = useState(1);
  const [wrapRef, w] = useWidth<HTMLDivElement>(600, 280);
  const narrow = useNarrow();
  const svgRef = useRef<SVGSVGElement>(null);
  const dragVec = useRef<number | null>(null);

  // ---------- modelo ----------
  const model = useMemo(() => {
    if (sys === 'vectors') return { n: vecs.length, oracle: vectorOracle(vecs.map((v) => [v.x, v.y] as [number, number])) };
    if (sys === 'tasks') return { n: tasks.length, oracle: deadlineOracle(tasks.map((t) => t.d)) };
    const es: Edge[] = edges.map((e) => [e.u, e.v]);
    return { n: edges.length, oracle: sys === 'forest' ? forestOracle(es, NV.length) : matchingOracle(es) };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sys, sys === 'vectors' ? vecs.map((v) => `${v.x},${v.y}`).join(';') : sys === 'tasks' ? tasks.map((t) => t.d).join(',') : edges.map((e) => `${e.u}-${e.v}`).join(',')]);
  const n = model.n;
  const an = useMemo(() => analyze(n, model.oracle), [n, model]);
  const labels = Array.from({ length: n }, (_, i) => LETTERS[i]);
  const W = sys === 'vectors' ? vecs.map((v) => v.w) : sys === 'tasks' ? tasks.map((t) => t.w) : edges.map((e) => e.w);
  const gr = greedyMatroid(n, W, an.indep);
  const best = bruteWeighted(n, W, an.indep);
  const stepper = useStepper(n + 1, { interval: 800, startAtEnd: true });
  const k = Math.min(stepper.step, n);
  const isMatroid = an.emptyOk && an.hereditary && an.violations.length === 0;
  const vIdx = an.violations.length ? vi % an.violations.length : 0;
  const viol = an.violations[vIdx] ?? null;
  const greedyW = weightOf(gr.mask, W);

  const jumpEnd = () => {
    stepper.setPlaying(false);
    stepper.setStep(999);
  };
  const setWeight = (i: number, val: number) => {
    if (sys === 'vectors') setVecs((a) => a.map((x, j) => (j === i ? { ...x, w: val } : x)));
    else if (sys === 'tasks') setTasks((a) => a.map((x, j) => (j === i ? { ...x, w: val } : x)));
    else setEdges((a) => a.map((x, j) => (j === i ? { ...x, w: val } : x)));
    jumpEnd();
  };
  const setAllWeights = (ws: number[]) => {
    if (sys === 'vectors') setVecs((a) => a.map((x, j) => ({ ...x, w: ws[j] })));
    else if (sys === 'tasks') setTasks((a) => a.map((x, j) => ({ ...x, w: ws[j] })));
    else setEdges((a) => a.map((x, j) => ({ ...x, w: ws[j] })));
    jumpEnd();
  };
  const randomWeights = () => {
    const r = prng(seed * 6007);
    setSeed((s) => s + 1);
    setAllWeights(Array.from({ length: n }, () => (sys === 'tasks' ? 10 * (1 + Math.floor(r() * 9)) : 1 + Math.floor(r() * 9))));
    setView('greedy');
  };
  const adverse = () => {
    if (!viol) return;
    setAllWeights(adversarialWeights(n, viol.A, viol.B));
    setView('greedy');
  };
  const reset = () => {
    setSys('forest');
    setView('axiom');
    setEdges(EDGES0);
    setVecs(VECS0);
    setTasks(TASKS0);
    setVi(0);
    setSelV(null);
    jumpEnd();
  };
  const changeSys = (s: Sys) => {
    setSys(s);
    setVi(0);
    setSelV(null);
    jumpEnd();
  };

  const clickVertex = (v: number) => {
    if (selV === null) return setSelV(v);
    if (selV === v) return setSelV(null);
    const a = Math.min(selV, v);
    const b = Math.max(selV, v);
    const at = edges.findIndex((e) => Math.min(e.u, e.v) === a && Math.max(e.u, e.v) === b);
    if (at >= 0) setEdges(edges.filter((_, i) => i !== at));
    else if (edges.length < MAXE) setEdges([...edges, { u: a, v: b, w: 1 + ((edges.length * 4 + 3) % 9) }]);
    setSelV(null);
    setVi(0);
    jumpEnd();
  };

  // ---------- resaltado ----------
  const showViol = view === 'axiom' && viol !== null;
  const haloOf = (i: number): { A: boolean; B: boolean; G: boolean } => ({
    A: showViol && !!((viol!.A >> i) & 1),
    B: showViol && !!((viol!.B >> i) & 1),
    G: view === 'greedy' && !!((gr.sets[k] >> i) & 1),
  });
  const COL = { A: VIZ(1), B: VIZ(2), G: VIZ(5) };
  const activeSet = view === 'greedy' ? gr.sets[k] : showViol ? viol!.A : 0;

  // ---------- geometría ----------
  const figH = sys === 'vectors' ? Math.min(w * 0.7, 290) : sys === 'tasks' ? 0 : narrow ? 230 : 262;
  const gw = Math.min(w, 470);
  const gx0 = (w - gw) / 2;
  const edgeXY = (e: E) => {
    const a = NV[e.u];
    const b = NV[e.v];
    return { x1: px(gx0 + 14 + a[0] * (gw - 28)), y1: px(14 + a[1] * (figH - 28)), x2: px(gx0 + 14 + b[0] * (gw - 28)), y2: px(14 + b[1] * (figH - 28)) };
  };
  const vScale = Math.min(w / 8.8, 290 / 6.4);
  const vox = w / 2;
  const voy = figH / 2;
  const VX = (x: number) => px(vox + (x / 2) * vScale);
  const VY = (y: number) => px(voy - (y / 2) * vScale);

  const onVecDown = (e: PointerEvent, i: number) => {
    e.preventDefault();
    svgRef.current?.setPointerCapture(e.pointerId);
    dragVec.current = i;
  };
  const onVecMove = (e: PointerEvent) => {
    const i = dragVec.current;
    if (i === null || !svgRef.current) return;
    const r = svgRef.current.getBoundingClientRect();
    const x = Math.max(-8, Math.min(8, Math.round(((e.clientX - r.left - vox) / vScale) * 2)));
    const y = Math.max(-6, Math.min(6, Math.round(((voy - (e.clientY - r.top)) / vScale) * 2)));
    setVecs((a) => (a[i].x === x && a[i].y === y ? a : a.map((v, j) => (j === i ? { ...v, x, y } : v))));
    setVi(0);
    jumpEnd();
  };
  const onVecUp = (e: PointerEvent) => {
    dragVec.current = null;
    svgRef.current?.releasePointerCapture?.(e.pointerId);
  };

  // tareas: columnas por plazo
  const byDeadline: number[][] = Array.from({ length: MAXD }, () => []);
  if (sys === 'tasks') tasks.forEach((t, i) => byDeadline[t.d - 1].push(i));
  const maxStack = Math.max(3, ...byDeadline.map((c) => c.length));
  const chipH = 24;
  const taskH = 34 + maxStack * (chipH + 4) + 66;
  const colW = (w - 24) / MAXD;
  const SVGH = sys === 'tasks' ? taskH : figH;

  const haloStroke = (i: number, geo: (width: number, color: string, op: number) => ReactElement) => {
    const h = haloOf(i);
    return (
      <>
        {h.B && geo(11, COL.B, 0.4)}
        {h.A && geo(h.B ? 6 : 11, COL.A, h.B ? 0.9 : 0.4)}
        {h.G && geo(11, COL.G, 0.5)}
      </>
    );
  };

  const wTxt = (i: number) => (
    <>
      <tspan style={{ fontWeight: 700 }}>{labels[i]}</tspan>
      <tspan dx={3} style={{ fontSize: 9.5, fill: 'var(--ink-3)', fontWeight: 600 }}>
        {W[i]}
      </tspan>
    </>
  );

  // cuentas N_t del conjunto activo en tareas
  const cum = (t: number) => tasks.reduce((c, tk, i) => c + (((activeSet >> i) & 1) && tk.d <= t ? 1 : 0), 0);

  const accepted = new Map(gr.order.map((e, idx) => [e, gr.accepted[idx]]));

  return (
    <Widget
      locale={locale}
      onReset={reset}
      hint={
        sys === 'forest' || sys === 'matching'
          ? (en ? 'Click two vertices to add or remove an edge (up to 10). Forests of this graph form a matroid; matchings do not.' : 'Haz clic en dos vértices para añadir o quitar una arista (hasta 10). El mismo grafo es un matroide con bosques y no lo es con emparejamientos.')
          : sys === 'vectors'
            ? (en ? 'Drag a vector tip (0.5 grid). When two are aligned they form a circuit of size 2.' : 'Arrastra la punta de un vector (rejilla de 0.5). Cuando dos quedan alineados forman un circuito de tamaño 2.')
            : (en ? 'Change deadlines and profits below. A set is feasible if for each $t$ it has at most $t$ jobs with deadline $\\le t$.' : 'Cambia plazos y beneficios en los campos de abajo. Un conjunto vale si para cada $t$ tiene a lo sumo $t$ tareas con plazo $\\le t$.')
      }
      controls={
        <>
          <Segmented<Sys>
            label={en ? "Set system" : "Sistema de conjuntos"}
            value={sys}
            onChange={changeSys}
            options={[
              { value: 'forest', label: en ? 'Forests' : 'Bosques' },
              { value: 'matching', label: en ? 'Matchings' : 'Emparejam.' },
              { value: 'vectors', label: en ? 'Vectors' : 'Vectores' },
              { value: 'tasks', label: en ? 'Deadlines' : 'Plazos' },
            ]}
          />
          <Segmented<View>
            label={en ? "View" : "Qué mirar"}
            value={view}
            onChange={(v) => {
              setView(v);
              if (v === 'greedy') jumpEnd();
            }}
            options={[
              { value: 'axiom', label: en ? 'Augmentation axiom' : 'Axioma de aumento' },
              { value: 'greedy', label: en ? 'Greedy algorithm' : 'Algoritmo voraz' },
            ]}
          />
          <Button onClick={randomWeights}>{en ? 'Random weights' : 'Pesos aleatorios'}</Button>
          <Button variant="primary" onClick={adverse} disabled={!viol} title={en ? "Construct the weights in the converse of Rado–Edmonds from the pair (A, B) violating augmentation" : "Construye los pesos de la demostración del recíproco de Rado y Edmonds a partir del par (A, B) que viola el aumento"}>
            {en ? 'Rado–Edmonds weights' : 'Pesos de Rado-Edmonds'}
          </Button>
        </>
      }
      readouts={
        view === 'axiom' ? (
          <>
            <Readout label={en ? "Elements" : "Elementos"} value={String(n)} />
            <Readout label={en ? "Independent sets" : "Conjuntos independientes"} value={String(an.count)} />
            <Readout label={en ? "Rank (maximum size)" : "Rango (tamaño máximo)"} value={String(an.rank)} color={VIZ(1)} />
            <Readout label={en ? "Base sizes" : "Tamaños de las bases"} value={an.baseSizes.join(', ')} color={an.baseSizes.length > 1 ? VIZ(8) : VIZ(3)} emphasis />
          </>
        ) : (
          <>
            <Readout label={en ? "Greedy weight" : "Peso del voraz"} value={String(greedyW)} color={VIZ(5)} emphasis />
            <Readout label={en ? "Optimal weight (enumeration)" : "Peso óptimo (enumeración)"} value={String(best.weight)} color={VIZ(3)} />
            <Readout label={en ? "Difference" : "Diferencia"} value={greedyW === best.weight ? '0' : String(best.weight - greedyW)} color={greedyW === best.weight ? undefined : VIZ(8)} />
            <Readout label={en ? "Matroid?" : "¿Matroide?"} value={isMatroid ? (en ? 'yes' : 'sí') : 'no'} />
          </>
        )
      }
    >
      <div ref={wrapRef} style={{ minWidth: 0 }}>
        <svg
          ref={svgRef}
          width={w}
          height={SVGH}
          role="group"
          aria-label={`${en ? 'Set system' : 'Sistema de conjuntos'}: ${sysLabel(sys)}`}
          style={{ display: 'block', maxWidth: '100%', userSelect: 'none' }}
          onPointerMove={sys === 'vectors' ? onVecMove : undefined}
          onPointerUp={sys === 'vectors' ? onVecUp : undefined}
          onPointerCancel={sys === 'vectors' ? onVecUp : undefined}
        >
          {(sys === 'forest' || sys === 'matching') && (
            <>
              {edges.map((e, i) => {
                const g = edgeXY(e);
                const mx = (g.x1 + g.x2) / 2;
                const my = (g.y1 + g.y2) / 2;
                const len = Math.hypot(g.x2 - g.x1, g.y2 - g.y1) || 1;
                const nx = (-(g.y2 - g.y1) / len) * 11;
                const ny = ((g.x2 - g.x1) / len) * 11;
                const h = haloOf(i);
                const on = h.A || h.B || h.G;
                return (
                  <g key={`e${i}`}>
                    {haloStroke(i, (wd, c, op) => (
                      <line x1={g.x1} y1={g.y1} x2={g.x2} y2={g.y2} stroke={c} strokeWidth={wd} strokeLinecap="round" opacity={op} />
                    ))}
                    <line x1={g.x1} y1={g.y1} x2={g.x2} y2={g.y2} stroke={on ? 'var(--ink)' : 'var(--ink-3)'} strokeWidth={on ? 2.4 : 1.7} strokeLinecap="round" />
                    <rect x={px(mx + nx - 15)} y={px(my + ny - 9)} width={30} height={18} rx={9} fill="var(--viz-surface)" stroke={on ? 'var(--ink-2)' : 'var(--viz-axis)'} strokeWidth={1.1} />
                    <text x={px(mx + nx)} y={px(my + ny + 0.5)} textAnchor="middle" dominantBaseline="central" style={{ font: '600 11px var(--font-sans)', fill: 'var(--ink)' }}>
                      {wTxt(i)}
                    </text>
                  </g>
                );
              })}
              {NV.map((p, v) => (
                <g key={`v${v}`} onClick={() => clickVertex(v)} style={{ cursor: 'pointer' }} role="button" aria-label={`${en ? 'Vertex' : 'Vértice'} ${v + 1}`}>
                  <circle cx={px(gx0 + 14 + p[0] * (gw - 28))} cy={px(14 + p[1] * (figH - 28))} r={selV === v ? 11 : 9} fill={selV === v ? 'var(--accent-soft)' : 'var(--viz-surface)'} stroke={selV === v ? 'var(--accent-strong)' : 'var(--ink-2)'} strokeWidth={selV === v ? 3 : 2} />
                </g>
              ))}
            </>
          )}

          {sys === 'vectors' && (
            <>
              {Array.from({ length: 9 }, (_, j) => j - 4).map((t) => (
                <line key={`gx${t}`} x1={VX(t * 2)} x2={VX(t * 2)} y1={14} y2={SVGH - 14} stroke="var(--viz-grid)" strokeWidth={t === 0 ? 1.5 : 1} />
              ))}
              {Array.from({ length: 7 }, (_, j) => j - 3).map((t) => (
                <line key={`gy${t}`} y1={VY(t * 2)} y2={VY(t * 2)} x1={VX(-8)} x2={VX(8)} stroke="var(--viz-grid)" strokeWidth={t === 0 ? 1.5 : 1} />
              ))}
              {vecs.map((v, i) => {
                const zero = v.x === 0 && v.y === 0;
                const tx = VX(v.x);
                const ty = VY(v.y);
                const L = Math.hypot(tx - vox, ty - voy) || 1;
                const ux = (tx - vox) / L;
                const uy = (ty - voy) / L;
                const h = haloOf(i);
                const on = h.A || h.B || h.G;
                return (
                  <g key={`v${i}`}>
                    {!zero && haloStroke(i, (wd, c, op) => <line x1={vox} y1={voy} x2={tx} y2={ty} stroke={c} strokeWidth={wd} strokeLinecap="round" opacity={op} />)}
                    {!zero && <line x1={vox} y1={voy} x2={px(tx - ux * 7)} y2={px(ty - uy * 7)} stroke={on ? 'var(--ink)' : 'var(--ink-2)'} strokeWidth={2.2} strokeLinecap="round" />}
                    {!zero && <polygon points={`${tx},${ty} ${px(tx - ux * 11 - uy * 5)},${px(ty - uy * 11 + ux * 5)} ${px(tx - ux * 11 + uy * 5)},${px(ty - uy * 11 - ux * 5)}`} fill={on ? 'var(--ink)' : 'var(--ink-2)'} />}
                    <g onPointerDown={(e) => onVecDown(e, i)} style={{ cursor: 'grab', touchAction: 'none' }} role="button" aria-label={`${en ? 'Tip of vector' : 'Punta del vector'} ${labels[i]}`}>
                      <circle cx={tx} cy={ty} r={10} fill="transparent" />
                      <circle cx={tx} cy={ty} r={zero ? 6 : 4.5} fill="var(--viz-surface)" stroke="var(--ink)" strokeWidth={1.8} />
                    </g>
                    <text x={px(tx + (zero ? 10 : ux * 15))} y={px(ty + (zero ? -10 : uy * 15))} textAnchor="middle" dominantBaseline="central" style={{ font: '600 12px var(--font-sans)', fill: 'var(--ink)', pointerEvents: 'none' }}>
                      {wTxt(i)}
                    </text>
                  </g>
                );
              })}
              <circle cx={vox} cy={voy} r={3} fill="var(--ink)" />
            </>
          )}

          {sys === 'tasks' && (
            <>
              <text x={12} y={14} style={{ font: '600 0.76rem var(--font-sans)', fill: 'var(--ink-2)' }}>
{en ? 'Unit jobs grouped by deadline (letter and profit)' : 'Tareas de una unidad, agrupadas por plazo (letra y beneficio)'}
              </text>
              {Array.from({ length: MAXD }, (_, c) => c).map((c) => {
                const x = 12 + c * colW;
                const baseY = 34 + maxStack * (chipH + 4);
                return (
                  <g key={`c${c}`}>
                    <rect x={px(x + 2)} y={26} width={px(colW - 4)} height={baseY - 24} rx={8} fill="var(--surface-2)" opacity={0.7} />
                    {byDeadline[c].map((i, r) => {
                      const h = haloOf(i);
                      const on = h.A || h.B || h.G;
                      const cy = baseY - (r + 1) * (chipH + 4) + 2;
                      return (
                        <g key={i}>
                          {h.B && <rect x={px(x + colW / 2 - 24)} y={cy - 3} width={48} height={chipH + 6} rx={10} fill={COL.B} opacity={0.42} />}
                          {h.A && <rect x={px(x + colW / 2 - (h.B ? 21 : 24))} y={cy - (h.B ? 1 : 3)} width={h.B ? 42 : 48} height={chipH + (h.B ? 2 : 6)} rx={10} fill={COL.A} opacity={h.B ? 0.85 : 0.42} />}
                          {h.G && <rect x={px(x + colW / 2 - 24)} y={cy - 3} width={48} height={chipH + 6} rx={10} fill={COL.G} opacity={0.5} />}
                          <rect x={px(x + colW / 2 - 20)} y={cy} width={40} height={chipH} rx={8} fill="var(--viz-surface)" stroke={on ? 'var(--ink)' : 'var(--ink-3)'} strokeWidth={on ? 2 : 1.3} />
                          <text x={px(x + colW / 2)} y={cy + chipH / 2 + 0.5} textAnchor="middle" dominantBaseline="central" style={{ font: '600 12px var(--font-sans)', fill: 'var(--ink)' }}>
                            {wTxt(i)}
                          </text>
                        </g>
                      );
                    })}
                    <text x={px(x + colW / 2)} y={baseY + 16} textAnchor="middle" style={{ font: '600 11px var(--font-sans)', fill: 'var(--ink-2)' }}>
                      {`${en ? 'deadline' : 'plazo'} ${c + 1}`}
                    </text>
                    <text x={px(x + colW / 2)} y={baseY + 36} textAnchor="middle" style={{ font: '600 12px var(--font-sans)', fill: cum(c + 1) > c + 1 ? VIZ(8) : 'var(--ink-2)' }}>
                      {activeSet ? `${cum(c + 1)} ${cum(c + 1) > c + 1 ? '>' : '≤'} ${c + 1}` : ''}
                    </text>
                  </g>
                );
              })}
              <text x={12} y={34 + maxStack * (chipH + 4) + 56} style={{ font: '500 10.5px var(--font-sans)', fill: 'var(--ink-3)' }}>
                {activeSet ? (view === 'greedy' ? (en ? 'Bottom row: jobs in the greedy set with deadline ≤ t, versus t' : 'Fila inferior: tareas del conjunto del voraz con plazo ≤ t, frente a t') : (en ? 'Bottom row: jobs in A with deadline ≤ t, versus t' : 'Fila inferior: tareas de A con plazo ≤ t, frente a t')) : ''}
              </text>
            </>
          )}
        </svg>

        <Legend
          items={
            view === 'axiom'
              ? !viol
                ? [{ label: en ? 'no augmentation violation: no pair $(A, B)$ to color' : 'sin violaciones del aumento: no hay par $(A, B)$ que colorear', color: 'var(--ink-3)', kind: 'dash' }]
                : [
                  { label: en ? 'set $A$ (smaller)' : 'conjunto $A$ (el pequeño)', color: VIZ(1), kind: 'area' },
                  { label: en ? 'set $B$ (larger)' : 'conjunto $B$ (el grande)', color: VIZ(2), kind: 'area' },
                ]
              : [{ label: en ? 'greedy set after current step' : 'conjunto del voraz tras el paso actual', color: VIZ(5), kind: 'area' }]
          }
        />

        {/* pesos y plazos editables */}
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.35rem 0.8rem', margin: '0.55rem 0 0.2rem', alignItems: 'center' }}>
          <span style={{ font: '600 0.74rem var(--font-sans)', color: 'var(--ink-3)', textTransform: 'uppercase', letterSpacing: '0.04em' }}>{sys === 'tasks' ? (en ? 'Profit · deadline' : 'Beneficio · plazo') : (en ? 'Weights' : 'Pesos')}</span>
          {labels.map((l, i) => (
            <span key={l} style={{ display: 'inline-flex', gap: 6 }}>
              <NumField label={l} value={W[i]} min={0} max={sys === 'tasks' ? 99 : 20} onChange={(v) => setWeight(i, v)} />
              {sys === 'tasks' && (
                <NumField
                  label="d"
                  value={tasks[i].d}
                  min={1}
                  max={MAXD}
                  title={en ? "Deadline" : "Plazo"}
                  onChange={(v) => {
                    setTasks((a) => a.map((x, j) => (j === i ? { ...x, d: v } : x)));
                    setVi(0);
                    jumpEnd();
                  }}
                />
              )}
            </span>
          ))}
        </div>

        {view === 'axiom' ? (
          <div style={{ font: '0.86rem/1.5 var(--font-sans)', color: 'var(--ink-2)', marginTop: '0.4rem' }} aria-live="polite">
            <div>
              <span style={{ color: an.emptyOk ? VIZ(6) : VIZ(8), fontWeight: 700 }}>{an.emptyOk ? '✓' : '✗'}</span> {en ? 'the empty set is independent' : 'el vacío es independiente'} &nbsp;
              <span style={{ color: an.hereditary ? VIZ(6) : VIZ(8), fontWeight: 700 }}>{an.hereditary ? '✓' : '✗'}</span> {en ? 'every subset of an independent set is independent' : 'todo subconjunto de un independiente lo es'} &nbsp;
              <span style={{ color: viol ? VIZ(8) : VIZ(6), fontWeight: 700 }}>{viol ? '✗' : '✓'}</span> {en ? 'augmentation property' : 'propiedad de aumento'}
            </div>
            {viol ? (
              <div style={{ marginTop: '0.3rem' }}>
                <RichText
                  text={en ? `Augmentation **fails**. Here $A = ${setText(viol.A, n, labels).replace(/[{}]/g, (c) => (c === '{' ? '\\{' : '\\}'))}$ (${popcount(viol.A)} ${popcount(viol.A) === 1 ? 'element' : 'elements'}) and $B = ${setText(viol.B, n, labels).replace(/[{}]/g, (c) => (c === '{' ? '\\{' : '\\}'))}$ (${popcount(viol.B)}) are independent and $|A| < |B|$, but no element of $B \\setminus A$ can be added to $A$ while preserving independence: within $A \\cup B$, $A$ is already maximal and $B$ is larger. ${an.baseSizes.length > 1 ? `This is also visible across the whole system: bases have different sizes (${an.baseSizes.join(' and ')}), and greedy cannot be optimal if it gets stuck in a small one.` : `Note: here every base in the system has ${an.baseSizes[0]} elements, yet it is not a matroid. Checking base sizes is not enough.`}` : `El aumento **falla**. Aquí $A = ${setText(viol.A, n, labels).replace(/[{}]/g, (c) => (c === '{' ? '\\{' : '\\}'))}$ (${popcount(viol.A)} ${popcount(viol.A) === 1 ? 'elemento' : 'elementos'}) y $B = ${setText(viol.B, n, labels).replace(/[{}]/g, (c) => (c === '{' ? '\\{' : '\\}'))}$ (${popcount(viol.B)}) son independientes y $|A| < |B|$, pero ningún elemento de $B \\setminus A$ se puede añadir a $A$ sin perder la independencia: dentro de $A \\cup B$, $A$ ya es maximal y $B$ es mayor. ${an.baseSizes.length > 1 ? `Aquí se ve también en todo el sistema: hay bases de tamaños distintos (${an.baseSizes.join(' y ')}), y un voraz que se quede atascado en una pequeña no puede ser óptimo.` : `Ojo: aquí todas las bases del sistema tienen ${an.baseSizes[0]} elementos, y aun así no es un matroide. Comprobar los tamaños de las bases no basta.`}`}
                />
                {an.violations.length > 1 && (
                  <div style={{ marginTop: '0.3rem' }}>
                    <Button onClick={() => setVi((x) => x + 1)}>{en ? `Another failing pair (${vIdx + 1} of ${an.violations.length})` : `Otro par que falla (${vIdx + 1} de ${an.violations.length})`}</Button>
                  </div>
                )}
              </div>
            ) : (
              <div style={{ marginTop: '0.3rem' }}>
                <RichText
                  text={en ? `This is a **matroid**: for every pair of independent sets with $|A| < |B|$ there is an element of $B \\setminus A$ that can be added to $A$ (checked against all ${an.count} independent sets). All bases have ${an.rank} elements. ${an.circuits.length ? `Circuits (minimal dependent sets): ${an.circuits.slice(0, 7).map((c) => setText(c, n, labels)).join(', ')}${an.circuits.length > 7 ? ` and ${an.circuits.length - 7}` : ''}.` : 'There are no circuits: every subset is independent.'}` : `Es un **matroide**: para cualquier par de independientes con $|A| < |B|$ hay un elemento de $B \\setminus A$ que se puede añadir a $A$ (comprobado con los ${an.count} independientes). Todas las bases tienen ${an.rank} elementos. ${an.circuits.length ? `Circuitos (dependientes minimales): ${an.circuits.slice(0, 7).map((c) => setText(c, n, labels)).join(', ')}${an.circuits.length > 7 ? ` y otros ${an.circuits.length - 7}` : ''}.` : 'No hay circuitos: todo subconjunto es independiente.'}`}
                />
              </div>
            )}
          </div>
        ) : (
          <div style={{ marginTop: '0.4rem' }}>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.35rem', alignItems: 'center' }}>
              <span style={{ font: '600 0.74rem var(--font-sans)', color: 'var(--ink-3)', textTransform: 'uppercase', letterSpacing: '0.04em' }}>{en ? 'Weight order' : 'Orden por peso'}</span>
              {gr.order.map((e, idx) => {
                const done = idx < k;
                const ok = accepted.get(e);
                return (
                  <span
                    key={e}
                    style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: 4,
                      padding: '0.12rem 0.5rem',
                      borderRadius: 999,
                      font: '600 0.8rem var(--font-sans)',
                      border: `1.5px ${done && !ok ? 'dashed' : 'solid'} ${done ? (ok ? COL.G : VIZ(8)) : 'var(--viz-axis)'}`,
                      background: done && ok ? `color-mix(in srgb, ${COL.G} 24%, var(--viz-surface))` : 'var(--viz-surface)',
                      color: done && !ok ? 'var(--ink-3)' : 'var(--ink)',
                      textDecoration: done && !ok ? 'line-through' : 'none',
                      outline: idx === k - 1 ? `2px solid ${VIZ(5)}` : 'none',
                    }}
                  >
                    {labels[e]}
                    <span style={{ fontWeight: 500, color: 'var(--ink-3)', fontSize: '0.72rem' }}>{W[e]}</span>
                  </span>
                );
              })}
            </div>
            <div style={{ marginTop: '0.45rem' }}>
              <Player locale={locale} stepper={stepper} label={(s) => en ? `${Math.min(s, n)} of ${n} examined` : `${Math.min(s, n)} de ${n} examinados`} />
            </div>
            <div style={{ marginTop: '0.4rem', font: '0.86rem/1.5 var(--font-sans)', color: 'var(--ink-2)', minHeight: '3em' }} aria-live="polite">
              <RichText
                text={
                  k < n
                    ? k === 0
                      ? (en ? 'Greedy sorts elements by decreasing weight and examines them one by one: it accepts each if the set remains independent (magenta in the figure), and otherwise discards it (red and struck through). It never revisits a decision.' : 'El voraz ordena los elementos por peso decreciente y los examina uno a uno: los acepta si el conjunto sigue siendo independiente (magenta, el color del conjunto del voraz en la figura) y los descarta si no (rojo, tachado). Nunca revisa una decisión.')
                      : en ? `Examine ${labels[gr.order[k - 1]]} (weight ${W[gr.order[k - 1]]}): ${gr.accepted[k - 1] ? 'fits, accept it.' : 'would break independence, discard it.'}` : `Examina ${labels[gr.order[k - 1]]} (peso ${W[gr.order[k - 1]]}): ${gr.accepted[k - 1] ? 'cabe, lo acepta.' : 'rompería la independencia, lo descarta.'}`
                    : isMatroid
                      ? en ? `Greedy finishes with weight ${greedyW}, and ${best.weight} is the maximum possible: in a matroid, greedy is optimal for any nonnegative weights (Rado–Edmonds theorem). Try random weights.` : `El voraz termina con peso ${greedyW}, y ${best.weight} es el máximo posible: en un matroide el voraz es óptimo para cualesquiera pesos no negativos (teorema de Rado y Edmonds). Prueba pesos aleatorios.`
                      : greedyW === best.weight
                        ? en ? `Here greedy succeeds (${greedyW}), but there is no guarantee: this system is not a matroid. Press “Rado–Edmonds weights” to see weights for which it fails.` : `Aquí el voraz acierta (${greedyW}), pero no hay garantía: este sistema no es un matroide. Pulsa «Pesos de Rado-Edmonds» para ver pesos con los que falla.`
                        : en ? `Greedy obtains ${greedyW} and the optimum is ${best.weight}: because the system is not a matroid, weights exist that fool it, and these are such weights.` : `El voraz obtiene ${greedyW} y el óptimo es ${best.weight}: como el sistema no es un matroide, existen pesos que lo engañan, y estos son de ese tipo.`
                }
              />
            </div>
          </div>
        )}
      </div>
    </Widget>
  );
}
