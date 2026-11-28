import { useEffect, useMemo, useRef, useState } from 'react';
import { Widget, Select, Slider, Button, Readout, Callout, RichText, Segmented, ControlGroup, Legend, useAnimationFrame, useWidth, useThemeTokens } from '@/widgets/kit';
import { MACHINES, compile, initRun, advance, stateName, isHalt, grp, r2, type TM, type Trans, type Run, type Move } from './lib';
import { useWidgetLocale } from '@/widgets/kit/locale';
import type { Locale } from '@/lib/i18n';

/*
  Interactivo 1 de m01-l21: simulador de máquinas de Turing.
  Pregunta: ¿qué hace exactamente una máquina de Turing y qué crece tan deprisa en los castores atareados?
  El lector elige una máquina (incremento binario, palíndromos, castores de 2 a 5 estados), la ejecuta paso a paso
  o de corrido y edita su tabla de transiciones pulsando una casilla. Lecturas: pasos, estado, configuración uqv,
  símbolos no blancos. Debajo, el diagrama espacio-tiempo de los primeros pasos (una fila por paso).
  El castor de 5 estados corre de verdad sus 47 176 870 pasos en el navegador.
*/

const HIST = 400; // filas del diagrama espacio-tiempo
const PRE = 60; // pasos ya ejecutados en el estado inicial, para que el diagrama enseñe algo desde el principio
const STATE_COLORS = ['var(--viz-1)', 'var(--viz-2)', 'var(--viz-3)', 'var(--viz-7)', 'var(--viz-5)', 'var(--viz-4)'];

interface Row {
  cells: Uint8Array; // copia de la cinta en [lo, hi] del momento
  lo: number;
  head: number;
  state: number;
}

const cloneTM = (tm: TM): TM => ({ ...tm, table: Object.fromEntries(Object.entries(tm.table).map(([q, r]) => [q, { ...r }])) });
const showT = (t: Trans | null) => (t ? `${t.w} ${t.m === 'L' ? '←' : '→'} ${t.n}` : '·');
const symShow = (y: string) => (y === '_' ? '␣' : y);

export default function TuringSim({ locale: localeOverride }: { locale?: Locale } = {}) {
  const locale = useWidgetLocale(localeOverride);
  const english = locale === 'en';
  const [key, setKey] = useState('bb4');
  const [tm, setTm] = useState<TM>(() => cloneTM(MACHINES.find((m) => m.key === 'bb4')!));
  const [input, setInput] = useState('');
  const [speed, setSpeed] = useState(1.3);
  const [playing, setPlaying] = useState(false);
  const [sel, setSel] = useState<[string, string] | null>(null);
  const [edited, setEdited] = useState(false);
  const [, setTick] = useState(0);
  const [wref, width] = useWidth<HTMLDivElement>(640);
  const narrow = width < 520;
  const tok = useThemeTokens();
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  const comp = useMemo(() => compile(tm), [tm]);
  const runRef = useRef<Run | null>(null);
  const hist = useRef<Row[]>([]);
  const acc = useRef(0);

  const snapshot = (r: Run) => {
    if (hist.current.length >= HIST) return;
    hist.current.push({ cells: r.tape.slice(r.lo, r.hi + 1), lo: r.lo, head: r.head, state: r.state });
  };
  const restart = (m: TM = tm, inp = input, pre = 0) => {
    const c = m === tm ? comp : compile(m);
    const r = initRun(m, c, inp);
    runRef.current = r;
    hist.current = [];
    snapshot(r);
    for (let i = 0; i < pre && r.state >= 0; i++) {
      advance(r, c, 1);
      snapshot(r);
    }
    acc.current = 0;
    setPlaying(false);
    setTick((t) => t + 1);
  };
  if (!runRef.current) {
    const r = initRun(tm, comp, input);
    runRef.current = r;
    hist.current = [{ cells: r.tape.slice(r.lo, r.hi + 1), lo: r.lo, head: r.head, state: r.state }];
    for (let i = 0; i < PRE && r.state >= 0; i++) {
      advance(r, comp, 1);
      hist.current.push({ cells: r.tape.slice(r.lo, r.hi + 1), lo: r.lo, head: r.head, state: r.state });
    }
  }
  const run = runRef.current;
  const halted = run.state < 0;

  /** avanza n pasos registrando el historial mientras quepa */
  const go = (n: number) => {
    const r = runRef.current!;
    while (n > 0 && r.state >= 0 && hist.current.length < HIST) {
      advance(r, comp, 1);
      snapshot(r);
      n--;
    }
    if (n > 0 && r.state >= 0) advance(r, comp, n);
    setTick((t) => t + 1);
  };

  useAnimationFrame((_t, dt) => {
    const rate = Math.pow(10, speed);
    acc.current += rate * Math.min(dt, 0.1);
    const n = Math.min(Math.floor(acc.current), 2_500_000);
    acc.current -= n;
    if (n > 0) go(n);
    if (runRef.current!.state < 0) setPlaying(false);
  }, playing);

  const pick = (k: string, pre = 0) => {
    const m = cloneTM(MACHINES.find((x) => x.key === k)!);
    setKey(k);
    setTm(m);
    setInput(m.input);
    setSel(null);
    setEdited(false);
    setSpeed(k === 'bb5' ? 7 : k === 'bb4' || k === 'pal' ? 1.3 : 0.8);
    restart(m, m.input, pre);
  };

  const editCell = (q: string, y: string, t: Trans | null) => {
    const m = cloneTM(tm);
    m.table[q][y] = t;
    setTm(m);
    setEdited(true);
    restart(m, input);
  };

  /* ---------- diagrama espacio-tiempo en canvas ---------- */
  const rows = hist.current;
  const span = useMemo(() => {
    let lo = Infinity;
    let hi = -Infinity;
    for (const r of rows) {
      lo = Math.min(lo, r.lo);
      hi = Math.max(hi, r.lo + r.cells.length - 1, r.head);
    }
    return [lo - 1, hi + 1] as const;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [rows.length, rows[0]]);
  const stW = narrow ? width : Math.max(220, Math.round(width * 0.44));
  const stH = 250;
  useEffect(() => {
    const cv = canvasRef.current;
    if (!cv) return;
    const dpr = window.devicePixelRatio || 1;
    cv.width = Math.round(stW * dpr);
    cv.height = Math.round(stH * dpr);
    const ctx = cv.getContext('2d')!;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.fillStyle = tok.surface;
    ctx.fillRect(0, 0, stW, stH);
    const ncol = span[1] - span[0] + 1;
    const nrow = Math.max(rows.length, 24);
    const cw = stW / ncol;
    const rh = stH / nrow;
    const symCol = [tok.surface, tok.viz[0], tok.viz[1]];
    rows.forEach((r, i) => {
      const y = i * rh;
      for (let j = 0; j < r.cells.length; j++) {
        const v = r.cells[j];
        if (!v) continue;
        ctx.fillStyle = symCol[Math.min(v, 2)];
        ctx.fillRect((r.lo + j - span[0]) * cw, y, Math.max(cw, 0.6), Math.max(rh, 0.6));
      }
      if (r.state >= 0) {
        ctx.fillStyle = tok.ink;
        const hx = (r.head - span[0]) * cw;
        ctx.fillRect(hx + cw * 0.3, y + rh * 0.15, Math.max(cw * 0.4, 1), Math.max(rh * 0.7, 0.8));
      }
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [rows.length, rows[0], tok, stW, span]);

  /* ---------- cinta ---------- */
  const NV = narrow ? 11 : 17;
  const cellW = narrow ? Math.min(32, (width - 8) / NV) : Math.min(34, (width - 8) / NV);
  const tapeW = r2(cellW * NV);
  const cells = Array.from({ length: NV }, (_, i) => run.head - (NV >> 1) + i);
  const curState = halted ? (english ? stateName(comp, run.state).replace('sin transición', 'no transition').replace('cinta agotada', 'tape exhausted') : stateName(comp, run.state)) : comp.states[run.state];
  const readSym = comp.symbols[run.tape[run.head]];

  // configuración u q v en una ventana de ±6 casillas alrededor del cabezal
  const conf = (() => {
    const a = Math.max(run.lo, run.head - 6);
    const b = Math.min(Math.max(run.hi, run.head), run.head + 6);
    const s = (i: number) => (comp.symbols[run.tape[i]] === '_' ? '\\textvisiblespace' : comp.symbols[run.tape[i]]);
    let u = '';
    for (let i = a; i < run.head; i++) u += s(i);
    let v = '';
    for (let i = run.head; i <= b; i++) v += s(i);
    const q = halted ? stateName(comp, run.state).replace('sin transición', 'H').replace('cinta agotada', '?') : curState;
    return `${a > run.lo ? '\\cdots\\,' : ''}\\texttt{${u}}\\;q_{\\mathrm{${q}}}\\;\\texttt{${v}}${b < run.hi ? '\\,\\cdots' : ''}`;
  })();

  const isBB = !!tm.bb && !edited;
  const status = (() => {
    if (run.state === -1) {
      if (isBB) return { tone: 'good' as const, text: english ? `Halted after **${grp(run.steps)} steps** with ${grp(run.nonBlank)} ones: this is $S(${tm.bb!.n}) = ${grp(tm.bb!.S).replace(/ /g, '\\,')}$, the maximum among all halting ${tm.bb!.n}-state machines.` : `Ha parado tras **${grp(run.steps)} pasos** con ${grp(run.nonBlank)} unos: es $S(${tm.bb!.n}) = ${grp(tm.bb!.S).replace(/ /g, '\\,')}$, el máximo entre todas las máquinas de ${tm.bb!.n} estados que paran.` };
      return { tone: 'good' as const, text: english ? `Halted after ${grp(run.steps)} steps.` : `Ha parado tras ${grp(run.steps)} pasos.` };
    }
    if (run.state === -2) return { tone: 'good' as const, text: english ? `**Accepts** after ${run.steps} steps.` : `**Acepta** tras ${run.steps} pasos.` };
    if (run.state === -3) return { tone: 'warn' as const, text: english ? `**Rejects** after ${run.steps} steps.` : `**Rechaza** tras ${run.steps} pasos.` };
    if (run.state === -4) return { tone: 'warn' as const, text: `${english ? 'No transition for' : 'No hay transición para'} $(q_{\\mathrm{${comp.states[run.lastState]}}}, \\texttt{${comp.symbols[run.lastRead] === '_' ? '\\textvisiblespace' : comp.symbols[run.lastRead]}})$: ${english ? 'the machine stops there.' : 'la máquina se detiene ahí.'}` };
    if (run.state === -5) return { tone: 'warn' as const, text: english ? 'The simulated tape (65,536 cells) has run out. Would it halt with more tape? In general, no one can know in advance: that is what this lesson is about.' : 'La cinta simulada (65 536 casillas) se ha agotado. ¿Pararía con más cinta? En general, nadie puede saberlo de antemano: de eso trata esta lección.' };
    if (edited && run.steps > 1e6) return { tone: 'info' as const, text: english ? `It has run for ${grp(run.steps)} steps. Will it halt? No algorithm can answer that question for every machine.` : `Lleva ${grp(run.steps)} pasos. ¿Parará? Ningún algoritmo puede responder a esa pregunta para todas las máquinas.` };
    const notes: Record<string, string> = {
      inc: 'Moves to the end of the number and adds 1, propagating the carry left: 1 becomes 0 and continues; 0 or blank becomes 1 and halts.',
      pal: 'Erases the first symbol and remembers it in the state (va or vb), goes to the end, checks that the last symbol matches, erases it and returns. Time is quadratic in length.',
      bb2: 'The 2-state champion halts after 6 steps with 4 ones. No halting 2-state, 2-symbol machine starting on a blank tape takes more steps.',
      bb3: 'The 3-state step champion: 21 steps (it leaves 5 ones; the 3-state ones record is 6, achieved by other machines that halt in 11 to 14 steps).',
      bb4: 'The 4-state champion (Brady, 1983): 107 steps and 13 ones.',
      bb5: 'The 5-state champion (Marxen and Buntrock, 1989): 47,176,870 steps and 4,098 ones. Its optimality was proved in 2024 (bbchallenge, verified in Coq). Set the speed to maximum.',
    };
    return { tone: 'info' as const, text: english ? notes[tm.key] : tm.note };
  })();

  const selT = sel ? tm.table[sel[0]][sel[1]] : null;
  const targets = [...tm.states, ...(tm.key === 'pal' ? ['SI', 'NO'] : ['H'])];

  return (
    <Widget
      locale={locale}
      onReset={() => pick('bb4', PRE)}
      hint={english ? 'Press “Step” or “Run”. To reprogram the machine, click a table cell and choose what it writes, where it moves, and its next state.' : 'Pulsa «Paso» o «Correr». Para reprogramar la máquina, pulsa una casilla de la tabla y elige qué escribe, adónde se mueve y a qué estado pasa.'}
      controls={
        <>
          <Select label={english ? 'Machine' : 'Máquina'} value={key} options={MACHINES.map((m) => ({ value: m.key, label: english ? (m.key === 'inc' ? 'Binary increment' : m.key === 'pal' ? 'Palindromes' : `${m.bb!.n}-state busy beaver`) : m.label }))} onChange={pick} />
          {tm.inputAlphabet && (
            <label style={{ display: 'grid', gap: 4, font: '600 0.78rem var(--font-sans)', color: 'var(--ink-2)' }}>
              {`${english ? 'Input (symbols' : 'Entrada (símbolos'} ${tm.inputAlphabet.split('').join(', ')})`}
              <input
                value={input}
                spellCheck={false}
                aria-label={english ? 'Machine input' : 'Entrada de la máquina'}
                onChange={(e) => {
                  const v = e.target.value
                    .split('')
                    .filter((ch) => tm.inputAlphabet.includes(ch))
                    .join('')
                    .slice(0, 14);
                  setInput(v);
                  restart(tm, v);
                }}
                style={{ width: '100%', boxSizing: 'border-box', font: '0.95rem var(--font-mono)', padding: '0.3rem 0.5rem', borderRadius: 7, borderStyle: 'solid', borderWidth: 1.5, borderColor: 'var(--line-strong)', background: 'var(--surface)', color: 'var(--ink)' }}
              />
            </label>
          )}
          <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
            <Button onClick={() => go(1)} disabled={halted || playing}>
              {english ? 'Step' : 'Paso'}
            </Button>
            <Button variant="primary" onClick={() => setPlaying(!playing)} disabled={halted}>
              {playing ? (english ? 'Pause' : 'Pausar') : (english ? 'Run' : 'Correr')}
            </Button>
            <Button onClick={() => restart()}>{english ? 'Restart' : 'Reiniciar'}</Button>
          </div>
          <Slider label={english ? 'Speed' : 'Velocidad'} value={speed} min={0} max={8} step={0.1} onChange={setSpeed} format={(v) => {
              const r = Math.pow(10, v);
              if (v < 3) return `${Math.round(r * 10) / 10} ${english ? 'steps/s' : 'pasos/s'}`;
              if (v < 6) return `${grp(r)} ${english ? 'steps/s' : 'pasos/s'}`;
              return `${Math.round(r / 1e5) / 10} ${english ? 'million steps/s' : 'millones de pasos/s'}`;
            }} />
        </>
      }
      readouts={
        <>
          <Readout label={english ? 'Steps' : 'Pasos'} value={grp(run.steps)} emphasis />
          {tm.bb && <Readout label={`$S(${tm.bb.n})$ ${english ? 'known' : 'conocido'}`} value={grp(tm.bb.S)} />}
          <Readout label={english ? 'State' : 'Estado'} value={curState} />
          <Readout label={tm.symbols[0] === '0' ? (english ? 'Ones on tape' : 'Unos en la cinta') : (english ? 'Nonblank symbols' : 'Símbolos no blancos')} value={grp(run.nonBlank)} />
          <Readout label={english ? 'Cells visited' : 'Casillas visitadas'} value={grp(run.hi - run.lo + 1)} />
          <Readout label={english ? 'Configuration $u\\,q\\,v$' : 'Configuración $u\\,q\\,v$'} value={conf} tex />
          <Callout tone={status.tone}>
            <RichText text={status.text} />
          </Callout>
        </>
      }
    >
      <div ref={wref} style={{ minWidth: 0 }}>
        {/* cinta */}
        <svg viewBox={`0 0 ${tapeW} 86`} width="100%" style={{ display: 'block', maxWidth: tapeW, margin: '0 auto' }} role="img" aria-label={english ? `Tape: head in state ${curState} reading ${readSym}` : `Cinta: cabezal en estado ${curState} leyendo ${readSym}`}>
          {cells.map((pos, i) => {
            const y = comp.symbols[run.tape[pos]];
            const isHead = pos === run.head;
            const x = r2(i * cellW);
            return (
              <g key={i}>
                <rect x={r2(x + 1)} y={34} width={r2(cellW - 2)} height={34} rx={4} fill={isHead ? 'var(--viz-surface)' : 'var(--bg)'} stroke={isHead ? 'var(--accent)' : 'var(--line-strong)'} strokeWidth={isHead ? 2.2 : 1} />
                <text x={r2(x + cellW / 2)} y={57} textAnchor="middle" style={{ font: `600 ${narrow ? 14 : 16}px var(--font-mono)`, fill: y === '_' || y === '0' ? 'var(--ink-3)' : 'var(--ink)' }}>
                  {y === '_' ? '' : y}
                </text>
                {pos === 32768 && (
                  <text x={r2(x + cellW / 2)} y={82} textAnchor="middle" style={{ font: '500 9px var(--font-sans)', fill: 'var(--ink-3)' }}>
                    0
                  </text>
                )}
              </g>
            );
          })}
          {(() => {
            const cx = r2((NV >> 1) * cellW + cellW / 2);
            const label = curState;
            const w = Math.max(26, label.length * 8 + 14);
            return (
              <g>
                <rect x={r2(cx - w / 2)} y={2} width={w} height={20} rx={10} fill={halted ? 'var(--ink-3)' : STATE_COLORS[run.state % STATE_COLORS.length]} />
                <text x={cx} y={16} textAnchor="middle" style={{ font: '700 11.5px var(--font-sans)', fill: 'var(--bg)' }}>
                  {label}
                </text>
                <path d={`M ${r2(cx - 6)} 23 L ${r2(cx + 6)} 23 L ${cx} 31 Z`} fill={halted ? 'var(--ink-3)' : STATE_COLORS[run.state % STATE_COLORS.length]} />
              </g>
            );
          })()}
        </svg>

        <div style={{ display: 'grid', gridTemplateColumns: narrow ? 'minmax(0, 1fr)' : 'minmax(0, 1fr) minmax(0, 0.8fr)', gap: '0.9rem', marginTop: '0.6rem', alignItems: 'start' }}>
          {/* tabla de transiciones */}
          <div style={{ minWidth: 0 }}>
            <div style={{ font: '600 0.78rem var(--font-sans)', color: 'var(--ink-2)', margin: '0 0 0.3rem 0.1rem' }}>
              <RichText text={english ? 'Table $\\delta(q, s)$: write, move, next state' : 'Tabla $\\delta(q, s)$: escribe, mueve, siguiente estado'} />
            </div>
            <table style={{ borderCollapse: 'separate', borderSpacing: 3, width: '100%', tableLayout: 'fixed', font: `500 ${narrow ? 12 : 13}px var(--font-mono)` }}>
              <thead>
                <tr>
                  <th style={{ width: narrow ? 46 : 58, font: '600 11px var(--font-sans)', color: 'var(--ink-3)', textAlign: 'left' }}>q \ s</th>
                  {tm.symbols.map((y) => (
                    <th key={y} style={{ font: '700 13px var(--font-mono)', color: 'var(--ink-2)' }}>
                      {symShow(y)}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {tm.states.map((q, i) => (
                  <tr key={q}>
                    <td style={{ font: '700 12px var(--font-sans)', color: STATE_COLORS[i % STATE_COLORS.length], whiteSpace: 'nowrap' }}>{q}</td>
                    {tm.symbols.map((y) => {
                      const t = tm.table[q][y];
                      const cur = !halted && comp.states[run.state] === q && readSym === y;
                      const isSel = sel && sel[0] === q && sel[1] === y;
                      return (
                        <td key={y} style={{ padding: 0 }}>
                          <button
                            type="button"
                            onClick={() => setSel(isSel ? null : [q, y])}
                            aria-label={`delta(${q}, ${y}) = ${showT(t)}`}
                            style={{
                              width: '100%',
                              padding: '0.28rem 0.1rem',
                              borderRadius: 6,
                              cursor: 'pointer',
                              font: 'inherit',
                              whiteSpace: 'nowrap',
                              overflow: 'hidden',
                              borderStyle: 'solid',
                              borderWidth: isSel ? 2 : 1,
                              borderColor: isSel ? 'var(--ink)' : cur ? 'var(--accent)' : 'var(--line)',
                              background: cur ? 'color-mix(in srgb, var(--accent) 18%, var(--surface))' : 'var(--surface)',
                              color: t ? (t.n && isHalt(t.n) ? 'var(--viz-8)' : 'var(--ink)') : 'var(--ink-3)',
                            }}
                          >
                            {showT(t)}
                          </button>
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
            {sel && (
              <div style={{ marginTop: '0.5rem', padding: '0.5rem 0.6rem', border: '1px solid var(--line)', borderRadius: 8, background: 'var(--viz-surface)', display: 'grid', gap: '0.4rem' }}>
                <div style={{ font: '600 0.78rem var(--font-sans)', color: 'var(--ink-2)' }}>{`${english ? 'Edit' : 'Editar'} δ(${sel[0]}, ${symShow(sel[1])})`}</div>
                <ControlGroup>
                  <Segmented label={english ? 'Write' : 'Escribe'} value={selT?.w ?? '·'} options={tm.symbols.map((y) => ({ value: y, label: symShow(y) }))} onChange={(w) => editCell(sel[0], sel[1], { w, m: selT?.m ?? 'R', n: selT?.n ?? tm.states[0] })} />
                  <Segmented label={english ? 'Move' : 'Mueve'} value={selT?.m ?? '·'} options={[{ value: 'L', label: english ? '← left' : '← izquierda' }, { value: 'R', label: english ? '→ right' : '→ derecha' }]} onChange={(m) => editCell(sel[0], sel[1], { w: selT?.w ?? tm.symbols[1], m: m as Move, n: selT?.n ?? tm.states[0] })} />
                  <Segmented label={english ? 'Go to' : 'Pasa a'} value={selT?.n ?? '·'} options={targets.map((q) => ({ value: q, label: q }))} onChange={(n) => editCell(sel[0], sel[1], { w: selT?.w ?? tm.symbols[1], m: selT?.m ?? 'R', n })} />
                </ControlGroup>
                <div>
                  <Button onClick={() => editCell(sel[0], sel[1], null)}>{english ? 'No transition' : 'Sin transición'}</Button>
                </div>
              </div>
            )}
          </div>
          {/* espacio-tiempo */}
          <div style={{ minWidth: 0 }}>
            <div style={{ font: '600 0.78rem var(--font-sans)', color: 'var(--ink-2)', margin: '0 0 0.3rem 0.1rem' }}>{english ? `Space-time: one row per step (first ${HIST})` : `Espacio-tiempo: una fila por paso (primeros ${HIST})`}</div>
            <canvas ref={canvasRef} style={{ width: stW, maxWidth: '100%', height: stH, display: 'block', borderRadius: 6, border: '1px solid var(--line)' }} aria-label={english ? 'Space-time diagram: each row is the tape at one step' : 'Diagrama espacio-tiempo: cada fila es la cinta en un paso'} />
            <div style={{ marginTop: '0.35rem' }}>
              <Legend
                items={[
                  { label: tm.symbols[0] === '0' ? '1' : tm.symbols[1], color: 'var(--viz-1)', kind: 'dot' },
                  ...(tm.symbols.length > 2 ? [{ label: tm.symbols[2], color: 'var(--viz-2)', kind: 'dot' as const }] : []),
                  { label: english ? 'head' : 'cabezal', color: 'var(--ink)', kind: 'line' as const },
                ]}
              />
            </div>
          </div>
        </div>
      </div>
    </Widget>
  );
}
