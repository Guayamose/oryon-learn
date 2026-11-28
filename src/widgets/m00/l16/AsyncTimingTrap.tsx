import type { Locale } from '@/lib/i18n';
import { useMemo, useState } from 'react';
import { Widget, Slider, Toggle, Segmented, Readout, Callout, RichText, Legend, Player, useStepper } from '@/widgets/kit';
import { simulateTimeline, measured, fmtUs, r2, useWidth, type Clock, type Box } from './lib';

/**
 * Interactivo 1 de m00-l16: el cronómetro que miente.
 * Pregunta: ¿qué mide de verdad time.perf_counter alrededor de código de GPU?
 * Dos líneas de tiempo, CPU y GPU. La CPU lanza kernels en unos microsegundos y sigue; la GPU los ejecuta en orden
 * desde la cola del stream. El lector elige el cronómetro (sin sincronizar, con synchronize o con eventos CUDA),
 * añade un .item() por paso, trabajo de CPU entre kernels o quita el calentamiento, y reproduce la animación:
 * ve dónde se para cada cronómetro, cómo se llena la cola y dónde aparecen burbujas en la GPU.
 */

const C_LAUNCH = 'var(--viz-1)';
const C_KERNEL = 'var(--viz-2)';
const C_CPU = 'var(--viz-7)';
const C_WAIT = 'var(--viz-8)';
const C_INIT = 'var(--viz-4)';
const C_EVENT = 'var(--viz-5)';
const C_MEAS = 'var(--viz-3)';

const CLOCKS: { value: Clock; label: string; englishLabel?: string }[] = [
  { value: 'naive', label: 'perf_counter' },
  { value: 'sync', label: '+ synchronize' },
  { value: 'events', label: 'eventos CUDA', englishLabel: 'CUDA events' },
];

const HEAD: Record<Clock, string> = {
  naive: 't0 = time.perf_counter()',
  sync: 'torch.cuda.synchronize(); t0 = time.perf_counter()',
  events: 'ini.record()',
};
const TAIL: Record<Clock, string> = {
  naive: 't = time.perf_counter() - t0',
  sync: 'torch.cuda.synchronize(); t = time.perf_counter() - t0',
  events: 'fin.record(); fin.synchronize()\nt = ini.elapsed_time(fin)',
};
/** el código que corresponde al estado actual de los controles */
function codeFor(clock: Clock, item: boolean, cpuWork: number): string {
  const body = ['    y = f(y)'];
  if (item) body.push('    registro.append(y.item())   # sincroniza');
  if (cpuWork > 0) body.push('    preparar_siguiente()        # trabajo de CPU');
  return [HEAD[clock], 'for _ in range(n):', ...body, TAIL[clock]].join('\n');
}

const FRAMES = 121;
const DEF = { n: 10, gpu: 150, cpuWork: 0, item: false, warm: true, clock: 'naive' as Clock };

export default function AsyncTimingTrap({ locale = 'es' }: { locale?: Locale }) {
  const en = locale === 'en';
  const [n, setN] = useState(DEF.n);
  const [gpuUs, setGpuUs] = useState(DEF.gpu);
  const [cpuWork, setCpuWork] = useState(DEF.cpuWork);
  const [item, setItem] = useState(DEF.item);
  const [warm, setWarm] = useState(DEF.warm);
  const [clock, setClock] = useState<Clock>(DEF.clock);
  const stepper = useStepper(FRAMES, { interval: 45, startAtEnd: true });
  const [ref, W] = useWidth<HTMLDivElement>(680);

  const tl = useMemo(
    () => simulateTimeline({ n, gpu: gpuUs, launch: 10, cpuWork, item, warm, init: 900, syncCost: 30 }),
    [n, gpuUs, cpuWork, item, warm],
  );
  const T = (stepper.step / (FRAMES - 1)) * tl.end;
  const meas = measured(tl, clock);
  const wall = tl.gpuEnd;
  const occupancy = tl.busy / Math.max(1e-9, tl.gpuEnd - tl.evStart);
  const queued = tl.gpu.filter((k, i) => tl.ready[i] <= T && k.t0 > T).length;
  const running = tl.gpu.find((k) => k.t0 <= T && T < k.t1);
  const maxQueue = useMemo(() => {
    let m = 0;
    for (const k of tl.gpu) {
      const at = k.t0;
      m = Math.max(m, tl.gpu.filter((q, i) => tl.ready[i] <= at && q.t0 > at).length + 1);
    }
    return Math.min(m, n);
  }, [tl, n]);

  // geometría
  const PL = 46;
  const PR = 12;
  const iw = Math.max(120, W - PL - PR);
  const X = (t: number) => r2(PL + (t / (tl.end * 1.02)) * iw);
  const yMeas = 18;
  const yCpu = 44;
  const yGpu = 104;
  const LH = 30;
  const yAxis = yGpu + LH + 8;
  const yQ = yAxis + 34;
  const H = yQ + 14;

  const boxColor = (b: Box) =>
    b.kind === 'launch' ? C_LAUNCH : b.kind === 'kernel' ? C_KERNEL : b.kind === 'cpu' ? C_CPU : b.kind === 'wait' ? C_WAIT : b.kind === 'init' ? C_INIT : C_EVENT;

  const drawBox = (b: Box, y: number, key: string, ghost: boolean) => {
    const t1 = ghost ? b.t1 : Math.min(b.t1, T);
    if (!ghost && b.t0 > T) return null;
    const x0 = X(b.t0);
    const w = Math.max(b.kind === 'launch' || b.kind === 'event' ? 1.6 : 0.8, X(t1) - x0);
    const isWait = b.kind === 'wait';
    return (
      <rect
        key={key}
        x={x0}
        y={b.kind === 'launch' || b.kind === 'event' ? y + 3 : y}
        width={r2(w)}
        height={b.kind === 'launch' || b.kind === 'event' ? LH - 6 : LH}
        rx={2}
        fill={isWait ? 'url(#l16-hatch)' : boxColor(b)}
        fillOpacity={ghost ? 0.12 : isWait ? 1 : 0.85}
        stroke={b.kind === 'kernel' && !ghost ? 'var(--viz-surface)' : isWait && !ghost ? C_WAIT : 'none'}
        strokeWidth={b.kind === 'kernel' ? 1 : 1}
      />
    );
  };

  const ticks = useMemo(() => {
    const span = tl.end;
    const raw = span / 5;
    const p = 10 ** Math.floor(Math.log10(raw));
    const step = [1, 2, 5, 10].map((m) => m * p).find((v) => v >= raw) ?? p * 10;
    const out: number[] = [];
    for (let t = 0; t <= span * 1.0001; t += step) out.push(t);
    return out;
  }, [tl.end]);

  // cronómetro: intervalo medido en la fila superior
  const mStart = clock === 'events' ? tl.evStart : 0;
  const mEnd = clock === 'events' ? tl.evEnd : tl.stop[clock];
  const shownEnd = Math.min(mEnd, T);
  const stopped = T >= mEnd;

  const factor = wall / Math.max(1e-9, meas);
  const status = (() => {
    if (clock === 'naive' && !item && cpuWork < gpuUs)
      return { tone: 'warn' as const, text: (en ? `The timer measured queue submission: ${fmtUs(meas)}. The GPU continues working until ${fmtUs(tl.gpuEnd)}, so the actual time is ${factor >= 10 ? Math.round(factor) : factor.toFixed(1)} times the reading.` : `Has medido el encolado: ${fmtUs(meas)}. La GPU sigue trabajando hasta ${fmtUs(tl.gpuEnd)}: el cronómetro marca ${factor >= 10 ? Math.round(factor) : factor.toFixed(1)} veces menos de lo que tarda de verdad.`) };
    if (clock === 'naive' && item) return { tone: 'info' as const, text: (en ? "Each `.item()` makes the CPU wait, so the naive timer is nearly correct. Now the GPU goes idle while the CPU synchronizes, does its work and launches the next kernel. Look at the gaps. Each iteration takes the sum of CPU and GPU time." : 'Cada `.item()` obliga a la CPU a esperar, así que el cronómetro ingenuo casi acierta. Pero ahora la GPU se queda parada mientras la CPU paga la sincronización, hace su trabajo y lanza el siguiente kernel: mira las burbujas. Cada iteración cuesta la suma de CPU y GPU, no el máximo.') };
    if (clock === 'naive') return { tone: 'info' as const, text: (en ? "When there is more CPU than GPU work, the queue never fills and the GPU waits for the CPU. The naive timer is close because the CPU is the bottleneck." : 'Con más trabajo de CPU que de GPU, la cola nunca se llena y la GPU espera a la CPU: el cronómetro ingenuo se acerca a la verdad porque el cuello de botella es la CPU.') };
    if (!warm) return { tone: 'warn' as const, text: (en ? "This is a correct measurement of a cold loop, including lazy initialization on the first call, such as loading modules or cuBLAS setup. Warm up before timing." : 'Medida correcta de un bucle frío: incluye la inicialización perezosa de la primera llamada (cuBLAS, carga de módulos). Calienta antes de medir.') };
    if (clock === 'sync') return { tone: 'good' as const, text: (en ? "The second `synchronize()` waits for the GPU to drain its queue. Synchronization overhead can dominate short intervals, so time a loop with many repeats." : 'Correcto: el segundo `synchronize()` espera a que la GPU vacíe la cola. Incluye el coste de sincronizar, que pesa si el intervalo es corto: repite el bucle muchas veces.') };
    return { tone: 'good' as const, text: (en ? "CUDA events are recorded in the GPU queue. They measure elapsed device time between events, excluding synchronization overhead and CPU scheduling noise." : 'Correcto: los eventos se sellan en la propia cola de la GPU, así que miden tiempo de GPU entre los dos sellos, sin el coste de sincronizar ni el ruido del planificador de la CPU.') };
  })();

  return (
    <Widget locale={locale}
      layout="bottom"
      onReset={() => {
        setN(DEF.n);
        setGpuUs(DEF.gpu);
        setCpuWork(DEF.cpuWork);
        setItem(DEF.item);
        setWarm(DEF.warm);
        setClock(DEF.clock);
        stepper.setPlaying(false);
        stepper.setStep(FRAMES - 1);
      }}
      hint={en ? "Press play and see where the timer stops. Then enable `.item()` and add CPU work between kernels." : "Pulsa reproducir y mira dónde se para el cronómetro. Después activa `.item()` y añade trabajo de CPU entre kernels."}
      controls={
        <>
          {/* envoltorio: evita la regla del kit que hace ocupar dos columnas a Segmented y desborda en móvil */}
          <div style={{ gridColumn: '1 / -1', minWidth: 0 }}>
            <Segmented label={en ? "Timer" : "Cronómetro"} value={clock} options={CLOCKS.map(({ value, label, englishLabel }) => ({ value, label: en && englishLabel ? englishLabel : label }))} onChange={setClock} />
          </div>
          <Player locale={locale} stepper={stepper} label={() => `t = ${fmtUs(T)}`} />
          <Slider label={en ? "Kernels in the loop" : "Kernels en el bucle"} value={n} min={3} max={20} step={1} onChange={setN} format={(v) => String(v)} />
          <Slider label={en ? "Kernel duration" : "Duración de cada kernel"} value={gpuUs} min={10} max={400} step={10} onChange={setGpuUs} format={(v) => `${v} µs`} color={C_KERNEL} />
          <Slider label={en ? "CPU work between kernels" : "Trabajo de CPU entre kernels"} value={cpuWork} min={0} max={300} step={10} onChange={setCpuWork} format={(v) => `${v} µs`} color={C_CPU} />
          <Toggle label={en ? "`.item()` after each kernel" : "`.item()` tras cada kernel"} checked={item} onChange={setItem} color={C_WAIT} />
          <Toggle label={en ? "Warm up before measuring" : "Calentamiento antes de medir"} checked={warm} onChange={setWarm} color={C_INIT} />
        </>
      }
      readouts={
        <>
          <Readout label={en ? "Timer reading" : "Medido por el cronómetro"} value={fmtUs(meas)} emphasis color={C_MEAS} />
          <Readout label={en ? "Time until the GPU finishes" : "Hasta que la GPU termina"} value={fmtUs(wall)} />
          <Readout label={en ? "GPU busy time" : "Trabajo real de la GPU"} value={fmtUs(tl.busy)} />
          <Readout label={en ? "GPU utilization" : "GPU ocupada"} value={`${Math.round(occupancy * 100)} %`} />
          <Readout label={en ? "Kernels queued at t" : "Kernels en cola en t"} value={`${queued}${running ? (en ? " (+1 running)" : ' (+1 en ejecución)') : ''}`} />
          <Readout label={en ? "Maximum queue length" : "Cola máxima"} value={String(maxQueue)} />
          <Callout tone={status.tone}>
            <RichText text={status.text} />
          </Callout>
        </>
      }
    >
      <div ref={ref} style={{ minWidth: 0 }}>
        <svg width={W} height={H} viewBox={`0 0 ${W} ${H}`} style={{ display: 'block', maxWidth: '100%' }} role="img" aria-label={en ? "CPU and GPU timelines showing the interval measured by the timer" : "Líneas de tiempo de la CPU y de la GPU con el intervalo que mide el cronómetro"}>
          <defs>
            <pattern id="l16-hatch" width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
              <rect width="6" height="6" fill={C_WAIT} fillOpacity={0.12} />
              <line x1="0" y1="0" x2="0" y2="6" stroke={C_WAIT} strokeWidth={2} strokeOpacity={0.7} />
            </pattern>
          </defs>
          {/* carriles */}
          <rect x={PL} y={yCpu} width={r2(iw)} height={LH} fill="var(--surface-2)" rx={3} />
          <rect x={PL} y={yGpu} width={r2(iw)} height={LH} fill="var(--surface-2)" rx={3} />
          <text x={PL - 8} y={yCpu + LH / 2 + 4} textAnchor="end" fontSize={12} fontWeight={600} fill="var(--ink-2)">
            CPU
          </text>
          <text x={PL - 8} y={yGpu + LH / 2 + 4} textAnchor="end" fontSize={12} fontWeight={600} fill="var(--ink-2)">
            GPU
          </text>
          {/* rejilla y eje */}
          {ticks.map((t) => (
            <g key={t}>
              <line x1={X(t)} x2={X(t)} y1={yCpu - 4} y2={yAxis} stroke="var(--viz-grid)" strokeWidth={1} />
              <text x={X(t)} y={yAxis + 14} textAnchor={t === 0 ? 'start' : 'middle'} fontSize={10.5} fill="var(--viz-text)" fontFamily="var(--font-mono)">
                {t === 0 ? '0' : fmtUs(t)}
              </text>
            </g>
          ))}
          {/* fantasma de todo el bucle */}
          {tl.cpu.map((b, i) => drawBox(b, yCpu, `gc${i}`, true))}
          {tl.gpu.map((b, i) => drawBox(b, yGpu, `gg${i}`, true))}
          {/* dependencias: del lanzamiento al inicio del kernel */}
          {tl.gpu.map((k, i) =>
            tl.ready[i] <= T ? (
              <line key={`d${i}`} x1={X(tl.ready[i])} y1={yCpu + LH - 3} x2={X(Math.max(tl.ready[i], Math.min(k.t0, T)))} y2={yGpu} stroke={C_LAUNCH} strokeWidth={1} strokeOpacity={0.35} />
            ) : null,
          )}
          {/* lo ya ocurrido */}
          {tl.cpu.map((b, i) => drawBox(b, yCpu, `c${i}`, false))}
          {tl.gpu.map((b, i) => drawBox(b, yGpu, `g${i}`, false))}
          {tl.gpu.map((k, i) =>
            k.t0 <= T && X(k.t1) - X(k.t0) > 18 ? (
              <text key={`k${i}`} x={r2((X(k.t0) + X(Math.min(k.t1, T))) / 2)} y={yGpu + LH / 2 + 4} textAnchor="middle" fontSize={10} fill="var(--ink-inverse)" fontWeight={600} style={{ pointerEvents: 'none' }}>
                {X(Math.min(k.t1, T)) - X(k.t0) > 18 ? `k${i + 1}` : ''}
              </text>
            ) : null,
          )}
          {/* sellos de los eventos en la GPU */}
          {clock === 'events' &&
            [tl.evStart, tl.evEnd].map((t, i) =>
              t <= T ? <path key={`e${i}`} d={`M ${X(t)} ${yGpu - 7} l 5 6 l -5 6 l -5 -6 z`} fill={C_EVENT} stroke="var(--viz-surface)" strokeWidth={1} /> : null,
            )}
          {/* cronómetro */}
          <line x1={X(mStart)} x2={X(mStart)} y1={yMeas - 6} y2={clock === 'events' ? yGpu + LH : yCpu + LH} stroke={C_MEAS} strokeWidth={1.5} />
          {T >= mStart && (
            <>
              <rect x={X(mStart)} y={yMeas - 5} width={r2(Math.max(1, X(shownEnd) - X(mStart)))} height={8} rx={2} fill={C_MEAS} fillOpacity={stopped ? 0.9 : 0.5} />
              {stopped && <line x1={X(mEnd)} x2={X(mEnd)} y1={yMeas - 6} y2={clock === 'events' ? yGpu + LH : yCpu + LH} stroke={C_MEAS} strokeWidth={1.5} />}
              <text
                x={X(shownEnd) + (X(shownEnd) > PL + iw - 120 ? -6 : 6)}
                y={yMeas + 3}
                textAnchor={X(shownEnd) > PL + iw - 120 ? 'end' : 'start'}
                fontSize={11.5}
                fontWeight={600}
                fill="var(--ink)"
                style={{ paintOrder: 'stroke', stroke: 'var(--viz-surface)', strokeWidth: 3 }}
              >
                {stopped ? (en ? `measured: ${fmtUs(meas)}` : `medido: ${fmtUs(meas)}`) : (en ? "measuring…" : 'midiendo…')}
              </text>
            </>
          )}
          {/* fin real de la GPU */}
          <line x1={X(tl.gpuEnd)} x2={X(tl.gpuEnd)} y1={yGpu - 2} y2={yGpu + LH + 6} stroke="var(--ink-2)" strokeWidth={1.25} strokeDasharray="3 3" />
          {/* cabezal */}
          <line x1={X(T)} x2={X(T)} y1={yCpu - 8} y2={yAxis} stroke="var(--ink)" strokeWidth={1} strokeOpacity={0.55} />
          {/* cola del stream */}
          <text x={PL - 8} y={yQ + 4} textAnchor="end" fontSize={10.5} fill="var(--ink-3)">
            {en ? 'queue' : 'cola'}
          </text>
          <text x={PL} y={yQ + 4} fontSize={10.5} fill="var(--ink-3)" fontFamily="var(--font-mono)">
            {String(queued).padStart(2, ' ')}
          </text>
          {Array.from({ length: Math.min(queued, 20) }, (_, i) => (
            <rect key={`q${i}`} x={r2(PL + 22 + i * 9)} y={yQ - 4} width={7} height={9} rx={1.5} fill={C_KERNEL} fillOpacity={0.6} />
          ))}
        </svg>
        <pre lang="es" style={{ margin: '0.35rem 0 0.4rem', padding: '0.45rem 0.6rem', background: 'var(--surface-2)', borderRadius: 6, fontSize: '0.74rem', lineHeight: 1.45, overflowX: 'auto', fontFamily: 'var(--font-mono)', color: 'var(--ink-2)' }}>
          {codeFor(clock, item, cpuWork)}
        </pre>
        <Legend
          items={[
            { label: (en ? "launch a kernel (10 µs)" : 'lanzar un kernel (10 µs)'), color: C_LAUNCH, kind: 'area' },
            { label: (en ? "GPU kernel" : 'kernel en la GPU'), color: C_KERNEL, kind: 'area' },
            { label: (en ? "CPU work" : 'trabajo de CPU'), color: C_CPU, kind: 'area' },
            { label: (en ? "CPU waiting (synchronizing)" : 'CPU esperando (sincroniza)'), color: C_WAIT, kind: 'area' },
            { label: (en ? "first call (initialization)" : 'primera llamada (inicialización)'), color: C_INIT, kind: 'area' },
            { label: (en ? "CUDA event" : 'evento CUDA'), color: C_EVENT, kind: 'dot' },
            { label: (en ? "measured interval" : 'intervalo medido'), color: C_MEAS, kind: 'line' },
          ]}
        />
      </div>
    </Widget>
  );
}
