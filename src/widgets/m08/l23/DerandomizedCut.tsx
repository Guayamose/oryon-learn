import { useMemo, useState } from 'react';
import { Widget, Segmented, Button, ControlGroup, Readout, Callout, RichText, Player, LineChart, useStepper, useWidth, rng, r2 } from '@/widgets/kit';
import { bruteMaxCut, place, randomGraph, fx, type GraphSpec } from './lib';

/*
  Interactivo 5 de m08-l23: desaleatorizar un corte grande.
  Pregunta: ¿cómo se convierte «un corte aleatorio corta m/2 aristas en esperanza» en un algoritmo determinista?
  Se decide el lado de los vértices uno a uno. La lectura clave es E[corte | decisiones hasta ahora]: con monedas
  al azar es una martingala que sube y baja; con esperanzas condicionadas se elige siempre el lado que no la hace
  bajar, así que acaba en un corte real ≥ m/2. Se compara con el óptimo por fuerza bruta.
*/

const SIDE = ['var(--viz-1)', 'var(--viz-2)'];
const C_CUT = 'var(--viz-5)';
type Mode = 'greedy' | 'coin';

/** E[corte | lados de los vértices 0..i-1 fijados], con el resto al azar */
const condExp = (g: GraphSpec, side: number[], i: number) => {
  let e = 0;
  for (const [a, b] of g.edges) {
    if (a < i && b < i) e += side[a] !== side[b] ? 1 : 0;
    else e += 0.5;
  }
  return e;
};

function trajectory(g: GraphSpec, mode: Mode, seed: number) {
  const R = rng(seed);
  const side: number[] = [];
  const E = [condExp(g, side, 0)];
  const options: [number, number][] = [];
  for (let v = 0; v < g.n; v++) {
    side[v] = 0;
    const eA = condExp(g, side, v + 1);
    side[v] = 1;
    const eB = condExp(g, side, v + 1);
    options.push([eA, eB]);
    side[v] = mode === 'greedy' ? (eB > eA ? 1 : 0) : R.uniform() < 0.5 ? 0 : 1;
    E.push(mode === 'greedy' ? Math.max(eA, eB) : side[v] ? eB : eA);
  }
  return { side, E, options };
}

export default function DerandomizedCut({ locale = 'es' }: { locale?: 'es' | 'en' } = {}) {
  const en = locale === 'en';
  const [gseed, setGseed] = useState(4);
  const [cseed, setCseed] = useState(2);
  const [mode, setMode] = useState<Mode>('greedy');
  const [ref, W] = useWidth<HTMLDivElement>(520, 260);

  const g = useMemo(() => randomGraph(10, 0.4, gseed), [gseed]);
  const opt = useMemo(() => bruteMaxCut(g), [g]);
  const greedy = useMemo(() => trajectory(g, 'greedy', 0), [g]);
  const coin = useMemo(() => trajectory(g, 'coin', cseed), [g, cseed]);
  const tr = mode === 'greedy' ? greedy : coin;
  const stepper = useStepper(g.n + 1, { interval: 800, startAtEnd: true });
  const i = Math.min(stepper.step, g.n);
  const m = g.edges.length;

  const H = Math.round(Math.max(230, Math.min(340, W * 0.72)));
  const P = g.pos.map((p) => place(p, W, H, 26));
  const decidedCut = g.edges.filter(([a, b]) => a < i && b < i && tr.side[a] !== tr.side[b]).length;
  const pending = g.edges.filter(([a, b]) => a >= i || b >= i).length;
  const next = i < g.n ? i : -1;
  const opts = next >= 0 ? tr.options[next] : null;

  const status = (() => {
    if (i < g.n) return null;
    const final = tr.E[g.n];
    if (mode === 'greedy') return { tone: 'good' as const, text: `Corte final ${final} ≥ m/2 = ${fx(m / 2, 1)}, garantizado: la esperanza condicionada nunca ha bajado. El óptimo es ${opt.value}.` };
    return { tone: final >= m / 2 ? ('info' as const) : ('warn' as const), text: `Con monedas el corte final es ${final}${final < m / 2 ? `, por debajo de m/2 = ${fx(m / 2, 1)}: la esperanza solo promete la media` : ''}. El óptimo es ${opt.value}.` };
  })();

  return (
    <Widget
      locale={locale}
      onReset={() => {
        setGseed(4);
        setCseed(2);
        setMode('greedy');
        stepper.setPlaying(false);
        stepper.setStep(Number.MAX_SAFE_INTEGER);
      }}
      hint={en ? 'Advance vertex by vertex. At each step compare the two conditional expectations and choose the larger; with “Coins,” a coin decides the side.' : 'Avanza vértice a vértice. En cada paso se comparan las dos esperanzas condicionadas y se elige la mayor; con «Monedas», el lado lo decide una moneda.'}
      controls={
        <>
          <Segmented
            label={en ? 'How the side is chosen' : 'Cómo se elige el lado'}
            value={mode}
            onChange={(v) => {
              setMode(v);
              stepper.setStep(0);
            }}
            options={[
              { value: 'greedy', label: en ? 'Conditional expectations' : 'Esperanzas condicionadas' },
              { value: 'coin', label: en ? 'Coins' : 'Monedas' },
            ]}
          />
          <ControlGroup title={en ? 'Other inputs' : 'Otros datos'}>
            <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
              <Button
                onClick={() => {
                  setCseed((s) => s + 1);
                  setMode('coin');
                  stepper.setStep(g.n);
                }}
              >
                {en ? 'New coins' : 'Otras monedas'}
              </Button>
              <Button
                onClick={() => {
                  setGseed((s) => s + 1);
                  stepper.setStep(0);
                }}
              >
                {en ? 'Another graph' : 'Otro grafo'}
              </Button>
            </div>
          </ControlGroup>
        </>
      }
      readouts={
        <>
          <Readout label={en ? '$\\E[\\text{cut} \\mid \\text{decisions}]$' : '$\\E[\\text{corte} \\mid \\text{decisiones}]$'} value={fx(tr.E[i], 1)} emphasis />
          <Readout label={en ? 'Already cut + pending / 2' : 'Ya cortadas + pendientes / 2'} value={`${decidedCut} + ${pending}/2`} />
          {opts && <Readout label={en ? `If vertex ${next + 1} goes to A · to B` : `Si el vértice ${next + 1} va a A · a B`} value={`${fx(opts[0], 1)} · ${fx(opts[1], 1)}`} />}
          <Readout label={en ? '$m/2$ · optimum' : '$m/2$ · óptimo'} value={`${fx(m / 2, 1)} · ${opt.value}`} />
          {status && (
            <Callout tone={status.tone}>
              <RichText text={en ? (mode === 'greedy' ? `Final cut ${tr.E[g.n]} ≥ m/2 = ${fx(m / 2, 1)}, guaranteed: the conditional expectation never fell. The optimum is ${opt.value}.` : `With coins the final cut is ${tr.E[g.n]}${tr.E[g.n] < m / 2 ? `, below m/2 = ${fx(m / 2, 1)}: expectation only promises the mean` : ''}. The optimum is ${opt.value}.`) : status.text} />
            </Callout>
          )}
        </>
      }
    >
      <div ref={ref} style={{ minWidth: 0 }}>
        <svg width={W} height={H} viewBox={`0 0 ${W} ${H}`} role="img" aria-label={en ? 'Graph with sides decided so far' : 'Grafo con los lados decididos hasta ahora'} style={{ display: 'block', maxWidth: '100%' }}>
          {g.edges.map(([a, b], k) => {
            const decided = a < i && b < i;
            const cut = decided && tr.side[a] !== tr.side[b];
            return (
              <line
                key={k}
                x1={P[a][0]}
                y1={P[a][1]}
                x2={P[b][0]}
                y2={P[b][1]}
                stroke={cut ? C_CUT : 'var(--ink-3)'}
                strokeWidth={cut ? 2.8 : decided ? 1.4 : 1.2}
                strokeDasharray={decided ? undefined : '4 4'}
                opacity={cut ? 0.95 : decided ? 0.55 : 0.7}
                strokeLinecap="round"
              />
            );
          })}
          {P.map((p, v) => {
            const assigned = v < i;
            const isNext = v === next;
            return (
              <g key={v}>
                {isNext && <circle cx={p[0]} cy={p[1]} r={16} fill="none" stroke="var(--ink)" strokeWidth={1.5} strokeDasharray="3 3" />}
                <circle cx={p[0]} cy={p[1]} r={11} fill={assigned ? SIDE[tr.side[v]] : 'var(--surface)'} stroke={assigned ? SIDE[tr.side[v]] : 'var(--ink-3)'} strokeWidth={2} />
                <text x={p[0]} y={r2(p[1] + 4)} textAnchor="middle" fontSize={11} fontWeight={650} fill={assigned ? 'var(--surface)' : 'var(--ink-2)'}>
                  {v + 1}
                </text>
              </g>
            );
          })}
          <g transform={`translate(8 ${H - 10})`}>
            <circle cx={5} cy={-4} r={5} fill={SIDE[0]} />
            <text x={14} y={0} fontSize={11} fill="var(--ink-2)">
              {en ? 'side A' : 'lado A'}
            </text>
            <circle cx={64} cy={-4} r={5} fill={SIDE[1]} />
            <text x={73} y={0} fontSize={11} fill="var(--ink-2)">
              {en ? 'side B' : 'lado B'}
            </text>
          </g>
        </svg>
        <Player locale={locale} stepper={stepper} label={(k) => en ? `${k} of ${g.n} decided` : `${k} de ${g.n} decididos`} />
        <div style={{ marginTop: '0.5rem' }}>
          <LineChart
            height={210}
            endDots={false}
            marker={i}
            x={{ label: en ? 'vertices decided' : 'vértices decididos', domain: [0, g.n], ticks: 5, format: (v) => String(Math.round(v)) }}
            y={{ label: en ? 'E[cut | decisions]' : 'E[corte | decisiones]', domain: [Math.min(m / 2, ...coin.E) - 1.5, opt.value + 1], ticks: 5 }}
            series={[
              { name: en ? 'conditional expectations' : 'esperanzas condicionadas', color: C_CUT, points: greedy.E.map((e, k) => [k, e] as [number, number]) },
              { name: en ? 'coins' : 'monedas', color: 'var(--viz-4)', points: coin.E.map((e, k) => [k, e] as [number, number]) },
              { name: 'm/2', color: 'var(--ink-3)', dashed: true, points: [[0, m / 2], [g.n, m / 2]] },
              { name: en ? 'optimum' : 'óptimo', color: 'var(--ink-2)', points: [[0, opt.value], [g.n, opt.value]] },
            ]}
          />
        </div>
      </div>
    </Widget>
  );
}
