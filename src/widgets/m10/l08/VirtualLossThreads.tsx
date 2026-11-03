import { useMemo, useState, type ReactElement } from 'react';
import { Widget, Slider, Segmented, Toggle, Readout, Callout, LineChart, Player, useStepper, useWidth, useNarrow, r2, num, VIZ, rng } from '@/widgets/kit';
import { vlNew, vlBatch, vlLeaves, vlRootValues, vlSummary, VB, VD, type VLBatch } from './lib';

/*
  Interactivo 3 de m10-l08: hilos y pérdida virtual.
  Modelo explícito (lib.ts): árbol uniforme de ramificación 3 y profundidad 3 con 27 hojas de valor real fijo
  (probabilidad de que gane el jugador de la raíz). En cada lote, T hilos bajan uno tras otro con UCT (c = 0.5) sobre
  estadísticas que incluyen las pérdidas virtuales de los anteriores; después se evalúan las hojas (una evaluación
  por hoja distinta si la evaluación es por lotes, como una red; una simulación por hilo si no) y se retropropaga
  deshaciendo la pérdida virtual. Las curvas son medias de 200 búsquedas de 240 evaluaciones.
*/

const EVALS = 240;
const SEEDS = 200;
const VL_GRID = [0, 0.5, 1, 1.5, 2, 3, 4, 5, 6];
const MAX_BATCHES = 30;
const C = 0.5;

const threadColor = (t: number) => VIZ((t % 8) + 1);

export default function VirtualLossThreads() {
  const [vl, setVl] = useState(0);
  const [threads, setThreads] = useState<'2' | '4' | '8'>('4');
  const [shared, setShared] = useState(true);
  const stepper = useStepper(MAX_BATCHES, { interval: 900, startAtEnd: true });
  const [ref, width] = useWidth<HTMLDivElement>(620, 280);
  const narrow = useNarrow();
  const T = Number(threads);

  const leaves = useMemo(() => vlLeaves(), []);
  const rootVals = useMemo(() => vlRootValues(leaves), [leaves]);
  const bestRoot = rootVals.indexOf(Math.max(...rootVals));

  // repetición determinista de los lotes 1..k con la semilla 7
  const k = stepper.step + 1;
  const sim = useMemo(() => {
    const s = vlNew();
    const R = rng(7);
    let last: VLBatch | null = null;
    let uniq = 0;
    for (let b = 0; b < k; b++) {
      last = vlBatch(s, leaves, T, vl, C, R, shared);
      uniq += last.unique;
    }
    return { s, last: last as VLBatch, meanUnique: uniq / k };
  }, [k, T, vl, shared, leaves]);

  const sweep = useMemo(() => VL_GRID.map((v) => ({ v, ...vlSummary(T, v, EVALS, SEEDS, shared, C) })), [T, shared]);
  const cur = useMemo(() => vlSummary(T, vl, EVALS, SEEDS, shared, C), [T, vl, shared]);
  const seqRef = useMemo(() => vlSummary(1, 0, EVALS, SEEDS, shared, C), [shared]);

  // geometría
  const Wd = Math.max(300, width);
  const H = 270;
  const ys = [22, 82, 142, 200];
  const xOf = (lvl: number, i: number) => r2((Wd * (2 * i + 1)) / (2 * VB ** lvl));
  const realN = (lvl: number, i: number) => sim.s.N[lvl][i] - sim.s.V[lvl][i];
  const maxN1 = Math.max(1, ...[0, 1, 2].map((i) => realN(1, i)));

  const nodes: ReactElement[] = [];
  const edges: ReactElement[] = [];
  for (let lvl = 0; lvl <= VD; lvl++) {
    for (let i = 0; i < VB ** lvl; i++) {
      const x = xOf(lvl, i);
      const y = ys[lvl];
      if (lvl > 0) {
        const px = xOf(lvl - 1, Math.floor(i / VB));
        edges.push(<line key={`e${lvl}-${i}`} x1={px} y1={ys[lvl - 1]} x2={x} y2={y} stroke="var(--viz-grid)" strokeWidth={1} />);
      }
      const n = realN(lvl, i);
      const rad = lvl === VD ? 3 : r2(Math.min(lvl === 0 ? 11 : 10, 4 + 1.6 * Math.sqrt(n)));
      const isBest = lvl === 1 && i === bestRoot;
      nodes.push(
        <g key={`n${lvl}-${i}`}>
          <circle cx={x} cy={y} r={rad} fill={lvl === VD ? 'var(--ink-3)' : 'var(--surface)'} stroke={isBest ? 'var(--viz-3)' : 'var(--ink-2)'} strokeWidth={isBest ? 2.2 : 1.2} />
          {lvl === 1 && (
            <text x={x} y={y - 15} textAnchor="middle" style={{ font: `600 ${narrow ? 10 : 11}px var(--font-sans)`, fill: isBest ? 'var(--viz-3)' : 'var(--ink-2)', paintOrder: 'stroke', stroke: 'var(--surface)', strokeWidth: 4, strokeLinejoin: 'round' }}>
              {`${['izq.', 'centro', 'der.'][i]} · ${Math.round((100 * realN(1, i)) / Math.max(1, realN(0, 0)))} %`}
            </text>
          )}
        </g>,
      );
    }
  }
  // valor real de las hojas: barra bajo cada hoja
  const leafBars = leaves.map((v, i) => {
    const x = xOf(VD, i);
    const h = r2(34 * v);
    return <rect key={`lb${i}`} x={r2(x - 2.5)} y={r2(ys[VD] + 12 + 34 - h)} width={5} height={h} fill="var(--viz-3)" opacity={0.55} />;
  });
  // caminos del último lote, con un pequeño desplazamiento por hilo para ver los que coinciden
  const paths = sim.last.paths.map((p, t) => {
    const off = (t - (T - 1) / 2) * (narrow ? 2.2 : 3);
    const pts = [`${r2(xOf(0, 0) + off)},${ys[0]}`, ...p.map((node, d) => `${r2(xOf(d + 1, node) + off)},${ys[d + 1]}`)].join(' ');
    return <polyline key={`p${t}`} points={pts} fill="none" stroke={threadColor(t)} strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" opacity={0.9} />;
  });
  const hits = sim.last.leaves.map((leaf, t) => (
    <circle key={`h${t}`} cx={r2(xOf(VD, leaf) + (t - (T - 1) / 2) * (narrow ? 2.2 : 3))} cy={ys[VD]} r={3.6} fill={threadColor(t)} stroke="var(--surface)" strokeWidth={1} />
  ));

  const tone = sim.last.unique === 1 && T > 1 ? 'warn' : cur.tv > 0.06 ? 'info' : 'good';
  const msg =
    sim.last.unique === 1 && T > 1
      ? shared
        ? `Los ${T} hilos han llegado a la misma hoja: una sola evaluación contada ${T} veces.`
        : `Los ${T} hilos han llegado a la misma hoja: ${T} simulaciones de la misma posición.`
      : `Este lote ha evaluado ${sim.last.unique} hojas distintas de ${T}.`;

  return (
    <Widget
      onReset={() => {
        setVl(0);
        setThreads('4');
        setShared(true);
        stepper.setPlaying(false);
        stepper.setStep(MAX_BATCHES - 1);
      }}
      hint="Sube la pérdida virtual y avanza lotes. Abajo, compara la diversidad con la fidelidad a UCT secuencial."
      controls={
        <>
          <Slider label="Pérdida virtual $n_{\text{vl}}$" value={vl} min={0} max={6} step={0.5} onChange={setVl} format={(v) => num(v, 1)} />
          <Segmented
            label="Hilos por lote"
            value={threads}
            options={[
              { value: '2', label: '2' },
              { value: '4', label: '4' },
              { value: '8', label: '8' },
            ]}
            onChange={setThreads}
          />
          <Toggle label="Evaluación por lotes (una por hoja distinta)" checked={shared} onChange={setShared} />
          <Player stepper={stepper} label={(s) => `lote ${s + 1}`} />
        </>
      }
      readouts={
        <>
          <Readout label="Hojas distintas en este lote" value={`${sim.last.unique} de ${T}`} emphasis={sim.last.unique === 1 && T > 1} />
          <Readout label="Hojas distintas por lote (media de 200 búsquedas)" value={`${num(cur.uniquePerBatch, 2)} de ${T}`} />
          <Readout label="Elige el hijo central (UCT secuencial)" value={`${num(100 * cur.pBest, 0)} % (${num(100 * seqRef.pBest, 0)} %)`} />
          <Readout label="Distancia al reparto de UCT secuencial" value={num(cur.tv, 3)} />
          <Callout tone={tone}>{msg}</Callout>
        </>
      }
    >
      <div ref={ref} style={{ width: '100%', minWidth: 0 }}>
        <svg width="100%" viewBox={`0 0 ${Wd} ${H}`} style={{ display: 'block' }} role="img" aria-label="Árbol de profundidad 3 con los caminos de los hilos del último lote">
          {edges}
          {paths}
          {nodes}
          {hits}
          {leafBars}
          <text x={4} y={H - 4} style={{ font: '400 10px var(--font-sans)', fill: 'var(--viz-text)' }}>
            barras: valor real de cada hoja (probabilidad de que gane la raíz)
          </text>
        </svg>
        <div style={{ font: '600 0.78rem var(--font-sans)', color: 'var(--ink-2)', margin: '0.5rem 0 0.1rem 0.25rem' }}>
          {`Según la pérdida virtual, con ${T} hilos (medias de ${SEEDS} búsquedas de ${EVALS} evaluaciones)`}
        </div>
        <LineChart
          height={narrow ? 190 : 210}
          endDots={false}
          x={{ label: 'pérdida virtual', domain: [0, 6] }}
          y={{ label: 'fracción', domain: [0, 1] }}
          marker={vl}
          series={[
            { name: 'diversidad: hojas distintas / hilos', color: 'var(--viz-1)', points: sweep.map((s) => [s.v, s.uniquePerBatch / T] as [number, number]) },
            { name: 'calidad: elige el hijo central', color: 'var(--viz-3)', points: sweep.map((s) => [s.v, s.pBest] as [number, number]) },
            { name: 'fidelidad: distancia TV a UCT secuencial', color: 'var(--viz-8)', points: sweep.map((s) => [s.v, s.tv] as [number, number]) },
          ]}
        />
      </div>
    </Widget>
  );
}
