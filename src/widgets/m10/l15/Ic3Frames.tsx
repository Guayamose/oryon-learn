import { useEffect, useMemo, useState } from 'react';
import { Widget, Player, useStepper, Readout, Callout, Segmented, Legend, Button, useNarrow, useWidth, VIZ, r2 } from '@/widgets/kit';
import { runIc3, reachable, isBad, inCube, decode, sub, cubeText, NSTATES, type Ic3Event } from './lib';

/*
  Interactivo 2 de m10-l15: los marcos de IC3.
  Pregunta: ¿cómo construye IC3 un invariante inductivo sin desenrollar la relación de transición?
  lib.ts (runIc3) ejecuta IC3/PDR sobre el algoritmo de Peterson con 7 bits (pc de cada proceso con 2 bits, dos banderas
  y el turno): 128 estados en una rejilla de 16 filas (pc₀, pc₁) por 8 columnas (f₀, f₁, t). El oráculo SAT es la
  enumeración de los 128 estados, así que cada consulta es exacta. Cada paso guarda la pertenencia de todos los estados a
  F₀ … F_k: la rejilla grande muestra un marco con el cubo en foco, la región que excluye la cláusula generalizada, los
  estados alcanzables (puntos, calculados por búsqueda en anchura) y los malos (borde rojo).
*/

const ROW_LABEL = (r: number) => `L${r >> 2} L${r & 3}`;
const COL_LABEL = (c: number) => `${(c >> 2) & 1}${(c >> 1) & 1}${c & 1}`;
/** posición en la rejilla de un estado: fila = 4 pc₀ + pc₁, columna = 4 f₀ + 2 f₁ + t */
const cellOf = (s: number) => {
  const d = decode(s);
  return { row: 4 * d.pc0 + d.pc1, col: 4 * d.f0 + 2 * d.f1 + d.t };
};
const STATE_AT: number[][] = (() => {
  const g: number[][] = Array.from({ length: 16 }, () => new Array(8).fill(0));
  for (let s = 0; s < NSTATES; s++) {
    const { row, col } = cellOf(s);
    g[row][col] = s;
  }
  return g;
})();

const KIND_LABEL: Record<Ic3Event['kind'], string> = {
  start: 'inicio',
  bad: 'cubo malo',
  pred: 'predecesor',
  'blocked-already': 'ya bloqueado',
  lemma: 'cláusula aprendida',
  frame: 'marco nuevo',
  push: 'propagación',
  fixpoint: 'punto fijo',
  cex: 'contraejemplo',
};

export default function Ic3Frames({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const kindLabel: Record<Ic3Event['kind'], string> = en ? { start: 'start', bad: 'bad cube', pred: 'predecessor', 'blocked-already': 'already blocked', lemma: 'learned clause', frame: 'new frame', push: 'propagation', fixpoint: 'fixed point', cex: 'counterexample' } : KIND_LABEL;
  const narrow = useNarrow();
  const [buggy, setBuggy] = useState(false);
  const [manual, setManual] = useState<number | null>(null);
  const [ref, width] = useWidth<HTMLDivElement>(420, 260);
  const events = useMemo(() => runIc3(buggy, locale), [buggy, locale]);
  const reach = useMemo(() => reachable(buggy), [buggy]);
  const stepper = useStepper(events.length, { interval: 1100 });
  const firstLemma = Math.max(0, events.findIndex((e) => e.kind === 'lemma'));
  const { setStep, setPlaying } = stepper;
  useEffect(() => {
    setPlaying(false);
    setStep(firstLemma);
    setManual(null);
  }, [events, firstLemma, setStep, setPlaying]);
  const ev = events[Math.min(stepper.step, events.length - 1)];
  const last = events[events.length - 1];

  // marco en foco: el del paso (el predecesor vive en F_{nivel−1}), salvo que el lector elija otro
  const autoFrame = ev.kind === 'pred' ? ev.level - 1 : ev.kind === 'cex' ? 0 : Math.min(ev.level, ev.k);
  const frame = manual !== null && manual <= ev.k ? manual : autoFrame;
  const F = ev.frames[frame];
  const inFrame = (s: number) => F[s] === 1;
  const traceIdx = new Map<number, number>();
  (ev.trace ?? []).forEach((s, i) => traceIdx.set(s, i));

  const labelW = narrow ? 44 : 52;
  const cell = Math.max(14, Math.min(narrow ? 22 : 25, Math.floor((width - labelW - 4) / 8)));
  const gridW = labelW + 8 * cell;
  const gridH = 18 + 16 * cell;
  const frameCount = (i: number) => ev.frames[i].reduce((a, v) => a + v, 0);

  const reset = () => {
    setBuggy(false);
    setManual(null);
    setPlaying(false);
    setStep(firstLemma);
  };

  const mini = 4;
  return (
    <Widget
      locale={locale}
      layout="bottom"
      onReset={reset}
      hint={en ? 'Advance step by step. Select a small frame to enlarge it; with the bug, watch the bad cube become a trace.' : 'Avanza paso a paso. Pulsa un marco pequeño para verlo en grande; con el fallo, mira cómo el cubo malo se convierte en una traza.'}
      controls={
        <>
          <Player locale={locale} stepper={stepper} label={(s) => `${s + 1} / ${events.length}`} />
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px 14px', alignItems: 'center' }}>
            <Segmented
              value={buggy ? 'b' : 'ok'}
              options={[
                { value: 'ok', label: en ? 'Correct Peterson' : 'Peterson correcto' },
                { value: 'b', label: en ? 'With the bug (turn before flag)' : 'Con el fallo (turno antes que bandera)' },
              ]}
              onChange={(v) => setBuggy(v === 'b')}
            />
            {manual !== null && <Button onClick={() => setManual(null)}>{en ? 'Follow the step' : 'Seguir el paso'}</Button>}
          </div>
        </>
      }
      readouts={
        <>
          <Readout label={en ? 'Step' : 'Paso'} value={kindLabel[ev.kind]} emphasis />
          <Readout label={en ? 'Frames · learned clauses · queries' : 'Marcos · cláusulas aprendidas · consultas'} value={`k = ${ev.k} · ${ev.lemmas} · ${ev.queries}`} />
          <Readout label={en ? `States in F${sub(frame)}` : `Estados en F${sub(frame)}`} value={en ? `${frameCount(frame)} of 128 (reachable: ${reach.size})` : `${frameCount(frame)} de 128 (alcanzables: ${reach.size})`} />
          <Readout
            label={en ? 'Outcome' : 'Final'}
            value={last.kind === 'fixpoint' ? (en ? `invariant of ${last.inv!.length} clauses (k = ${last.k})` : `invariante de ${last.inv!.length} cláusulas (k = ${last.k})`) : (en ? `counterexample of ${last.trace!.length - 1} steps (k = ${last.k})` : `contraejemplo de ${last.trace!.length - 1} pasos (k = ${last.k})`)}
            color={last.kind === 'fixpoint' ? VIZ(3) : VIZ(8)}
          />
        </>
      }
    >
      <div style={{ display: 'grid', gap: 10, minWidth: 0 }}>
        <Callout tone={ev.kind === 'cex' ? 'warn' : ev.kind === 'fixpoint' || ev.kind === 'lemma' ? 'good' : 'info'}>{ev.text}</Callout>
        <div style={{ display: 'grid', gridTemplateColumns: narrow ? 'minmax(0, 1fr)' : 'minmax(0, 1.25fr) minmax(0, 1fr)', gap: 14 }}>
          <div ref={ref} style={{ minWidth: 0 }}>
            <div style={{ font: '600 12.5px var(--font-sans)', color: 'var(--ink-2)', marginBottom: 2 }}>
              F{sub(frame)}
              {frame === 0 ? (en ? ' = I (initial state)' : ' = I (estado inicial)') : ''}{en ? ': rows pc₀ pc₁, columns f₀ f₁ t' : ': filas pc₀ pc₁, columnas f₀ f₁ t'}
            </div>
            <svg width={gridW} height={gridH} role="img" aria-label={en ? `States in frame F${frame}` : `Estados del marco F${frame}`} style={{ display: 'block' }}>
              {Array.from({ length: 8 }, (_, c) => (
                <text key={c} x={r2(labelW + c * cell + cell / 2)} y={12} textAnchor="middle" style={{ font: `${narrow ? 9 : 10}px var(--font-mono)`, fill: 'var(--ink-3)' }}>
                  {COL_LABEL(c)}
                </text>
              ))}
              {STATE_AT.map((row, r) => (
                <g key={r}>
                  <text x={labelW - 6} y={r2(18 + r * cell + cell / 2 + 3.5)} textAnchor="end" style={{ font: `${narrow ? 9 : 10.5}px var(--font-mono)`, fill: 'var(--ink-3)' }}>
                    {ROW_LABEL(r)}
                  </text>
                  {row.map((s, c) => {
                    const x = r2(labelW + c * cell);
                    const y = r2(18 + r * cell);
                    const inGen = ev.gen && inCube(s, ev.gen);
                    const inObl = ev.cube && inCube(s, ev.cube);
                    const isPred = ev.pred === s;
                    const ti = traceIdx.get(s);
                    return (
                      <g key={c}>
                        <rect
                          x={r2(x + 1)}
                          y={r2(y + 1)}
                          width={cell - 2}
                          height={cell - 2}
                          rx={2}
                          fill={inFrame(s) ? `color-mix(in srgb, ${VIZ(1)} 34%, var(--viz-surface))` : 'var(--viz-surface)'}
                          stroke={isBad(s) ? VIZ(8) : 'var(--viz-grid)'}
                          strokeWidth={isBad(s) ? 1.8 : 1}
                        />
                        {inGen && <rect x={r2(x + 3)} y={r2(y + 3)} width={cell - 6} height={cell - 6} rx={2} fill={`color-mix(in srgb, ${VIZ(5)} 30%, transparent)`} stroke={VIZ(5)} strokeWidth={1.2} />}
                        {inObl && <rect x={r2(x + 2)} y={r2(y + 2)} width={cell - 4} height={cell - 4} rx={2} fill="none" stroke={VIZ(2)} strokeWidth={2.4} />}
                        {inObl && ev.cube!.length === 7 && ti === undefined && (
                          <text x={r2(x + cell / 2)} y={r2(y + cell / 2 + 4)} textAnchor="middle" style={{ font: `700 ${Math.min(12, cell - 8)}px var(--font-sans)`, fill: VIZ(2) }}>
                            s
                          </text>
                        )}
                        {isPred && <path d={`M${r2(x + cell / 2)} ${r2(y + 3)} L${r2(x + cell - 3)} ${r2(y + cell / 2)} L${r2(x + cell / 2)} ${r2(y + cell - 3)} L${r2(x + 3)} ${r2(y + cell / 2)} Z`} fill="none" stroke={VIZ(3)} strokeWidth={2} />}
                        {reach.has(s) && ti === undefined && !(inObl && ev.cube!.length === 7) && <circle cx={r2(x + cell / 2)} cy={r2(y + cell / 2)} r={Math.max(2, cell / 8)} fill="var(--ink)" />}
                        {ti !== undefined && (
                          <text x={r2(x + cell / 2)} y={r2(y + cell / 2 + 4)} textAnchor="middle" style={{ font: `700 ${Math.min(12, cell - 8)}px var(--font-sans)`, fill: VIZ(8) }}>
                            {ev.trace!.length - 1 - ti}
                          </text>
                        )}
                      </g>
                    );
                  })}
                </g>
              ))}
            </svg>
          </div>
          <div style={{ minWidth: 0, display: 'grid', gap: 8, alignContent: 'start' }}>
            <div style={{ font: '600 12.5px var(--font-sans)', color: 'var(--ink-2)' }}>{en ? 'Frames' : 'Los marcos'}, {ev.k === 1 ? 'F₀ ⊆ F₁' : `F₀ ⊆ F₁ ⊆ … ⊆ F${sub(ev.k)}`} {en ? '(select one)' : '(pulsa uno)'}</div>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
              {ev.frames.map((fr, i) => (
                <button
                  key={i}
                  type="button"
                  onClick={() => setManual(i)}
                  aria-label={en ? `View frame F${i}` : `Ver el marco F${i}`}
                  style={{ border: `1.5px solid ${i === frame ? 'var(--accent)' : 'var(--viz-grid)'}`, borderRadius: 6, padding: 4, background: 'var(--viz-surface)', cursor: 'pointer', display: 'grid', gap: 2, justifyItems: 'center' }}
                >
                  <svg width={8 * mini} height={16 * mini} aria-hidden="true">
                    {STATE_AT.map((row, r) =>
                      row.map((s, c) => (
                        <rect key={`${r}-${c}`} x={c * mini} y={r * mini} width={mini - 0.5} height={mini - 0.5} fill={fr[s] ? VIZ(1) : isBad(s) ? `color-mix(in srgb, ${VIZ(8)} 35%, var(--viz-surface))` : 'var(--viz-grid)'} />
                      )),
                    )}
                  </svg>
                  <span style={{ font: '600 11px var(--font-sans)', color: 'var(--ink-2)' }}>F{sub(i)}</span>
                  <span style={{ font: '10.5px var(--font-mono)', color: 'var(--ink-3)' }}>{fr.reduce((a, v) => a + v, 0)}</span>
                </button>
              ))}
            </div>
            {ev.kind === 'fixpoint' && ev.inv && (
              <div style={{ font: '12px var(--font-mono)', color: 'var(--ink-2)', display: 'grid', gap: 2 }}>
                <span style={{ font: '600 12px var(--font-sans)' }}>{en ? 'Invariant (conjunction of clauses):' : 'Invariante (conjunción de cláusulas):'}</span>
                {ev.inv.map((c, i) => (
                  <span key={i} style={{ overflowWrap: 'anywhere' }}>¬({cubeText(c)})</span>
                ))}
              </div>
            )}
            {ev.gen && ev.kind === 'lemma' && (
              <div style={{ font: '12px var(--font-sans)', color: 'var(--ink-2)' }}>
                {en ? 'Cube: ' : 'Cubo: '}<span style={{ fontFamily: 'var(--font-mono)' }}>{cubeText(ev.cube!)}</span>
                <br />
                {en ? 'Generalized: ' : 'Generalizado: '}<span style={{ fontFamily: 'var(--font-mono)', color: VIZ(5) }}>{cubeText(ev.gen)}</span>
              </div>
            )}
            <Legend
              items={[
                { label: en ? 'in frame' : 'en el marco', color: VIZ(1), kind: 'area' },
                { label: en ? 'reachable state' : 'estado alcanzable', color: 'var(--ink)', kind: 'dot' },
                { label: en ? 'bad state (border)' : 'estado malo (borde)', color: VIZ(8), kind: 'line' },
                { label: en ? 'current obligation' : 'obligación en curso', color: VIZ(2), kind: 'line' },
                { label: en ? 'clause region' : 'región de la cláusula', color: VIZ(5), kind: 'area' },
                { label: en ? 'predecessor' : 'predecesor', color: VIZ(3), kind: 'line' },
              ]}
            />
          </div>
        </div>
      </div>
    </Widget>
  );
}
