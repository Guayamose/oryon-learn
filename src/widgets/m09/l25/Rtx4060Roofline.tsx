import { useState } from 'react';
import { Widget, Segmented, Toggle, Readout, Legend, Callout, RichText, ControlGroup, Select, useWidth, useNarrow, r2, num } from '@/widgets/kit';
import { REF } from './lib';

/*
  Interactivo 3 de m09-l25: el roofline de tu RTX 4060.
  Pregunta: con los techos medidos en tu GPU, ¿dónde cae cada kernel de la lección y qué lo limita?
  Techos (ejecución de referencia de los laboratorios): ancho de banda de memoria global con la suma de vectores,
  picos prácticos de cuBLAS (n = 2048) en float64, float32, TF32, float16 y bfloat16, y ancho de banda de la memoria
  compartida con el microbenchmark de bancos (stride 1). Kernels: su intensidad sale de un modelo explícito de bytes
  (descrito en el texto) y su rendimiento, de los GFLOP/s medidos. Con «Memoria global», la intensidad cuenta los bytes
  obligatorios de DRAM; con «Memoria compartida», los bytes que cada FMA recibe de L1 o de la memoria compartida.
*/

type Level = 'global' | 'shared';
type Prec = 'fp64' | 'fp32' | 'tf32' | 'fp16' | 'bf16';
const PREC_LABEL: Record<Prec, string> = { fp64: 'float64', fp32: 'float32', tf32: 'TF32', fp16: 'float16', bf16: 'bfloat16' };
const PREC_COLOR: Record<Prec, string> = { fp64: 'var(--viz-7)', fp32: 'var(--viz-2)', tf32: 'var(--viz-4)', fp16: 'var(--viz-5)', bf16: 'var(--viz-6)' };
const GROUP_COLOR: Record<string, string> = { mem: 'var(--viz-1)', mm: 'var(--viz-2)', blas: 'var(--viz-5)', soft: 'var(--viz-3)' };

const IMIN = 1 / 32;
const IMAX = 2048;
const PMIN = 1;
const PMAX = 1e5;

export default function Rtx4060Roofline() {
  const [level, setLevel] = useState<Level>('global');
  const [on, setOn] = useState<Record<Prec, boolean>>({ fp64: true, fp32: true, tf32: false, fp16: true, bf16: false });
  const [sel, setSel] = useState('mm_tiles T = 16');
  const narrow = useNarrow();
  const [ref, w] = useWidth<HTMLDivElement>(620, 280);
  const R = REF.roof;

  const Bw = level === 'global' ? R.bandwidth : R.shared.b16;
  // en memoria compartida, los kernels que leen de 4 en 4 bytes tienen el techo de esas lecturas; los de tiling en registros, el de 16 bytes
  const BwFor = (k: (typeof R.kernels)[number]) => (level === 'global' ? R.bandwidth : k.wide ? R.shared.b16 : R.shared.b4);
  const kernels = R.kernels.filter((k) => (level === 'global' ? k.Ig !== null : k.Is !== null));
  const Ik = (k: (typeof R.kernels)[number]) => (level === 'global' ? k.Ig : k.Is) as number;
  const selK = kernels.find((k) => k.name === sel) ?? kernels[0];
  const precOf = (k: (typeof R.kernels)[number]) => k.prec as Prec;
  const ceilFor = (k: (typeof R.kernels)[number]) => Math.min(R.peaks[precOf(k)], Ik(k) * BwFor(k));

  const H = narrow ? 300 : 360;
  const m = { l: narrow ? 44 : 56, r: 12, t: 14, b: 40 };
  const X = (I: number) => r2(m.l + ((Math.log2(I) - Math.log2(IMIN)) / (Math.log2(IMAX) - Math.log2(IMIN))) * (w - m.l - m.r));
  const Y = (p: number) => r2(H - m.b - ((Math.log10(p) - Math.log10(PMIN)) / (Math.log10(PMAX) - Math.log10(PMIN))) * (H - m.t - m.b));
  const xTicks = [-5, -3, -1, 1, 3, 5, 7, 9, 11].map((e) => 2 ** e);
  const yTicks = [1, 10, 100, 1e3, 1e4, 1e5];
  const fmtI = (I: number) => (I >= 1 ? num(I, 0) : `1/${num(1 / I, 0)}`);
  const fmtP = (p: number) => (p >= 1000 ? `${num(p / 1000, 0)} T` : num(p, 0));
  const fmtFlops = (p: number) => (p >= 1000 ? `${num(p / 1000, 2)} TFLOP/s` : `${num(p, p < 10 ? 1 : 0)} GFLOP/s`);

  // el techo de memoria, recortado a la ventana
  const lineFor = (B: number) => ({ x1: X(IMIN), y1: Y(Math.max(PMIN, IMIN * B)), x2: X(Math.min(IMAX, PMAX / B)), y2: Y(Math.min(PMAX, IMAX * B)) });
  const memLine = lineFor(Bw);
  const precs = (Object.keys(PREC_LABEL) as Prec[]).filter((p) => on[p]);
  const selCeil = ceilFor(selK);
  const ridge = R.peaks[precOf(selK)] / BwFor(selK);

  const reset = () => {
    setLevel('global');
    setOn({ fp64: true, fp32: true, tf32: false, fp16: true, bf16: false });
    setSel('mm_tiles T = 16');
  };

  const msg =
    level === 'global'
      ? selK.group === 'mm'
        ? `Si cada matriz cruza la memoria global una vez, cualquier matmul en float32 con n = 2048 hace n/6 = ${num(Ik(selK), 0)} flops por byte: muy a la derecha del punto de equilibrio. Según este roofline, todos tus matmul deberían ir al pico y, sin embargo, ${selK.name} se queda en el ${num((100 * selK.gflops) / selCeil, 0)} % de su techo. Lo que lo frena no es la memoria global: cambia a «Memoria compartida».`
        : selK.group === 'blas'
          ? `Los puntos de cuBLAS definen los techos de cálculo: son el mejor rendimiento medido en cada precisión, no el pico del fabricante. En 16 bits los datos pesan la mitad y la intensidad sube a n/3 = ${num(R.kernels.find((k) => k.prec === 'fp16')?.Ig ?? 0, 0)} flops por byte.`
          : `${selK.name} hace ${num(Ik(selK), 3)} flops por byte de memoria global y llega al ${num((100 * selK.gflops) / selCeil, 0)} % de su techo: lo limita la memoria, y solo mover menos bytes lo acelera.`
      : selK.group === 'mm'
        ? `Respecto a lo que cada FMA necesita de L1 o de memoria compartida, ${selK.name} hace ${num(Ik(selK), 2)} flops por byte. ${selK.wide ? 'Lee sus operandos en grupos contiguos y alineados de 16 bytes, y su techo es el de esas lecturas' : 'Lee sus operandos de 4 en 4 bytes, y su techo es el de esas lecturas (línea discontinua)'}: ${fmtFlops(selCeil)}, del que alcanza el ${num((100 * selK.gflops) / selCeil, 0)} %. El tiling en registros mueve el punto hacia la derecha: por eso es el cambio que más rinde.`
        : `${selK.name}: ${num(Ik(selK), 3)} flops por byte también en este nivel.`;

  return (
    <Widget
      onReset={reset}
      hint="Pincha en un punto (o elígelo en la lista) y cambia el nivel de memoria. Activa y desactiva los techos de cada precisión."
      controls={
        <>
          <Segmented
            label="Intensidad respecto a"
            value={level}
            options={[
              { value: 'global', label: 'Memoria global' },
              { value: 'shared', label: 'Memoria compartida' },
            ]}
            onChange={setLevel}
          />
          <ControlGroup title="Techos de cómputo (cuBLAS, medidos)">
            {(Object.keys(PREC_LABEL) as Prec[]).map((p) => (
              <Toggle key={p} label={`${PREC_LABEL[p]}: ${fmtFlops(R.peaks[p])}`} checked={on[p]} onChange={(v) => setOn((o) => ({ ...o, [p]: v }))} />
            ))}
          </ControlGroup>
          <Select label="Kernel" value={selK.name} options={kernels.map((k) => ({ value: k.name, label: k.name }))} onChange={setSel} />
        </>
      }
      readouts={
        <>
          <Readout label={level === 'global' ? 'Ancho de banda global (suma de vectores)' : `Memoria compartida para ${selK.name}`} value={`${num(BwFor(selK), 0)} GB/s`} color="var(--viz-1)" />
          <Readout label={`Punto de equilibrio en ${PREC_LABEL[precOf(selK)]}`} value={`${num(ridge, ridge < 10 ? 2 : 0)} flops/B`} />
          <Readout label={`Intensidad de ${selK.name}`} value={`${num(Ik(selK), Ik(selK) < 1 ? 3 : 1)} flops/B`} emphasis />
          <Readout label="Medido" value={fmtFlops(selK.gflops)} />
          <Readout label="Techo en esa intensidad" value={fmtFlops(selCeil)} />
          <Readout label="Fracción del techo" value={`${num((100 * selK.gflops) / selCeil, 0)} %`} color={GROUP_COLOR[selK.group]} />
        </>
      }
    >
      <div ref={ref} style={{ width: '100%', minWidth: 0 }}>
        <svg width={w} height={H} viewBox={`0 0 ${w} ${H}`} role="img" aria-label="Roofline de la RTX 4060 con los techos medidos y los kernels de la lección" style={{ display: 'block', fontFamily: 'var(--font-sans)' }}>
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
          <text x={r2((m.l + w - m.r) / 2)} y={H - 6} textAnchor="middle" fontSize={11} fill="var(--viz-text)">
            {level === 'global' ? 'flops por byte de memoria global' : 'flops por byte entregado desde L1 o memoria compartida'}
          </text>
          <text transform={`translate(12, ${r2((m.t + H - m.b) / 2)}) rotate(-90)`} textAnchor="middle" fontSize={11} fill="var(--viz-text)">GFLOP/s (1 T = 1000)</text>
          <line {...memLine} stroke="var(--viz-1)" strokeWidth={3} />
          {level === 'shared' && <line {...lineFor(R.shared.b4)} stroke="var(--viz-1)" strokeWidth={2} strokeDasharray="6 4" />}
          {precs.map((p) => {
            const P = R.peaks[p];
            const xr = Math.max(IMIN, P / Bw);
            return (
              <g key={p}>
                <line x1={X(xr)} x2={X(IMAX)} y1={Y(P)} y2={Y(P)} stroke={PREC_COLOR[p]} strokeWidth={2.5} />
                <line x1={X(xr)} x2={X(xr)} y1={Y(P)} y2={H - m.b} stroke={PREC_COLOR[p]} strokeDasharray="3 4" strokeOpacity={0.6} />
                <text x={r2(X(xr) + 6)} y={r2(Y(P) + 12)} textAnchor="start" fontSize={10} fontWeight={600} fill={PREC_COLOR[p]}>{PREC_LABEL[p]}</text>
              </g>
            );
          })}
          {kernels.map((k) => {
            const isSel = k.name === selK.name;
            const cx = X(Ik(k));
            const cy = Y(k.gflops);
            return (
              <g key={k.name} onClick={() => setSel(k.name)} style={{ cursor: 'pointer' }}>
                {isSel && <line x1={cx} x2={cx} y1={cy} y2={Y(ceilFor(k))} stroke={GROUP_COLOR[k.group]} strokeDasharray="2 3" strokeWidth={1.5} />}
                <circle cx={cx} cy={cy} r={isSel ? 7 : 5} fill={GROUP_COLOR[k.group]} stroke="var(--surface)" strokeWidth={1.5} />
                {(isSel || (!narrow && k.label)) && (
                  <text x={cx + (k.left ? -9 : 9)} y={cy + 4} textAnchor={k.left ? 'end' : 'start'} fontSize={isSel ? 11.5 : 10} fontWeight={isSel ? 700 : 500} fill="var(--ink)" pointerEvents="none">
                    {k.short}
                  </text>
                )}
              </g>
            );
          })}
        </svg>
      </div>
      <div style={{ marginTop: '0.35rem' }}>
        <Legend
          items={[
            { label: level === 'global' ? 'techo de memoria global' : 'compartida, lecturas de 16 bytes', color: 'var(--viz-1)', kind: 'line' },
            ...(level === 'shared' ? [{ label: 'compartida, lecturas de 4 bytes', color: 'var(--viz-1)', kind: 'dash' as const }] : []),
            ...(level === 'global' ? [{ label: 'memoria (suma de vectores)', color: GROUP_COLOR.mem, kind: 'dot' as const }] : []),
            { label: 'matmul propios', color: GROUP_COLOR.mm, kind: 'dot' },
            ...(level === 'global' ? [{ label: 'cuBLAS', color: GROUP_COLOR.blas, kind: 'dot' as const }, { label: 'softmax', color: GROUP_COLOR.soft, kind: 'dot' as const }] : []),
          ]}
        />
      </div>
      <Callout tone="info">
        <RichText text={msg} />
      </Callout>
    </Widget>
  );
}
