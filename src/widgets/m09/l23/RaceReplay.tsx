import type { Locale } from '@/lib/i18n';
import { useMemo, useState } from 'react';
import { Widget, Segmented, Readout, Legend, Callout, RichText, Button, rng, useWidth, useNarrow, r2 } from '@/widgets/kit';

/*
  Interactivo 2 de m09-l23: reproducir una condición de carrera.
  Pregunta: ¿por qué dos hilos que hacen x = x + 1 a la vez pierden incrementos, y cuántos pueden perder?
  Cada hilo ejecuta K incrementos. Sin protección, cada uno son tres operaciones (leer x en su registro, sumar 1,
  escribir); con atomic, una sola operación indivisible; con reducción por hilo, K incrementos de un contador privado
  y una suma atómica final. El lector elige quién da el siguiente paso y ve memoria y registros. Debajo, el
  histograma del resultado sobre 2000 entrelazados al azar (semilla fija). Estado inicial: el entrelazado clásico
  que pierde un incremento con K = 2.
*/

type Mode = 'race' | 'atomic' | 'local';
type T = 'A' | 'B';
type OpKind = 'read' | 'add' | 'write' | 'fetchadd' | 'inc' | 'combine';

const OP_TEXT: Record<OpKind, string> = {
  read: 'r ← x',
  add: 'r ← r + 1',
  write: 'x ← r',
  fetchadd: 'x += 1 (atómico)',
  inc: 'l ← l + 1',
  combine: 'x += l (atómico)',
};
const COLOR: Record<T, string> = { A: 'var(--viz-2)', B: 'var(--viz-3)' };

function program(mode: Mode, K: number): OpKind[] {
  if (mode === 'race') return Array.from({ length: K }, () => ['read', 'add', 'write'] as OpKind[]).flat();
  if (mode === 'atomic') return Array.from({ length: K }, () => 'fetchadd' as OpKind);
  return [...Array.from({ length: K }, () => 'inc' as OpKind), 'combine'];
}

interface State {
  x: number;
  reg: Record<T, number>;
  pc: Record<T, number>;
  log: { t: T; op: OpKind; x: number; reg: number }[];
}

function run(prog: OpKind[], hist: T[]): State {
  const s: State = { x: 0, reg: { A: 0, B: 0 }, pc: { A: 0, B: 0 }, log: [] };
  for (const t of hist) {
    if (s.pc[t] >= prog.length) continue;
    const op = prog[s.pc[t]];
    if (op === 'read') s.reg[t] = s.x;
    else if (op === 'add' || op === 'inc') s.reg[t] += 1;
    else if (op === 'write') s.x = s.reg[t];
    else if (op === 'fetchadd') s.x += 1;
    else if (op === 'combine') s.x += s.reg[t];
    s.pc[t]++;
    s.log.push({ t, op, x: s.x, reg: s.reg[t] });
  }
  return s;
}

/** Entrelazado que deja x = 2 (o 1 si K = 1) en el modo sin protección. */
function worstSchedule(K: number): T[] {
  if (K === 1) return ['A', 'B', 'A', 'A', 'B', 'B'];
  const rep = (t: T, n: number) => Array.from({ length: n }, () => t);
  return [...rep('A', 2), ...rep('B', 3 * (K - 1)), 'A', 'B', 'B', ...rep('A', 3 * (K - 1)), 'B'];
}
const classic = (K: number): T[] => ['A', 'B', 'A', 'B', 'A', 'B', ...Array.from({ length: 3 * (K - 1) }, () => 'A' as T), ...Array.from({ length: 3 * (K - 1) }, () => 'B' as T)];
const sequential = (n: number): T[] => [...Array.from({ length: n }, () => 'A' as T), ...Array.from({ length: n }, () => 'B' as T)];

export default function RaceReplay({ locale = 'es' }: { locale?: Locale }) {
  const tr = (es: string, en: string) => locale === 'en' ? en : es;
  const opText = (op: OpKind) => locale === 'en' ? OP_TEXT[op].replace('atómico', 'atomic') : OP_TEXT[op];
  const [mode, setMode] = useState<Mode>('race');
  const [K, setK] = useState(2);
  const [hist, setHist] = useState<T[]>(() => classic(2));
  const [ref, w] = useWidth<HTMLDivElement>(600, 280);
  const narrow = useNarrow();

  const prog = useMemo(() => program(mode, K), [mode, K]);
  const st = useMemo(() => run(prog, hist), [prog, hist]);
  const done = st.pc.A >= prog.length && st.pc.B >= prog.length;
  const expected = 2 * K;

  // 2000 entrelazados al azar: en cada paso, uno de los hilos con operaciones pendientes con probabilidad 1/2
  const dist = useMemo(() => {
    const R = rng(23 + 7 * K + (mode === 'race' ? 0 : mode === 'atomic' ? 1 : 2));
    const counts = new Array(expected + 1).fill(0);
    for (let k = 0; k < 2000; k++) {
      const h: T[] = [];
      let a = 0;
      let b = 0;
      while (a < prog.length || b < prog.length) {
        const pickA = a < prog.length && (b >= prog.length || R.uniform() < 0.5);
        h.push(pickA ? 'A' : 'B');
        if (pickA) a++;
        else b++;
      }
      counts[run(prog, h).x]++;
    }
    return counts;
  }, [prog, K, mode, expected]);

  const changeMode = (m: Mode) => {
    setMode(m);
    setHist(m === 'race' ? classic(K) : []);
  };
  const changeK = (k: number) => {
    setK(k);
    setHist(mode === 'race' ? classic(k) : []);
  };
  const step = (t: T) => {
    if (st.pc[t] < prog.length) setHist((h) => [...h, t]);
  };

  // histograma
  const HW = Math.min(w, 520);
  const HH = 136;
  const pad = { l: 34, r: 8, t: 12, b: 26 };
  const maxC = Math.max(...dist, 1);
  const bw = (HW - pad.l - pad.r) / (expected + 1);
  const minSeen = dist.findIndex((c) => c > 0);

  const threadCol = (t: T) => (
    <div style={{ minWidth: 0, border: `1.5px solid ${COLOR[t]}`, borderRadius: 8, padding: '0.45rem 0.5rem', background: 'var(--surface)' }}>
      <div style={{ font: '650 0.85rem var(--font-sans)', color: COLOR[t], marginBottom: 4 }}>{`${tr('Hilo', 'Thread')} ${t}`}</div>
      <div style={{ font: '0.78rem var(--font-mono)', color: 'var(--ink-2)', marginBottom: 6 }}>
        {mode === 'local' ? `l = ${st.reg[t]}` : mode === 'race' ? `${narrow ? '' : tr("registro ", "register ")}r = ${st.reg[t]}` : tr("sin registro", "no register")}
      </div>
      <ol style={{ listStyle: 'none', margin: 0, padding: 0, display: 'grid', gap: 2, maxHeight: 190, overflowY: 'auto' }}>
        {prog.map((op, i) => {
          const isNext = i === st.pc[t];
          const past = i < st.pc[t];
          return (
            <li key={i} style={{ font: '0.76rem var(--font-mono)', padding: '1px 4px', borderRadius: 4, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', color: past ? 'var(--ink-3)' : 'var(--ink)', background: isNext ? 'color-mix(in srgb, var(--accent) 18%, transparent)' : 'transparent', textDecoration: past ? 'line-through' : 'none' }}>
              {opText(op)}
            </li>
          );
        })}
      </ol>
      <div style={{ marginTop: 6 }}>
        <Button onClick={() => step(t)} disabled={st.pc[t] >= prog.length} variant="primary">{`${tr('Paso de', 'Step')} ${t}`}</Button>
      </div>
    </div>
  );

  const lost = expected - st.x;
  const msg = locale === 'en' ? (!done ? `${prog.length - st.pc.A} operations remain for A and ${prog.length - st.pc.B} for B. Choose who advances.` : lost > 0 ? `${lost} of ${expected} increments were lost: a thread wrote a value read before the other wrote its own.` : `Correct result: x = ${expected}.${mode === 'race' ? ' This interleaving did not overwrite a write, but others do.' : ' With indivisible operations, no interleaving loses updates.'}`) : !done
    ? `Faltan ${prog.length - st.pc.A} operaciones de A y ${prog.length - st.pc.B} de B. Elige quién avanza.`
    : lost > 0
      ? `Se han perdido ${lost} de ${expected} incrementos: algún hilo escribió un valor leído antes de que el otro escribiera el suyo.`
      : `Resultado correcto: x = ${expected}.${mode === 'race' ? ' Este entrelazado no pisó ninguna escritura, pero otros sí lo hacen.' : ' Con operaciones indivisibles, ningún entrelazado puede perder actualizaciones.'}`;

  return (
    <Widget locale={locale}
      onReset={() => {
        setMode('race');
        setK(2);
        setHist(classic(2));
      }}
      hint={tr("Pulsa «Paso de A» o «Paso de B» para decidir el entrelazado, o carga uno de los ejemplos.", "Press “Step A” or “Step B” to choose the interleaving, or load an example.")}
      controls={
        <>
          <Segmented
            label={tr("Incremento", "Increment")}
            value={mode}
            options={[
              { value: 'race', label: tr("Sin protección", "Unprotected") },
              { value: 'atomic', label: tr("Atómico", "Atomic") },
              { value: 'local', label: tr("Reducción por hilo", "Per-thread reduction") },
            ]}
            onChange={changeMode}
          />
          <Segmented
            label={tr("Incrementos por hilo K", "Increments per thread K")}
            value={String(K)}
            options={[1, 2, 3, 4].map((k) => ({ value: String(k), label: String(k) }))}
            onChange={(v) => changeK(Number(v))}
          />
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
            <Button onClick={() => setHist([])}>{tr("Empezar de cero", "Start over")}</Button>
            <Button onClick={() => setHist((h) => h.slice(0, -1))} disabled={!hist.length}>{tr("Deshacer", "Undo")}</Button>
            <Button onClick={() => setHist(sequential(prog.length))}>{tr("A entero, luego B", "All A, then B")}</Button>
            {mode === 'race' && <Button onClick={() => setHist(classic(K))}>{tr("Intercalado clásico", "Classic interleaving")}</Button>}
            {mode === 'race' && <Button onClick={() => setHist(worstSchedule(K))}>{tr("El peor caso", "Worst case")}</Button>}
          </div>
        </>
      }
      readouts={
        <>
          <Readout label={tr("x en memoria", "x in memory")} value={String(st.x)} emphasis />
          <Readout label={tr("Valor correcto 2K", "Correct value 2K")} value={String(expected)} />
          <Readout label={tr("Incrementos perdidos", "Lost increments")} value={done ? String(lost) : tr("sin terminar", "unfinished")} color={done && lost > 0 ? 'var(--viz-8)' : undefined} />
          <Readout label={tr("Mínimo visto en 2000 al azar", "Minimum seen in 2000 random runs")} value={String(minSeen)} />
        </>
      }
    >
      <div ref={ref} style={{ width: '100%', minWidth: 0 }}>
        <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr) minmax(0, 0.8fr) minmax(0, 1fr)', gap: 8, alignItems: 'start' }}>
          {threadCol('A')}
          <div style={{ minWidth: 0, textAlign: 'center', padding: '0.4rem 0.2rem', border: '1.5px solid var(--viz-1)', borderRadius: 8, background: 'color-mix(in srgb, var(--viz-1) 8%, transparent)' }}>
            <div style={{ font: '650 0.8rem var(--font-sans)', color: 'var(--viz-1)' }}>{tr("Memoria compartida", "Shared memory")}</div>
            <div style={{ font: '700 clamp(1.25rem, 5vw, 2rem) var(--font-mono)', color: 'var(--ink)', margin: '0.3rem 0', whiteSpace: 'nowrap' }}>{`x = ${st.x}`}</div>
            <div style={{ font: '0.75rem var(--font-sans)', color: 'var(--ink-2)' }}>{`${st.log.length} ${tr('de', 'of')} ${2 * prog.length} ${tr('operaciones', 'operations')}`}</div>
          </div>
          {threadCol('B')}
        </div>
        {/* traza */}
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 4, marginTop: 10, minHeight: 28 }} aria-label={tr("Traza de operaciones ejecutadas", "Trace of executed operations")}>
          {st.log.map((e, i) => (
            <span key={i} title={`${e.t}: ${opText(e.op)}`} style={{ font: '0.72rem var(--font-mono)', padding: '2px 5px', borderRadius: 4, border: `1px solid ${COLOR[e.t]}`, color: 'var(--ink)', background: e.op === 'write' || e.op === 'fetchadd' || e.op === 'combine' ? `color-mix(in srgb, ${COLOR[e.t]} 22%, transparent)` : 'transparent', whiteSpace: 'nowrap' }}>
              {`${e.t}: ${opText(e.op)}${e.op === 'write' || e.op === 'fetchadd' || e.op === 'combine' ? ` → x=${e.x}` : e.op === 'read' ? ` (r=${e.reg})` : ''}`}
            </span>
          ))}
        </div>
        {/* histograma */}
        <svg width={HW} height={HH} viewBox={`0 0 ${HW} ${HH}`} role="img" aria-label={tr("Distribución del resultado en 2000 entrelazados al azar", "Result distribution over 2000 random interleavings")} style={{ display: 'block', marginTop: 10, fontFamily: 'var(--font-sans)' }}>
          <text x={pad.l} y={pad.t} fontSize={10.5} fill="var(--ink-2)">{tr("Resultado en 2000 entrelazados al azar", "Result over 2000 random interleavings")}</text>
          {dist.map((c, v) => {
            const h = ((HH - pad.t - pad.b - 22) * c) / maxC;
            const x = pad.l + v * bw;
            return (
              <g key={v}>
                <rect x={r2(x + 2)} y={r2(HH - pad.b - h)} width={r2(Math.max(1, bw - 4))} height={r2(h)} fill={done && v === st.x ? 'var(--viz-5)' : v === expected ? 'var(--viz-6)' : 'var(--viz-8)'} opacity={c ? 0.85 : 0} />
                <text x={r2(x + bw / 2)} y={HH - pad.b + 13} fontSize={10} textAnchor="middle" fill="var(--viz-text)">{v}</text>
                {c > 0 && (
                  <text x={r2(x + bw / 2)} y={r2(HH - pad.b - h - 3)} fontSize={9.5} textAnchor="middle" fill="var(--viz-text)">{c}</text>
                )}
              </g>
            );
          })}
          <line x1={pad.l} x2={HW - pad.r} y1={HH - pad.b} y2={HH - pad.b} stroke="var(--viz-axis)" />
          <text x={4} y={HH - pad.b + 13} fontSize={10} fill="var(--viz-text)">x =</text>
        </svg>
      </div>
      <Legend
        items={[
          { label: tr("hilo A", "thread A"), color: COLOR.A, kind: 'dot' },
          { label: tr("hilo B", "thread B"), color: COLOR.B, kind: 'dot' },
          { label: tr("resultado correcto", "correct result"), color: 'var(--viz-6)', kind: 'area' },
          { label: tr("actualizaciones perdidas", "lost updates"), color: 'var(--viz-8)', kind: 'area' },
          { label: tr("tu entrelazado", "your interleaving"), color: 'var(--viz-5)', kind: 'area' },
        ]}
      />
      <Callout tone={!done ? 'info' : lost > 0 ? 'warn' : 'good'}>
        <RichText text={msg} />
      </Callout>
    </Widget>
  );
}
