import { useMemo, useState } from 'react';
import { Widget, Select, Toggle, Button, ControlGroup, Readout, Callout, RichText, Legend, Player, useStepper, useWidth, rng, r2 } from '@/widgets/kit';
import { bruteMinCut, canonMask, clustersGraph, cutOfMask, cycleGraph, kargerOnce, kargerTrace, place, randomGraph, fx, grp, type GraphSpec } from './lib';

/*
  Interactivo 1 de m08-l23: contracciones de Karger.
  Pregunta: ¿con qué probabilidad sobrevive un corte mínimo a n − 2 contracciones aleatorias?
  Arriba, una ejecución paso a paso: cada supervértice es una mancha de color formada por las aristas contraídas
  (un árbol), los lazos se borran y al final quedan dos supervértices y un corte. Abajo, miles de ejecuciones:
  frecuencia de cada valor de corte, la de un corte mínimo cualquiera, la del corte mínimo marcado y la cota
  2/(n(n − 1)). En el ciclo la cota es exacta para el corte marcado; en los racimos, muy pesimista.
*/

type PresetKey = 'clusters' | 'cycle' | 'random';
const PRESETS: Record<PresetKey, { label: string; make: () => GraphSpec; aspect: number }> = {
  clusters: { label: 'Dos racimos (n = 10)', make: clustersGraph, aspect: 0.56 },
  cycle: { label: 'Ciclo (n = 8)', make: () => cycleGraph(8), aspect: 0.8 },
  random: { label: 'Aleatorio (n = 9)', make: () => randomGraph(9, 0.42, 7), aspect: 0.8 },
};
const GROUP_COLORS = ['var(--viz-1)', 'var(--viz-2)', 'var(--viz-3)', 'var(--viz-7)', 'var(--viz-4)', 'var(--viz-6)'];
const C_PICK = 'var(--viz-5)';
const C_CUT = 'var(--viz-8)';

interface Batch {
  hist: number[];
  runs: number;
  min: number;
  mark: number;
}

function runBatch(g: GraphSpec, lambda: number, mark: number, runs: number, seed: number, prev?: Batch): Batch {
  const R = rng(seed);
  const hist = prev ? [...prev.hist] : [];
  let min = prev?.min ?? 0;
  let hit = prev?.mark ?? 0;
  for (let t = 0; t < runs; t++) {
    const mask = kargerOnce(g, R.uniform);
    const c = cutOfMask(g.edges, mask);
    while (hist.length <= c) hist.push(0);
    hist[c]++;
    if (c === lambda) min++;
    if (canonMask(mask, g.n) === mark) hit++;
  }
  return { hist, runs: (prev?.runs ?? 0) + runs, min, mark: hit };
}

export default function KargerContraction({ locale = 'es' }: { locale?: 'es' | 'en' } = {}) {
  const en = locale === 'en';
  const [preset, setPreset] = useState<PresetKey>('clusters');
  const [seed, setSeed] = useState(3);
  const [showMark, setShowMark] = useState(true);
  const [batchSeed, setBatchSeed] = useState(100);
  const [ref, W] = useWidth<HTMLDivElement>(560, 260);
  const [refH, HW] = useWidth<HTMLDivElement>(560, 240);

  const g = useMemo(() => PRESETS[preset].make(), [preset]);
  const mc = useMemo(() => bruteMinCut(g), [g]);
  const mark = canonMask(mc.mask, g.n);
  const markEdge = useMemo(() => g.edges.map(([a, b]) => ((mark >> a) & 1) !== ((mark >> b) & 1)), [g, mark]);
  const trace = useMemo(() => kargerTrace(g, seed), [g, seed]);
  const total = 1 + 2 * trace.length;
  const stepper = useStepper(total, { interval: 700, startAtEnd: true });
  const s = Math.min(stepper.step, total - 1);

  const initialBatch = useMemo(() => runBatch(g, mc.value, mark, 1000, 1), [g, mc.value, mark]);
  const [extra, setExtra] = useState<{ key: string; batch: Batch } | null>(null);
  const batch = extra && extra.key === preset ? extra.batch : initialBatch;

  // estado mostrado en el paso s
  const nContracted = s === 0 ? 0 : s % 2 === 1 ? (s - 1) / 2 : s / 2;
  const picking = s > 0 && s % 2 === 1 ? trace[(s - 1) / 2] : null;
  const state = nContracted === 0 ? null : trace[nContracted - 1];
  const group = state ? state.group : Array.from({ length: g.n }, (_, v) => v);
  const color = state ? state.color : Array(g.n).fill(-1);
  const tree = state ? state.tree : Array(g.edges.length).fill(false);
  const isFinal = s === total - 1;
  const lastPick = s > 0 && s % 2 === 0 ? trace[s / 2 - 1].pick : -1;

  // ¿cuándo se contrajo por primera vez una arista del corte marcado?
  const killStep = trace.findIndex((st) => markEdge[st.pick]);
  const markAlive = killStep < 0 || killStep >= nContracted;
  const liveEdges = g.edges.filter(([a, b]) => group[a] !== group[b]).length;
  const finalMask = (() => {
    const last = trace[trace.length - 1].group;
    let m = 0;
    for (let v = 0; v < g.n; v++) if (last[v] !== last[0]) m |= 1 << v;
    return m;
  })();
  const finalCut = cutOfMask(g.edges, finalMask);
  const bound = 2 / (g.n * (g.n - 1));
  const repsFor1pct = Math.ceil(Math.log(100) / bound);

  const aspect = PRESETS[preset].aspect;
  const H = Math.round(Math.max(200, Math.min(380, W * aspect)));
  const pad = 24;
  const P = g.pos.map((p) => place(p, W, H, pad));

  const caption = (() => {
    if (en) {
      if (s === 0) return `Initial multigraph: ${g.n} vertices and ${g.edges.length} edges. At each step one edge is chosen uniformly and its endpoints are contracted.`;
      if (picking) return `Step ${(s - 1) / 2 + 1} of ${trace.length}: choose one of the ${picking.mBefore} remaining edges, each with probability 1/${picking.mBefore}.`;
      if (isFinal) return `Two supervertices remain. The ${finalCut} edges joining them form the cut returned by this run.`;
      return `Contracted: ${g.n - nContracted} supervertices and ${liveEdges} edges remain; loops (dashed) are discarded.`;
    }
    if (s === 0) return `Multigrafo inicial: ${g.n} vértices y ${g.edges.length} aristas. En cada paso se elige una arista uniforme y se contraen sus extremos.`;
    if (picking) {
      const i = (s - 1) / 2;
      return `Paso ${i + 1} de ${trace.length}: se elige una de las ${picking.mBefore} aristas que quedan, cada una con probabilidad 1/${picking.mBefore}.`;
    }
    if (isFinal) return `Quedan dos supervértices. Las ${finalCut} aristas que los unen son el corte que devuelve esta ejecución.`;
    return `Contraída: quedan ${g.n - nContracted} supervértices y ${liveEdges} aristas; los lazos (discontinuos) se descartan.`;
  })();

  const hist = batch.hist;
  const maxC = Math.max(hist.length - 1, mc.value + 3);
  const cutVals = Array.from({ length: maxC - mc.value + 1 }, (_, i) => mc.value + i);
  const freqs = cutVals.map((c) => (hist[c] ?? 0) / batch.runs);
  const fMax = Math.max(0.05, ...freqs);
  const HH = 150;
  const hl = 34;
  const hb = 26;
  const bw = (HW - hl - 8) / cutVals.length;
  const yOf = (f: number) => r2(8 + (HH - hb - 8) * (1 - f / (fMax * 1.12)));

  const changePreset = (k: PresetKey) => {
    setPreset(k);
    setExtra(null);
    stepper.setPlaying(false);
    stepper.setStep(Number.MAX_SAFE_INTEGER);
  };

  return (
    <Widget
      locale={locale}
      onReset={() => {
        changePreset('clusters');
        setSeed(3);
        setShowMark(true);
      }}
      hint={en ? 'Play one run and see whether any edge of the marked minimum cut (red) gets contracted. Then run thousands of trials and compare frequency with the bound.' : 'Reproduce una ejecución y mira si alguna arista del corte mínimo marcado (rojo) llega a contraerse. Después lanza miles de ejecuciones y compara la frecuencia con la cota.'}
      controls={
        <>
          <Select label={en ? 'Graph' : 'Grafo'} value={preset} options={(Object.keys(PRESETS) as PresetKey[]).map((k) => ({ value: k, label: en ? ({ clusters: 'Two clusters (n = 10)', cycle: 'Cycle (n = 8)', random: 'Random (n = 9)' } as Record<PresetKey, string>)[k] : PRESETS[k].label }))} onChange={changePreset} />
          <Toggle label={en ? 'Mark a minimum cut' : 'Marcar un corte mínimo'} checked={showMark} onChange={setShowMark} color={C_CUT} />
          <ControlGroup title={en ? 'One run' : 'Una ejecución'}>
            <Button
              onClick={() => {
                setSeed((x) => x + 1);
                stepper.setStep(0);
                stepper.setPlaying(true);
              }}
            >
              {en ? 'Another run' : 'Otra ejecución'}
            </Button>
          </ControlGroup>
          <ControlGroup title={en ? 'Many runs' : 'Muchas ejecuciones'}>
            <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
              {[1000, 10000].map((r) => (
                <Button
                  key={r}
                  variant={r === 1000 ? 'primary' : 'default'}
                  onClick={() => {
                    setExtra({ key: preset, batch: runBatch(g, mc.value, mark, r, batchSeed, batch) });
                    setBatchSeed((x) => x + 1);
                  }}
                >
                  {`+${r === 1000 ? '1000' : '10 000'}`}
                </Button>
              ))}
            </div>
          </ControlGroup>
        </>
      }
      readouts={
        <>
          <Readout label={en ? 'Minimum cut $\\lambda$ (brute force)' : 'Corte mínimo $\\lambda$ (fuerza bruta)'} value={`${mc.value}  (${mc.count} ${en ? (mc.count === 1 ? 'cut' : 'cuts') : (mc.count === 1 ? 'corte' : 'cortes')})`} />
          <Readout label={en ? 'Marked cut' : 'Corte marcado'} value={markAlive ? (en ? 'intact' : 'intacto') : (en ? `contracted at step ${killStep + 1}` : `contraído en el paso ${killStep + 1}`)} emphasis={!markAlive} />
          <Readout label={en ? 'Runs' : 'Ejecuciones'} value={grp(batch.runs)} />
          <Readout label={en ? 'Find a minimum cut' : 'Encuentran un corte mínimo'} value={`${fx(100 * (batch.min / batch.runs), 1)} %`} emphasis />
          <Readout label={en ? 'Find the marked cut' : 'Encuentran el marcado'} value={`${fx(100 * (batch.mark / batch.runs), 2)} %`} />
          <Readout label={en ? 'Bound $2/(n(n-1))$' : 'Cota $2/(n(n-1))$'} value={`${fx(100 * bound, 2)} %`} />
          <Readout label={en ? 'Repetitions for failure < 1%' : 'Repeticiones para fallar < 1 %'} value={grp(repsFor1pct)} />
          {isFinal && (
            <Callout tone={finalCut === mc.value ? 'good' : 'warn'}>
              <RichText text={en ? (finalCut === mc.value ? `This run found a minimum cut of size ${finalCut}.` : `This run returns a cut of size ${finalCut}, not minimum: a contraction consumed an edge from every minimum cut.`) : (finalCut === mc.value ? `Esta ejecución ha encontrado un corte mínimo, de tamaño ${finalCut}.` : `Esta ejecución devuelve un corte de tamaño ${finalCut}, no mínimo: alguna contracción se comió una arista de cada corte mínimo.`)} />
            </Callout>
          )}
        </>
      }
    >
      <div ref={ref} style={{ minWidth: 0 }}>
        <div style={{ minHeight: '2.7em', fontSize: 'var(--text-sm)', color: 'var(--ink-2)', padding: '0 0.15rem 0.2rem' }}>{caption}</div>
        <svg width={W} height={H} viewBox={`0 0 ${W} ${H}`} role="img" aria-label={en ? 'Multigraph during Karger contractions' : 'Multigrafo durante las contracciones de Karger'} style={{ display: 'block', maxWidth: '100%' }}>
          <style>{`@keyframes k23grow { from { stroke-dashoffset: 1; } to { stroke-dashoffset: 0; } } @media (prefers-reduced-motion: reduce) { .k23grow { animation: none !important; } }`}</style>
          {/* manchas de los supervértices: el árbol de aristas contraídas, con opacidad de grupo uniforme */}
          {Array.from(new Set(group.filter((r, v) => color[v] >= 0)))
            .filter((r) => group.filter((x) => x === r).length > 1)
            .map((r) => {
              const members = group.map((x, v) => (x === r ? v : -1)).filter((v) => v >= 0);
              const c = GROUP_COLORS[color[members[0]] % GROUP_COLORS.length];
              return (
                <g key={`blob-${r}`} opacity={0.26}>
                  {g.edges.map(([a, b], i) =>
                    tree[i] && group[a] === r ? (
                      <line
                        key={i}
                        className="k23grow"
                        x1={P[a][0]}
                        y1={P[a][1]}
                        x2={P[b][0]}
                        y2={P[b][1]}
                        stroke={c}
                        strokeWidth={22}
                        strokeLinecap="round"
                        pathLength={1}
                        strokeDasharray={i === lastPick ? '1 1' : undefined}
                        style={i === lastPick ? { animation: 'k23grow 0.45s ease-out' } : undefined}
                      />
                    ) : null,
                  )}
                  {members.map((v) => (
                    <circle key={v} cx={P[v][0]} cy={P[v][1]} r={11} fill={c} />
                  ))}
                </g>
              );
            })}
          {/* aristas */}
          {g.edges.map(([a, b], i) => {
            const internal = group[a] === group[b];
            const isPick = picking && picking.pick === i;
            const isCut = isFinal && !internal;
            const stroke = isPick ? C_PICK : isCut ? C_CUT : internal ? 'var(--ink-3)' : 'var(--ink-2)';
            return (
              <g key={i}>
                {showMark && markEdge[i] && !internal && !isCut && (
                  <line x1={P[a][0]} y1={P[a][1]} x2={P[b][0]} y2={P[b][1]} stroke={C_CUT} strokeWidth={6} opacity={0.28} strokeLinecap="round" />
                )}
                <line
                  x1={P[a][0]}
                  y1={P[a][1]}
                  x2={P[b][0]}
                  y2={P[b][1]}
                  stroke={stroke}
                  strokeWidth={isPick ? 4.5 : isCut ? 3 : internal ? (tree[i] ? 1.4 : 1) : 1.7}
                  strokeDasharray={internal && !tree[i] ? '3 4' : undefined}
                  opacity={internal ? (tree[i] ? 0.7 : 0.45) : 1}
                  strokeLinecap="round"
                />
                {showMark && markEdge[i] && internal && (
                  <g transform={`translate(${r2((P[a][0] + P[b][0]) / 2)} ${r2((P[a][1] + P[b][1]) / 2)})`}>
                    <path d="M-5,-5 L5,5 M5,-5 L-5,5" stroke={C_CUT} strokeWidth={2.4} strokeLinecap="round" />
                  </g>
                )}
              </g>
            );
          })}
          {/* vértices */}
          {P.map((p, v) => {
            const c = color[v] >= 0 ? GROUP_COLORS[color[v] % GROUP_COLORS.length] : 'var(--ink-2)';
            const onPick = picking && (g.edges[picking.pick][0] === v || g.edges[picking.pick][1] === v);
            return <circle key={v} cx={p[0]} cy={p[1]} r={onPick ? 7.5 : 6} fill="var(--surface)" stroke={onPick ? C_PICK : c} strokeWidth={onPick ? 3 : 2.2} />;
          })}
        </svg>
        <Player locale={locale} stepper={stepper} label={(k) => en ? (k === 0 ? 'start' : `contraction ${Math.ceil(k / 2)} / ${trace.length}`) : (k === 0 ? 'inicio' : `contracción ${Math.ceil(k / 2)} / ${trace.length}`)} />
        <div style={{ margin: '0.3rem 0 0.1rem' }}>
          <Legend
            items={[
              { label: en ? 'chosen edge' : 'arista elegida', color: C_PICK, kind: 'line' },
              { label: en ? 'marked minimum cut' : 'corte mínimo marcado', color: C_CUT, kind: 'area' },
              { label: en ? 'discarded loop' : 'lazo descartado', color: 'var(--ink-3)', kind: 'dash' },
            ]}
          />
        </div>
      </div>
      <div ref={refH} style={{ minWidth: 0, marginTop: '0.6rem' }}>
        <div style={{ font: '600 0.78rem var(--font-sans)', color: 'var(--ink-2)', margin: '0 0 0.2rem 0.2rem' }}>
          {en ? `Frequency of each cut size in ${grp(batch.runs)} runs` : `Frecuencia de cada tamaño de corte en ${grp(batch.runs)} ejecuciones`}
        </div>
        <svg width={HW} height={HH} viewBox={`0 0 ${HW} ${HH}`} role="img" aria-label={en ? 'Histogram of cuts found' : 'Histograma de los cortes encontrados'} style={{ display: 'block', maxWidth: '100%', overflow: 'visible' }}>
          {[0, 0.5, 1].map((t) => {
            const f = t * fMax * 1.12;
            return (
              <g key={t}>
                <line x1={hl} x2={HW - 4} y1={yOf(f)} y2={yOf(f)} stroke="var(--viz-grid)" strokeWidth={1} />
                <text x={hl - 6} y={yOf(f) + 4} textAnchor="end" fontSize={10.5} fill="var(--viz-text)" fontFamily="var(--font-mono)">{`${Math.round(100 * f)} %`}</text>
              </g>
            );
          })}
          {cutVals.map((c, i) => {
            const f = freqs[i];
            const x = r2(hl + i * bw + bw * 0.18);
            const w = r2(bw * 0.64);
            const isMin = c === mc.value;
            const fm = batch.mark / batch.runs;
            return (
              <g key={c}>
                <rect x={x} y={yOf(f)} width={w} height={r2(yOf(0) - yOf(f))} rx={2} fill={isMin ? 'var(--viz-2)' : 'var(--viz-1)'} opacity={isMin ? 0.9 : 0.75} />
                {isMin && fm > 0 && <rect x={x} y={yOf(fm)} width={w} height={r2(yOf(0) - yOf(fm))} rx={2} fill={C_CUT} opacity={0.85} />}
                <text x={r2(x + w / 2)} y={HH - hb + 15} textAnchor="middle" fontSize={11} fill="var(--viz-text)" fontFamily="var(--font-mono)">
                  {c}
                </text>
                {f >= 0.01 && (
                  <text x={r2(x + w / 2)} y={yOf(f) - 4} textAnchor="middle" fontSize={10} fill="var(--ink-2)" fontFamily="var(--font-mono)">
                    {f >= 0.1 ? `${Math.round(100 * f)}` : fx(100 * f, 1)}
                  </text>
                )}
              </g>
            );
          })}
          <line x1={hl} x2={HW - 4} y1={yOf(bound)} y2={yOf(bound)} stroke="var(--ink-2)" strokeWidth={1.3} strokeDasharray="5 4" />
          <line x1={hl} x2={HW - 4} y1={yOf(0)} y2={yOf(0)} stroke="var(--viz-axis)" strokeWidth={1.2} />
          <text x={r2(hl + (HW - hl) / 2)} y={HH + 4} textAnchor="middle" fontSize={11} fill="var(--viz-text)">
            {en ? 'returned cut size' : 'tamaño del corte devuelto'}
          </text>
        </svg>
        <div style={{ marginTop: '0.55rem' }}>
          <Legend
            items={[
              { label: en ? 'any minimum cut' : 'un corte mínimo cualquiera', color: 'var(--viz-2)', kind: 'area' },
              { label: en ? 'marked minimum cut' : 'el corte mínimo marcado', color: C_CUT, kind: 'area' },
              { label: en ? 'other cuts' : 'otros cortes', color: 'var(--viz-1)', kind: 'area' },
              { label: en ? 'bound $2/(n(n-1))$' : 'cota $2/(n(n-1))$', color: 'var(--ink-2)', kind: 'dash' },
            ]}
          />
        </div>
      </div>
    </Widget>
  );
}
