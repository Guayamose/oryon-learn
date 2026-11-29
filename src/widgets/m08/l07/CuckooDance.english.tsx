import { useEffect, useMemo, useState, type ReactElement } from 'react';
import { Widget, Button, ControlGroup, Readout, Callout, Legend, Player, useStepper, LineChart, RichText, useWidth, r2 } from '@/widgets/kit';
import { CUCKOO_R, cuckooComponents, cuckooH, cuckooInsert, cuckooSuccess, keyName, type CuckooFrame } from './lib';

/*
  Interactivo 3 de m08-l07: el baile del cuckoo.
  Dos tablas de 8 celdas. Cada clave tiene dos celdas posibles, una por tabla; el dibujo es a la vez el grafo cuckoo
  (celdas = vértices, claves = aristas). Una inserción es una cadena de desalojos; si el grafo conexo tiene dos ciclos, no termina.
  Derecha: probabilidad de que n claves aleatorias quepan, medida con el criterio del pseudobosque.
*/

const R = CUCKOO_R;
const SEEDS = [24, 10, 17, 5, 39, 56];
const MAXKEYS = 14;

interface State {
  t1: number[];
  t2: number[];
  seed: number;
  n: number;
  rebuilds: number;
  lastEv: number;
}
const empty = (seed: number): State => ({ t1: new Array(R).fill(-1), t2: new Array(R).fill(-1), seed, n: 0, rebuilds: 0, lastEv: 0 });

/** Inserta sin animar hasta tener `target` claves. */
function grow(s0: State, target: number): State {
  let s = s0;
  while (s.n < target) {
    const op = cuckooInsert(s.t1, s.t2, s.n, s.seed);
    if (op.impossible) break;
    s = { t1: op.t1, t2: op.t2, seed: op.seed, n: s.n + 1, rebuilds: s.rebuilds + op.rebuilds, lastEv: op.evictions };
  }
  return s;
}
const START_KEYS = 6;
const fresh = (seed: number): State => ({ ...grow(empty(seed), START_KEYS), lastEv: 0 });

// Translate shared simulation notes only at the presentation boundary.
function translateFrameNote(note: string): string {
  return note
    .replace(/^La clave (\S+) llama a la tabla 1, celda (\d+)\.$/, 'Key $1 tries table 1, cell $2.')
    .replace(/^La celda estaba libre: (\S+) se queda\. Sin desalojos\.$/, 'The cell was empty: $1 stays. No evictions.')
    .replace(/^La celda estaba libre: (\S+) se queda\. (\d+) desalojo(s?) en total\.$/, 'The cell was empty: $1 stays. $2 eviction$3 in total.')
    .replace(/^(\S+) desaloja a (\S+), que pasa a la tabla (\d+), celda (\d+)\.$/, '$1 evicts $2, which moves to table $3, cell $4.')
    .replace(/^(\d+) desalojos sin terminar: la cadena entra en un ciclo\. Hay que elegir otras funciones hash y reconstruir\.$/, '$1 evictions without finishing: the chain enters a cycle. Choose new hash functions and rebuild.')
    .replace(/^Reconstrucción con la semilla (\d+) \((\d+) intento(s?) hasta que las (\d+) claves caben\)\.$/, 'Rebuilt with seed $1 ($2 attempt$3 until all $4 keys fit).')
    .replace(/^Con (\d+) claves no hay semilla que valga en 2000 intentos: la tabla está demasiado llena\.$/, 'With $1 keys, no seed works in 2000 attempts: the table is too full.');
}

export default function CuckooDance() {
  const [seedIdx, setSeedIdx] = useState(0);
  const [st, setSt] = useState<State>(() => fresh(SEEDS[0]));
  const [frames, setFrames] = useState<CuckooFrame[]>([]);
  const [msg, setMsg] = useState('Six keys are in place (37.5% load). Insert the next key and see whether its cell is empty or it evicts another key.');
  const stepper = useStepper(Math.max(1, frames.length), { interval: 420 });
  const [refS, W] = useWidth<HTMLDivElement>(320, 260);
  const [mc, setMc] = useState<{ r: number; pts: [number, number][] }[] | null>(null);

  useEffect(() => {
    const loads = Array.from({ length: 19 }, (_, i) => 0.25 + 0.025 * i);
    setMc(
      [8, 64, 512].map((r) => ({
        r,
        pts: loads.map((l) => [Math.round(l * 1000) / 1000, cuckooSuccess(r, l, r === 512 ? 100 : 200, 7 + r)] as [number, number]),
      })),
    );
  }, []);

  const frame: CuckooFrame | null = frames.length ? frames[Math.min(stepper.step, frames.length - 1)] : null;
  const t1 = frame ? frame.t1 : st.t1;
  const t2 = frame ? frame.t2 : st.t2;
  const seed = frame ? frame.seed : st.seed;
  const hand = frame ? frame.hand : -1;

  const insert = () => {
    if (st.n >= MAXKEYS) return;
    const op = cuckooInsert(st.t1, st.t2, st.n, st.seed);
    if (op.impossible) {
      setFrames(op.frames);
      stepper.setStep(0);
      stepper.setPlaying(true);
      setMsg(op.frames[op.frames.length - 1].note);
      return;
    }
    setSt({ t1: op.t1, t2: op.t2, seed: op.seed, n: st.n + 1, rebuilds: st.rebuilds + op.rebuilds, lastEv: op.evictions });
    setFrames(op.frames);
    stepper.setStep(0);
    stepper.setPlaying(op.frames.length > 1);
    setMsg(op.ok ? (op.evictions === 0 ? "No evictions: the cell was empty." : `Resolved with ${op.evictions} eviction${op.evictions > 1 ? 's' : ''}.`) : "Cycle: insertion does not terminate. Watch the graph component turn red and see how rebuilding changes every edge.");
  };
  const fill = () => {
    const s = grow(st, R);
    setSt(s);
    setFrames([]);
    stepper.reset();
    setMsg(`50% occupancy: ${s.n} keys in 16 cells. This is the threshold. Beyond it, each new key can close a second cycle.`);
  };
  const restart = (idx: number) => {
    setSeedIdx(idx);
    setSt(fresh(SEEDS[idx]));
    setFrames([]);
    stepper.reset();
    setMsg('New hash functions: six keys, each with two new possible cells.');
  };

  // claves presentes (en las tablas o en la mano) y componentes del grafo
  const present = useMemo(() => {
    const s = new Set<number>();
    for (const v of t1) if (v >= 0) s.add(v);
    for (const v of t2) if (v >= 0) s.add(v);
    if (hand >= 0) s.add(hand);
    return [...s].sort((a, b) => a - b);
  }, [t1, t2, hand]);
  const comps = useMemo(() => cuckooComponents(present, seed), [present, seed]);
  const cls = (id: number): 'tree' | 'cyc' | 'over' => {
    const c = comps.comp[cuckooH(seed, id, 0)];
    return comps.edges[c] > comps.verts[c] ? 'over' : comps.edges[c] === comps.verts[c] ? 'cyc' : 'tree';
  };
  const nCyc = new Set(present.filter((id) => cls(id) === 'cyc').map((id) => comps.comp[cuckooH(seed, id, 0)])).size;
  const nOver = new Set(present.filter((id) => cls(id) === 'over').map((id) => comps.comp[cuckooH(seed, id, 0)])).size;

  const load = st.n / (2 * R);
  const loadShown = present.length / (2 * R);

  /* ------------------------------ dibujo ------------------------------ */
  const top = 34;
  const ch = W < 380 ? 28 : 32;
  const H = top + R * ch + 12;
  const cw = Math.min(70, W * 0.14);
  const xL = r2(W * 0.14);
  const xR = r2(W * 0.86 - cw);
  const yC = (k: number) => r2(top + k * ch + ch / 2);
  const colorOf = (c: 'tree' | 'cyc' | 'over') => (c === 'over' ? 'var(--viz-8)' : c === 'cyc' ? 'var(--viz-4)' : 'var(--ink-3)');

  // dónde vive cada clave
  const where = new Map<number, [0 | 1, number]>();
  t1.forEach((v, i) => v >= 0 && where.set(v, [0, i]));
  t2.forEach((v, i) => v >= 0 && where.set(v, [1, i]));

  // varias claves con las mismas dos celdas (un ciclo de longitud 2) se dibujan como curvas separadas
  const groupCount = new Map<string, number>();
  const groupSeen = new Map<string, number>();
  for (const id of present) {
    const key = `${cuckooH(seed, id, 0)}-${cuckooH(seed, id, 1)}`;
    groupCount.set(key, (groupCount.get(key) ?? 0) + 1);
  }
  const edges = present.map((id) => {
    const a = cuckooH(seed, id, 0);
    const b = cuckooH(seed, id, 1);
    const c = cls(id);
    const w = where.get(id);
    const isHand = id === hand;
    const x1 = xL + cw;
    const x2 = xR;
    const ya = yC(a);
    const yb = yC(b);
    const gk = `${a}-${b}`;
    const rank = groupSeen.get(gk) ?? 0;
    groupSeen.set(gk, rank + 1);
    const off = ((rank - ((groupCount.get(gk) ?? 1) - 1) / 2) * 16);
    const cx = (x1 + x2) / 2;
    const cy = (ya + yb) / 2 + 2 * off;
    const t = 0.24;
    const lx = (1 - t) * (1 - t) * x1 + 2 * (1 - t) * t * cx + t * t * x2;
    const ly = (1 - t) * (1 - t) * ya + 2 * (1 - t) * t * cy + t * t * yb;
    return (
      <g key={id}>
        <path d={`M ${r2(x1)} ${r2(ya)} Q ${r2(cx)} ${r2(cy)} ${r2(x2)} ${r2(yb)}`} fill="none" stroke={isHand ? 'var(--viz-2)' : colorOf(c)} strokeWidth={isHand ? 3 : c === 'tree' ? 1.4 : 2} opacity={isHand ? 1 : c === 'tree' ? 0.55 : 0.9} />
        {w && <circle cx={w[0] === 0 ? x1 : x2} cy={w[0] === 0 ? ya : yb} r={3.4} fill={colorOf(c)} />}
        <text x={r2(lx)} y={r2(ly - 4)} fontSize={9.5} textAnchor="middle" fill="var(--ink-2)" stroke="var(--surface-2)" strokeWidth={2.6} paintOrder="stroke">
          {keyName(id)}
        </text>
      </g>
    );
  });

  const col = (tbl: number[], x: number, tb: 0 | 1) =>
    tbl.map((v, i) => {
      const target = frame && frame.hand >= 0 && frame.tb === tb && frame.idx === i;
      return (
        <g key={`${tb}-${i}`}>
          <rect
            x={x}
            y={r2(top + i * ch + 2)}
            width={cw}
            height={ch - 4}
            rx={4}
            fill={v >= 0 ? 'var(--surface)' : 'var(--surface-3)'}
            stroke={target ? 'var(--viz-2)' : 'var(--line-strong)'}
            strokeWidth={target ? 2.6 : 1}
          />
          <text x={r2(x + cw / 2)} y={r2(top + i * ch + ch / 2 + 4.5)} textAnchor="middle" fontSize={13} fontWeight={650} fill={target && v >= 0 ? 'var(--viz-8)' : 'var(--ink)'}>
            {v >= 0 ? keyName(v) : ''}
          </text>
          <text x={r2(tb === 0 ? x - 6 : x + cw + 6)} y={r2(top + i * ch + ch / 2 + 3.5)} textAnchor={tb === 0 ? 'end' : 'start'} fontSize={9.5} fill="var(--ink-3)">
            {i + 1}
          </text>
        </g>
      );
    });

  let handBox: ReactElement | null = null;
  if (frame && frame.hand >= 0) {
    const lbl = keyName(frame.hand);
    handBox = (
      <g>
        <rect x={r2(frame.tb === 0 ? xL - 40 : xR + cw + 8)} y={r2(top + frame.idx * ch + ch / 2 - 11)} width={32} height={22} rx={11} fill="var(--viz-2)" />
        <text x={r2((frame.tb === 0 ? xL - 40 : xR + cw + 8) + 16)} y={r2(top + frame.idx * ch + ch / 2 + 4.5)} textAnchor="middle" fontSize={12.5} fontWeight={700} fill="var(--ink-inverse)">
          {lbl}
        </text>
      </g>
    );
  }

  return (
    <Widget locale="en"
      layout="bottom"
      hint="Click 'Insert key'. The orange key is the one currently held. It tries the orange-bordered cell and, if occupied, evicts its resident to its other cell. Lines represent keys and connect their two possible cells; each dot marks its current location."
      onReset={() => restart(0)}
      controls={
        <>
          <ControlGroup title="Insertions">
            <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
              <Button variant="primary" onClick={insert} disabled={st.n >= MAXKEYS}>
                Insert key {keyName(st.n)}
              </Button>
              <Button onClick={fill} disabled={st.n >= R}>
                Fill to 50%
              </Button>
            </div>
          </ControlGroup>
          <ControlGroup title="Hash functions">
            <Button onClick={() => restart((seedIdx + 1) % SEEDS.length)}>Clear and resample hash functions</Button>
          </ControlGroup>
        </>
      }
      readouts={
        <>
          <Readout label="Keys / cells" value={`${st.n} / ${2 * R}`} emphasis />
          <Readout label="Load factor" value={`${(load * 100).toFixed(1)} %`} emphasis />
          <Readout label="Evictions of the last insertion" value={String(st.lastEv)} />
          <Readout label="Rebuilds" value={String(st.rebuilds)} />
          <Readout label="Components with 1 cycle / with 2 or more" value={`${nCyc} / ${nOver}`} color={nOver > 0 ? 'var(--viz-8)' : undefined} />
          <Callout tone={frame?.kind === 'fail' || nOver > 0 ? 'warn' : 'info'}>
            <RichText text={translateFrameNote(frame ? frame.note : msg)} />
          </Callout>
        </>
      }
    >
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 300px), 1fr))', gap: '0.6rem 1rem', alignItems: 'start', minWidth: 0 }}>
        <div ref={refS} style={{ minWidth: 0 }}>
          <svg width={W} height={H} role="img" aria-label="Two cuckoo tables and their graph" style={{ display: 'block', background: 'var(--surface-2)', borderRadius: 6 }}>
            <text x={r2(xL + cw / 2)} y={20} textAnchor="middle" fontSize={11} fontWeight={650} fill="var(--ink-2)">
              Table 1
            </text>
            <text x={r2(xR + cw / 2)} y={20} textAnchor="middle" fontSize={11} fontWeight={650} fill="var(--ink-2)">
              Table 2
            </text>
            {edges}
            {col(t1, xL, 0)}
            {col(t2, xR, 1)}
            {handBox}
          </svg>
          <div style={{ paddingTop: '0.35rem' }}>
            <Legend
              items={[
                { label: "cycle-free component", color: 'var(--ink-3)', kind: 'line' },
                { label: "a cycle (still fits)", color: 'var(--viz-4)', kind: 'line' },
                { label: "two cycles (no fit)", color: 'var(--viz-8)', kind: 'line' },
              ]}
            />
          </div>
          {frames.length > 0 && <Player stepper={stepper} label={(s) => `${s + 1} / ${frames.length}`} />}
        </div>
        <div style={{ minWidth: 0 }}>
          <div style={{ fontSize: 'var(--text-xs)', color: 'var(--ink-2)', fontWeight: 600, padding: '0 0.1rem 0.25rem' }}>
            <RichText text="Probability that $n$ random keys (Monte Carlo) will fit" />
          </div>
          <LineChart
            height={Math.max(230, H)}
            x={{ label: "load n/2r", domain: [0.25, 0.7], ticks: 5 }}
            y={{ label: "prob. of success", domain: [0, 1.02], ticks: 5 }}
            endDots={false}
            marker={Math.max(0.25, Math.min(0.7, loadShown))}
            series={[
              ...(mc ?? [{ r: 8, pts: [[0.25, 1], [0.7, 1]] as [number, number][] }]).map((c, i) => ({ name: `r = ${c.r}`, points: c.pts, color: `var(--viz-${[2, 1, 7][i]})` })),
              { name: "threshold 1/2", points: [[0.5, 0], [0.5, 1]] as [number, number][], color: 'var(--ink-2)', dashed: true },
            ]}
          />
        </div>
      </div>
    </Widget>
  );
}
