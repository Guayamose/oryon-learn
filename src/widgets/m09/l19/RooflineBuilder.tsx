import type { Locale } from '@/lib/i18n';
import { useMemo, useState } from 'react';
import { Widget, Slider, Segmented, Toggle, Readout, Legend, Callout, RichText, ControlGroup, useWidth, useNarrow, r2, num } from '@/widgets/kit';
import { REF } from './lib';

/*
  Interactivo 3 de m09-l19: constructor de rooflines.
  Pregunta: con dos números de la máquina (pico de cómputo P y ancho de banda B), ¿qué rendimiento puede alcanzar
  cada kernel y qué lo limita?
  El roofline P(I) = min(P, I·B) en escala log-log. Las máquinas «CPU» y «GPU» usan los picos y anchos de banda
  medidos en la ejecución de referencia del laboratorio; «Personalizada» deja fijar P y B. Los kernels se colocan
  según su intensidad aritmética, que depende del tipo de dato y de si las escrituras traen antes la línea
  (write-allocate, lo normal en CPU x86). El matmul se desplaza con n y cruza del techo de memoria al de cómputo.
  Con la CPU en float64 se superponen los kernels medidos en el laboratorio.
*/

type Machine = 'cpu' | 'gpu' | 'custom';
type DType = 'float64' | 'float32' | 'float16';
type KernelKey = 'triad' | 'dot' | 'matvec' | 'stencil' | 'softmax' | 'matmul';

const BYTES: Record<DType, number> = { float64: 8, float32: 4, float16: 2 };
const KERNELS: Record<KernelKey, { label: string; short: string; f: (n: number) => number; R: (n: number) => number; W: (n: number) => number }> = {
  triad: { label: 'Triad a = b + q·c', short: 'triad', f: () => 2, R: () => 2, W: () => 1 },
  dot: { label: 'Producto escalar', short: 'dot', f: () => 2, R: () => 2, W: () => 0 },
  matvec: { label: 'Matriz por vector', short: 'matvec', f: () => 2, R: () => 1, W: () => 0 },
  stencil: { label: 'Stencil de 5 puntos', short: 'stencil', f: () => 6, R: () => 1, W: () => 1 },
  softmax: { label: 'Softmax fusionado', short: 'softmax', f: () => 5, R: () => 1, W: () => 1 },
  matmul: { label: 'Matmul n × n', short: 'matmul', f: (n) => 2 * n ** 3, R: (n) => 2 * n * n, W: (n) => n * n },
};
const KEYS = Object.keys(KERNELS) as KernelKey[];

const IMIN = 1 / 32;
const IMAX = 4096;

export default function RooflineBuilder({ locale = 'es' }: { locale?: Locale }) {
  const tr = (es: string, en: string) => locale === 'en' ? en : es;
  const kernelLabel = (k: KernelKey) => locale === 'en' ? ({ triad: 'Triad a = b + q·c', dot: 'Dot product', matvec: 'Matrix-vector product', stencil: '5-point stencil', softmax: 'Fused softmax', matmul: 'Matmul n × n' })[k] : KERNELS[k].label;
  const [machine, setMachine] = useState<Machine>('cpu');
  const [dtype, setDtype] = useState<DType>('float64');
  const [wa, setWa] = useState(true);
  const [logP, setLogP] = useState(3);
  const [logB, setLogB] = useState(2);
  const [kernel, setKernel] = useState<KernelKey>('matmul');
  const [log2n, setLog2n] = useState(5);
  const [showMeasured, setShowMeasured] = useState(true);
  const narrow = useNarrow();
  const [ref, w] = useWidth<HTMLDivElement>(620, 280);

  const n = 2 ** log2n;
  const s = BYTES[dtype];
  const P = machine === 'custom' ? 10 ** logP : machine === 'cpu' ? REF.cpu.peak[dtype] : REF.gpu.peak[dtype];
  const B = machine === 'custom' ? 10 ** logB : machine === 'cpu' ? REF.cpu.B : REF.gpu.B;
  const ridge = P / B;
  const intensity = (k: KernelKey) => {
    const K = KERNELS[k];
    return K.f(n) / (s * (K.R(n) + K.W(n) * (wa ? 2 : 1)));
  };
  const attain = (I: number) => Math.min(P, I * B);

  // ejes: I en [1/32, 4096] y rendimiento en cuatro décadas y media por debajo del pico
  const yHi = 10 ** Math.ceil(Math.log10(P * 2.5));
  const yLo = yHi / 10 ** 5;
  const H = narrow ? 300 : 360;
  const m = { l: narrow ? 46 : 58, r: 12, t: 14, b: 40 };
  const X = (I: number) => r2(m.l + ((Math.log2(I) - Math.log2(IMIN)) / (Math.log2(IMAX) - Math.log2(IMIN))) * (w - m.l - m.r));
  const Y = (p: number) => r2(H - m.b - ((Math.log10(p) - Math.log10(yLo)) / (Math.log10(yHi) - Math.log10(yLo))) * (H - m.t - m.b));
  const xTicks = [-5, -3, -1, 1, 3, 5, 7, 9, 11].map((e) => 2 ** e);
  const yTicks = useMemo(() => Array.from({ length: 6 }, (_, i) => yLo * 10 ** i), [yLo]);
  const fmtI = (I: number) => (I >= 1 ? num(I, 0) : `1/${num(1 / I, 0)}`);
  const fmtP = (p: number) => (p >= 1000 ? `${num(p / 1000, p >= 1e4 ? 0 : 1)} T` : p >= 1 ? num(p, 0) : num(p, 2));

  const roofPts = [
    [IMIN, attain(IMIN)],
    [Math.min(Math.max(ridge, IMIN), IMAX), attain(Math.min(Math.max(ridge, IMIN), IMAX))],
    [IMAX, attain(IMAX)],
  ] as [number, number][];
  const roofPath = roofPts.map(([I, p], i) => `${i ? 'L' : 'M'}${X(I)},${Y(p)}`).join(' ');
  const areaPath = `${roofPath} L${X(IMAX)},${Y(yLo)} L${X(IMIN)},${Y(yLo)} Z`;

  // etiquetas: los kernels con la misma intensidad comparten etiqueta, y las vecinas se alternan arriba y abajo
  const labelGroups: { I: number; keys: KernelKey[]; below: boolean }[] = [];
  for (const o of KEYS.map((k) => ({ k, I: intensity(k) }))
    .filter((o) => o.I >= IMIN && o.I <= IMAX)
    .sort((a, b) => a.I - b.I)) {
    const g = labelGroups[labelGroups.length - 1];
    if (g && Math.abs(Math.log2(o.I / g.I)) < 0.05) g.keys.push(o.k);
    else labelGroups.push({ I: o.I, keys: [o.k], below: !!g && Math.log2(o.I / g.I) < 1.6 && !g.below });
  }

  const Isel = intensity(kernel);
  const memBound = Isel < ridge;
  const Ksel = KERNELS[kernel];
  const W = Ksel.f(n);
  const Q = s * (Ksel.R(n) + Ksel.W(n) * (wa ? 2 : 1));
  const measured = machine === 'cpu' && dtype === 'float64' && wa && showMeasured ? REF.cpu.kernels : [];

  const pickMachine = (mm: Machine) => {
    setMachine(mm);
    setWa(mm === 'cpu');
    if (mm === 'cpu' && dtype === 'float16') setDtype('float32');
    if (mm === 'custom') {
      setLogP(Math.log10(P));
      setLogB(Math.log10(B));
    }
  };

  return (
    <Widget locale={locale}
      onReset={() => {
        setMachine('cpu');
        setDtype('float64');
        setWa(true);
        setKernel('matmul');
        setLog2n(5);
        setShowMeasured(true);
      }}
      hint={tr("Elige máquina, tipo de dato y kernel. Con el matmul, sube n y mira cómo cruza el punto de equilibrio.", "Choose a machine, data type and kernel. With matmul, raise n and watch it cross the balance point.")}
      controls={
        <>
          <Segmented
            label={tr("Máquina", "Machine")}
            value={machine}
            options={[
              { value: 'cpu', label: 'CPU' },
              { value: 'gpu', label: 'GPU' },
              { value: 'custom', label: tr("Propia", "Custom") },
            ]}
            onChange={pickMachine}
          />
          <Segmented
            label={tr("Tipo de dato", "Data type")}
            value={dtype}
            options={(machine === 'cpu' ? (['float64', 'float32'] as DType[]) : (['float64', 'float32', 'float16'] as DType[])).map((d) => ({ value: d, label: d }))}
            onChange={setDtype}
          />
          {machine === 'custom' && (
            <ControlGroup title={tr("Techos", "Ceilings")}>
              <Slider label={tr("Pico de cómputo $P$", "Compute peak $P$")} value={logP} min={0} max={5} step={0.01} onChange={setLogP} format={(x) => fmtFlops(10 ** x)} color="var(--viz-2)" />
              <Slider label={tr("Ancho de banda $B$", "Bandwidth $B$")} value={logB} min={0} max={3.5} step={0.01} onChange={setLogB} format={(x) => `${num(10 ** x, 10 ** x < 10 ? 1 : 0)} GB/s`} color="var(--viz-1)" />
            </ControlGroup>
          )}
          <Toggle label={tr("Las escrituras traen antes la línea (CPU)", "Writes first fetch the line (CPU)")} checked={wa} onChange={setWa} />
          <Segmented
            label="Kernel"
            value={kernel}
            options={KEYS.map((k) => ({ value: k, label: KERNELS[k].short }))}
            onChange={setKernel}
          />
          <Slider label={tr("Tamaño del matmul $n$", "Matmul size $n$")} value={log2n} min={2} max={14} step={1} onChange={(x) => { setLog2n(x); setKernel('matmul'); }} format={(x) => `${2 ** x}`} />
          {machine === 'cpu' && dtype === 'float64' && wa && <Toggle label={tr("Kernels medidos en el laboratorio", "Kernels measured in the lab")} checked={showMeasured} onChange={setShowMeasured} />}
        </>
      }
      readouts={
        <>
          <Readout label={tr("Pico $P$", "Peak $P$")} value={fmtFlops(P)} color="var(--viz-2)" />
          <Readout label={tr("Ancho de banda $B$", "Bandwidth $B$")} value={`${num(B, 0)} GB/s`} color="var(--viz-1)" />
          <Readout label={tr("Punto de equilibrio $P/B$", "Balance point $P/B$")} value={`${num(ridge, ridge < 10 ? 2 : 1)} flops/B`} />
          <Readout label={`${tr('Intensidad de', 'Intensity of')} ${Ksel.short}${kernel === 'matmul' ? ` (n = ${n})` : ''}`} value={`${num(Isel, Isel < 1 ? 3 : 1)} flops/B`} emphasis />
          <Readout label={tr("Techo para ese kernel", "Ceiling for this kernel")} value={`${num(attain(Isel), attain(Isel) < 10 ? 2 : 0)} GFLOP/s`} />
          {kernel === 'matmul' && <Readout label={tr("Tiempo mínimo $\\max(W/P,\\ Q/B)$", "Minimum time $\\max(W/P,\\ Q/B)$")} value={fmtSec(Math.max(W / (P * 1e9), Q / (B * 1e9)))} />}
        </>
      }
    >
      <div ref={ref} style={{ width: '100%', minWidth: 0 }}>
        <svg width={w} height={H} viewBox={`0 0 ${w} ${H}`} role="img" aria-label={tr("Modelo roofline en escala logarítmica con los kernels colocados según su intensidad aritmética", "Log-scale roofline model with kernels placed by arithmetic intensity")} style={{ display: 'block', fontFamily: 'var(--font-sans)' }}>
          {xTicks.map((I) => (
            <g key={`x${I}`}>
              <line x1={X(I)} x2={X(I)} y1={m.t} y2={H - m.b} stroke="var(--viz-grid)" />
              <text x={X(I)} y={H - m.b + 15} textAnchor="middle" fontSize={10.5} fill="var(--viz-text)">{fmtI(I)}</text>
            </g>
          ))}
          {yTicks.map((p) => (
            <g key={`y${p}`}>
              <line x1={m.l} x2={w - m.r} y1={Y(p)} y2={Y(p)} stroke="var(--viz-grid)" />
              <text x={m.l - 6} y={Y(p) + 3.5} textAnchor="end" fontSize={10.5} fill="var(--viz-text)">{fmtP(p)}</text>
            </g>
          ))}
          <text x={r2((m.l + w - m.r) / 2)} y={H - 6} textAnchor="middle" fontSize={11} fill="var(--viz-text)">{tr("intensidad aritmética I (flops por byte de DRAM)", "arithmetic intensity I (FLOPs per DRAM byte)")}</text>
          <text transform={`translate(12, ${r2((m.t + H - m.b) / 2)}) rotate(-90)`} textAnchor="middle" fontSize={11} fill="var(--viz-text)">GFLOP/s</text>
          <path d={areaPath} fill="var(--viz-1)" fillOpacity={0.07} />
          <line x1={X(roofPts[0][0])} y1={Y(roofPts[0][1])} x2={X(roofPts[1][0])} y2={Y(roofPts[1][1])} stroke="var(--viz-1)" strokeWidth={3} />
          <line x1={X(roofPts[1][0])} y1={Y(roofPts[1][1])} x2={X(roofPts[2][0])} y2={Y(roofPts[2][1])} stroke="var(--viz-2)" strokeWidth={3} />
          {ridge > IMIN && ridge < IMAX && (
            <g>
              <line x1={X(ridge)} x2={X(ridge)} y1={Y(P)} y2={H - m.b} stroke="var(--ink-3)" strokeDasharray="4 4" />
              <text x={X(ridge) + 5} y={H - m.b - 6} fontSize={10.5} fill="var(--ink-2)">{`P/B = ${num(ridge, ridge < 10 ? 1 : 0)}`}</text>
            </g>
          )}
          {measured.map(([name, I, p]) => (
            <g key={`m${name}`}>
              <rect x={X(I) - 4.5} y={Y(p) - 4.5} width={9} height={9} fill="var(--surface)" stroke="var(--viz-5)" strokeWidth={2} transform={`rotate(45 ${X(I)} ${Y(p)})`} />
              {!narrow && (
                <text x={X(I) + 8} y={Y(p) + 13} fontSize={9.5} fill="var(--viz-5)">{name}</text>
              )}
            </g>
          ))}
          {KEYS.map((k) => {
            const I = intensity(k);
            if (I < IMIN || I > IMAX) return null;
            const p = attain(I);
            const sel = k === kernel;
            const color = I < ridge ? 'var(--viz-1)' : 'var(--viz-2)';
            return (
              <g key={k} onClick={() => setKernel(k)} style={{ cursor: 'pointer' }}>
                {sel && <line x1={X(I)} x2={X(I)} y1={Y(p)} y2={H - m.b} stroke={color} strokeDasharray="2 3" />}
                <circle cx={X(I)} cy={Y(p)} r={sel ? 7 : 5} fill={color} stroke="var(--surface)" strokeWidth={1.5} />
              </g>
            );
          })}
          {labelGroups.map((g, gi) => {
            const sel = g.keys.includes(kernel);
            if (narrow && !sel) return null;
            const p = attain(g.I);
            const text = g.keys.map((k) => (k === 'matmul' ? `matmul ${n}` : KERNELS[k].short)).join(', ');
            return (
              <text key={`lab${gi}`} x={g.below ? X(g.I) + 8 : X(g.I) - 4} y={g.below ? Y(p) + 17 : Y(p) - 11} textAnchor={g.below ? 'start' : 'end'} fontSize={sel ? 12 : 10.5} fontWeight={sel ? 700 : 500} fill="var(--ink)" pointerEvents="none">
                {text}
              </text>
            );
          })}
        </svg>
      </div>
      <div style={{ marginTop: '0.35rem' }}>
        <Legend
          items={[
            { label: tr('techo de memoria $I \\cdot B$', 'memory ceiling $I \\cdot B$'), color: 'var(--viz-1)', kind: 'line' },
            { label: tr("techo de cómputo $P$", "compute ceiling $P$"), color: 'var(--viz-2)', kind: 'line' },
            ...(measured.length ? [{ label: tr("medido en el laboratorio (CPU, float64)", "measured in the lab (CPU, float64)"), color: 'var(--viz-5)', kind: 'dot' as const }] : []),
          ]}
        />
      </div>
      <Callout tone={memBound ? 'warn' : 'good'}>
        <RichText
          text={
            locale === 'en' ? (memBound ? `${kernelLabel(kernel)} performs ${num(Isel, Isel < 1 ? 3 : 1)} FLOPs per byte, below the balance point: it is memory-bound and reaches at most ${num((100 * Isel * B) / P, 1)}% of peak compute.` : `${kernelLabel(kernel)} performs ${num(Isel, 1)} FLOPs per byte, above the balance point: compute is the ceiling and memory is no longer the bottleneck.`) : memBound
              ? `${Ksel.label} hace ${num(Isel, Isel < 1 ? 3 : 1)} flops por byte, menos que el punto de equilibrio: está limitado por la memoria y como mucho llega al ${num((100 * Isel * B) / P, 1)} % del pico de cómputo.`
              : `${Ksel.label} hace ${num(Isel, 1)} flops por byte, más que el punto de equilibrio: el techo es el de cómputo y la memoria deja de ser el cuello de botella.`
          }
        />
      </Callout>
    </Widget>
  );
}

function fmtFlops(p: number) {
  return p >= 1000 ? `${num(p / 1000, p >= 1e4 ? 1 : 2)} TFLOP/s` : `${num(p, p < 10 ? 1 : 0)} GFLOP/s`;
}

function fmtSec(t: number) {
  if (t < 1e-6) return `${num(t * 1e9, 1)} ns`;
  if (t < 1e-3) return `${num(t * 1e6, 1)} µs`;
  if (t < 1) return `${num(t * 1e3, 1)} ms`;
  return `${num(t, 2)} s`;
}
