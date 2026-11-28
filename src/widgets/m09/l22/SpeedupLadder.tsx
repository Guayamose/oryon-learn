import type { Locale } from '@/lib/i18n';
import { useMemo, useState } from 'react';
import { Widget, Segmented, Toggle, Readout, Legend, Callout, RichText, Button, ControlGroup, useWidth, useNarrow, r2, num } from '@/widgets/kit';
import { REF, VERSIONS, SIZES, fmtSec, fmtTick, parseBench, type Bench, type VersionKey } from './lib';

/*
  Interactivo 2 de m09-l22: la escalera de aceleraciones.
  Pregunta: ¿cuánto gana cada forma de ejecutar el mismo kernel (fuerzas de Lennard-Jones por pares, 22 flops por par)
  y cómo cambia el orden con el tamaño del problema?
  Datos: tiempos mínimos de la celda «Laboratorio: el banco de pruebas en ocho versiones» en la ejecución de referencia
  (REF.bench), o los que pegue el lector desde su propia ejecución. Python puro solo se mide hasta N = 1024; para N mayores
  se dibuja extrapolado con el coste por par medido en N = 1024 (modelo t = t_par · N(N − 1)), marcado como tal.
*/

type Metric = 'time' | 'speedup' | 'rate';
const pairs = (N: number) => N * (N - 1);

export default function SpeedupLadder({ locale = 'es' }: { locale?: Locale }) {
  const tr = (es: string, en: string) => locale === 'en' ? en : es;
  const shortName = (name: string) => locale === 'en' ? name.replace('paralelo', 'parallel').replace('datos', 'data') : name;
  const [N, setN] = useState<number>(4096);
  const [metric, setMetric] = useState<Metric>('time');
  const [transfer, setTransfer] = useState(false);
  const [f32, setF32] = useState(false);
  const [sorted, setSorted] = useState(true);
  const [mine, setMine] = useState<Bench | null>(null);
  const [useMine, setUseMine] = useState(false);
  const [draft, setDraft] = useState('');
  const [err, setErr] = useState('');
  const narrow = useNarrow();
  const [ref, w] = useWidth<HTMLDivElement>(620, 280);
  const data: Bench = useMine && mine ? mine : REF.bench;

  const tPy = (n: number): { t: number; extrap: boolean } | null => {
    const d = data[n]?.python;
    if (d) return { t: d, extrap: false };
    const base = data[1024]?.python ?? data[256]?.python;
    const nb = data[1024]?.python ? 1024 : 256;
    return base ? { t: (base / pairs(nb)) * pairs(n), extrap: true } : null;
  };

  const visible: VersionKey[] = useMemo(
    () =>
      VERSIONS.map((v) => v.key).filter((k) => {
        if (k === 'torch_gpu_tr') return transfer;
        if (k === 'torch_gpu') return !transfer;
        if (k === 'torch_gpu32') return f32;
        return true;
      }),
    [transfer, f32],
  );

  const rows = visible
    .map((k) => {
      const meta = VERSIONS.find((v) => v.key === k)!;
      if (k === 'python') {
        const p = tPy(N);
        return p ? { k, meta, t: p.t, extrap: p.extrap } : null;
      }
      const t = data[N]?.[k];
      return t ? { k, meta, t, extrap: false } : null;
    })
    .filter((r): r is NonNullable<typeof r> => !!r);
  if (sorted) rows.sort((a, b) => a.t - b.t);
  const py = tPy(N);
  const val = (t: number) => (metric === 'time' ? t : metric === 'speedup' ? (py ? py.t / t : 1) : pairs(N) / t / 1e6);
  const fmtVal = (t: number) => (metric === 'time' ? fmtSec(t) : metric === 'speedup' ? `${num(val(t), val(t) < 10 ? 1 : 0)}×` : `${num(val(t), val(t) < 10 ? 2 : 0)} M/s`);

  // eje logarítmico común a todas las N para que los cambios se vean como movimientos
  const allT = SIZES.flatMap((n) => Object.values(data[n] ?? {}).filter((x): x is number => typeof x === 'number'));
  const tMin = Math.min(...allT), tMax = Math.max(...allT, ...(SIZES.map((n) => tPy(n)?.t ?? 0)));
  const dom: [number, number] =
    metric === 'time'
      ? [10 ** Math.floor(Math.log10(tMin)), 10 ** Math.ceil(Math.log10(tMax))]
      : metric === 'speedup'
        ? [0.1, 10 ** Math.ceil(Math.log10(Math.max(...rows.map((r) => val(r.t)), 10)))]
        : [10 ** Math.floor(Math.log10(Math.min(...rows.map((r) => val(r.t))))), 10 ** Math.ceil(Math.log10(Math.max(...rows.map((r) => val(r.t)))))];
  const labelW = narrow ? 0 : Math.min(190, 0.32 * w);
  const x0 = labelW + 6, x1 = w - (narrow ? 64 : 78);
  const X = (v: number) => r2(x0 + ((Math.log10(v) - Math.log10(dom[0])) / (Math.log10(dom[1]) - Math.log10(dom[0]))) * (x1 - x0));
  const rowH = narrow ? 36 : 25;
  const top = 22;
  const H = top + rows.length * rowH + 6;
  const ticks: number[] = [];
  const e0 = Math.ceil(Math.log10(dom[0])), e1 = Math.floor(Math.log10(dom[1]));
  const every = (x1 - x0) / Math.max(1, e1 - e0) < 52 ? 2 : 1;
  for (let e = e0; e <= e1; e++) if ((e - e0) % every === 0) ticks.push(10 ** e);

  // segunda vista: tiempo frente a N
  const H2 = narrow ? 220 : 250;
  const m2 = { l: narrow ? 50 : 60, r: 12, t: 10, b: 32 };
  const XN = (n: number) => r2(m2.l + ((Math.log2(n) - 6) / 8) * (w - m2.l - m2.r));
  const tD: [number, number] = [10 ** Math.floor(Math.log10(tMin)), 10 ** Math.ceil(Math.log10(tMax))];
  const YT = (t: number) => r2(m2.t + ((Math.log10(tD[1]) - Math.log10(t)) / (Math.log10(tD[1]) - Math.log10(tD[0]))) * (H2 - m2.t - m2.b));

  const best = rows.reduce((a, b) => (b.t < a.t ? b : a), rows[0]);
  const cpuRows = rows.filter((r) => !r.k.startsWith('torch_gpu'));
  const cpuBest = cpuRows.reduce((a, b) => (b.t < a.t ? b : a), cpuRows[0]);
  const gpu = rows.find((r) => r.k === (transfer ? 'torch_gpu_tr' : 'torch_gpu'));
  const gpu32 = rows.find((r) => r.k === 'torch_gpu32');
  // margen de ruido: en un equipo compartido, diferencias de menos del 20 % entre mínimos no ordenan dos versiones
  const ratio = gpu && cpuBest ? gpu.t / cpuBest.t : 1;
  const tie = ratio > 1 / 1.2 && ratio < 1.2;

  const load = () => {
    const b = parseBench(draft);
    if (!b) {
      setErr(tr("No reconozco el formato: pega la línea «datos del interactivo: {...}» que imprime el laboratorio.", "Format not recognized: paste the “datos del interactivo: {...}” line printed by the lab."));
      return;
    }
    setErr('');
    setMine(b);
    setUseMine(true);
  };

  return (
    <Widget locale={locale}
      onReset={() => {
        setN(4096);
        setMetric('time');
        setTransfer(false);
        setF32(false);
        setSorted(true);
        setUseMine(false);
      }}
      hint={tr("Cambia N y mira cómo se reordenan las barras. Activa la ida y vuelta de datos o float32 en la GPU. Pega tus resultados para compararlos.", "Change N and watch the bars reorder. Enable GPU data round-trip or float32. Paste your results to compare them.")}
      controls={
        <>
          <Segmented label={tr("Partículas N", "Particles N")} value={String(N)} options={SIZES.map((n) => ({ value: String(n), label: String(n) }))} onChange={(v) => setN(Number(v))} />
          <Segmented
            label={tr("Medida", "Metric")}
            value={metric}
            options={[
              { value: 'time', label: tr("tiempo", "time") },
              { value: 'speedup', label: 'vs Python' },
              { value: 'rate', label: tr("pares/s", "pairs/s") },
            ]}
            onChange={setMetric}
          />
          <Toggle label={tr("GPU con ida y vuelta de los datos", "GPU with data round-trip")} checked={transfer} onChange={setTransfer} />
          <Toggle label={tr("Añadir GPU en float32 (otra precisión)", "Add float32 GPU (different precision)")} checked={f32} onChange={setF32} />
          <Toggle label={tr("Ordenar por tiempo", "Sort by time")} checked={sorted} onChange={setSorted} />
          <ControlGroup title={tr("Tus resultados", "Your results")}>
            <textarea
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              placeholder="datos del interactivo: {...}"
              rows={2}
              style={{ width: '100%', minWidth: 0, boxSizing: 'border-box', fontFamily: 'var(--font-mono)', fontSize: 11, background: 'var(--surface)', color: 'var(--ink)', border: '1px solid var(--border)', borderRadius: 6, padding: 6 }}
            />
            <Button onClick={load}>{tr("Cargar", "Load")}</Button>
            {mine && <Toggle label={tr("Mostrar los míos", "Show mine")} checked={useMine} onChange={setUseMine} />}
            {err && <div style={{ fontSize: 12, color: 'var(--viz-8)' }}>{err}</div>}
          </ControlGroup>
        </>
      }
      readouts={
        <>
          <Readout label={tr("Datos", "Data")} value={useMine && mine ? tr("tus resultados", "your results") : tr("ejecución de referencia", "reference run")} />
          <Readout label={tr(`La más rápida: ${best.meta.short}`, `Fastest: ${shortName(best.meta.short)}`)} value={fmtSec(best.t)} emphasis color={best.meta.color} />
          {py && <Readout label={`${tr('Python puro', 'Pure Python')}${py.extrap ? tr(' (extrapolado)', ' (extrapolated)') : ''}`} value={fmtSec(py.t)} />}
          {py && <Readout label={tr("Aceleración máxima frente a Python", "Maximum speedup versus Python")} value={`${num(py.t / best.t, 0)}×`} />}
          {gpu && cpuBest && <Readout label={tr("GPU / mejor CPU", "GPU / best CPU")} value={`${num(ratio, 2)}× ${tr('el tiempo', 'the time')}`} color="var(--viz-5)" />}
        </>
      }
    >
      <div ref={ref} style={{ width: '100%', minWidth: 0 }}>
        <svg width={w} height={H} viewBox={`0 0 ${w} ${H}`} role="img" aria-label={tr("Barras horizontales en escala logarítmica con el tiempo de cada versión del kernel", "Logarithmic horizontal bars showing time for each kernel version")} style={{ display: 'block', fontFamily: 'var(--font-sans)' }}>
          {ticks.map((t) => (
            <g key={t}>
              <line x1={X(t)} x2={X(t)} y1={top - 4} y2={H - 4} stroke="var(--viz-grid)" />
              <text x={X(t)} y={top - 8} textAnchor="middle" fontSize={10.5} fill="var(--viz-text)">
                {metric === 'time' ? fmtTick(t) : metric === 'speedup' ? `${num(t, t < 1 ? 1 : 0)}×` : `${num(t, t < 1 ? 1 : 0)}M`}
              </text>
            </g>
          ))}
          {rows.map((r, i) => {
            const y = top + i * rowH;
            const yb = narrow ? y + 24 : y + rowH / 2;
            const v = val(r.t);
            return (
              <g key={r.k}>
                <text x={narrow ? 2 : labelW} y={narrow ? y + 11 : yb + 4} textAnchor={narrow ? 'start' : 'end'} fontSize={11.5} fill="var(--ink)" fontWeight={r === best ? 700 : 500}>
                  {locale === 'en' ? ({python:'Pure Python', numpy:'Blocked NumPy', numba:'Numba njit', numba_par:'Parallel Numba (8 threads)', cpp:'C++ with pybind11', cpp_omp:'C++ with OpenMP (8 threads)', torch_cpu:'PyTorch CPU (8 threads)', torch_gpu:'PyTorch GPU', torch_gpu_tr:'PyTorch GPU with round-trip', torch_gpu32:'PyTorch GPU float32'} as Record<VersionKey,string>)[r.k] : r.meta.label}
                  {r.extrap ? tr(" (extrapolado)", " (extrapolated)") : ''}
                </text>
                <rect x={x0} y={yb - 7} width={Math.max(2, X(v) - x0)} height={14} rx={3} fill={r.meta.color} opacity={r.extrap ? 0.25 : 0.9} stroke={r.extrap ? r.meta.color : 'none'} strokeDasharray={r.extrap ? '4 3' : undefined} />
                <text x={Math.max(2, X(v)) + 5} y={yb + 4} fontSize={11} fontWeight={600} fill="var(--ink-2)">
                  {fmtVal(r.t)}
                </text>
              </g>
            );
          })}
        </svg>
        <div style={{ fontSize: 12, color: 'var(--ink-2)', margin: '0.6rem 0 0.2rem' }}>{tr("Tiempo frente a N (escala log-log): los cruces son cambios de la mejor opción.", "Time versus N (log–log scale): crossings indicate changes in the best option.")}</div>
        <svg width={w} height={H2} viewBox={`0 0 ${w} ${H2}`} role="img" aria-label={tr("Tiempo de cada versión frente al número de partículas", "Time for each version versus number of particles")} style={{ display: 'block', fontFamily: 'var(--font-sans)' }}>
          {SIZES.map((n) => (
            <g key={n}>
              <line x1={XN(n)} x2={XN(n)} y1={m2.t} y2={H2 - m2.b} stroke={n === N ? 'var(--ink-3)' : 'var(--viz-grid)'} strokeDasharray={n === N ? '4 3' : undefined} />
              <text x={XN(n)} y={H2 - m2.b + 14} textAnchor="middle" fontSize={10.5} fill="var(--viz-text)">{n}</text>
            </g>
          ))}
          {Array.from({ length: Math.round(Math.log10(tD[1] / tD[0])) + 1 }, (_, i) => tD[0] * 10 ** i).filter((_, i) => !narrow || i % 2 === 0).map((t) => (
            <g key={t}>
              <line x1={m2.l} x2={w - m2.r} y1={YT(t)} y2={YT(t)} stroke="var(--viz-grid)" />
              <text x={m2.l - 5} y={YT(t) + 3.5} textAnchor="end" fontSize={10.5} fill="var(--viz-text)">{fmtTick(t)}</text>
            </g>
          ))}
          <text x={r2((m2.l + w - m2.r) / 2)} y={H2 - 3} textAnchor="middle" fontSize={11} fill="var(--viz-text)">{tr("partículas N", "particles N")}</text>
          {visible.map((k) => {
            const meta = VERSIONS.find((v) => v.key === k)!;
            const ptsM = SIZES.map((n) => [n, k === 'python' ? tPy(n) : data[n]?.[k] ? { t: data[n][k] as number, extrap: false } : null] as const).filter(([, p]) => p) as [number, { t: number; extrap: boolean }][];
            if (ptsM.length < 2) return null;
            // tramo medido continuo; el extrapolado (solo Python puro), discontinuo desde el último punto medido
            const meas = ptsM.filter(([, p]) => !p.extrap);
            const lastMeas = meas[meas.length - 1];
            const extra = ptsM.filter(([, p]) => p.extrap);
            const d = meas.map(([n, p], i) => `${i ? 'L' : 'M'}${XN(n)},${YT(p.t)}`).join(' ');
            const dx = extra.length && lastMeas ? [lastMeas, ...extra].map(([n, p], i) => `${i ? 'L' : 'M'}${XN(n)},${YT(p.t)}`).join(' ') : '';
            return (
              <g key={k}>
                <path d={d} fill="none" stroke={meta.color} strokeWidth={2} strokeDasharray={meta.dash} />
                {dx && <path d={dx} fill="none" stroke={meta.color} strokeWidth={1.5} strokeDasharray="5 4" opacity={0.7} />}
                {ptsM.map(([n, p]) => (
                  <circle key={n} cx={XN(n)} cy={YT(p.t)} r={n === N ? 4.5 : 3} fill={p.extrap ? 'var(--surface)' : meta.color} stroke={meta.color} strokeWidth={1.5} />
                ))}
              </g>
            );
          })}
        </svg>
        <Legend items={VERSIONS.filter((v) => visible.includes(v.key)).map((v) => ({ label: shortName(v.short), color: v.color, kind: 'line' as const }))} />
        <Callout tone="info">
          <RichText
            text={
              locale === 'en' ? (gpu && cpuBest ? (tie ? `At N = ${N}, float64 GPU${transfer ? ' (including data round-trip)' : ''} and ${cpuBest.meta.short} tie within measurement noise: ${fmtSec(gpu.t)} versus ${fmtSec(cpuBest.t)}.${gpu32 ? ` Float32 GPU takes ${fmtSec(gpu32.t)} at different precision.` : ''}` : gpu.t > cpuBest.t ? `At N = ${N}, float64 GPU${transfer ? ' (including data round-trip)' : ''} takes ${num(ratio, 1)} times as long as ${cpuBest.meta.short}. ${N <= 1024 ? 'For so little work, fixed launch costs dominate, despite the 256-fold increase in work from N = 64 to N = 1024.' : 'PyTorch eager chains operations on b × N temporaries and is limited by memory traffic.'}${gpu32 ? ` Float32 takes ${fmtSec(gpu32.t)} at different precision.` : ''}` : `At N = ${N}, GPU${transfer ? ' (including data round-trip)' : ''} beats the best CPU version, ${cpuBest.meta.short}: ${fmtSec(gpu.t)} versus ${fmtSec(cpuBest.t)}.`) : 'No GPU data in these results.') :
              gpu && cpuBest
                ? tie
                  ? `Con N = ${N}, la GPU en float64${transfer ? ' (con la ida y vuelta de datos)' : ''} y ${cpuBest.meta.short} empatan dentro del ruido: ${fmtSec(gpu.t)} frente a ${fmtSec(cpuBest.t)}, una diferencia menor que la que se ve entre dos ejecuciones de la misma versión en un equipo compartido.${gpu32 ? ` En float32 la GPU tarda ${fmtSec(gpu32.t)}: otro problema, con otra precisión.` : ''}`
                  : gpu.t > cpuBest.t
                    ? `Con N = ${N}, la GPU en float64${transfer ? ' (con la ida y vuelta de datos)' : ''} tarda ${num(ratio, 1)} veces lo que ${cpuBest.meta.short}. ${N <= 1024 ? 'Con tan poco trabajo, el tiempo es casi todo coste fijo: lanzar una veintena de operaciones desde Python, cada una un kernel (fíjate en que de N = 64 a N = 1024 apenas crece, aunque el trabajo se multiplica por 256).' : 'La versión eager de PyTorch encadena una veintena de operaciones sobre temporales de b × N: está limitada por el tráfico de memoria, no por la aritmética.'}${gpu32 ? ` En float32 tarda ${fmtSec(gpu32.t)}: otro problema, con otra precisión.` : ''}`
                    : `Con N = ${N}, la GPU${transfer ? ' (con la ida y vuelta de datos)' : ''} gana a la mejor versión de CPU, ${cpuBest.meta.short}: ${fmtSec(gpu.t)} frente a ${fmtSec(cpuBest.t)}.`
                : `Sin datos de GPU en estos resultados.`
            }
          />
        </Callout>
      </div>
    </Widget>
  );
}
