import { useState } from 'react';
import { Widget, Slider, Segmented, Readout, Button, Legend, rng } from '@/widgets/kit';

// Modelo finito explícito del TokenLoader del laboratorio: ventanas alineadas dentro de
// cada shard (sin cruzar fronteras), permutación de todas las ventanas en cada época
// generada a partir de (semilla, época), lotes de B ventanas y estado (época, cursor).
// Los símbolos son etiquetas de juguete, no tokens del corpus real.
const SHARDS = [
  ['A₀', 'A₁', 'A₂', 'A₃', 'EOS', 'B₀', 'B₁', 'B₂', 'B₃', 'B₄', 'B₅'],
  ['EOS', 'C₀', 'C₁', 'C₂', 'EOS', 'D₀', 'D₁', 'D₂', 'D₃'],
  ['D₄', 'EOS', 'E₀', 'E₁', 'E₂', 'E₃', 'E₄', 'EOS'],
];
const MAX_LEN = Math.max(...SHARDS.map((s) => s.length));
const N = SHARDS.reduce((a, s) => a + s.length, 0);
const BATCH = 2;
const SEED = 7;

type Win = { shard: number; k: number; start: number };
type Seen = { epoch: number; w: number };
type Saved = { epoch: number; cursor: number; history: number };
type Mode = 'estado' | 'semilla';

function windowsFor(T: number): Win[] {
  return SHARDS.flatMap((s, shard) =>
    Array.from({ length: Math.floor((s.length - 1) / T) }, (_, k) => ({ shard, k, start: k * T })),
  );
}

/** Permutación de las W ventanas de una época: depende solo de (semilla, T, época). */
function permutation(W: number, T: number, epoch: number): number[] {
  const r = rng(SEED * 100003 + T * 1009 + epoch * 7919 + 1);
  const p = Array.from({ length: W }, (_, i) => i);
  for (let i = W - 1; i > 0; i--) {
    const j = Math.floor(r.uniform() * (i + 1));
    [p[i], p[j]] = [p[j], p[i]];
  }
  return p;
}

/** Simula next(): toma B ventanas desde (época, cursor) y devuelve el estado siguiente. */
function take(W: number, T: number, epoch: number, cursor: number, count: number) {
  const out: Seen[] = [];
  let e = epoch;
  let c = cursor;
  while (out.length < count) {
    if (c === W) {
      e += 1;
      c = 0;
    }
    out.push({ epoch: e, w: permutation(W, T, e)[c] });
    c += 1;
  }
  return { out, epoch: e, cursor: c };
}

function initial(T: number, batches: number) {
  const W = windowsFor(T).length;
  const r = take(W, T, 0, 0, BATCH * batches);
  return { epoch: r.epoch, cursor: r.cursor, history: r.out };
}

const label = (w: Win) => `S${w.shard + 1}·v${w.k}`;

export default function ShardResumeExplorer({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const english = locale === 'en';
  const [T, setT] = useState(3);
  const [state, setState] = useState(() => initial(3, 2));
  const [saved, setSaved] = useState<Saved | null>(null);
  const [mode, setMode] = useState<Mode>('estado');

  const wins = windowsFor(T);
  const W = wins.length;
  const next = take(W, T, state.epoch, state.cursor, BATCH);
  const order = permutation(W, T, state.epoch);

  // Posiciones cubiertas por el próximo lote.
  const inX = new Set<string>();
  const inY = new Set<string>();
  next.out.forEach(({ w }) => {
    const v = wins[w];
    for (let i = 0; i < T; i++) {
      inX.add(`${v.shard}:${v.start + i}`);
      inY.add(`${v.shard}:${v.start + i + 1}`);
    }
  });
  // Objetivos que ninguna ventana usa: el primer token de cada shard salvo el primero
  // (transición entre shards) y los r_s últimos de cada shard.
  const used = SHARDS.map((s) => Math.floor((s.length - 1) / T) * T);
  const rs = SHARDS.map((s) => (s.length - 1) % T);
  const unused = (shard: number, i: number) => (i === 0 && shard > 0) || i > used[shard];
  const lost = rs.reduce((a, b) => a + b, 0) + SHARDS.length - 1;

  const seen = new Set(state.history.map((h) => `${h.epoch}:${h.w}`));
  const repeated = state.history.length - seen.size;

  const changeT = (v: number) => {
    setT(v);
    setState(initial(v, 2));
    setSaved(null);
  };
  const advance = () => setState({ epoch: next.epoch, cursor: next.cursor, history: [...state.history, ...next.out] });
  const restore = () => {
    if (!saved) return;
    // Los pesos vuelven al checkpoint: lo consumido después del guardado se pierde.
    const history = state.history.slice(0, saved.history);
    setState(mode === 'estado' ? { epoch: saved.epoch, cursor: saved.cursor, history } : { epoch: 0, cursor: 0, history });
  };

  const cell = (shard: number, i: number, token: string) => {
    const x = inX.has(`${shard}:${i}`);
    const y = inY.has(`${shard}:${i}`);
    const lostCell = unused(shard, i);
    return (
      <div
        key={i}
        title={`S${shard + 1}, ${english ? 'position' : 'posición'} ${i}: ${token}${lostCell ? english ? ' (target never used)' : ' (objetivo nunca usado)' : ''}`}
        style={{
          minWidth: 0,
          textAlign: 'center',
          background: lostCell
            ? 'repeating-linear-gradient(135deg, var(--surface-2) 0 4px, var(--surface-3) 4px 8px)'
            : token === 'EOS' ? 'var(--surface-2)' : 'var(--surface)',
          border: '1px solid var(--line)',
          borderTop: `3px solid ${x ? 'var(--viz-1)' : 'var(--line)'}`,
          borderBottom: `3px solid ${y ? 'var(--viz-5)' : 'var(--line)'}`,
          borderRadius: '0.2rem',
          padding: '0.12rem 0',
          fontSize: '0.72rem',
          overflow: 'hidden',
          whiteSpace: 'nowrap',
        }}
      >
        <div style={{ color: 'var(--ink-3)', fontSize: '0.62rem' }}>{i}</div>
        {token}
      </div>
    );
  };

  return (
    <Widget
      layout="bottom"
      hint={english ? 'Advance, save state, advance again, and restore: the next batch is the same. Switch to seed only and repeat: previously seen windows return.' : 'Avanza, guarda el estado, avanza más y restaura: el lote siguiente es el mismo. Cambia a «solo la semilla» y repite: vuelven ventanas ya vistas.'}
      onReset={() => {
        setT(3);
        setState(initial(3, 2));
        setSaved(null);
        setMode('estado');
      }}
      controls={
        <>
          <Slider label={english ? 'Window length T' : 'Longitud de ventana T'} min={2} max={4} step={1} value={T} onChange={changeT} />
          <Segmented
            label={english ? 'When restoring' : 'Al restaurar'}
            value={mode}
            onChange={setMode}
            options={[
              { value: 'estado', label: english ? '(epoch, cursor)' : '(época, cursor)' },
              { value: 'semilla', label: english ? 'seed only' : 'solo la semilla' },
            ]}
          />
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.45rem' }}>
            <Button variant="primary" onClick={advance}>{english ? 'Next batch' : 'Siguiente lote'}</Button>
            <Button onClick={() => setSaved({ epoch: state.epoch, cursor: state.cursor, history: state.history.length })}>{english ? 'Save state' : 'Guardar estado'}</Button>
            <Button onClick={restore} disabled={saved === null}>{english ? 'Restore' : 'Restaurar'}</Button>
          </div>
        </>
      }
      readouts={
        <>
          <Readout label={english ? 'State (epoch, cursor)' : 'Estado (época, cursor)'} value={`(${state.epoch}, ${state.cursor}) ${english ? 'of' : 'de'} W = ${W}`} />
          <Readout label={english ? 'Saved' : 'Guardado'} value={saved === null ? english ? 'none' : 'ninguno' : `(${saved.epoch}, ${saved.cursor})`} />
          <Readout label={english ? 'Next batch' : 'Próximo lote'} value={next.out.map((s) => `${label(wins[s.w])} (${english ? 'epoch' : 'época'} ${s.epoch})`).join(', ')} color="var(--viz-1)" />
          <Readout label={english ? 'Unused targets (Σr + S − 1)' : 'Objetivos sin usar (Σr + S − 1)'} value={`${lost - SHARDS.length + 1} + ${SHARDS.length - 1} = ${lost} ${english ? 'of' : 'de'} ${N - 1}`} />
          <Readout label={english ? 'Repeated windows' : 'Ventanas repetidas'} value={String(repeated)} emphasis={repeated > 0} />
        </>
      }
    >
      <div style={{ minWidth: 0, color: 'var(--ink)' }}>
        <div style={{ display: 'grid', gap: '0.35rem' }}>
          {SHARDS.map((s, shard) => (
            <div key={shard} style={{ display: 'grid', gridTemplateColumns: '2.1rem minmax(0, 1fr)', gap: '0.3rem', alignItems: 'center', minWidth: 0 }}>
              <div style={{ fontSize: '0.8rem', color: 'var(--ink-2)' }}>S{shard + 1}</div>
              <div style={{ display: 'grid', gridTemplateColumns: `repeat(${MAX_LEN}, minmax(0, 1fr))`, gap: '0.15rem', minWidth: 0 }}>
                {s.map((token, i) => cell(shard, i, token))}
              </div>
            </div>
          ))}
        </div>
        <Legend
          items={[
            { label: english ? 'input x: top border' : 'entrada x: borde superior', color: 'var(--viz-1)' },
            { label: english ? 'target y: bottom border, shifted one position' : 'objetivo y: borde inferior, desplazado una posición', color: 'var(--viz-5)' },
            { label: english ? 'target unused by any window' : 'objetivo que ninguna ventana usa', color: 'var(--ink-3)', kind: 'area' },
          ]}
        />
        <div style={{ fontSize: '0.82rem', color: 'var(--ink-2)', margin: '0.5rem 0 0.25rem' }}>
          {english ? `Epoch ${state.epoch} order (permutation of the ${W} windows from seed and epoch):` : `Orden de la época ${state.epoch} (permutación de las ${W} ventanas a partir de la semilla y la época):`}
        </div>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.25rem' }}>
          {order.map((w, c) => {
            const isNext = next.out.some((s) => s.epoch === state.epoch && s.w === w);
            const done = c < state.cursor;
            return (
              <span
                key={w}
                style={{
                  fontSize: '0.75rem',
                  padding: '0.1rem 0.35rem',
                  borderRadius: '0.25rem',
                  border: `${isNext ? 2 : 1}px solid ${isNext ? 'var(--viz-1)' : 'var(--line)'}`,
                  color: done ? 'var(--ink-3)' : 'var(--ink)',
                  textDecoration: done ? 'line-through' : 'none',
                }}
              >
                {c}: {label(wins[w])}
              </span>
            );
          })}
        </div>
        <p style={{ fontSize: '0.82rem', lineHeight: 1.5, color: 'var(--ink-2)', margin: '0.5rem 0 0' }}>
          {english ? `Batches of ${BATCH} windows of T + 1 = ${T + 1} tokens, aligned within each shard; Sk·vj is window j of shard k, starting at position j·T. Struck through means already consumed this epoch. Restoring also returns weights to the saved state, so later consumption is discarded from the history.` : `Lotes de ${BATCH} ventanas de T + 1 = ${T + 1} tokens, alineadas dentro de cada shard; Sk·vj es la ventana j del shard k, que empieza en la posición j·T. Tachadas: ya consumidas en esta época. Restaurar devuelve también los pesos al guardado, así que lo consumido después se descarta del historial.`}
        </p>
      </div>
    </Widget>
  );
}
