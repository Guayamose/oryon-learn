import type { Locale } from '@/lib/i18n';
import { useEffect, useMemo, useState } from 'react';
import { Widget, Segmented, Slider, Readout, Callout, Legend, RichText, useStepper, Player, rng } from '@/widgets/kit';
import kit from '@/widgets/kit/kit.module.css';
import { CodeView, useWidth, r2, simulatePipeline, type StageMode, type SinkMode, type CodeLine } from './lib';

const STAGES = ['leer', 'parsear', 'filtrar', 'agregar'];
const COLORS = ['var(--viz-1)', 'var(--viz-2)', 'var(--viz-3)', 'var(--viz-7)'];
const MEM = 'var(--viz-8)';

/** qué líneas pasan el filtro: fijo para cada índice (unas seis de cada diez), con semilla */
const PASS = (() => {
  const r = rng(11);
  return Array.from({ length: 40 }, () => r.uniform() < 0.62);
})();

const INITIAL: { modes: [StageMode, StageMode, StageMode]; sink: SinkMode; n: number } = { modes: ['gen', 'gen', 'gen'], sink: 'sum', n: 14 };

function codeLines(modes: [StageMode, StageMode, StageMode], sink: SinkMode, en: boolean): CodeLine[] {
  const L = modes.map((m) => m === 'list');
  return [
    { text: L[0] ? 'lines   = open("datos.csv").readlines()' : 'lines   = open("datos.csv")', bar: COLORS[0], note: L[0] ? (en ? "list" : "lista") : (en ? "iterator" : "iterador") },
    { text: L[1] ? 'records = [parse(l) for l in lines]' : 'records = (parse(l) for l in lines)', bar: COLORS[1], note: L[1] ? (en ? "list" : "lista") : (en ? "generator" : "generador") },
    { text: L[2] ? 'valid   = [r for r in records if r.ok]' : 'valid   = (r for r in records if r.ok)', bar: COLORS[2], note: L[2] ? (en ? "list" : "lista") : (en ? "generator" : "generador") },
    sink === 'sum'
      ? { text: 'total   = sum(r.value for r in valid)', bar: COLORS[3], note: (en ? "consumes" : "consume") }
      : { text: 'ranking = sorted(valid, key=score)', bar: COLORS[3], note: (en ? "needs all items" : "necesita todo") },
  ];
}

/**
 * Interactivo 1 de m00-l03: lista frente a generador en un pipeline leer → parsear → filtrar → agregar.
 * Cada etapa se alterna entre lista (ansiosa) y generador (perezosa). La traza muestra cuándo procesa cada etapa cada
 * elemento (intercalado en el caso perezoso, por bloques en el ansioso, con una línea por elemento que une sus pasos)
 * y la gráfica inferior, la memoria retenida en listas. Una sola etapa ansiosa basta para que la memoria crezca con N
 * y el primer resultado llegue tarde.
 */
export default function GeneratorPipeline({ locale = 'es' }: { locale?: Locale }) {
  const en = locale === 'en';
  const stages = en ? ['read', 'parse', 'filter', 'aggregate'] : STAGES;
  const [modes, setModes] = useState(INITIAL.modes);
  const [sink, setSink] = useState<SinkMode>(INITIAL.sink);
  const [n, setN] = useState(INITIAL.n);
  const sim = useMemo(() => simulatePipeline(modes, sink, n, (i) => PASS[i]), [modes, sink, n]);
  const T = sim.events.length;
  const stepper = useStepper(T, { interval: 140, startAtEnd: true });
  const step = Math.min(stepper.step, T - 1);
  const [ref, width] = useWidth();
  // al cambiar el pipeline se muestra la traza completa; el reproductor permite verla crecer paso a paso
  useEffect(() => {
    stepper.setPlaying(false);
    stepper.setStep(T - 1);
  }, [sim]); // eslint-disable-line react-hooks/exhaustive-deps

  const setMode = (k: number, m: StageMode) => {
    const next = [...modes] as [StageMode, StageMode, StageMode];
    next[k] = m;
    setModes(next);
  };

  const anyEager = modes.some((m) => m === 'list') || sink === 'sorted';
  const narrow = width < 520;
  const padL = narrow ? 58 : 70;
  const padR = 14;
  const rowH = narrow ? 20 : 24;
  const traceTop = 6;
  const traceH = rowH * 4;
  const memTop = traceTop + traceH + 30;
  const memH = narrow ? 92 : 108;
  const H = memTop + memH + 30;
  const plotW = width - padL - padR;
  const dx = plotW / Math.max(T, 1);
  const xOf = (t: number) => r2(padL + (t + 0.5) * dx);
  const yRow = (s: number) => r2(traceTop + s * rowH + rowH / 2);
  const markW = Math.max(2, Math.min(12, dx - 1.5));
  const memMax = Math.max(n, 4);
  const yMem = (v: number) => r2(memTop + memH - (v / memMax) * memH);

  // trazo por elemento: une los pasos del mismo elemento a lo largo de las etapas
  const paths = useMemo(() => {
    const by = new Map<number, [number, number][]>();
    sim.events.forEach((e, t) => {
      if (!by.has(e.item)) by.set(e.item, []);
      by.get(e.item)!.push([t, e.stage]);
    });
    return by;
  }, [sim]);

  const memPath = (() => {
    const pts = sim.mem.filter((p) => p[0] <= step + 1);
    let d = `M${xOf(-0.5)},${yMem(0)}`;
    let prev = 0;
    for (const [t, v] of pts) {
      const x = xOf(t - 0.5);
      d += `L${x},${yMem(prev)}L${x},${yMem(v)}`;
      prev = v;
    }
    d += `L${xOf(Math.min(step + 0.5, T - 0.5))},${yMem(prev)}`;
    return d;
  })();
  const memArea = `${memPath}L${xOf(Math.min(step + 0.5, T - 0.5))},${yMem(0)}Z`;
  const memNow = (() => {
    let v = 0;
    for (const [t, val] of sim.mem) if (t <= step + 0.5) v = val;
    return v;
  })();

  const yTicks = [0, Math.round(memMax / 2), memMax];
  const firstOutTxt = sim.firstOut >= 0 ? (en ? `step ${sim.firstOut + 1} of ${T}` : `paso ${sim.firstOut + 1} de ${T}`) : (en ? "none" : "ninguno");
  const interleaved = !anyEager;

  return (
    <Widget locale={locale}
      hint={en ? "Switch a single stage to a list and inspect the trace and memory. Then increase $N$." : "Cambia una sola etapa a lista y mira la traza y la memoria. Después sube $N$."}
      onReset={() => {
        setModes(INITIAL.modes);
        setSink(INITIAL.sink);
        setN(INITIAL.n);
        stepper.setPlaying(false);
        stepper.setStep(T - 1);
      }}
      controls={
        <>
          {[0, 1, 2].map((k) => (
            <Segmented
              key={k}
              label={`${k + 1}. ${stages[k][0].toUpperCase()}${stages[k].slice(1)}`}
              value={modes[k]}
              onChange={(m) => setMode(k, m)}
              options={[
                { value: 'gen', label: k === 0 ? (en ? "iterate over the file" : "iterar el fichero") : (en ? "generator ( )" : "generador ( )") },
                { value: 'list', label: k === 0 ? 'readlines()' : (en ? "list [ ]" : "lista [ ]") },
              ]}
            />
          ))}
          <Segmented
            label={en ? "4. Aggregate" : "4. Agregar"}
            value={sink}
            onChange={setSink}
            options={[
              { value: 'sum', label: '`sum`' },
              { value: 'sorted', label: '`sorted`' },
            ]}
          />
          <Slider label={en ? "Lines in the file, $N$" : "Líneas del fichero, $N$"} value={n} min={6} max={30} step={1} onChange={(v) => setN(Math.round(v))} color={COLORS[0]} />
        </>
      }
      readouts={
        <>
          <Readout label={en ? "Peak memory" : "Pico de memoria"} value={`${sim.peak} ${sim.peak === 1 ? (en ? "item" : "elemento") : (en ? "items" : "elementos")}`} emphasis color={MEM} />
          <Readout label={en ? "Peak / $N$" : "Pico / $N$"} value={sim.peak === 0 ? (en ? "0 (constant)" : "0 (constante)") : `${Math.round((100 * sim.peak) / n)} %`} />
          <Readout label={en ? "First item at the aggregator" : "Primer dato en el agregador"} value={firstOutTxt} />
          {interleaved ? (
            <Callout tone="good">
              <RichText text={en ? "In streaming mode each line completes the pipeline before the next is read. Memory is independent of $N$." : "Streaming: cada línea recorre todo el pipeline antes de leer la siguiente. La memoria no depende de $N$."} />
            </Callout>
          ) : (
            <Callout tone="warn">
              <RichText
                text={
                  sink === 'sorted' && !modes.includes('list')
                    ? (en ? "Sorting needs all the data. `sorted` is eager even when the rest of the pipeline is lazy." : "Ordenar exige ver todos los datos: `sorted` es ansiosa por naturaleza, aunque el resto sea perezoso.")
                    : (en ? "An eager stage consumes all upstream items before yielding any. Later stages wait and memory grows with $N$." : "Una etapa ansiosa consume todo lo anterior antes de entregar nada: las de después esperan y la memoria crece con $N$.")
                }
              />
            </Callout>
          )}
        </>
      }
    >
      <CodeView lines={codeLines(modes, sink, en).map((l) => (narrow ? { ...l, note: undefined } : l))} fontSize={narrow ? '0.72rem' : '0.8rem'} />
      <div style={{ padding: '0.55rem 0.1rem 0.1rem' }}>
        <Legend
          items={[
            ...stages.map((s, i) => ({ label: s, color: COLORS[i], kind: 'dot' as const })),
            { label: (en ? "retained memory" : "memoria retenida"), color: MEM, kind: 'area' as const },
          ]}
        />
      </div>
      <div ref={ref} style={{ width: '100%', minWidth: 0 }}>
        <svg width={width} height={H} viewBox={`0 0 ${width} ${H}`} style={{ display: 'block', width: '100%', height: 'auto' }} role="img" aria-label={en ? "Pipeline execution trace and retained memory" : "Traza de ejecución del pipeline y memoria retenida"}>
          {/* filas de la traza */}
          {stages.map((s, i) => (
            <g key={s}>
              <line className={kit.gridMajor} x1={padL} x2={width - padR} y1={yRow(i)} y2={yRow(i)} />
              <text className={kit.tick} x={padL - 8} y={yRow(i) + 4} textAnchor="end" style={{ fill: COLORS[i], fontWeight: 600 }}>
                {s}
              </text>
            </g>
          ))}
          {/* un trazo por elemento */}
          {[...paths.entries()].map(([item, pts]) => {
            const vis = pts.filter((p) => p[0] <= step);
            if (vis.length < 2) return null;
            return <polyline key={`p${item}`} points={vis.map(([t, s]) => `${xOf(t)},${yRow(s)}`).join(' ')} fill="none" stroke="var(--ink-3)" strokeOpacity={0.35} strokeWidth={1} />;
          })}
          {sim.events.map((e, t) =>
            t <= step ? (
              <rect
                key={`e${t}`}
                x={r2(xOf(t) - markW / 2)}
                y={r2(yRow(e.stage) - (rowH * 0.62) / 2)}
                width={r2(markW)}
                height={r2(rowH * 0.62)}
                rx={Math.min(3, markW / 2)}
                fill={COLORS[e.stage]}
                opacity={t === step && stepper.playing ? 1 : 0.88}
              />
            ) : null,
          )}
          {/* cursor de tiempo */}
          {step < T - 1 && <line x1={xOf(step)} x2={xOf(step)} y1={traceTop} y2={memTop + memH} stroke="var(--ink-2)" strokeWidth={1} strokeDasharray="3 3" />}
          {/* memoria */}
          {yTicks.map((v) => (
            <g key={`m${v}`}>
              <line className={kit.gridMajor} x1={padL} x2={width - padR} y1={yMem(v)} y2={yMem(v)} />
              <text className={kit.tick} x={padL - 8} y={yMem(v) + 4} textAnchor="end">
                {v}
              </text>
            </g>
          ))}
          <text className={kit.axisLabel} x={padL} y={memTop - 10}>
            {en ? 'items retained in lists' : 'elementos retenidos en listas'}
          </text>
          <path d={memArea} fill={MEM} fillOpacity={0.16} stroke="none" />
          <path d={memPath} fill="none" stroke={MEM} strokeWidth={2} strokeLinejoin="round" />
          {sim.peak > 0 && (
            <g>
              <line x1={padL} x2={width - padR} y1={yMem(sim.peak)} y2={yMem(sim.peak)} stroke={MEM} strokeWidth={1} strokeDasharray="4 3" opacity={0.7} />
              <text className={kit.tick} x={width - padR} y={yMem(sim.peak) - 5} textAnchor="end" style={{ fill: MEM, fontWeight: 600 }}>
                {en ? 'peak' : 'pico'} = {sim.peak}
              </text>
            </g>
          )}
          <line className={kit.axis} x1={padL} x2={width - padR} y1={yMem(0)} y2={yMem(0)} />
          <text className={kit.axisLabel} x={padL + plotW / 2} y={H - 6} textAnchor="middle">
            {en ? 'time (execution steps)' : 'tiempo (pasos de ejecución)'}
          </text>
        </svg>
      </div>
      <Player locale={locale} stepper={stepper} label={(s) => (en ? `step ${Math.min(s, T - 1) + 1} / ${T}` : `paso ${Math.min(s, T - 1) + 1} / ${T}`)} />
      <div style={{ fontSize: 'var(--text-xs)', color: 'var(--ink-3)', textAlign: 'center', marginTop: '0.2rem' }}>
        <RichText text={(en ? `Items in memory: ${memNow}. The filter passes ${sim.passed} of ${n} lines.` : `En memoria ahora: ${memNow}. Pasan el filtro ${sim.passed} de ${n} líneas.`)} />
      </div>
    </Widget>
  );
}
