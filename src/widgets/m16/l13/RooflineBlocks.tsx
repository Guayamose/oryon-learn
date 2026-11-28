import { useId, useState } from 'react';
import { Readout, Select, Widget, num, r2, useNarrow } from '@/widgets/kit';
import measured from './roofline-measured.json';

type Operator = {
  name: string;
  flops: number;
  parameters: number;
  tensor_bytes_proxy: number;
  flops_per_proxy_byte: number;
  gpu_seconds_median: number;
  host_seconds_median: number;
  effective_flops_per_second: number;
};

export type RooflineData = {
  protocol: {
    device: string;
    dtype: string;
    input_shape: number[];
    repeats: number;
    rounds: number;
    cudnn_allow_tf32: boolean;
  };
  operators: Operator[];
  references: {
    copy: { logical_bytes_per_second: number; gpu_seconds_median: number; logical_bytes: number };
    gemm: { effective_flops_per_second: number; gpu_seconds_median: number; nominal_flops: number; matmul_allow_tf32: boolean };
  };
};

const names: Record<string, string> = {
  dense3: 'Convolución densa 3×3',
  depthwise3: 'Convolución en profundidad 3×3',
  pointwise1: 'Convolución 1×1',
  se: 'Squeeze-and-Excitation',
};

const symbols: Record<string, string> = { dense3: 'D', depthwise3: 'P', pointwise1: '1', se: 'S' };

function decadeTicks(min: number, max: number): number[] {
  const ticks: number[] = [];
  for (let exp = Math.ceil(Math.log10(min)); exp <= Math.floor(Math.log10(max)); exp += 1) {
    ticks.push(10 ** exp);
  }
  return ticks;
}

function formatTick(value: number): string {
  if (value < 0.01 || value >= 1000) return `10^${Math.round(Math.log10(value))}`;
  return num(value, value < 1 ? Math.ceil(-Math.log10(value)) : 0);
}

const data: RooflineData = measured;

export default function RooflineBlocks({locale='es'}:{locale?:'es'|'en'}) {
  const en=locale==='en';
  const englishNames: Record<string,string> = {dense3:"Dense 3×3 convolution", depthwise3:"Depthwise 3×3 convolution", pointwise1:"1×1 convolution", se:"Squeeze-and-Excitation"};
  const displayNames = en ? englishNames : names;
  const narrow = useNarrow();
  const titleId = useId();
  const [selectedName, setSelectedName] = useState(data.operators[0].name);
  const selected = data.operators.find((item) => item.name === selectedName) ?? data.operators[0];
  const width = narrow ? 400 : 680;
  const height = narrow ? 360 : 380;
  const left = 65;
  const right = 28;
  const top = 24;
  const bottom = 48;
  const plotW = width - left - right;
  const plotH = height - top - bottom;
  const xs = data.operators.map((item) => item.flops_per_proxy_byte);
  const ys = data.operators.map((item) => item.effective_flops_per_second / 1e9);
  const copyGB = data.references.copy.logical_bytes_per_second / 1e9;
  const gemmGF = data.references.gemm.effective_flops_per_second / 1e9;
  const xMin = Math.min(...xs) / 2;
  const xMax = Math.max(...xs) * 2;
  const yMin = Math.min(...ys, copyGB * xMin, gemmGF) / 1.5;
  const yMax = Math.max(...ys, copyGB * xMax, gemmGF) * 1.5;
  const xPos = (value: number) => r2(left + plotW * (Math.log10(value) - Math.log10(xMin)) / (Math.log10(xMax) - Math.log10(xMin)));
  const yPos = (value: number) => r2(top + plotH * (Math.log10(yMax) - Math.log10(value)) / (Math.log10(yMax) - Math.log10(yMin)));
  const xTicks = decadeTicks(xMin, xMax);
  const yTicks = decadeTicks(yMin, yMax);
  const fontSize = narrow ? 16 : 14;

  return (
    <Widget layout="bottom" ariaLabel={en?"Measured operators and kernel references":"Operadores medidos y referencias de kernels"}
      hint={en?"Choose an operator or select its point with the keyboard.":"Elige un operador o selecciona su punto con el teclado."}
      onReset={() => setSelectedName(data.operators[0].name)}
      controls={<Select label={en?"Operator":"Operador"} value={selectedName} onChange={setSelectedName}
        options={data.operators.map((item) => ({ value: item.name, label: displayNames[item.name] ?? item.name }))} />}
      readouts={<>
        <Readout label={en?"Nominal FLOPs":"FLOPs nominales"} value={`${num(selected.flops / 1e6, 2)} M`} emphasis />
        <Readout label={en?"Parameters":"Parámetros"} value={num(selected.parameters, 0)} />
        <Readout label={en?"Sum of sizes":"Suma de tamaños"} value={`${num(selected.tensor_bytes_proxy / 1024 ** 2, 2)} MiB`} />
        <Readout label={en?"CUDA median":"Mediana CUDA"} value={`${num(selected.gpu_seconds_median * 1000, 3)} ms`} />
        <Readout label={en?"Nominal throughput":"Rendimiento nominal"} value={`${num(selected.effective_flops_per_second / 1e9, 2)} GFLOPs/s`} />
      </>}>
      <div>
        <strong id={titleId}>{en?"Measured operators and kernel references":"Operadores medidos y referencias de kernels"}</strong>
        <p style={{ color: 'var(--ink-2)', fontSize: 'var(--text-sm)' }}>{en?"Choose a point to inspect its measurements. The axes are logarithmic.":"Elige un punto para inspeccionar sus medidas. Los ejes son logarítmicos."}</p>
      </div>

      <svg viewBox={`0 0 ${width} ${height}`} width="100%" role="img"
        aria-label={en?"Nominal throughput versus FLOPs divided by tensor size, with copy and GEMM references":"Rendimiento nominal frente a cociente de FLOPs y tamaño de tensores, con referencias de copia y GEMM"}>
        {xTicks.map((tick) => (
          <g key={`x-${tick}`}>
            <line x1={xPos(tick)} x2={xPos(tick)} y1={top} y2={top + plotH}
              stroke="var(--line)" vectorEffect="non-scaling-stroke" />
            <text x={xPos(tick)} y={top + plotH + 20} textAnchor="middle" fill="var(--ink-2)" fontSize={fontSize}>
              {formatTick(tick)}
            </text>
          </g>
        ))}
        {yTicks.map((tick) => (
          <g key={`y-${tick}`}>
            <line x1={left} x2={left + plotW} y1={yPos(tick)} y2={yPos(tick)}
              stroke="var(--line)" vectorEffect="non-scaling-stroke" />
            <text x={left - 8} y={r2(yPos(tick) + 4)} textAnchor="end" fill="var(--ink-2)" fontSize={fontSize}>
              {formatTick(tick)}
            </text>
          </g>
        ))}
        <line x1={left} x2={left + plotW} y1={top + plotH} y2={top + plotH}
          stroke="var(--ink-2)" vectorEffect="non-scaling-stroke" />
        <line x1={left} x2={left} y1={top} y2={top + plotH}
          stroke="var(--ink-2)" vectorEffect="non-scaling-stroke" />
        <line x1={xPos(xMin)} y1={yPos(copyGB * xMin)} x2={xPos(xMax)} y2={yPos(copyGB * xMax)}
          stroke="var(--viz-2)" strokeDasharray="7 5" vectorEffect="non-scaling-stroke" />
        <line x1={xPos(xMin)} y1={yPos(gemmGF)} x2={xPos(xMax)} y2={yPos(gemmGF)}
          stroke="var(--viz-3)" strokeDasharray="2 5" vectorEffect="non-scaling-stroke" />
        {data.operators.map((item) => {
          const x = xPos(item.flops_per_proxy_byte);
          const y = yPos(item.effective_flops_per_second / 1e9);
          const active = item.name === selected.name;
          const label = displayNames[item.name] ?? item.name;
          return (
            <g key={item.name} role="button" tabIndex={0} aria-label={`${en ? "Select" : "Seleccionar"} ${label}`}
              onClick={() => setSelectedName(item.name)}
              onKeyDown={(event) => {
                if (event.key === 'Enter' || event.key === ' ') {
                  event.preventDefault();
                  setSelectedName(item.name);
                }
              }} style={{ cursor: 'pointer' }}>
              <title>{label}</title>
              <circle cx={x} cy={y} r={active ? 8 : 6} fill="var(--surface)" stroke="var(--viz-1)"
                strokeWidth={active ? 3 : 1.5} vectorEffect="non-scaling-stroke" />
              <text x={r2(x + 10)} y={r2(y - 8)} fill="var(--ink)" fontSize={fontSize} fontWeight="bold">
                {symbols[item.name] ?? '?'}
              </text>
            </g>
          );
        })}
        <text x={r2(left + plotW / 2)} y={height - 6} textAnchor="middle" fill="var(--ink-2)" fontSize={fontSize}>
          {en ? "FLOPs / proxy size byte" : "FLOPs / byte de tamaño proxy"}
        </text>
      </svg>

      <div style={{ fontSize: 'var(--text-sm)', color: 'var(--ink-2)' }}>
        <p>{en ? <>Vertical axis: nominal GFLOPs per second. The dashed diagonal uses the logical copy rate; the dotted horizontal line uses GEMM.</> : <>Eje vertical: GFLOPs nominales por segundo. La diagonal discontinua usa la tasa lógica de copia; la horizontal punteada usa el GEMM.</>}</p>
        <p>{en ? <>On {data.protocol.device}, with {data.protocol.dtype} and input {data.protocol.input_shape.join(" × ")}, copy achieved {num(copyGB, 2)} logical GB/s and GEMM {num(gemmGF, 2)} nominal GFLOPs/s. These are references for those operations, not universal maxima. TF32 in cuDNN: {data.protocol.cudnn_allow_tf32 ? "enabled" : "disabled"}; in GEMM: {data.references.gemm.matmul_allow_tf32 ? "enabled" : "disabled"}.</> : <>En {data.protocol.device}, con {data.protocol.dtype} y entrada {data.protocol.input_shape.join(' × ')}, la copia obtuvo {num(copyGB, 2)} GB/s lógicos y el GEMM {num(gemmGF, 2)} GFLOPs/s nominales. Son referencias de esas operaciones, no máximos universales. TF32 en cuDNN: {data.protocol.cudnn_allow_tf32 ? 'permitido' : 'desactivado'}; en GEMM: {data.references.gemm.matmul_allow_tf32 ? 'permitido' : 'desactivado'}.</>}</p>
        <p>{en ? <>The median of {data.protocol.rounds} rounds of {data.protocol.repeats} iterations is shown, measured with CUDA events after warming up the operators. Execution and latency depend on system load.</> : <>Se muestra la mediana de {data.protocol.rounds} rondas de {data.protocol.repeats} iteraciones, medidas con eventos CUDA tras calentar los operadores. La ejecución y la latencia dependen de la carga del equipo.</>}</p>
        <p>{en ? <>The bytes for each point add input, parameter and output sizes. They do not measure DRAM traffic and are not a universal bound. The diagonal combines that copy reference with a proxy ratio; this chart cannot determine whether a block is memory-bound.</> : <>Los bytes de cada punto suman tamaños de entrada, parámetros y salida. No miden tráfico de DRAM ni son una cota universal. La diagonal combina esa referencia de copia con un cociente proxy; este gráfico no permite determinar si un bloque está limitado por memoria.</>}</p>
      </div>
    </Widget>
  );
}
