import { useMemo, useState } from 'react';
import { Widget, Button, Segmented, Slider, Readout, Callout, RichText, useWidth } from '@/widgets/kit';
import { HEUR, find, num, percOrder, percRun, percThreshold, px, type Heur } from './lib';

/*
  Interactivo 2 de m08-l11: «Percolación en una rejilla».
  Pregunta: ¿cuándo empieza a haber un camino de celdas abiertas del techo al suelo, y cuánto cuesta saberlo tras cada apertura?
  Se abren celdas al azar; union-find (con dos nodos virtuales, techo y suelo) responde a «¿están conectados?» en cada
  apertura. El usuario repite experimentos para estimar el umbral (≈ 0.593) y compara el coste por apertura de las
  cuatro combinaciones de heurísticas.
*/

const C_TOP = 'color-mix(in srgb, var(--viz-1) 50%, var(--viz-surface))';
const C_PERC = 'var(--viz-2)';
const C_REF = 'var(--ink-2)';
const C_MEAN = 'var(--viz-5)';
// cerradas: gris de tinta (oscuro en claro, claro en oscuro); abiertas sin conectar: color de fondo
const C_CLOSED = 'color-mix(in srgb, var(--ink) 45%, var(--viz-surface))';
const C_OPEN = 'var(--viz-surface)';
const HCOL: Record<Heur, string> = { none: 'var(--viz-8)', rank: 'var(--viz-4)', comp: 'var(--viz-3)', both: 'var(--viz-1)' };
const HEURS: Heur[] = ['none', 'rank', 'comp', 'both'];

const txt = { fontFamily: 'var(--font-sans)', fontSize: 10, fill: 'var(--ink-3)', fontVariantNumeric: 'tabular-nums' as const };

const trials = (n: number, count: number, from: number) => Array.from({ length: count }, (_, i) => percThreshold(n, 1000 + from + i));

const N0 = 24;
const SEED0 = 1;

export default function PercolationGrid({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const heuristicLabel = (h: Heur) => en ? ({ none: 'none', rank: 'rank only', comp: 'compression only', both: 'rank and compression' } as Record<Heur, string>)[h] : HEUR[h].label;
  const [n, setN] = useState(N0);
  const [seed, setSeed] = useState(SEED0);
  const [heur, setHeur] = useState<Heur>('both');
  const [k, setK] = useState<number>(() => {
    const o = percOrder(N0, SEED0);
    const s = percRun(N0, o, 'both', N0 * N0);
    return s.percolatedAt ?? Math.round(0.6 * N0 * N0);
  });
  const [mc, setMc] = useState<number[]>(() => trials(N0, 100, 0));
  const [wrapRef, W] = useWidth<HTMLDivElement>(560, 280);

  const N = n * n;
  const order = useMemo(() => percOrder(n, seed), [n, seed]);
  const sim = useMemo(() => percRun(n, order, heur, k), [n, order, heur, k]);
  const kPlot = Math.floor(0.75 * N);
  const curves = useMemo(
    () => HEURS.map((h) => ({ h, steps: percRun(n, order, h, kPlot).steps })),
    [n, order, kPlot],
  );
  const full = useMemo(() => percRun(n, order, 'both', N).percolatedAt, [n, order, N]);

  const setSize = (nn: number) => {
    setN(nn);
    setK(Math.round(0.4 * nn * nn));
    setMc(trials(nn, 100, 0));
  };
  const nextSeed = () => {
    setSeed(seed + 1);
    setK(Math.round(0.4 * N));
  };

  const meanThr = mc.length ? mc.reduce((a, b) => a + b, 0) / mc.length : 0;
  const sd = mc.length > 1 ? Math.sqrt(mc.reduce((a, b) => a + (b - meanThr) ** 2, 0) / (mc.length - 1)) : 0;
  const se = mc.length > 1 ? sd / Math.sqrt(mc.length) : 0;

  // ---------- geometría ----------
  const S = Math.min(W - 8, 340);
  const gx = (W - S) / 2;
  const gy = 22;
  const cell = S / n;
  const yLeg = gy + S + 32;
  const yChart = gy + S + 62;
  const hChart = 110;
  const yHist = yChart + hChart + 48;
  const hHist = 90;
  const H = yHist + hHist + 34;
  const mL = 34;
  const mR = 10;

  const T = N;
  const rootT = find(sim.forest, T, 'none').root;
  const rootB = find(sim.forest, T + 1, 'none').root;
  const percolates = sim.percolatedAt !== null;

  const cellColor = (c: number) => {
    if (!sim.open[c]) return C_CLOSED;
    const r = find(sim.forest, c, 'none').root;
    if (percolates && r === rootT && r === rootB) return C_PERC;
    if (r === rootT) return C_TOP;
    return C_OPEN;
  };

  // curva de coste
  const yMax = Math.max(4, ...curves.map((c) => c.steps[c.steps.length - 1] / c.steps.length)) * 1.1;
  const cx = (t: number) => mL + (t / kPlot) * (W - mL - mR);
  const cy = (v: number) => yChart + hChart - (v / yMax) * hChart;
  const curvePath = (steps: number[]) => {
    const pts: string[] = [];
    const stride = Math.max(1, Math.floor(steps.length / 140));
    for (let t = stride - 1; t < steps.length; t += stride) pts.push(`${pts.length ? 'L' : 'M'} ${px(cx(t + 1))} ${px(cy(steps[t] / (t + 1)))}`);
    return pts.join(' ');
  };

  // histograma
  const lo = 0.46;
  const hi = 0.74;
  const nb = 14;
  const bins = new Array(nb).fill(0) as number[];
  for (const v of mc) {
    const b = Math.min(nb - 1, Math.max(0, Math.floor(((v - lo) / (hi - lo)) * nb)));
    bins[b]++;
  }
  const bMax = Math.max(1, ...bins);
  const hx = (v: number) => mL + ((v - lo) / (hi - lo)) * (W - mL - mR);
  const bw = (W - mL - mR) / nb;

  const avgSteps = k > 0 ? sim.steps[k - 1] / k : 0;

  const status = percolates
    ? { tone: 'good' as const, text: en ? `The grid percolates with ${sim.percolatedAt} open cells (fraction ${num((sim.percolatedAt as number) / N, 3)}). Orange cells form the cluster connecting top to bottom. With ${heuristicLabel(heur)}, each opening cost an average of ${num(avgSteps, 2)} pointers.` : `La rejilla percola con ${sim.percolatedAt} celdas abiertas (fracción ${num((sim.percolatedAt as number) / N, 3)}). Las celdas en naranja forman el cúmulo que une el techo con el suelo. Con ${HEUR[heur].label}, cada apertura ha costado de media ${num(avgSteps, 2)} punteros.` }
    : { tone: 'info' as const, text: en ? `There is no top-to-bottom path yet. Blue cells are connected to the top; this grid will percolate with ${full === null ? '?' : full} open cells (fraction ${full === null ? '?' : num(full / N, 3)}).` : `Todavía no hay camino del techo al suelo. Las celdas azules están conectadas al techo; esta rejilla percolará con ${full === null ? '?' : full} abiertas (fracción ${full === null ? '?' : num(full / N, 3)}).` };

  return (
    <Widget
      locale={locale}
      onReset={() => {
        setN(N0);
        setSeed(SEED0);
        setHeur('both');
        const s = percRun(N0, percOrder(N0, SEED0), 'both', N0 * N0);
        setK(s.percolatedAt ?? Math.round(0.6 * N0 * N0));
        setMc(trials(N0, 100, 0));
      }}
      hint={en ? "The grid starts at the point where it percolates. Move “Open cells” back and forth. Add 100 experiments several times: the mean stabilizes near 0.593. Below is the cost per opening for the four combinations on the same grid." : "La rejilla arranca justo en el instante en que percola. Arrastra «Celdas abiertas» hacia atrás y adelante. Añade 100 experimentos varias veces: la media se estabiliza cerca de 0.593. Abajo, el coste por apertura de las cuatro combinaciones sobre la misma rejilla."}
      controls={
        <>
          <Slider label={en ? "Open cells" : "Celdas abiertas"} value={k} min={0} max={N} step={1} onChange={(v) => setK(Math.round(v))} format={(v) => `${Math.round(v)} ${en ? 'of' : 'de'} ${N}`} />
          <Slider label={en ? "Grid size" : "Tamaño de la rejilla"} value={n} min={10} max={40} step={2} onChange={(v) => setSize(Math.round(v))} format={(v) => `${Math.round(v)} × ${Math.round(v)}`} />
          <Segmented<Heur>
            label={en ? "Heuristics in use" : "Heurísticas en uso"}
            value={heur}
            options={HEURS.map((h) => ({ value: h, label: h === 'none' ? (en ? 'None' : 'Ninguna') : h === 'rank' ? (en ? 'Rank' : 'Rango') : h === 'comp' ? (en ? 'Compr.' : 'Compr.') : (en ? 'Both' : 'Ambas') }))}
            onChange={setHeur}
          />
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: 6 }}>
            <Button variant="primary" onClick={() => setK(full ?? N)}>
              {en ? 'Until percolation' : 'Hasta percolar'}
            </Button>
            <Button onClick={nextSeed}>{en ? 'Another grid' : 'Otra rejilla'}</Button>
            <Button onClick={() => setMc((m) => [...m, ...trials(n, 100, m.length)])}>{en ? '+100 experiments' : '+100 experimentos'}</Button>
            <Button onClick={() => setMc([])}>{en ? 'Clear experiments' : 'Borrar experimentos'}</Button>
          </div>
        </>
      }
      readouts={
        <>
          <Readout label={en ? "Open fraction $p$" : "Fracción abierta $p$"} value={num(k / N, 3)} />
          <Readout label={en ? "Pointers per opening (with query)" : "Punteros por apertura (con consulta)"} value={k ? num(avgSteps, 2) : '·'} emphasis color={HCOL[heur]} />
          <Readout label={en ? "Experiments" : "Experimentos"} value={String(mc.length)} />
          <Readout label={en ? "Mean threshold" : "Umbral medio"} value={mc.length ? `${num(meanThr, 3)} ± ${num(se, 3)}` : '·'} emphasis color={C_MEAN} />
          <Readout label={en ? "Known value of $p_c$" : "Valor conocido de $p_c$"} value="≈ 0.593" color={C_REF} />
          <Callout tone={status.tone}>
            <RichText text={status.text} />
          </Callout>
        </>
      }
    >
      <div ref={wrapRef} style={{ minWidth: 0 }}>
        <svg width={W} height={H} role="img" aria-label={en ? "Percolation grid, cost per opening and threshold distribution" : "Rejilla de percolación, coste por apertura y distribución del umbral"} style={{ display: 'block', maxWidth: '100%' }}>
          <text x={px(gx)} y={14} style={{ ...txt, fontWeight: 600, fill: 'var(--ink-2)', fontSize: 10.5 }}>
            {en ? 'Top (virtual node)' : 'Techo (nodo virtual)'}
          </text>
          <rect x={px(gx)} y={gy - 4} width={px(S)} height={3} rx={1.5} fill="var(--viz-1)" opacity={0.8} />
          {Array.from({ length: N }, (_, c) => {
            const i = Math.floor(c / n);
            const j = c % n;
            return <rect key={c} x={px(gx + j * cell + 0.4)} y={px(gy + i * cell + 0.4)} width={px(cell - 0.8)} height={px(cell - 0.8)} fill={cellColor(c)} stroke={sim.open[c] ? 'var(--line-strong)' : 'none'} strokeWidth={0.5} />;
          })}
          <rect x={px(gx)} y={gy + S + 1} width={px(S)} height={3} rx={1.5} fill="var(--viz-1)" opacity={0.8} />
          <text x={px(gx)} y={gy + S + 16} style={{ ...txt, fontWeight: 600, fill: 'var(--ink-2)', fontSize: 10.5 }}>
            {en ? 'Bottom (virtual node)' : 'Suelo (nodo virtual)'}
          </text>
          {/* leyenda de la rejilla */}
          {[
            { c: C_CLOSED, t: en ? 'closed' : 'cerrada' },
            { c: C_OPEN, t: en ? 'open' : 'abierta' },
            { c: C_TOP, t: W < 480 ? (en ? 'to top' : 'al techo') : (en ? 'connected to top' : 'unida al techo') },
            { c: C_PERC, t: W < 480 ? (en ? 'percolates' : 'percola') : (en ? 'connects top and bottom' : 'une techo y suelo') },
          ].map((l, i) => {
            const lw = (W - 2 * mR) / 4;
            const lx = mR + i * lw;
            return (
              <g key={`gl${i}`}>
                <rect x={px(lx)} y={yLeg - 8} width={10} height={10} rx={2} fill={l.c} stroke="var(--line-strong)" strokeWidth={0.6} />
                <text x={px(lx + 14)} y={yLeg + 1} style={{ ...txt, fontSize: 9.5, fill: 'var(--ink-2)' }}>
                  {l.t}
                </text>
              </g>
            );
          })}

          {/* coste por apertura */}
          <text x={mL} y={yChart - 10} style={{ ...txt, fontWeight: 600, fill: 'var(--ink-2)', fontSize: 10.5 }}>
            {W < 480 ? (en ? 'Pointers per opening (running mean)' : 'Punteros por apertura (media acumulada)') : (en ? 'Pointers followed per opening (running mean) by heuristic' : 'Punteros seguidos por apertura (media acumulada) según las heurísticas')}
          </text>
          <line x1={mL} x2={W - mR} y1={yChart + hChart} y2={yChart + hChart} stroke="var(--line-strong)" />
          <line x1={mL} x2={mL} y1={yChart} y2={yChart + hChart} stroke="var(--line-strong)" />
          {[0, 0.5, 1].map((f) => (
            <text key={f} x={mL - 4} y={px(yChart + hChart - f * hChart + 3)} textAnchor="end" style={{ ...txt, fontSize: 9 }}>
              {num(f * yMax, 0)}
            </text>
          ))}
          {curves.map((c) => (
            <path key={c.h} d={curvePath(c.steps)} fill="none" stroke={HCOL[c.h]} strokeWidth={c.h === heur ? 2.6 : 1.4} opacity={c.h === heur ? 1 : 0.55} />
          ))}
          {k > 0 && k <= kPlot && <line x1={px(cx(k))} x2={px(cx(k))} y1={yChart} y2={yChart + hChart} stroke="var(--ink-3)" strokeDasharray="3 3" />}
          <text x={mL} y={yChart + hChart + 13} style={{ ...txt, fontSize: 9 }}>
            0
          </text>
          <text x={W - mR} y={yChart + hChart + 13} textAnchor="end" style={{ ...txt, fontSize: 9 }}>
            {kPlot} {en ? 'open cells' : 'celdas abiertas'}
          </text>
          {/* leyenda del coste, en línea */}
          {HEURS.map((h, i) => {
            const lx = mL + i * ((W - mL - mR) / 4);
            return (
              <g key={`lg${h}`}>
                <rect x={px(lx)} y={yChart + hChart + 19} width={9} height={3} rx={1.5} fill={HCOL[h]} />
                <text x={px(lx + 13)} y={yChart + hChart + 24} style={{ ...txt, fontSize: 9, fill: h === heur ? 'var(--ink)' : 'var(--ink-3)', fontWeight: h === heur ? 700 : 500 }}>
                  {W < 480 ? (en ? { none: 'none', rank: 'rank', comp: 'compr.', both: 'both' }[h] : { none: 'ninguna', rank: 'rango', comp: 'compr.', both: 'ambas' }[h]) : heuristicLabel(h)}
                </text>
              </g>
            );
          })}

          {/* histograma del umbral */}
          <text x={mL} y={yHist - 10} style={{ ...txt, fontWeight: 600, fill: 'var(--ink-2)', fontSize: 10.5 }}>
            {en ? `Threshold observed in ${mc.length} grids of ${n} × ${n}` : `Umbral observado en ${mc.length} rejillas de ${n} × ${n}`}
          </text>
          <line x1={mL} x2={W - mR} y1={yHist + hHist} y2={yHist + hHist} stroke="var(--line-strong)" />
          {bins.map((c, b) => {
            const hh = (c / bMax) * hHist;
            return <rect key={b} x={px(mL + b * bw + 1)} y={px(yHist + hHist - hh)} width={px(bw - 2)} height={px(hh)} rx={2} fill="var(--viz-1)" opacity={0.8} />;
          })}
          {[0.5, 0.6, 0.7].map((v) => (
            <text key={v} x={px(hx(v))} y={yHist + hHist + 13} textAnchor="middle" style={{ ...txt, fontSize: 9 }}>
              {num(v, 1)}
            </text>
          ))}
          <line x1={px(hx(0.593))} x2={px(hx(0.593))} y1={yHist - 2} y2={yHist + hHist} stroke={C_REF} strokeDasharray="4 3" strokeWidth={1.4} />
          {mc.length > 0 && <path d={`M ${px(hx(meanThr))} ${yHist + hHist + 2} l 5 -7 l -10 0 z`} fill={C_MEAN} stroke="var(--viz-surface)" strokeWidth={1} />}
          <text x={W - mR} y={yHist + hHist + 28} textAnchor="end" style={{ ...txt, fontSize: 9 }}>
            {en ? 'fraction of open cells at percolation (line: 0.593; triangle: mean)' : 'fracción de celdas abiertas al percolar (línea: 0.593; triángulo: media)'}
          </text>
        </svg>
      </div>
    </Widget>
  );
}
