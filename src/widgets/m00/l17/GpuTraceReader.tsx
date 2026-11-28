import { useId, useMemo, useState } from 'react';
import { Widget, Segmented, Toggle, Readout, Callout, RichText, Legend } from '@/widgets/kit';
import { simulateTrace, diagnose, fmtMs, num, pct, px, useNarrow, useWidth, LOAD_PER_SAMPLE, type Block, type Regime, type TraceCfg } from './lib';

/*
  Interactivo 3 de m00-l17: leer una traza de entrenamiento.
  Pregunta: ¿por qué la GPU está parada y qué remedio corresponde a cada causa?
  Una traza simplificada, como la que se ve en Perfetto, de ocho pasos de entrenamiento en régimen estacionario: filas de
  los trabajadores del DataLoader, del hilo principal de Python y de la cola de la GPU. El lector aplica remedios
  (trabajadores, tamaño de lote, quitar el .item() de cada paso, compilar) y la traza se recalcula con un simulador de
  eventos discretos: la CPU encola kernels con un coste fijo por lanzamiento, la GPU los ejecuta en orden cuando le llegan
  y cada .item() obliga a la CPU a esperar a que la cola se vacíe. Las lecturas y el diagnóstico salen de la traza.
*/

const BASE: TraceCfg = { workers: 0, batch: 32, item: true, compiled: false };

const KIND_COLOR: Record<Block['kind'], string> = {
  load: 'var(--viz-6)',
  wait: 'var(--ink-3)',
  launch: 'var(--viz-4)',
  sync: 'var(--viz-8)',
  copy: 'var(--viz-2)',
  mm: 'var(--viz-1)',
  ew: 'var(--viz-3)',
  opt: 'var(--viz-7)',
};

const REGIME: Record<Regime, { tone: 'info' | 'good' | 'warn'; title: string; text: (s: string[]) => string }> = {
  data: {
    tone: 'warn',
    title: 'Limitado por los datos',
    text: ([dp, step, serial]) =>
      serial
        ? `El hilo principal carga cada lote (${dp}) antes de lanzar el paso, que dura ${step}: mientras carga, la GPU no tiene nada que hacer. Remedio: trabajadores del DataLoader que carguen en paralelo, o una carga más barata.`
        : `Llega un lote cada ${dp} y el paso dura ${step}: la GPU espera al siguiente lote y sus huecos coinciden con la espera. Remedio: más trabajadores, cargar o decodificar más deprisa, cachear.`,
  },
  overhead: {
    tone: 'warn',
    title: 'Limitado por la sobrecarga',
    text: ([launch, gpu]) => `La CPU tarda ${launch} por paso en ejecutar Python y lanzar kernels; la GPU solo necesita ${gpu} para ejecutarlos. Kernels diminutos y huecos entre ellos. Remedio: menos kernels más grandes (lote mayor, fusión con torch.compile, optimizador fused, CUDA graphs).`,
  },
  sync: {
    tone: 'warn',
    title: 'Serializado por sincronizaciones',
    text: ([sync]) => `Cada .item() hace que la CPU espere ${sync} por paso a que la GPU vacíe la cola, y mientras tanto no encola el paso siguiente: CPU y GPU se turnan en lugar de solaparse. Remedio: acumular en la GPU y leer cada N pasos.`,
  },
  compute: {
    tone: 'good',
    title: 'Limitado por el cómputo',
    text: ([busy]) => `La GPU está ocupada el ${busy} del tiempo y la mayor parte en multiplicaciones de matrices: el hardware trabaja. Lo que queda es hacer menos FLOPs o hacerlos más baratos (TF32, precisión mixta).`,
  },
  memory: {
    tone: 'info',
    title: 'Limitado por el ancho de banda',
    text: ([busy]) => `La GPU está ocupada el ${busy} del tiempo, pero casi la mitad en kernels elementwise que solo leen y escriben memoria. Remedio: fusionarlos (torch.compile) o mover menos bytes (precisión más baja).`,
  },
};

export default function GpuTraceReader({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const english = locale === 'en';
  const translateBlock = (s: string) => english ? s.replace('elementwise fusionado', 'fused elementwise').replace('copia H2D del lote', 'batch H2D copy').replace('optimizador fusionado', 'fused optimizer').replace('optimizador (foreach)', 'optimizer (foreach)').replace(/lote (\d+) \(trabajador (\d+)\)/, 'batch $1 (worker $2)').replace(/carga del lote (\d+) en el hilo principal/, 'load batch $1 on main thread').replace(/espera del lote (\d+)/, 'wait for batch $1').replace(/Python y (\d+) lanzamientos \(paso (\d+)\)/, 'Python and $1 launches (step $2)') : s;
  const [cfg, setCfg] = useState<TraceCfg>(BASE);
  const [gaps, setGaps] = useState(true);
  const [sel, setSel] = useState<Block | null>(null);
  const narrow = useNarrow();
  const [ref, W] = useWidth<HTMLDivElement>(720);
  const pid = useId().replace(/:/g, '');

  const r = useMemo(() => simulateTrace(cfg), [cfg]);
  const base = useMemo(() => simulateTrace(BASE), []);
  const regime = diagnose(r, cfg);
  const set = (p: Partial<TraceCfg>) => {
    setCfg((c) => ({ ...c, ...p }));
    setSel(null);
  };

  // geometría
  const LW = narrow ? 50 : 104;
  const top = 26;
  const rowH = (row: string) => (row.startsWith('GPU') ? 30 : row.startsWith('CPU') ? 26 : 16);
  const gap = 6;
  const ys: Record<string, number> = {};
  let y = top;
  for (const row of r.rows) {
    ys[row] = y;
    y += rowH(row) + gap;
  }
  const H = y + 14;
  const x0 = LW + 4;
  const x1 = W - 8;
  const tMax = r.end * 1.01;
  const sx = (t: number) => px(x0 + ((x1 - x0) * t) / tMax);
  const ticks = niceTicks(tMax, narrow ? 4 : 7);
  const stepW = r.stepMs / tMax * (x1 - x0);

  const label = (row: string) => {
    if (!narrow) return row;
    if (row.startsWith('DataLoader')) return `DL ${row.slice(-1)}`;
    return row.startsWith('CPU') ? 'CPU' : 'GPU';
  };

  const status = REGIME[regime];
  const statusArgs =
    regime === 'data'
      ? [fmtMs(r.dataPeriod), fmtMs(r.stepMs), cfg.workers === 0 ? 'serie' : '']
      : regime === 'overhead'
        ? [fmtMs(r.launchMs), fmtMs(r.gpuMs)]
        : regime === 'sync'
          ? [fmtMs(r.syncMs)]
          : [pct(r.gpuBusy, 0)];
  const englishStatus: Record<Regime, { title: string; text: string }> = {
    data: { title: 'Data-bound', text: cfg.workers === 0 ? `The main thread loads each batch (${statusArgs[0]}) before launching the step (${statusArgs[1]}), leaving the GPU idle. Use parallel DataLoader workers or cheaper loading.` : `A batch arrives every ${statusArgs[0]} while a step takes ${statusArgs[1]}; GPU gaps coincide with waiting. Use more workers, faster loading or decoding, or caching.` },
    overhead: { title: 'Overhead-bound', text: `CPU Python and kernel launches take ${statusArgs[0]} per step; GPU execution takes only ${statusArgs[1]}. Use fewer larger kernels, larger batches, torch.compile fusion, a fused optimizer, or CUDA graphs.` },
    sync: { title: 'Serialized by synchronization', text: `Each .item() makes the CPU wait ${statusArgs[0]} per step for the GPU queue to empty, preventing overlap. Accumulate on the GPU and read every N steps.` },
    compute: { title: 'Compute-bound', text: `The GPU is busy ${statusArgs[0]} of the time, mostly on matrix multiplication. Reduce FLOPs or make them cheaper with TF32 or mixed precision.` },
    memory: { title: 'Bandwidth-bound', text: `The GPU is busy ${statusArgs[0]} of the time, but almost half is spent on elementwise memory traffic. Fuse operations with torch.compile or move fewer bytes using lower precision.` },
  };

  return (
    <Widget
      layout="bottom"
      onReset={() => {
        setCfg(BASE);
        setGaps(true);
        setSel(null);
      }}
      hint={english ? 'Find gaps in the GPU row and their causes above. Apply one remedy at a time: the bottleneck moves.' : 'Busca los huecos de la fila de la GPU y su causa en las filas de encima. Aplica un remedio cada vez: el cuello de botella se desplaza.'}
      controls={
        <>
          <Segmented
            label={english ? 'DataLoader workers' : 'Trabajadores del DataLoader'}
            value={String(cfg.workers) as '0' | '1' | '2' | '4'}
            options={['0', '1', '2', '4'].map((v) => ({ value: v as '0' | '1' | '2' | '4', label: v }))}
            onChange={(v) => set({ workers: Number(v) as TraceCfg['workers'] })}
          />
          <Segmented
            label={english ? 'Batch size' : 'Tamaño del lote'}
            value={String(cfg.batch) as '32' | '128' | '512'}
            options={['32', '128', '512'].map((v) => ({ value: v as '32' | '128' | '512', label: v }))}
            onChange={(v) => set({ batch: Number(v) as TraceCfg['batch'] })}
          />
          <Toggle label={english ? 'perdida.item() each step' : 'perdida.item() en cada paso'} checked={cfg.item} onChange={(v) => set({ item: v })} color="var(--viz-8)" />
          <Toggle label={english ? 'Compile (fuse kernels)' : 'Compilar (fusionar kernels)'} checked={cfg.compiled} onChange={(v) => set({ compiled: v })} color="var(--viz-3)" />
          <Toggle label={english ? 'Highlight GPU gaps' : 'Resaltar huecos de la GPU'} checked={gaps} onChange={setGaps} color="var(--viz-8)" />
        </>
      }
      readouts={
        <>
          <Readout label={english ? 'Time per step' : 'Tiempo por paso'} value={fmtMs(r.stepMs)} emphasis />
          <Readout label={english ? 'Examples per second' : 'Ejemplos por segundo'} value={`${num(r.throughput / 1000, 1)} ${english ? 'thousand' : 'mil'}`} />
          <Readout label={english ? 'Speedup over starting point' : 'Aceleración frente al punto de partida'} value={`×${num(r.throughput / base.throughput, 2)}`} emphasis />
          <Readout label={english ? 'GPU busy' : 'GPU ocupada'} value={pct(r.gpuBusy, 0)} />
          <Readout label={english ? 'CPU: Python and launches per step' : 'CPU: Python y lanzamientos por paso'} value={fmtMs(r.launchMs)} />
          <Readout label={english ? 'GPU: total kernel time per step' : 'GPU: suma de kernels por paso'} value={fmtMs(r.gpuMs)} />
          <Readout label={english ? 'One batch every' : 'Un lote cada'} value={`${fmtMs(r.dataPeriod)}${cfg.workers === 0 ? (english ? ' (on main thread)' : ' (en el hilo principal)') : ''}`} />
          <Readout label={english ? '.item() wait per step' : 'Espera en .item() por paso'} value={cfg.item ? fmtMs(r.syncMs) : (english ? 'no synchronization' : 'sin sincronizar')} />
          <Readout label={english ? 'Kernels per step (median)' : 'Kernels por paso (mediana)'} value={`${r.kernels} (${num(r.kernelMedianUs, 1)} µs)`} />
          {sel && <Readout label={`${english ? 'Selected' : 'Seleccionado'}: ${translateBlock(sel.label)}`} value={fmtMs(sel.t1 - sel.t0)} />}
          <Callout tone={status.tone}>
            <strong>{english ? englishStatus[regime].title : status.title}.</strong> <RichText text={english ? englishStatus[regime].text : status.text(statusArgs)} />
          </Callout>
        </>
      }
    >
      <div ref={ref} style={{ width: '100%', minWidth: 0 }}>
        <svg width={W} height={H} viewBox={`0 0 ${W} ${H}`} role="img" aria-label={english ? 'Simplified trace of eight training steps' : 'Traza simplificada de ocho pasos de entrenamiento'} style={{ display: 'block', fontFamily: 'var(--font-sans)' }}>
          <defs>
            <pattern id={`hatch-${pid}`} width="5" height="5" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
              <rect width="5" height="5" fill="var(--surface-2)" />
              <line x1="0" y1="0" x2="0" y2="5" stroke="var(--ink-3)" strokeWidth="1.6" />
            </pattern>
          </defs>
          {/* eje de tiempo */}
          {ticks.map((t) => (
            <g key={t}>
              <line x1={sx(t)} x2={sx(t)} y1={top - 6} y2={H - 4} stroke="var(--viz-grid)" strokeWidth={1} />
              <text x={sx(t)} y={top - 10} fontSize={11} textAnchor="middle" fill="var(--viz-text)">
                {t === 0 ? '0' : `${num(t, t < 1 ? 1 : 0)} ms`}
              </text>
            </g>
          ))}
          {/* ventana medida y límites de paso (fin de cada paso en la GPU) */}
          {r.stepMarks.map((t, i) =>
            stepW > 34 && i < r.stepMarks.length ? (
              <text key={`s${i}`} x={px(sx(t) + 3)} y={px(ys['GPU (stream 7)'] + rowH('GPU') + 11)} fontSize={9.5} fill="var(--ink-3)">
                {`${english ? 'step' : 'paso'} ${i + 1}`}
              </text>
            ) : null,
          )}
          {/* filas */}
          {r.rows.map((row) => (
            <g key={row}>
              <rect x={x0} y={ys[row]} width={px(x1 - x0)} height={rowH(row)} fill="var(--surface-sunken)" rx={2} />
              <text x={LW} y={px(ys[row] + rowH(row) / 2)} fontSize={narrow ? 10.5 : 11.5} textAnchor="end" dominantBaseline="middle" fill="var(--ink-2)">
                {label(row)}
              </text>
            </g>
          ))}
          {/* huecos de la GPU */}
          {gaps &&
            r.gaps.map(([a, b], i) => (
              <rect key={`g${i}`} x={sx(a)} y={ys['GPU (stream 7)'] - 2} width={Math.max(0.8, px(sx(b) - sx(a)))} height={rowH('GPU') + 4} fill="var(--viz-8)" opacity={0.22} />
            ))}
          {/* bloques */}
          {r.blocks.map((b, i) => {
            const h = rowH(b.row);
            const yy = ys[b.row];
            const w = Math.max(0.7, px(sx(b.t1) - sx(b.t0)));
            const isSel = sel && sel.row === b.row && Math.abs(sel.t0 - b.t0) < 1e-9 && sel.kind === b.kind;
            return (
              <rect
                key={i}
                x={sx(b.t0)}
                y={yy + (b.kind === 'launch' ? 3 : 1)}
                width={w}
                height={h - (b.kind === 'launch' ? 6 : 2)}
                fill={b.kind === 'wait' ? `url(#hatch-${pid})` : KIND_COLOR[b.kind]}
                opacity={b.kind === 'launch' ? 0.85 : 1}
                stroke={isSel ? 'var(--ink)' : 'none'}
                strokeWidth={isSel ? 1.5 : 0}
                style={{ cursor: 'pointer' }}
                onClick={() => setSel(b)}
              >
                <title>{`${translateBlock(b.label)}: ${fmtMs(b.t1 - b.t0)}`}</title>
              </rect>
            );
          })}
          {/* sincronizaciones */}
          {r.syncMarks.map((t, i) => (
            <line key={`y${i}`} x1={sx(t)} x2={sx(t)} y1={ys['CPU (Python)'] - 2} y2={ys['GPU (stream 7)'] + rowH('GPU') + 2} stroke="var(--viz-8)" strokeWidth={1.2} strokeDasharray="3 2" />
          ))}
        </svg>
      </div>
      <div style={{ marginTop: '0.35rem' }}>
        <Legend
          items={[
            { label: english ? 'batch loading' : 'carga de un lote', color: KIND_COLOR.load, kind: 'area' },
            { label: english ? 'batch wait' : 'espera del lote', color: 'var(--ink-3)', kind: 'area' },
            { label: english ? 'Python and launches' : 'Python y lanzamientos', color: KIND_COLOR.launch, kind: 'area' },
            { label: english ? '.item() (synchronizes)' : '.item() (sincroniza)', color: KIND_COLOR.sync, kind: 'dash' },
            ...(gaps ? [{ label: english ? 'GPU gap' : 'hueco de la GPU', color: 'color-mix(in srgb, var(--viz-8) 30%, transparent)', kind: 'area' as const }] : []),
            { label: english ? 'H2D copy' : 'copia H2D', color: KIND_COLOR.copy, kind: 'area' },
            { label: 'matmul', color: KIND_COLOR.mm, kind: 'area' },
            { label: 'elementwise', color: KIND_COLOR.ew, kind: 'area' },
            { label: english ? 'optimizer' : 'optimizador', color: KIND_COLOR.opt, kind: 'area' },
          ]}
        />
      </div>
      <p style={{ margin: '0.3rem 0 0', font: '400 0.78rem/1.4 var(--font-sans)', color: 'var(--ink-3)' }}>
        {english ? `Model: each worker takes ${num(LOAD_PER_SAMPLE * 1000, 0)} µs per example; each kernel costs the CPU ${cfg.compiled ? '12' : '25'} µs to dispatch and launch; the GPU executes the queue in order. Eight steady-state steps are shown.` : `Modelo: cada trabajador tarda ${num(LOAD_PER_SAMPLE * 1000, 0)} µs por ejemplo; cada kernel cuesta a la CPU ${cfg.compiled ? '12' : '25'} µs de despacho y lanzamiento; la GPU ejecuta la cola en orden. Se muestran ocho pasos en régimen estacionario.`}
      </p>
    </Widget>
  );
}

function niceTicks(max: number, count: number): number[] {
  const raw = max / count;
  const p = 10 ** Math.floor(Math.log10(raw));
  const m = raw / p;
  const step = (m < 1.5 ? 1 : m < 3.5 ? 2 : m < 7.5 ? 5 : 10) * p;
  const out: number[] = [];
  for (let t = 0; t <= max + 1e-9; t += step) out.push(Number(t.toFixed(6)));
  return out;
}
