import { useEffect, useMemo, useState } from 'react';
import { Widget, Slider, Button, Readout, Callout, RichText, Legend, ControlGroup, Player, useStepper, useWidth, useNarrow, rng } from '@/widgets/kit';
import { px } from './lib';

/*
  Interactivo 4 de m08-l17: la cola monótona dentro de una transición.
  Pregunta: ¿cómo se calcula dp[i] = c_i + min_{i−w ≤ j < i} dp[j] para todo i en O(n) en lugar de O(nw)?
  Una rana salta por n piedras con coste c_i y alcance w. Las barras son dp[j]; el corchete marca la ventana de
  la transición de i. La cola (deque) guarda solo los candidatos que aún pueden ser mínimos: índices crecientes
  con valores crecientes. Por delante salen los que caducan; por detrás, los dominados por el recién llegado.
  Los contadores muestran que cada índice entra y sale una sola vez.
*/

const N = 18;
const INIT = 4;
const FRONT = 'var(--viz-1)';
const QUEUE = 'var(--viz-3)';
const OUT = 'var(--viz-8)';

interface Snap {
  dq: number[];
  expired: number[];
  dominated: number[];
  front: number;
}

function simulate(c: number[], w: number) {
  const dp = [c[0]];
  const snaps: Snap[] = [{ dq: [0], expired: [], dominated: [], front: -1 }];
  const dq = [0];
  let pops = 0;
  const popsUpTo = [0];
  for (let i = 1; i < c.length; i++) {
    const expired: number[] = [];
    while (dq.length && dq[0] < i - w) expired.push(dq.shift()!);
    const front = dq[0];
    dp.push(c[i] + dp[front]);
    const dominated: number[] = [];
    while (dq.length && dp[dq[dq.length - 1]] >= dp[i]) dominated.push(dq.pop()!);
    dq.push(i);
    pops += expired.length + dominated.length;
    popsUpTo.push(pops);
    // copia: la cola de trabajo se sigue modificando en los pasos siguientes
    snaps.push({ dq: [...dq], expired, dominated, front });
  }
  return { dp, snaps, popsUpTo };
}

export default function MonotoneQueue({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const [w, setW] = useState(4);
  const [seed, setSeed] = useState(3);
  const stepper = useStepper(N - 1, { interval: 900, startAtEnd: false });
  const [ref, Wd] = useWidth<HTMLDivElement>(600);
  const narrow = useNarrow();
  // estado inicial: la piedra 5, donde a la vez caduca un índice por delante y otro sale dominado por detrás
  const { setStep } = stepper;
  useEffect(() => setStep(INIT), [setStep]);
  const i = stepper.step + 1;

  const c = useMemo(() => {
    const r = rng(seed);
    return Array.from({ length: N }, () => 1 + Math.floor(r.uniform() * 9));
  }, [seed]);
  const sim = useMemo(() => simulate(c, w), [c, w]);
  const snap = sim.snaps[i];
  const maxDp = Math.max(...sim.dp);

  const H = narrow ? 230 : 260;
  const left = 8;
  const right = 8;
  const top = 26;
  const bottom = 40;
  const bw = (Wd - left - right) / N;
  const bx = (j: number) => px(left + j * bw);
  const yv = (v: number) => px(top + (H - top - bottom) * (1 - v / maxDp));
  const base = H - bottom;

  const lo = Math.max(0, i - w);
  const naive = Math.min(i, w);

  return (
    <Widget
      layout="bottom"
      onReset={() => {
        setW(4);
        setSeed(3);
        stepper.setPlaying(false);
        stepper.setStep(INIT);
      }}
      hint={en ? 'Step through: at each $i$, expired indices leave the front, the minimum is read at the head, and indices dominated by $dp[i]$ leave the back.' : 'Avanza paso a paso: en cada $i$ salen por delante los índices caducados, se lee el mínimo en la cabeza y salen por detrás los que $dp[i]$ domina.'}
      controls={
        <>
          <ControlGroup title={en ? 'Stone being calculated' : 'Piedra que se calcula'}>
            <Player stepper={stepper} label={() => `i = ${i}`} />
          </ControlGroup>
          <Slider label={en ? 'Jump range $w$' : 'Alcance del salto $w$'} value={w} min={1} max={8} step={1} onChange={(v) => setW(v)} format={(v) => String(v)} />
          <Button onClick={() => setSeed((s) => s + 1)}>{en ? 'Other costs' : 'Otros costes'}</Button>
        </>
      }
      readouts={
        <>
          <Readout label={en ? 'Transition' : 'Transición'} value={`dp[${i}] = ${c[i]} + dp[${snap.front}] = ${sim.dp[i]}`} emphasis />
          <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '0.3rem', fontSize: '0.85rem', color: 'var(--ink-2)' }}>
            <span>{en ? 'Queue (index: dp), head to tail:' : 'Cola (índice: dp), de la cabeza al final:'}</span>
            {snap.dq.map((j, k) => (
              <span
                key={j}
                style={{
                  font: '600 0.8rem var(--font-mono)',
                  padding: '0.05rem 0.4rem',
                  borderRadius: 6,
                  border: `1.5px solid ${j === i ? 'var(--viz-5)' : k === 0 ? FRONT : QUEUE}`,
                  color: 'var(--ink)',
                }}
              >
                {`${j}: ${sim.dp[j]}`}
              </span>
            ))}
          </div>
          <Readout label={en ? 'Cumulative removals / insertions' : 'Salidas acumuladas / entradas'} value={`${sim.popsUpTo[i]} / ${i + 1}`} />
          <Readout label={en ? 'Candidates examined by direct loop' : 'Candidatos que miraría el bucle directo'} value={String(naive)} />
          {(snap.expired.length > 0 || snap.dominated.length > 0) && (
            <Callout tone="info">
              <RichText
                text={[
                  snap.expired.length ? (en ? `Expired at the front: ${snap.expired.join(', ')} (outside the window).` : `Caduca por delante: ${snap.expired.join(', ')} (fuera de la ventana).`) : '',
                  snap.dominated.length ? (en ? `Removed from the back: ${snap.dominated.join(', ')}, because $dp[${i}] = ${sim.dp[i]}$ is no greater and stays longer in the window.` : `Sale por detrás: ${snap.dominated.join(', ')}, porque $dp[${i}] = ${sim.dp[i]}$ no es mayor y durará más en la ventana.`) : '',
                ]
                  .filter(Boolean)
                  .join(' ')}
              />
            </Callout>
          )}
        </>
      }
    >
      <div ref={ref} style={{ width: '100%', minWidth: 0 }}>
        <svg width={Wd} height={H} viewBox={`0 0 ${Wd} ${H}`} role="img" aria-label={en ? 'dp values per stone, transition window and monotone queue contents' : 'Valores dp por piedra, ventana de la transición y contenido de la cola monótona'} style={{ display: 'block' }}>
          {/* ventana */}
          <rect x={bx(lo)} y={top - 18} width={px((i - lo) * bw)} height={base - top + 18} fill="var(--accent-softer)" stroke="var(--accent)" strokeWidth={1} strokeDasharray="4 3" rx={4} />
          <text x={px(bx(lo) + 4)} y={top - 6} style={{ font: '600 11px var(--font-sans)', fill: 'var(--accent-strong)' }}>
            {en ? 'window' : 'ventana'}
          </text>
          {sim.dp.map((v, j) => {
            const x = bx(j) + bw * 0.14;
            const wbar = bw * 0.72;
            const done = j <= i;
            const inQ = snap.dq.includes(j);
            const isFront = j === snap.front;
            const gone = snap.dominated.includes(j) || snap.expired.includes(j);
            const fill = j === i ? 'var(--viz-5)' : isFront ? FRONT : inQ ? QUEUE : 'var(--ink-3)';
            return (
              <g key={j}>
                {done && (
                  <>
                    <rect x={px(x)} y={yv(v)} width={px(wbar)} height={px(base - yv(v))} rx={2} fill={fill} opacity={inQ || isFront || j === i ? 0.9 : 0.28} />
                    {gone && <rect x={px(x - 1.5)} y={px(yv(v) - 1.5)} width={px(wbar + 3)} height={px(base - yv(v) + 3)} rx={3} fill="none" stroke={OUT} strokeWidth={2} strokeDasharray="4 2" />}
                    {!narrow && (
                      <text x={px(x + wbar / 2)} y={px(yv(v) - 4)} textAnchor="middle" style={{ font: '10px var(--font-mono)', fill: 'var(--viz-text)' }}>
                        {v}
                      </text>
                    )}
                  </>
                )}
                <text x={px(x + wbar / 2)} y={base + 14} textAnchor="middle" style={{ font: `${j === i ? 700 : 400} 10.5px var(--font-mono)`, fill: j === i ? 'var(--ink)' : 'var(--viz-text)' }}>
                  {j}
                </text>
                <text x={px(x + wbar / 2)} y={base + 29} textAnchor="middle" style={{ font: '10px var(--font-mono)', fill: 'var(--ink-3)' }}>
                  {c[j]}
                </text>
              </g>
            );
          })}
          <line x1={left} x2={Wd - right} y1={base} y2={base} stroke="var(--viz-axis)" strokeWidth={1} />
          {/* flecha de la cabeza a i */}
          {snap.front >= 0 && (
            <path
              d={`M ${px(bx(snap.front) + bw / 2)} ${px(yv(sim.dp[snap.front]) - (narrow ? 4 : 14))} Q ${px((bx(snap.front) + bx(i)) / 2 + bw / 2)} ${px(Math.max(4, Math.min(...sim.dp.slice(snap.front, i + 1).map(yv)) - 40))} ${px(bx(i) + bw / 2)} ${px(yv(sim.dp[i]) - (narrow ? 4 : 14))}`}
              fill="none"
              stroke={FRONT}
              strokeWidth={1.6}
              opacity={0.8}
            />
          )}
        </svg>
        <div style={{ font: '0.74rem var(--font-sans)', color: 'var(--ink-3)', margin: '0 0 0 0.25rem' }}>
          <RichText text={en ? 'Below each bar: stone index and cost $c_i$.' : 'Debajo de cada barra: índice de la piedra y su coste $c_i$.'} />
        </div>
      </div>
      <div style={{ marginTop: '0.35rem' }}>
        <Legend
          items={[
            { label: en ? 'queue head: minimum in window' : 'cabeza de la cola: el mínimo de la ventana', color: FRONT, kind: 'area' },
            { label: en ? 'rest of queue (increasing values)' : 'resto de la cola (valores crecientes)', color: QUEUE, kind: 'area' },
            { label: en ? 'current step dp' : 'dp del paso actual', color: 'var(--viz-5)', kind: 'area' },
            { label: en ? 'leaves queue this step' : 'sale de la cola en este paso', color: OUT, kind: 'dash' },
          ]}
        />
      </div>
    </Widget>
  );
}
