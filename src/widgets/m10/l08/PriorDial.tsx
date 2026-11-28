import { useMemo, useRef, useState } from 'react';
import { Widget, Segmented, Slider, Select, Button, Readout, Callout, RichText, Legend, LineChart, useWidth, useNarrow, r2, num } from '@/widgets/kit';
import { puctBandit, piBar, Q_TRUE, BEST, type Fpu } from './lib';

/*
  Interactivo 1 de m10-l08: el dial de los priors.
  Pregunta: ¿cómo reparte PUCT las visitas según el prior P y cuánto cuesta corregir un prior equivocado?
  Modelo explícito: la raíz tiene 8 hijos con probabilidad real de ganar q (Q_TRUE, el mejor es a4 con 0.60) y cada
  simulación devuelve 1 con probabilidad q del hijo elegido. Selección a = argmax Q + c P √N / (1 + n).
  El lector elige o dibuja el prior, mueve c_puct y el número de iteraciones y ve las visitas, la política
  regularizada π̄ de Grill et al. (2020) calculada con los q reales, y cuántas iteraciones tarda el hijo bueno en ser
  el más visitado (mediana de 31 semillas para cada c_puct). Todo se simula en vivo (lib.ts, puctBandit y piBar).
*/

const K = 8;
const T_MAX = 5000;
const SEEDS = 31;
const C_GRID = [0.25, 0.35, 0.5, 0.7, 1, 1.4, 2, 2.8, 4, 5.6];

type Preset = 'uniforme' | 'acertado' | 'enganoso' | 'editar';

const norm = (w: number[]) => {
  const s = w.reduce((a, b) => a + b, 0);
  return w.map((x) => x / s);
};
const PRIORS: Record<Exclude<Preset, 'editar'>, number[]> = {
  uniforme: new Array(K).fill(1 / K),
  // proporcional a exp(q / 0.05): favorece al mejor sin anular a los demás
  acertado: norm(Q_TRUE.map((q) => Math.exp(q / 0.05))),
  // casi todo en a7 (q = 0.30) y solo 0.02 en el mejor, a4
  enganoso: Q_TRUE.map((_, a) => (a === 6 ? 0.6 : a === BEST ? 0.02 : 0.38 / 6)),
};

const FPU_OPTS: { value: Fpu; label: string }[] = [
  { value: 'loss', label: 'Q = 0: cuenta como derrota' },
  { value: 'parent', label: 'Q = media de la raíz' },
  { value: 'win', label: 'Q = 1: optimista' },
];

const COL = { prior: 'var(--viz-2)', visits: 'var(--viz-1)', pibar: 'var(--viz-5)', best: 'var(--viz-3)' };

function median(xs: number[]) {
  const s = [...xs].sort((a, b) => a - b);
  return s[Math.floor(s.length / 2)];
}

export default function PriorDial({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const [preset, setPreset] = useState<Preset>('enganoso');
  const [custom, setCustom] = useState<number[]>(PRIORS.enganoso);
  const [c, setC] = useState(1.5);
  const [fpu, setFpu] = useState<Fpu>('parent');
  const [iters, setIters] = useState(800);
  const [seed, setSeed] = useState(1);
  const [ref, width] = useWidth<HTMLDivElement>(620, 280);
  const narrow = useNarrow();
  const drag = useRef<number | null>(null);
  const svgRef = useRef<SVGSVGElement | null>(null);

  const P = preset === 'editar' ? norm(custom) : PRIORS[preset];

  const run = useMemo(() => puctBandit(P, c, fpu, T_MAX, seed), [P, c, fpu, seed]);
  const counts = run.countsAt(iters);
  const N = Math.max(1, counts.reduce((a, b) => a + b, 0));
  const pb = useMemo(() => piBar(P, Q_TRUE, c, iters), [P, c, iters]);

  // barrido de c_puct: mediana y cuartiles de las iteraciones hasta corregir (5000 = no corrige)
  const sweep = useMemo(() => {
    return C_GRID.map((cc) => {
      const ts = Array.from({ length: SEEDS }, (_, s) => puctBandit(P, cc, fpu, T_MAX, 100 + s).correctedAt).map((t) => Math.min(t, T_MAX));
      const s = [...ts].sort((a, b) => a - b);
      return { c: cc, med: median(ts), lo: s[Math.floor(SEEDS / 4)], hi: s[Math.floor((3 * SEEDS) / 4)], fails: ts.filter((t) => t >= T_MAX).length };
    });
  }, [P, fpu]);

  let mostVisited = 0;
  for (let a = 1; a < K; a++) if (counts[a] > counts[mostVisited]) mostVisited = a;

  // geometría de las barras
  const W = Math.max(300, width);
  const H = narrow ? 250 : 270;
  const padL = narrow ? 30 : 36;
  const padR = 8;
  const top = 18;
  const base = H - 46;
  const colW = (W - padL - padR) / K;
  const yMax = 1;
  const Y = (v: number) => r2(base - (v / yMax) * (base - top));
  const setFromPointer = (clientY: number, a: number) => {
    const svg = svgRef.current;
    if (!svg) return;
    const rect = svg.getBoundingClientRect();
    const y = ((clientY - rect.top) / rect.height) * H;
    const v = Math.max(0.005, Math.min(1, (base - y) / (base - top)));
    // el prior dibujado fija la probabilidad de a y reparte el resto en proporción a los demás
    const others = P.reduce((s, p, b) => (b === a ? s : s + p), 0) || 1;
    const next = P.map((p, b) => (b === a ? Math.min(0.98, v) : ((1 - Math.min(0.98, v)) * p) / others));
    setCustom(next);
    if (preset !== 'editar') setPreset('editar');
  };

  const bars = P.map((p, a) => {
    const x0 = padL + a * colW;
    const bw = colW * 0.36;
    const xv = r2(x0 + colW * 0.5 - bw - 1);
    const xp = r2(x0 + colW * 0.5 + 1);
    const share = counts[a] / N;
    return (
      <g key={a}>
        {a === BEST && <rect x={r2(x0 + 2)} y={top - 14} width={r2(colW - 4)} height={base - top + 14} rx={6} fill={COL.best} opacity={0.09} />}
        {/* visitas */}
        <rect x={xv} y={Y(share)} width={r2(bw)} height={r2(base - Y(share))} fill={COL.visits} rx={2} />
        {/* prior */}
        <rect
          x={xp}
          y={Y(p)}
          width={r2(bw)}
          height={r2(Math.max(1, base - Y(p)))}
          fill={COL.prior}
          fillOpacity={0.28}
          stroke={COL.prior}
          strokeWidth={1.5}
          rx={2}
          style={{ cursor: 'ns-resize', touchAction: 'none' }}
          onPointerDown={(e) => {
            drag.current = a;
            (e.target as Element).setPointerCapture?.(e.pointerId);
            setFromPointer(e.clientY, a);
          }}
          onPointerMove={(e) => drag.current === a && setFromPointer(e.clientY, a)}
          onPointerUp={() => (drag.current = null)}
        />
        {/* π̄ */}
        <line x1={r2(xv - 3)} x2={r2(xv + bw + 3)} y1={Y(pb[a])} y2={Y(pb[a])} stroke={COL.pibar} strokeWidth={2.5} />
        <text x={r2(x0 + colW / 2)} y={base + 15} textAnchor="middle" style={{ font: `600 ${narrow ? 10 : 11}px var(--font-sans)`, fill: a === BEST ? COL.best : 'var(--ink)' }}>
          {`a${a + 1}`}
        </text>
        <text x={r2(x0 + colW / 2)} y={base + 29} textAnchor="middle" style={{ font: `400 ${narrow ? 9 : 10}px var(--font-sans)`, fill: 'var(--ink-2)' }}>
          {`q ${num(Q_TRUE[a], 2)}`}
        </text>
      </g>
    );
  });

  const ticks = [0, 0.25, 0.5, 0.75, 1];
  const corrected = run.correctedAt;
  const correctedText = corrected <= iters ? `en la iteración ${corrected}` : corrected <= T_MAX ? `en la ${corrected} (más allá de las ${iters} actuales)` : `no en ${T_MAX} iteraciones`;

  const cur = sweep.reduce((b, s) => (Math.abs(Math.log(s.c / c)) < Math.abs(Math.log(b.c / c)) ? s : b), sweep[0]);
  const correctedEn = corrected <= iters ? `at iteration ${corrected}` : corrected <= T_MAX ? `at ${corrected} (beyond the current ${iters})` : `not within ${T_MAX} iterations`;
  const statusEn = corrected > T_MAX ? `For this seed, the best child a4 does not become most visited within ${T_MAX} iterations: its exploration term starts near zero.` : mostVisited === BEST ? 'The most visited child is already the best, a4.' : `a${mostVisited + 1} still leads: search corrects the prior ${correctedEn}.`;
  const status =
    corrected > T_MAX
      ? { tone: 'warn' as const, text: `Con esta semilla, el mejor hijo, a4, no llega a ser el más visitado en ${T_MAX} iteraciones: su exploración $c\\,P\\sqrt{N}/(1+n)$ empieza casi en cero.` }
      : mostVisited === BEST
        ? { tone: 'good' as const, text: 'El hijo más visitado ya es el mejor, a4.' }
        : { tone: 'info' as const, text: `Todavía manda a${mostVisited + 1}: la búsqueda corrige el prior ${correctedText}.` };

  return (
    <Widget
      onReset={() => {
        setPreset('enganoso');
        setCustom(PRIORS.enganoso);
        setC(1.5);
        setFpu('parent');
        setIters(800);
        setSeed(1);
      }}
      hint={en ? "Choose a prior or drag the orange bars to draw your own. Change $c_{\\text{puct}}$ and iterations: when does a4 take the lead?" : "Elige un prior o arrastra las barras naranjas para dibujar el tuyo. Mueve $c_{\\text{puct}}$ y las iteraciones: ¿cuándo pasa a mandar a4?"}
      controls={
        <>
          <Segmented
            label="Prior $P$"
            value={preset}
            options={[
              { value: 'uniforme', label: (en ? "Uniform" : 'Uniforme') },
              { value: 'acertado', label: (en ? "Accurate" : 'Acertado') },
              { value: 'enganoso', label: (en ? "Misleading" : 'Engañoso') },
              { value: 'editar', label: (en ? "Drawn" : 'Dibujado') },
            ]}
            onChange={(v) => {
              if (v === 'editar') setCustom(P);
              setPreset(v);
            }}
          />
          <Slider label="$c_{\text{puct}}$" value={c} min={0.25} max={5.6} step={0.05} onChange={setC} format={(v) => num(v, 2)} />
          <Slider label={en ? "Iterations $N$" : "Iteraciones $N$"} value={iters} min={0} max={T_MAX} step={10} onChange={setIters} format={(v) => String(Math.round(v))} />
          <Select label={en ? "Unvisited children" : "Hijos sin visitas"} value={fpu} options={en ? FPU_OPTS.map(o => ({...o, label: ({loss:'Q = 0: counts as loss', parent:'Q = root mean', win:'Q = 1: optimistic'} as Record<Fpu,string>)[o.value]})) : FPU_OPTS} onChange={setFpu} />
          <Button onClick={() => setSeed((s) => s + 1)}>{en ? 'Another seed' : 'Otra semilla'} ({seed})</Button>
        </>
      }
      readouts={
        <>
          <Readout label={en ? "Most visited child" : "Hijo más visitado"} value={`a${mostVisited + 1} (q = ${num(Q_TRUE[mostVisited], 2)})`} emphasis={mostVisited !== BEST} />
          <Readout label={en ? "Visits to a4 / π̄(a4)" : "Visitas a a4 / π̄(a4)"} value={`${num(counts[BEST] / N, 3)} / ${num(pb[BEST], 3)}`} />
          <Readout label={en ? "a4 becomes most visited" : "a4 pasa a ser el más visitado"} value={corrected <= T_MAX ? `${en ? 'iteration' : 'iteración'} ${corrected}` : `${en ? 'not within' : 'no en'} ${T_MAX}`} />
          <Readout label={`${en ? 'Median with' : 'Mediana con'} c = ${num(cur.c, 2)} (${SEEDS} ${en ? 'seeds' : 'semillas'})`} value={cur.fails > SEEDS / 2 ? `${en ? 'not within' : 'no en'} ${T_MAX}` : String(cur.med)} />
          <Callout tone={status.tone}>
            <RichText text={en ? statusEn : status.text} />
          </Callout>
        </>
      }
    >
      <div ref={ref} style={{ width: '100%', minWidth: 0 }}>
        <svg ref={svgRef} width="100%" viewBox={`0 0 ${W} ${H}`} style={{ display: 'block', touchAction: 'none' }} role="img" aria-label={en ? "Prior and visit share of eight root children" : "Prior y fracción de visitas de los ocho hijos de la raíz"}>
          {ticks.map((t) => (
            <g key={t}>
              <line x1={padL} x2={W - padR} y1={Y(t)} y2={Y(t)} stroke="var(--viz-grid)" strokeWidth={1} />
              <text x={padL - 5} y={r2(Y(t) + 3.5)} textAnchor="end" style={{ font: '400 10px var(--font-sans)', fill: 'var(--viz-text)' }}>
                {num(t, 2)}
              </text>
            </g>
          ))}
          <line x1={padL} x2={W - padR} y1={base} y2={base} stroke="var(--viz-axis)" strokeWidth={1.25} />
          {bars}
        </svg>
        <div style={{ marginTop: '0.2rem' }}>
          <Legend
            items={[
              { label: (en ? "visit share $n/N$" : 'fracción de visitas $n/N$'), color: COL.visits, kind: 'area' },
              { label: (en ? "prior $P$ (draggable)" : 'prior $P$ (arrastrable)'), color: COL.prior, kind: 'area' },
              { label: '$\\bar\\pi$ de Grill et al. con los $q$ reales', color: COL.pibar, kind: 'line' },
            ]}
          />
        </div>
        <div style={{ font: '600 0.78rem var(--font-sans)', color: 'var(--ink-2)', margin: '0.6rem 0 0.1rem 0.25rem' }}>
          <RichText text={(en ? `Iterations until a4 is most visited, by $c_{\\text{puct}}$ (median and quartiles over ${SEEDS} seeds; ${T_MAX} = not achieved)` : `Iteraciones hasta que a4 es el más visitado, según $c_{\\text{puct}}$ (mediana y cuartiles de ${SEEDS} semillas; ${T_MAX} = no lo consigue)`)} />
        </div>
        <LineChart
          height={narrow ? 170 : 190}
          endDots={false}
          x={{ label: 'c_puct', log: true, domain: [0.25, 5.6], format: (v) => num(v, v < 1 ? 2 : 1) }}
          y={{ label: (en ? "iterations" : 'iteraciones'), log: true, domain: [1, T_MAX] }}
          marker={c}
          series={[
            {
              name: (en ? "median" : 'mediana'),
              color: COL.visits,
              points: sweep.map((s) => [s.c, Math.max(1, s.med)] as [number, number]),
              band: sweep.map((s) => [s.c, Math.max(1, s.lo), Math.max(1, s.hi)] as [number, number, number]),
            },
          ]}
        />
      </div>
    </Widget>
  );
}
