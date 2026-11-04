import { useMemo, useState } from 'react';
import { Legend, Readout, Segmented, Slider, Widget, num, pct, r2, useWidth } from '@/widgets/kit';

type Location = 'cpu' | 'gpu';
type Precision = 'fp32' | 'mixta';
type Batch = { id: number; worker: number; cpuStart: number; cpuEnd: number; gpuStart: number; augEnd: number; gpuEnd: number };

/** Modelo determinista de planificación, con cola ilimitada y lotes consumidos en orden. */
function simulate(workers: number, size: number, location: Location, precision: Precision) {
  const cpuMs = 4 + 0.06 * size + (location === 'cpu' ? 0.08 * size : 0);
  const gpuAugMs = location === 'gpu' ? 0.05 * size : 0;
  const gpuComputeMs = 2 + (precision === 'fp32' ? 0.04 : 0.025) * size;
  const free = Array(workers).fill(0) as number[];
  const batches: Batch[] = [];
  let gpuFree = 0;
  for (let i = 0; i < 12; i++) {
    const worker = i % workers, cpuStart = free[worker], cpuEnd = cpuStart + cpuMs;
    free[worker] = cpuEnd;
    const gpuStart = Math.max(cpuEnd, gpuFree), augEnd = gpuStart + gpuAugMs, gpuEnd = augEnd + gpuComputeMs;
    batches.push({ id: i + 1, worker, cpuStart, cpuEnd, gpuStart, augEnd, gpuEnd });
    gpuFree = gpuEnd;
  }
  const busy = batches.length * (gpuAugMs + gpuComputeMs);
  return { batches, cpuMs, gpuAugMs, gpuComputeMs, total: gpuFree, occupancy: busy / gpuFree, throughput: batches.length * size * 1000 / gpuFree };
}

/** Descubre cómo se solapan preparación y cómputo en un modelo de colas explícito, no en la GPU real. */
export default function GpuTimelinePipeline() {
  const [workers, setWorkers] = useState('1'), [size, setSize] = useState(128);
  const [location, setLocation] = useState<Location>('cpu'), [precision, setPrecision] = useState<Precision>('fp32');
  const [ref, width] = useWidth<HTMLDivElement>(700, 260);
  const n = Number(workers);
  const data = useMemo(() => simulate(n, size, location, precision), [n, size, location, precision]);
  const left = 61, right = 14, top = 20, lane = 27, gpuY = top + n * lane + 13, axisY = gpuY + 42, height = axisY + 42;
  const sx = (time: number) => r2(left + (width - left - right) * time / data.total);
  const bar = (start: number, end: number) => Math.max(0, r2(sx(end) - sx(start)));
  const reset = () => { setWorkers('1'); setSize(128); setLocation('cpu'); setPrecision('fp32'); };

  return <Widget layout="bottom" hint="Añade workers y mueve la aumentación a la GPU: compara los huecos y el ritmo." onReset={reset}
    controls={<><Segmented label="Workers de CPU" value={workers} onChange={setWorkers} options={['1', '2', '4', '8'].map(value => ({ value, label: value }))}/><Slider label="Imágenes por lote" min={32} max={256} step={32} value={size} onChange={setSize} format={v => String(v)}/><Segmented<Location> label="Aumentación" value={location} onChange={setLocation} options={[{ value: 'cpu', label: 'CPU' }, { value: 'gpu', label: 'GPU' }]}/><Segmented<Precision> label="Precisión del cálculo" value={precision} onChange={setPrecision} options={[{ value: 'fp32', label: 'FP32' }, { value: 'mixta', label: 'Mixta' }]}/></>}
    readouts={<><Readout label="GPU ocupada en el modelo" value={pct(data.occupancy)} emphasis/><Readout label="Ritmo del modelo" value={`${num(data.throughput, 0)} imágenes/s`}/><Readout label="Duración de 12 lotes" value={`${num(data.total, 1)} ms`}/></>}>
    <p style={{ fontSize: 'var(--text-sm)', color: 'var(--ink-2)' }}>Doce lotes pasan por preparación en CPU y después por una GPU que ejecuta un lote a la vez. Los huecos de la fila GPU son esperas. La escala y los tiempos son supuestos elegidos para explicar el mecanismo, no mediciones ni predicciones de tu equipo.</p>
    <Legend items={[{ label: 'Preparación en CPU', color: 'var(--viz-1)', kind: 'area' }, { label: 'Aumentación en GPU', color: 'var(--viz-2)', kind: 'area' }, { label: 'Cálculo en GPU', color: 'var(--viz-3)', kind: 'area' }]}/>
    <div ref={ref} style={{ width: '100%', minWidth: 0, marginTop: 10 }}>
      <svg viewBox={`0 0 ${width} ${height}`} width={width} height={height} role="img" aria-label={`Línea temporal simulada con ${n} workers y doce lotes; GPU ocupada ${pct(data.occupancy)}`} style={{ display: 'block', width: '100%', height: 'auto' }}>
        {Array.from({ length: 5 }, (_, i) => {
          const time = data.total * i / 4, x = sx(time);
          return <g key={`tick${i}`}><line x1={x} x2={x} y1={top - 4} y2={axisY} stroke="var(--line)" strokeWidth="1"/><text x={x} y={axisY + 15} fill="var(--ink-2)" fontSize="10" textAnchor={i === 0 ? 'start' : i === 4 ? 'end' : 'middle'}>{num(time, 0)}</text></g>;
        })}
        {Array.from({ length: n }, (_, w) => <g key={`lane${w}`}><text x={left - 8} y={top + w * lane + 14} textAnchor="end" fill="var(--ink-2)" fontSize="11">CPU {w + 1}</text><line x1={left} x2={width - right} y1={top + w * lane + 18} y2={top + w * lane + 18} stroke="var(--line)"/></g>)}
        <text x={left - 8} y={gpuY + 14} textAnchor="end" fill="var(--ink)" fontWeight="600" fontSize="11">GPU</text>
        <line x1={left} x2={width - right} y1={gpuY + 18} y2={gpuY + 18} stroke="var(--line)"/>
        {data.batches.map(batch => <g key={batch.id}>
          <rect x={sx(batch.cpuStart)} y={top + batch.worker * lane} width={bar(batch.cpuStart, batch.cpuEnd)} height="18" rx="2" fill="var(--viz-1)" opacity="0.75"><title>{`Lote ${batch.id}, CPU ${num(batch.cpuStart, 1)} a ${num(batch.cpuEnd, 1)} ms`}</title></rect>
          {batch.augEnd > batch.gpuStart && <rect x={sx(batch.gpuStart)} y={gpuY} width={bar(batch.gpuStart, batch.augEnd)} height="18" fill="var(--viz-2)" opacity="0.85"><title>{`Lote ${batch.id}, aumentación en GPU`}</title></rect>}
          <rect x={sx(batch.augEnd)} y={gpuY} width={bar(batch.augEnd, batch.gpuEnd)} height="18" rx="2" fill="var(--viz-3)" opacity="0.85"><title>{`Lote ${batch.id}, cálculo de ${num(batch.augEnd, 1)} a ${num(batch.gpuEnd, 1)} ms`}</title></rect>
        </g>)}
        <text x={width - right} y={height - 1} textAnchor="end" fill="var(--ink-2)" fontSize="10">tiempo simulado (ms)</text>
      </svg>
    </div>
    <p style={{ fontSize: 'var(--text-xs)', color: 'var(--ink-2)' }}>Para este estado: CPU {num(data.cpuMs, 2)} ms por lote; aumentación en GPU {num(data.gpuAugMs, 2)} ms; cálculo GPU {num(data.gpuComputeMs, 2)} ms. El primer lote introduce tiempo de arranque; en solo doce lotes afecta al porcentaje y al ritmo.</p>
    <details style={{ fontSize: 'var(--text-xs)', color: 'var(--ink-2)' }}><summary style={{ cursor: 'pointer', color: 'var(--ink)', fontWeight: 600 }}>Hipótesis y fórmulas del modelo</summary>
      <p>Para un lote de B imágenes, cada worker necesita 4 + 0.06 B ms de preparación y, si la aumentación se hace en CPU, 0.08 B ms adicionales. En GPU, la aumentación cuesta 0.05 B ms si se elige ese destino. El cálculo cuesta 2 + 0.04 B ms en FP32 o 2 + 0.025 B ms con precisión mixta.</p>
      <p>Los lotes se asignan por turnos a workers independientes, sin límite de cola; cada worker empieza otro lote al acabar el anterior. La GPU respeta el orden de los lotes: comienza cada uno cuando tanto él como la GPU están libres. Ocupación = suma de tiempos GPU dividida por el tiempo hasta el último lote; ritmo = 12 B dividido por ese tiempo. Los coeficientes son didácticos: no modelan transferencias, ancho de banda compartido, memoria, variación aleatoria ni coste de arranque de procesos.</p>
    </details>
  </Widget>;
}
