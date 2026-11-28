import type { Locale } from '@/lib/i18n';
import { useMemo, useState } from 'react';
import { Widget, Slider, Segmented, Readout, Legend, Callout, RichText, useWidth, useNarrow, r2, num, pct } from '@/widgets/kit';
import { mandelRowCosts, simulate, REF, type Sched } from './lib';

/*
  Interactivo 4 de m09-l23: planificación en núcleos heterogéneos.
  Pregunta: ¿cómo repartir tareas de coste irregular entre núcleos de velocidad distinta?
  Las tareas son las 128 filas de un Mandelbrot de 128 × 128 con 400 iteraciones como máximo (la misma región que
  el laboratorio de OpenMP); el coste de cada fila es su número de iteraciones, calculado aquí mismo. Se reparten
  entre 8 P-cores de velocidad 1 y 16 E-cores de velocidad r (por defecto, la velocidad escalar medida en el
  laboratorio) con las cuatro planificaciones de OpenMP, simuladas en lib.ts. En dynamic y guided cada bloque
  paga un coste fijo de reparto. Estado inicial: static en 8P + 16E, donde se ven los núcleos ociosos.
*/

type Machine = 'hetero' | 'homog' | 'ponly';
const ROWS = 128;
const COLS = 128;
const MAXIT = 400;

export default function SchedulingGantt({ locale = 'es' }: { locale?: Locale }) {
  const tr = (es: string, en: string) => locale === 'en' ? en : es;
  const [plan, setPlan] = useState<Sched>('static');
  const [chunk, setChunk] = useState(4);
  const [machine, setMachine] = useState<Machine>('hetero');
  const [r, setR] = useState(REF.eSpeed.scalar);
  const [oh, setOh] = useState(0.05);
  const narrow = useNarrow();
  const [ref, w] = useWidth<HTMLDivElement>(640, 280);

  const costs = useMemo(() => mandelRowCosts(ROWS, COLS, MAXIT), []);
  const total = costs.reduce((a, b) => a + b, 0);
  const mean = total / ROWS;
  const speeds = useMemo(() => (machine === 'ponly' ? Array(8).fill(1) : machine === 'homog' ? Array(24).fill(1) : [...Array(8).fill(1), ...Array(16).fill(r)]), [machine, r]);
  const P = speeds.length;
  const res = useMemo(() => simulate(costs, speeds, plan, chunk, oh * mean), [costs, speeds, plan, chunk, oh, mean]);
  const resStatic = useMemo(() => simulate(costs, speeds, 'static', 1, 0), [costs, speeds]);
  const ideal = total / speeds.reduce((a, b) => a + b, 0);
  const tMax = Math.max(res.makespan, resStatic.makespan) * 1.02;
  const idle = 1 - res.busy.reduce((a, b) => a + b, 0) / (P * res.makespan);

  // geometría
  const lab = narrow ? 30 : 40;
  const profH = 46;
  const barH = P > 12 ? (narrow ? 8 : 10) : 16;
  const rowGap = 2;
  const g0 = profH + 42;
  const H = g0 + P * (barH + rowGap) + 30;
  const X = (t: number) => r2(lab + (t / tMax) * (w - lab - 8));
  const maxCost = Math.max(...costs);

  const fmtT = (t: number) => num(t / 1e3, 0); // miles de iteraciones de un P-core

  return (
    <Widget locale={locale}
      onReset={() => {
        setPlan('static');
        setChunk(4);
        setMachine('hetero');
        setR(REF.eSpeed.scalar);
        setOh(0.05);
      }}
      hint={tr("Cambia la planificación y el tamaño de bloque. Mira dónde se acumulan las filas caras y qué núcleos acaban esperando.", "Change the schedule and chunk size. See where expensive rows accumulate and which cores end up waiting.")}
      controls={
        <>
          <Segmented
            label={tr("Planificación", "Schedule")}
            value={plan}
            options={[
              { value: 'static', label: 'static' },
              { value: 'staticChunk', label: 'static, c' },
              { value: 'dynamic', label: 'dynamic, c' },
              { value: 'guided', label: 'guided, c' },
            ]}
            onChange={setPlan}
          />
          <Segmented
            label={tr("Tamaño de bloque c (filas)", "Chunk size c (rows)")}
            value={String(chunk)}
            options={[1, 2, 4, 8, 16].map((c) => ({ value: String(c), label: String(c) }))}
            onChange={(v) => setChunk(Number(v))}
          />
          <Segmented
            label={tr("Máquina", "Machine")}
            value={machine}
            options={[
              { value: 'hetero', label: '8 P + 16 E' },
              { value: 'homog', label: tr("24 iguales", "24 identical") },
              { value: 'ponly', label: tr("solo 8 P", "8 P only") },
            ]}
            onChange={setMachine}
          />
          {machine === 'hetero' && <Slider label={tr("Velocidad de un E-core r", "E-core speed r")} value={r} min={0.3} max={1} step={0.01} onChange={setR} format={(v) => num(v, 2)} color="var(--viz-3)" />}
          <Slider label={tr("Coste de pedir un bloque (en filas medias)", "Cost of requesting a chunk (in average rows)")} value={oh} min={0} max={1} step={0.01} onChange={setOh} format={(v) => num(v, 2)} color="var(--viz-8)" />
        </>
      }
      readouts={
        <>
          <Readout label={tr("Tiempo total / ideal", "Total time / ideal")} value={`${num(res.makespan / ideal, 2)}×`} emphasis />
          <Readout label={tr("Speedup frente a un P-core", "Speedup versus one P-core")} value={num(total / res.makespan, 2)} />
          <Readout label={tr("Tiempo ocioso de los núcleos", "Core idle time")} value={pct(idle, 0)} color={idle > 0.2 ? 'var(--viz-8)' : undefined} />
          <Readout label={tr("Bloques repartidos", "Chunks assigned")} value={`${res.chunks}`} />
          <Readout label={tr("Con static: total / ideal", "With static: total / ideal")} value={`${num(resStatic.makespan / ideal, 2)}×`} />
        </>
      }
    >
      <div ref={ref} style={{ width: '100%', minWidth: 0 }}>
        <svg width={w} height={H} viewBox={`0 0 ${w} ${H}`} role="img" aria-label={tr("Coste de cada fila y diagrama de Gantt del reparto", "Cost per row and scheduling Gantt chart")} style={{ display: 'block', fontFamily: 'var(--font-sans)' }}>
          {/* perfil de coste por fila */}
          <text x={0} y={11} fontSize={10.5} fill="var(--ink-2)">{tr("coste de cada fila (iteraciones), de la 0 a la 127", "cost per row (iterations), from 0 to 127")}</text>
          {costs.map((c, i) => {
            const bw = (w - lab - 8) / ROWS;
            const h = (profH * c) / maxCost;
            return <rect key={i} x={r2(lab + i * bw)} y={r2(16 + profH - h)} width={r2(Math.max(0.6, bw - 0.4))} height={r2(h)} fill="var(--viz-7)" opacity={0.75} />;
          })}
          {/* Gantt */}
          <text x={0} y={g0 - 6} fontSize={10.5} fill="var(--ink-2)">{tr("reparto en el tiempo (miles de iteraciones de un P-core)", "schedule over time (thousands of P-core iterations)")}</text>
          {speeds.map((s, t) => {
            const y = g0 + t * (barH + rowGap);
            const isE = machine === 'hetero' && t >= 8;
            return (
              <g key={t}>
                <rect x={lab} y={r2(y)} width={r2(w - lab - 8)} height={barH} fill="var(--viz-grid)" opacity={0.35} />
                {(t % (P > 12 ? 4 : 2) === 0 || t === 8) && (
                  <text x={lab - 4} y={r2(y + barH - 1)} fontSize={9} textAnchor="end" fill="var(--viz-text)">{`${isE ? 'E' : 'P'}${isE ? t - 8 : t}`}</text>
                )}
              </g>
            );
          })}
          {res.segments.map((sg, i) => {
            const y = g0 + sg.worker * (barH + rowGap);
            const isE = machine === 'hetero' && sg.worker >= 8;
            const dens = (sg.end - sg.start - sg.overhead) * speeds[sg.worker] / (sg.last - sg.first + 1) / maxCost;
            return (
              <g key={i}>
                {sg.overhead > 0 && <rect x={X(sg.start)} y={r2(y)} width={r2(Math.max(0, X(sg.start + sg.overhead) - X(sg.start)))} height={barH} fill="var(--viz-8)" opacity={0.85} />}
                <rect x={X(sg.start + sg.overhead)} y={r2(y)} width={r2(Math.max(0.5, X(sg.end) - X(sg.start + sg.overhead) - 0.6))} height={barH} fill={isE ? 'var(--viz-3)' : 'var(--viz-1)'} opacity={r2(0.35 + 0.65 * Math.min(1, dens))} />
              </g>
            );
          })}
          <line x1={X(ideal)} x2={X(ideal)} y1={g0 - 2} y2={g0 + P * (barH + rowGap)} stroke="var(--ink)" strokeWidth={1.4} strokeDasharray="4 3" />
          <line x1={X(res.makespan)} x2={X(res.makespan)} y1={g0 - 2} y2={g0 + P * (barH + rowGap)} stroke="var(--viz-5)" strokeWidth={2} />
          {[0, 0.25, 0.5, 0.75, 1].map((q) => (
            <text key={q} x={X(q * tMax)} y={r2(g0 + P * (barH + rowGap) + 14)} fontSize={9.5} textAnchor="middle" fill="var(--viz-text)">{fmtT(q * tMax)}</text>
          ))}
        </svg>
      </div>
      <Legend
        items={[
          { label: tr("P-core trabajando", "P-core working"), color: 'var(--viz-1)', kind: 'area' },
          ...(machine === 'hetero' ? [{ label: tr("E-core trabajando", "E-core working"), color: 'var(--viz-3)', kind: 'area' as const }] : []),
          ...(plan === 'dynamic' || plan === 'guided' ? [{ label: tr("coste de pedir el bloque", "chunk request overhead"), color: 'var(--viz-8)', kind: 'area' as const }] : []),
          { label: tr("ideal: trabajo / capacidad", "ideal: work / capacity"), color: 'var(--ink)', kind: 'dash' },
          { label: tr("fin del último núcleo", "last core finishes"), color: 'var(--viz-5)', kind: 'line' },
        ]}
      />
      <Callout tone={res.makespan / ideal > 1.25 ? 'warn' : 'good'}>
        <RichText
          text={
            locale === 'en' ? (plan === 'static' ? `With static scheduling, each thread gets ${Math.floor(ROWS / P)} or ${Math.ceil(ROWS / P)} consecutive rows. The expensive central rows fall to a few threads${machine === 'hetero' ? ', some of them slow' : ''}; the others finish early and wait.` : res.makespan / ideal > 1.25 ? `Still ${num(res.makespan / ideal, 2)} times the ideal. ${res.chunks < P ? `Only ${res.chunks} chunks for ${P} cores: ${P - res.chunks} get nothing. Lower c.` : res.chunks > 60 && oh > 0.3 ? 'With such small chunks, request overhead eats the gains: raise c.' : plan === 'staticChunk' ? 'Chunks are assigned round-robin before starting, regardless of speed: try dynamic.' : plan === 'guided' ? `The first guided chunks contain about ${Math.ceil(ROWS / P)} rows: if they land in the expensive region, nobody can help. Compare with dynamic, 1.` : 'Chunks are large relative to row cost: the last expensive chunk determines the end. Try smaller chunks.'}` : `Within ${pct(res.makespan / ideal - 1, 0)} of ideal with ${res.chunks} chunks: the schedule adapts to each core’s speed and each row’s cost.`) : plan === 'static'
              ? `Con static, cada hilo recibe ${Math.floor(ROWS / P)} o ${Math.ceil(ROWS / P)} filas contiguas. Las del centro del conjunto son las caras y caen en unos pocos hilos${machine === 'hetero' ? ', algunos de ellos lentos' : ''}: el resto termina pronto y espera.`
              : res.makespan / ideal > 1.25
                ? `Todavía ${num(res.makespan / ideal, 2)} veces el ideal. ${
                    res.chunks < P
                      ? `Solo hay ${res.chunks} bloques para ${P} núcleos: ${P - res.chunks} no reciben nada. Baja c.`
                      : res.chunks > 60 && oh > 0.3
                        ? 'Con bloques tan pequeños, el coste de pedirlos se come la ganancia: sube c.'
                        : plan === 'staticChunk'
                          ? 'Los bloques se asignan por turnos antes de empezar, sin mirar quién va más deprisa: prueba dynamic.'
                          : plan === 'guided'
                            ? `Los primeros bloques de guided son de unas ${Math.ceil(ROWS / P)} filas: si caen en la zona cara, nadie puede ayudar. Compara con dynamic, 1.`
                            : 'Los bloques son grandes frente al coste de las filas: el último bloque caro marca el final. Prueba bloques más pequeños.'
                  }`
                : `A ${pct(res.makespan / ideal - 1, 0)} del ideal con ${res.chunks} bloques: el reparto se adapta a la velocidad de cada núcleo y al coste de cada fila.`
          }
        />
      </Callout>
    </Widget>
  );
}
