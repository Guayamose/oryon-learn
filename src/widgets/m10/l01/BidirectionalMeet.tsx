import { useMemo, useState } from 'react';
import { Widget, Select, Segmented, Slider, Button, Readout, Legend, Callout, RichText, useAnimationFrame, useNarrow, r2, VIZ } from '@/widgets/kit';
import { parseGrid, ucs, biUcs, xy, WALL, MUD, MUD_COST, type Grid, type StopRule } from './lib';

/*
  Interactivo 4 de m10-l01: dos frontera que se encuentran.
  Pregunta: ¿cuánto ahorra la búsqueda bidireccional y cuándo se puede parar?
  Coste uniforme hacia delante desde el inicio y hacia atrás desde la meta, expandiendo cada vez el lado con menor
  g en su cima. Con la regla «primer encuentro» se para cuando una casilla ya expandida por un lado sale del
  montículo del otro y se devuelve el camino por ella; con la regla correcta se mantiene μ (el mejor camino
  completo visto al relajar aristas) y se para cuando topF + topB ≥ μ. A la izquierda, coste uniforme normal con
  el mismo número de expansiones, para comparar áreas.
*/

const MAPS: Record<string, { label: string; rows: string[] }> = {
  rough: {
    label: 'Terreno irregular',
    rows: ['#~~#...~..~.~.~..', '.~....#.......~.#', '.~.....~~......~~', '~.~.~~~..~.~.....', '~~..~.~~..~~.~~~.', '.S..#...~......G.', '.~....~.~~~#...##', '.~...~.~~.#..~.#.', '~#........~#...#.', '.~~.~~....~....#.', '.#.~..~~.#....~~.'],
  },
  open: {
    label: 'Sala abierta',
    rows: ['.................', '.................', '.................', '.................', '.................', '.S.............G.', '.................', '.................', '.................', '.................', '.................'],
  },
};

const C = {
  wall: 'color-mix(in srgb, var(--ink-3) 60%, var(--viz-surface))',
  mud: `color-mix(in srgb, ${VIZ(4)} 50%, var(--viz-surface))`,
  fwd: `color-mix(in srgb, ${VIZ(1)} 50%, var(--viz-surface))`,
  bwd: `color-mix(in srgb, ${VIZ(3)} 55%, var(--viz-surface))`,
  path: VIZ(5),
  opt: 'var(--ink)',
};

function GridView({ g, cs, colorOf, paths, title, status }: { g: Grid; cs: number; colorOf: (i: number) => string | null; paths: { cells: number[]; color: string; dashed?: boolean; w: number }[]; title: string; status: string }) {
  const W = g.w * cs;
  const H = g.h * cs;
  const ctr = (i: number) => {
    const [x, y] = xy(g, i);
    return `${r2((x + 0.5) * cs)},${r2((y + 0.5) * cs)}`;
  };
  const [sx, sy] = xy(g, g.start);
  const [gx, gy] = xy(g, g.goal);
  return (
    <div style={{ minWidth: 0 }}>
      <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', gap: '0.5rem', font: '600 0.8rem var(--font-sans)', color: 'var(--ink)', marginBottom: 2 }}>
        <span style={{ whiteSpace: 'nowrap' }}>{title}</span>
        <span style={{ fontWeight: 500, color: 'var(--ink-3)', fontVariantNumeric: 'tabular-nums', whiteSpace: 'nowrap' }}>{status}</span>
      </div>
      <svg width="100%" viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`${title}: ${status}`} style={{ display: 'block', borderRadius: 4, background: 'var(--viz-surface)', outline: '1px solid var(--viz-grid)' }}>
        {g.cells.map((c, i) => {
          const [x, y] = xy(g, i);
          const base = c === WALL ? C.wall : c === MUD ? C.mud : null;
          const f = c === WALL ? null : colorOf(i);
          return (
            <g key={i}>
              {base && <rect x={x * cs} y={y * cs} width={cs} height={cs} fill={base} />}
              {f && (() => {
                const ins = c === MUD ? Math.max(2, r2(cs * 0.22)) : 1;
                return <rect x={x * cs + ins} y={y * cs + ins} width={r2(cs - 2 * ins)} height={r2(cs - 2 * ins)} rx={2} fill={f} />;
              })()}
            </g>
          );
        })}
        {paths.map((p, k) =>
          p.cells.length > 1 ? <polyline key={k} points={p.cells.map(ctr).join(' ')} fill="none" stroke={p.color} strokeWidth={p.w} strokeDasharray={p.dashed ? `${r2(cs * 0.3)} ${r2(cs * 0.22)}` : undefined} strokeLinejoin="round" strokeLinecap="round" /> : null,
        )}
        <circle cx={r2((sx + 0.5) * cs)} cy={r2((sy + 0.5) * cs)} r={r2(cs * 0.32)} fill="var(--ink)" />
        <circle cx={r2((gx + 0.5) * cs)} cy={r2((gy + 0.5) * cs)} r={r2(cs * 0.3)} fill="var(--viz-surface)" stroke={VIZ(8)} strokeWidth={r2(Math.max(1.5, cs * 0.14))} />
      </svg>
    </div>
  );
}

export default function BidirectionalMeet({locale = 'es'}: {locale?: 'es' | 'en'} = {}) {
  const en = locale === 'en';
  const [map, setMap] = useState('rough');
  const [rule, setRule] = useState<StopRule>('first-meet');
  const [k, setK] = useState(10000);
  const [playing, setPlaying] = useState(false);
  const narrow = useNarrow();
  const g = useMemo(() => parseGrid(MAPS[map].rows), [map]);

  const uni = useMemo(() => {
    const tr = ucs(g);
    const order = Array.from({ length: g.w * g.h }, (_, i) => i).filter((i) => tr.exp[i] >= 0);
    order.sort((a, b) => tr.exp[a] - tr.exp[b]);
    const rank = new Int32Array(g.w * g.h).fill(-1);
    order.forEach((c, r) => (rank[c] = r + 1));
    return { tr, rank, n: order.length };
  }, [g]);
  const bi = useMemo(() => biUcs(g, rule), [g, rule]);
  const ref = useMemo(() => biUcs(g, 'mu'), [g]);

  const total = Math.max(uni.n, bi.stopAt);
  const step = Math.min(k, total);
  const biDone = step >= bi.stopAt;
  const uniDone = step >= uni.n;
  const fr = bi.frames[Math.min(step, bi.frames.length) - 1];

  useAnimationFrame(
    (_t, dt) => {
      const nk = k + Math.max(1, Math.round(Math.min(dt, 0.05) * 30));
      if (nk >= total) {
        setK(total);
        setPlaying(false);
      } else setK(nk);
    },
    playing,
  );

  const cs = 20;
  const biExp = (i: number) => {
    const f = bi.expF[i] >= 0 && bi.expF[i] <= step;
    const b = bi.expB[i] >= 0 && bi.expB[i] <= step;
    if (f && b) return `color-mix(in srgb, ${VIZ(1)} 35%, ${VIZ(3)} 45%)`;
    if (f) return C.fwd;
    if (b) return C.bwd;
    return null;
  };
  const nF = bi.expF.filter((v) => v >= 0 && v <= step).length;
  const nB = bi.expB.filter((v) => v >= 0 && v <= step).length;
  const wrong = biDone && bi.cost > ref.cost;

  return (
    <Widget locale={locale}
      layout="bottom"
      onReset={() => {
        setMap('rough');
        setRule('first-meet');
        setK(10000);
        setPlaying(false);
      }}
      hint={en ? "Change the stopping rule and play. Compare explored area and path cost with the left panel." : "Cambia la regla de parada y reproduce. Compara el área explorada y el coste del camino con el de la izquierda."}
      controls={
        <>
          <Select label={en ? "Map" : "Mapa"} value={map} options={Object.keys(MAPS).map((m) => ({ value: m, label: en ? (m === 'rough' ? 'Rough terrain' : 'Open room') : MAPS[m].label }))} onChange={(m) => { setMap(m); setK(10000); }} />
          <Segmented
            label={en ? "Stopping rule" : "Regla de parada"}
            value={rule}
            onChange={(r) => {
              setRule(r);
              setK(10000);
            }}
            options={[
              { value: 'first-meet', label: (en ? "First meeting" : "Primer encuentro") },
              { value: 'mu', label: '$\\mathrm{top}_F + \\mathrm{top}_B \\ge \\mu$' },
            ]}
          />
          <div style={{ display: 'flex', gap: '0.5rem', alignItems: 'flex-end', flexWrap: 'wrap' }}>
            <Button variant="primary" onClick={() => { if (k >= total) setK(0); setPlaying(!playing); }}>
              {playing ? (en ? "Pause" : "Pausa") : (en ? "Play" : "Reproducir")}
            </Button>
          </div>
          <Slider label={en ? "Expansions" : "Expansiones"} value={step} min={0} max={total} step={1} onChange={(v) => { setPlaying(false); setK(v); }} format={(v) => String(v)} />
        </>
      }
      readouts={
        <>
          <Readout label={en ? "Expanded: uniform-cost" : "Expandidos: coste uniforme"} value={String(Math.min(step, uni.n))} />
          <Readout label={en ? "Expanded: bidirectional (forward + backward)" : "Expandidos: bidireccional (delante + detrás)"} value={`${nF} + ${nB}`} />
          <Readout label={en ? "$\\mu$ (best complete path seen)" : "$\\mu$ (mejor camino completo visto)"} value={fr && Number.isFinite(fr.mu) ? String(fr.mu) : '∞'} />
          <Readout label="$\mathrm{top}_F + \mathrm{top}_B$" value={fr ? String(fr.topF + fr.topB) : '0'} />
          <Readout label={en ? "Returned / optimal cost" : "Coste devuelto / óptimo"} value={biDone ? `${bi.cost} / ${ref.cost}` : `… / ${ref.cost}`} emphasis={biDone} />
          {biDone && (
            <Callout tone={wrong ? 'warn' : 'good'}>
              <RichText
                text={
                  wrong
                    ? (en ? `The first cell closed by both sides need not lie on an optimal path: the path through it costs ${bi.cost}, even though the search had already seen one costing $\\mu = ${fr?.mu}$.` : `La primera casilla cerrada por los dos lados no tiene por qué estar en un camino óptimo: el camino que pasa por ella cuesta ${bi.cost}, y eso que la búsqueda ya había visto uno de coste $\\mu = ${fr?.mu}$.`)
                    : (en ? `Optimal cost with ${bi.stopAt} expansions versus ${uni.n} for uniform-cost search: on a grid explored area grows as the square of the radius, so two circles of half the radius save only a factor near 2.` : `Coste óptimo con ${bi.stopAt} expansiones frente a ${uni.n} de coste uniforme: en una rejilla el área explorada crece como el cuadrado del radio, así que dos círculos de radio mitad solo ahorran un factor cercano a 2.`)
                }
              />
            </Callout>
          )}
        </>
      }
    >
      <div style={{ display: 'grid', gridTemplateColumns: narrow ? 'minmax(0, 1fr)' : 'minmax(0, 1fr) minmax(0, 1fr)', gap: narrow ? 10 : 14 }}>
        <GridView
          g={g}
          cs={cs}
          title={en ? "Uniform-cost" : "Coste uniforme"}
          status={uniDone ? `${en ? "cost" : "coste"} ${uni.tr.cost}` : `${Math.min(step, uni.n)} ${en ? "expanded" : "expandidos"}`}
          colorOf={(i) => (uni.rank[i] > 0 && uni.rank[i] <= step ? C.fwd : null)}
          paths={uniDone ? [{ cells: uni.tr.path, color: C.path, w: 4 }] : []}
        />
        <GridView
          g={g}
          cs={cs}
          title={en ? "Bidirectional" : "Bidireccional"}
          status={biDone ? `${en ? "cost" : "coste"} ${bi.cost}` : `${step} ${en ? "expansions" : "expansiones"}`}
          colorOf={biExp}
          paths={biDone ? [...(wrong ? [{ cells: ref.path, color: C.opt, w: 2, dashed: true }] : []), { cells: bi.path, color: C.path, w: 4 }] : []}
        />
      </div>
      <div style={{ marginTop: '0.5rem' }}>
        <Legend
          items={[
            { label: (en ? "expanded forward" : "expandido hacia delante"), color: C.fwd, kind: 'area' },
            { label: (en ? "expanded backward" : "expandido hacia atrás"), color: C.bwd, kind: 'area' },
            { label: (en ? "returned path" : "camino devuelto"), color: C.path, kind: 'line' },
            { label: (en ? "optimal path (if different)" : "camino óptimo (si difiere)"), color: C.opt, kind: 'dash' },
            { label: `${en ? "mud, cost" : "barro, coste"} ${MUD_COST}`, color: C.mud, kind: 'area' },
          ]}
        />
      </div>
    </Widget>
  );
}
