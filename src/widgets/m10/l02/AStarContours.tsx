import { useMemo, useRef, useState, type PointerEvent as RPointerEvent } from 'react';
import { Widget, Select, Segmented, Slider, Toggle, Readout, Legend, Callout, RichText, Player, useStepper, useWidth, r2, num, fmtCount, rng, VIZ } from '@/widgets/kit';
import { gridSearch, dijkstraAll, octile, xy, STRAIGHT, type Grid, type TieRule } from './lib';

/*
  Interactivo 1 de m10-l02: contornos de f sobre un mapa.
  Pregunta: ¿qué cambia en la exploración cuando la heurística pesa más o menos?
  El lector mueve inicio y meta, dibuja muros y escala la heurística con w (f = g + w·h, distancia octil).
  Con w = 0 es Dijkstra (octógonos centrados en el inicio), con w = 1 es A* (contornos alargados hacia la meta),
  con w > 1 o en modo voraz explora poquísimo pero puede devolver caminos más caros. El modo «respecto a C*»
  colorea las casillas según f*(n) = g*(n) + h(n) frente a C* y muestra que A* expande todas las de f* < C*,
  ninguna de f* > C* y, de la meseta f* = C*, las que decida el desempate.
*/

const W = 36;
const H = 20;

function blank(): Grid {
  return { w: W, h: H, wall: new Array(W * H).fill(false), start: 10 * W + 3, goal: 10 * W + 32 };
}

function preset(kind: string): Grid {
  const g = blank();
  const set = (x: number, y: number) => (g.wall[y * W + x] = true);
  if (kind === 'gap') {
    for (let y = 0; y < H; y++) if (y < 15 || y > 16) set(18, y);
    g.start = 8 * W + 4;
    g.goal = 7 * W + 31;
  } else if (kind === 'trap') {
    // una U abierta hacia el inicio: la meta queda justo detrás de su fondo
    for (let y = 4; y <= 15; y++) set(22, y);
    for (let x = 13; x <= 22; x++) {
      set(x, 4);
      set(x, 15);
    }
    g.start = 10 * W + 3;
    g.goal = 10 * W + 30;
  } else if (kind === 'open') {
    g.start = 16 * W + 4;
    g.goal = 3 * W + 31;
  } else if (kind === 'forest') {
    const r = rng(7);
    for (let i = 0; i < W * H; i++) if (r.uniform() < 0.24) g.wall[i] = true;
    g.start = 10 * W + 1;
    g.goal = 9 * W + 34;
    g.wall[g.start] = g.wall[g.goal] = false;
  }
  return g;
}

const PRESETS = [
  { value: 'gap', label: 'Muro con un hueco' },
  { value: 'trap', label: 'Trampa en U' },
  { value: 'open', label: 'Sala abierta' },
  { value: 'forest', label: 'Bosque' },
];

type Tool = 'wall' | 'erase' | 'start' | 'goal';
type Mode = 'f' | 'cstar';

const C = {
  wall: 'color-mix(in srgb, var(--ink-2) 78%, var(--viz-surface))',
  front: VIZ(7),
  path: VIZ(5),
  sure: `color-mix(in srgb, ${VIZ(3)} 62%, var(--viz-surface))`,
  tie: `color-mix(in srgb, ${VIZ(2)} 62%, var(--viz-surface))`,
  never: 'color-mix(in srgb, var(--ink-3) 14%, var(--viz-surface))',
};
const fill = (t: number) => `color-mix(in srgb, ${VIZ(1)} ${Math.round(16 + 56 * t)}%, var(--viz-surface))`;

const u1 = (c: number) => num(c / STRAIGHT, 1);

export default function AStarContours({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const [keyboardCell, setKeyboardCell] = useState(0);
  const [kind, setKind] = useState('gap');
  const [grid, setGrid] = useState<Grid>(() => preset('gap'));
  const [tool, setTool] = useState<Tool>('wall');
  const [w, setW] = useState(1);
  const [greedy, setGreedy] = useState(false);
  const [mode, setMode] = useState<Mode>('f');
  const [tie, setTie] = useState<TieRule>('high-g');
  const paintVal = useRef(true);
  const dragging = useRef(false);
  const [ref, width] = useWidth<HTMLDivElement>(680, 280);

  const tr = useMemo(() => gridSearch(grid, w, greedy, tie), [grid, w, greedy, tie]);
  const ref1 = useMemo(() => gridSearch(grid, 1, false, 'high-g'), [grid]);
  const ref0 = useMemo(() => gridSearch(grid, 0, false, 'high-g'), [grid]);
  const gStar = useMemo(() => dijkstraAll(grid), [grid]);
  const Cstar = gStar[grid.goal];

  const FRAMES = 160;
  const frames = Math.min(FRAMES, tr.order.length) + 1;
  const stepper = useStepper(frames, { interval: 60, startAtEnd: true });
  const k = frames <= 1 ? 0 : Math.round((Math.min(stepper.step, frames - 1) / (frames - 1)) * tr.order.length);
  const done = k >= tr.order.length;

  const cs = Math.max(6, Math.floor(width / W));
  const SW = cs * W;
  const SH = cs * H;

  // f con que se expandió cada casilla hasta el instante k (la última vez)
  const fAt = new Float64Array(W * H).fill(NaN);
  for (let i = 0; i < k; i++) fAt[tr.order[i]] = tr.fOrder[i];
  let fMin = Infinity;
  let fMax = -Infinity;
  for (let i = 0; i < tr.order.length; i++) {
    fMin = Math.min(fMin, tr.fOrder[i]);
    fMax = Math.max(fMax, tr.fOrder[i]);
  }
  // anchura de banda: unas 8 bandas entre la f mínima y la máxima, en múltiplos de un paso recto
  const band = Math.max(STRAIGHT, Math.ceil((fMax - fMin) / 8 / STRAIGHT) * STRAIGHT);
  const bandOf = (f: number) => Math.floor((f - fMin) / band);

  // clasificación respecto a C* (para A* con w = 1)
  const cls = useMemo(() => {
    const c = new Int8Array(W * H).fill(-1); // 0: f* < C*, 1: f* = C*, 2: f* > C*
    if (Cstar === Infinity) return c;
    for (let i = 0; i < W * H; i++) {
      if (grid.wall[i] || gStar[i] === Infinity) continue;
      const f = gStar[i] + octile(grid, i, grid.goal);
      c[i] = f < Cstar ? 0 : f === Cstar ? 1 : 2;
    }
    return c;
  }, [grid, gStar, Cstar]);
  const counts = useMemo(() => {
    const tot = [0, 0, 0];
    const exp = [0, 0, 0];
    for (let i = 0; i < W * H; i++) {
      if (cls[i] < 0) continue;
      tot[cls[i]]++;
      if (tr.expStep[i] >= 0) exp[cls[i]]++;
    }
    return { tot, exp };
  }, [cls, tr]);

  const edit = (fn: (g: Grid) => Grid) => {
    setGrid((g) => fn(g));
    stepper.setPlaying(false);
    stepper.setStep(FRAMES + 1);
  };

  const cellAt = (e: RPointerEvent<SVGSVGElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const x = Math.floor(((e.clientX - rect.left) / rect.width) * W);
    const y = Math.floor(((e.clientY - rect.top) / rect.height) * H);
    if (x < 0 || y < 0 || x >= W || y >= H) return -1;
    return y * W + x;
  };
  const paint = (i: number, first: boolean) => {
    if (tool === 'start' || tool === 'goal') {
      if (!first) return;
      edit((g) => {
        if (g.wall[i]) return g;
        if (tool === 'start' && i !== g.goal) return { ...g, start: i };
        if (tool === 'goal' && i !== g.start) return { ...g, goal: i };
        return g;
      });
      return;
    }
    if (i === grid.start || i === grid.goal) return;
    if (first) paintVal.current = tool === 'wall' ? !grid.wall[i] : false;
    if (grid.wall[i] === paintVal.current) return;
    const v = paintVal.current;
    edit((g) => {
      const wall = g.wall.slice();
      wall[i] = v;
      return { ...g, wall };
    });
  };

  const load = (kk: string) => {
    setKind(kk);
    setGrid(preset(kk));
    stepper.setPlaying(false);
    stepper.setStep(FRAMES + 1);
  };
  const reset = () => {
    load('gap');
    setW(1);
    setGreedy(false);
    setMode('f');
    setTie('high-g');
  };

  const center = (i: number): [number, number] => {
    const [x, y] = xy(grid, i);
    return [r2((x + 0.5) * cs), r2((y + 0.5) * cs)];
  };

  const label = greedy ? (en ? 'greedy (f = h)' : 'voraz (f = h)') : w === 0 ? 'Dijkstra (w = 0)' : w === 1 ? 'A* (w = 1)' : (en ? `weighted A* (w = ${num(w, 2)})` : `A* ponderado (w = ${num(w, 2)})`);
  const ratio = tr.found && Cstar < Infinity ? tr.cost / Cstar : NaN;

  const callout = (() => {
    if (en) {
      if (!tr.found) return { tone: 'warn' as const, text: 'The goal is unreachable: the search exhausts every reachable cell.' };
      if (!done) return null;
      if (mode === 'cstar') {
        const [t0, t1, t2] = counts.tot; const [e0, e1, e2] = counts.exp;
        const base = `For $f^* < C^*$ there are ${t0} cells and ${e0} are expanded; on the $f^* = C^*$ plateau, ${e1} of ${t1}; for $f^* > C^*$, ${e2} of ${t2}.`;
        return greedy || w > 1 ? { tone: 'warn' as const, text: `${base} This classification describes A* with $w = 1$: with $w > 1$ the guarantee breaks and safe cells may be skipped or cells with $f^* > C^*$ expanded.` } : { tone: 'info' as const, text: base };
      }
      const parts: string[] = [];
      if (greedy) parts.push(`Greedy expands ${fmtCount(tr.order.length)} cells versus ${fmtCount(ref1.order.length)} for A*, and returns cost ${u1(tr.cost)} when the optimum is ${u1(Cstar)}.`);
      else if (w === 0) parts.push(`With $f = g$, contours are octagons centered at the start: Dijkstra expands ${fmtCount(tr.order.length)} cells without considering the goal location.`);
      else if (w <= 1) parts.push(`With $w \\le 1$, heuristic $w\\,h$ remains admissible and consistent: the cost is optimal and A* ($w = 1$) expands ${fmtCount(ref1.order.length)} cells versus ${fmtCount(ref0.order.length)} for Dijkstra.`);
      else parts.push(`With $w = ${num(w, 2)}$, ${fmtCount(tr.order.length)} cells are expanded (A*: ${fmtCount(ref1.order.length)}) and cost is ${num(ratio, 3)} times optimal, within the $w\\,C^*$ bound.`);
      if (tie === 'low-g' && !greedy) parts.push('With lower-$g$ tie breaking, A* traverses almost the entire $f = C^*$ plateau before reaching the goal.');
      return { tone: greedy && ratio > 1 ? ('warn' as const) : ('info' as const), text: parts.join(' ') };
    }
    if (!tr.found) return { tone: 'warn' as const, text: 'La meta es inalcanzable: la búsqueda agota todas las casillas a las que puede llegar.' };
    if (!done) return null;
    if (mode === 'cstar') {
      const [t0, t1, t2] = counts.tot;
      const [e0, e1, e2] = counts.exp;
      const base = `Con $f^* < C^*$ hay ${t0} casillas y se expanden ${e0}; en la meseta $f^* = C^*$, ${e1} de ${t1}; con $f^* > C^*$, ${e2} de ${t2}.`;
      if (greedy || w > 1) return { tone: 'warn' as const, text: `${base} La clasificación describe A* con $w = 1$: con $f = g + w\\,h$, $w > 1$, se rompe la garantía y puede saltarse casillas «seguras» o expandir casillas con $f^* > C^*$.` };
      return { tone: 'info' as const, text: base };
    }
    const parts: string[] = [];
    if (greedy) parts.push(`El voraz expande ${fmtCount(tr.order.length)} casillas frente a ${fmtCount(ref1.order.length)} de A*, y devuelve un camino de coste ${u1(tr.cost)} cuando el óptimo es ${u1(Cstar)}.`);
    else if (w === 0) parts.push(`Con $f = g$ los contornos son octógonos centrados en el inicio: Dijkstra expande ${fmtCount(tr.order.length)} casillas sin mirar dónde está la meta.`);
    else if (w <= 1) parts.push(`Con $w \\le 1$ la heurística $w\\,h$ sigue siendo admisible y consistente: el coste es óptimo y A* ($w = 1$) expande ${fmtCount(ref1.order.length)} casillas frente a ${fmtCount(ref0.order.length)} de Dijkstra.`);
    else parts.push(`Con $w = ${num(w, 2)}$ se expanden ${fmtCount(tr.order.length)} casillas (A*: ${fmtCount(ref1.order.length)}) y el coste es ${num(ratio, 3)} veces el óptimo, dentro de la cota $w\\,C^*$.`);
    if (tie === 'low-g' && !greedy) parts.push('Con el desempate por menor $g$, A* recorre la meseta $f = C^*$ casi entera antes de llegar a la meta.');
    return { tone: greedy && ratio > 1 ? ('warn' as const) : ('info' as const), text: parts.join(' ') };
  })();

  return (
    <Widget
      locale={locale}
      layout="bottom"
      onReset={reset}
      hint={en ? 'Paint walls by dragging, place start and goal, and adjust $w$. Play to see contours grow. On the map use arrow keys and Space to edit.' : 'Pinta muros arrastrando, coloca el inicio y la meta y mueve $w$. Reproduce para ver crecer los contornos. En el mapa usa las flechas y Espacio para editar.'}
      controls={
        <>
          <Select label={en ? 'Map' : 'Mapa'} value={kind} options={en ? PRESETS.map((p) => ({ ...p, label: ({ gap: 'Wall with gap', trap: 'U trap', open: 'Open room', forest: 'Forest' } as Record<string, string>)[p.value] })) : PRESETS} onChange={load} />
          <Segmented
            label={en ? 'Tool' : 'Herramienta'}
            value={tool}
            onChange={setTool}
            options={[
              { value: 'wall', label: en ? 'Wall' : 'Muro' },
              { value: 'erase', label: en ? 'Erase' : 'Borrar' },
              { value: 'start', label: en ? 'Start' : 'Inicio' },
              { value: 'goal', label: en ? 'Goal' : 'Meta' },
            ]}
          />
          <Slider label={en ? String.raw`Heuristic weight $w$ in $f = g + w\,h$` : String.raw`Peso de la heurística $w$ en $f = g + w\,h$`} value={w} min={0} max={3} step={0.05} onChange={(v) => { setW(v); stepper.setStep(FRAMES + 1); }} disabled={greedy} />
          <Toggle label={en ? 'Greedy: $f = h$' : 'Voraz: $f = h$'} checked={greedy} onChange={(v) => { setGreedy(v); stepper.setStep(FRAMES + 1); }} />
          <Segmented label={en ? 'Color by' : 'Colorear'} value={mode} onChange={setMode} options={[{ value: 'f', label: en ? '$f$ bands' : 'Bandas de $f$' }, { value: 'cstar', label: en ? 'Relative to $C^*$' : 'Respecto a $C^*$' }]} />
          <Segmented label={en ? 'Tie breaking at equal $f$' : 'Desempate a igual $f$'} value={tie} onChange={(v) => { setTie(v); stepper.setStep(FRAMES + 1); }} options={[{ value: 'high-g', label: en ? 'Higher $g$' : 'Mayor $g$' }, { value: 'low-g', label: en ? 'Lower $g$' : 'Menor $g$' }]} />
        </>
      }
      readouts={
        <>
          <Readout label={en ? 'Algorithm' : 'Algoritmo'} value={label} />
          <Readout label={en ? 'Expanded cells' : 'Casillas expandidas'} value={`${fmtCount(k)} / ${fmtCount(tr.order.length)}`} emphasis />
          <Readout label={en ? 'Cost found' : 'Coste encontrado'} value={tr.found ? u1(tr.cost) : '−'} />
          <Readout label={en ? 'Optimal cost $C^*$' : 'Coste óptimo $C^*$'} value={Cstar < Infinity ? u1(Cstar) : '−'} />
          <Readout label={en ? 'Cost / $C^*$' : 'Coste / $C^*$'} value={Number.isFinite(ratio) ? num(ratio, 3) : '−'} />
          {!greedy && w > 1 && <Readout label={en ? String.raw`Bound $w\,C^*$` : String.raw`Cota $w\,C^*$`} value={Cstar < Infinity ? u1(w * Cstar) : '−'} />}
          {tr.reopened > 0 && <Readout label={en ? 'Reopenings' : 'Reaperturas'} value={fmtCount(tr.reopened)} />}
          {callout && (
            <Callout tone={callout.tone}>
              <RichText text={callout.text} />
            </Callout>
          )}
        </>
      }
    >
      <div ref={ref} style={{ width: '100%', minWidth: 0 }}>
        <svg
          width="100%"
          viewBox={`0 0 ${SW} ${SH}`}
          style={{ display: 'block', touchAction: 'none', cursor: 'crosshair', borderRadius: 4, background: 'var(--viz-surface)', outline: '1px solid var(--viz-grid)' }}
          role="img"
          tabIndex={0}
          aria-label={en ? `${W} by ${H} map: ${label}, ${tr.order.length} expanded cells. Selected cell ${keyboardCell % W + 1}, ${Math.floor(keyboardCell / W) + 1}. Use arrows to move and Space to edit.` : `Mapa de ${W} por ${H} casillas: ${label}, ${tr.order.length} casillas expandidas. Casilla seleccionada ${keyboardCell % W + 1}, ${Math.floor(keyboardCell / W) + 1}. Usa flechas para mover y Espacio para editar.`}
          onKeyDown={(e) => { const x = keyboardCell % W, y = Math.floor(keyboardCell / W); if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); paint(keyboardCell, true); } else if (['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(e.key)) { e.preventDefault(); const nx = Math.max(0, Math.min(W - 1, x + (e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0))); const ny = Math.max(0, Math.min(H - 1, y + (e.key === 'ArrowDown' ? 1 : e.key === 'ArrowUp' ? -1 : 0))); setKeyboardCell(ny * W + nx); } }}
          onPointerDown={(e) => {
            const i = cellAt(e);
            if (i < 0) return;
            dragging.current = true;
            (e.currentTarget as SVGSVGElement).setPointerCapture(e.pointerId);
            paint(i, true);
          }}
          onPointerMove={(e) => {
            if (!dragging.current) return;
            const i = cellAt(e);
            if (i >= 0) paint(i, false);
          }}
          onPointerUp={() => (dragging.current = false)}
          onPointerCancel={() => (dragging.current = false)}
        >
          {grid.wall.map((isWall, i) => {
            const [x, y] = xy(grid, i);
            const X = r2(x * cs);
            const Y = r2(y * cs);
            if (isWall) return <rect key={i} x={X} y={Y} width={cs} height={cs} fill={C.wall} />;
            if (mode === 'cstar') {
              const c = cls[i];
              const bg = c === 0 ? C.sure : c === 1 ? C.tie : c === 2 ? C.never : null;
              const expanded = tr.expStep[i] >= 0 && tr.expStep[i] < k;
              return (
                <g key={i}>
                  {bg && <rect x={X} y={Y} width={cs} height={cs} fill={bg} />}
                  {expanded && <circle cx={r2(X + cs / 2)} cy={r2(Y + cs / 2)} r={r2(Math.max(1.4, cs * 0.17))} fill="var(--ink)" />}
                </g>
              );
            }
            const f = fAt[i];
            if (Number.isNaN(f)) {
              const isFront = tr.genStep[i] >= 0 && tr.genStep[i] <= k && !(tr.expStep[i] >= 0 && tr.expStep[i] < k);
              return isFront ? <rect key={i} x={r2(X + cs * 0.3)} y={r2(Y + cs * 0.3)} width={r2(cs * 0.4)} height={r2(cs * 0.4)} rx={1} fill={C.front} opacity={0.75} /> : null;
            }
            const t = fMax > fMin ? (f - fMin) / (fMax - fMin) : 0;
            return <rect key={i} x={X} y={Y} width={cs} height={cs} fill={fill(t)} />;
          })}
          <rect x={(keyboardCell % W) * cs + 1} y={Math.floor(keyboardCell / W) * cs + 1} width={Math.max(1, cs - 2)} height={Math.max(1, cs - 2)} fill="none" stroke="var(--accent)" strokeWidth={2} pointerEvents="none" />
          {Array.from({ length: W - 1 }, (_, kx) => (
            <line key={`v${kx}`} x1={(kx + 1) * cs} x2={(kx + 1) * cs} y1={0} y2={SH} stroke="var(--viz-grid)" strokeWidth={0.5} />
          ))}
          {Array.from({ length: H - 1 }, (_, ky) => (
            <line key={`h${ky}`} y1={(ky + 1) * cs} y2={(ky + 1) * cs} x1={0} x2={SW} stroke="var(--viz-grid)" strokeWidth={0.5} />
          ))}
          {mode === 'f' &&
            Array.from(fAt).flatMap((f, i) => {
              if (Number.isNaN(f)) return [];
              const [x, y] = xy(grid, i);
              const out = [];
              const b0 = bandOf(f);
              const fr = x + 1 < W ? fAt[i + 1] : NaN;
              const fd = y + 1 < H ? fAt[i + W] : NaN;
              if (!Number.isNaN(fr) && bandOf(fr) !== b0) out.push(<line key={`r${i}`} x1={r2((x + 1) * cs)} x2={r2((x + 1) * cs)} y1={r2(y * cs)} y2={r2((y + 1) * cs)} stroke="var(--ink-2)" strokeWidth={1.3} opacity={0.7} />);
              if (!Number.isNaN(fd) && bandOf(fd) !== b0) out.push(<line key={`d${i}`} x1={r2(x * cs)} x2={r2((x + 1) * cs)} y1={r2((y + 1) * cs)} y2={r2((y + 1) * cs)} stroke="var(--ink-2)" strokeWidth={1.3} opacity={0.7} />);
              return out;
            })}
          {done && tr.found && <polyline points={tr.path.map((c) => center(c).join(',')).join(' ')} fill="none" stroke={C.path} strokeWidth={Math.max(2, cs * 0.22)} strokeLinejoin="round" strokeLinecap="round" />}
          {(() => {
            const [sx, sy] = center(grid.start);
            const [gx, gy] = center(grid.goal);
            return (
              <>
                <circle cx={sx} cy={sy} r={r2(cs * 0.36)} fill="var(--ink)" />
                <circle cx={gx} cy={gy} r={r2(cs * 0.32)} fill="var(--viz-surface)" stroke={VIZ(8)} strokeWidth={Math.max(1.5, cs * 0.16)} />
              </>
            );
          })()}
        </svg>
      </div>
      <div style={{ marginTop: '0.5rem' }}>
        <Player locale={locale} stepper={stepper} label={() => `${fmtCount(k)} ${en ? 'expanded' : 'expandidas'}`} />
      </div>
      <div style={{ marginTop: '0.4rem' }}>
        <Legend
          items={
            mode === 'f'
              ? [
                  { label: en ? 'expanded: darker for larger $f$' : 'expandida: más oscura cuanto mayor es su $f$', color: fill(0.6), kind: 'area' },
                  { label: en ? '$f$ contour (band change)' : 'contorno de $f$ (salto de banda)', color: 'var(--ink-2)', kind: 'line' },
                  { label: en ? 'frontier' : 'frontera', color: C.front, kind: 'dot' },
                  { label: en ? 'returned path' : 'camino devuelto', color: C.path, kind: 'line' },
                  { label: en ? 'start and goal' : 'inicio y meta', color: VIZ(8), kind: 'dot' },
                ]
              : [
                  { label: en ? '$f^* < C^*$: A* certainly expands it' : '$f^* < C^*$: A* la expande seguro', color: C.sure, kind: 'area' },
                  { label: en ? '$f^* = C^*$: depends on tie breaking' : '$f^* = C^*$: depende del desempate', color: C.tie, kind: 'area' },
                  { label: en ? '$f^* > C^*$: A* never expands it' : '$f^* > C^*$: A* nunca la expande', color: C.never, kind: 'area' },
                  { label: en ? 'expanded in current search' : 'expandida en la búsqueda actual', color: 'var(--ink)', kind: 'dot' },
                ]
          }
        />
      </div>
    </Widget>
  );
}
