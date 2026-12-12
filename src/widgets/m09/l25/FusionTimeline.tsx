import { useMemo, useState } from 'react';
import { Widget, Slider, Segmented, Toggle, Readout, Legend, Callout, RichText, Player, useStepper, useWidth, useNarrow, r2, num, fmtBytes, fmtTime } from '@/widgets/kit';
import { REF, fusionPlan, type FusionKernel } from './lib';

/*
  Interactivo 4 de m09-l25: línea temporal de la fusión.
  Pregunta: ¿por qué una cadena de operaciones elementales (sesgo, GELU, dropout, suma residual) tarda lo que tarda, y
  cuánto gana un solo kernel fusionado?
  Modelo explícito: cada kernel lee y escribe sus tensores completos en memoria global, y su duración es
  bytes / B + una pausa fija entre kernels, con B el ancho de banda medido en el laboratorio (suma de vectores) y la
  pausa, el coste mínimo por kernel medido en el laboratorio (cien kernels diminutos lanzados seguidos desde Python). Con PyTorch en modo eager son cuatro kernels (el dropout
  escribe además su máscara de un byte por elemento); el fusionado lee x, el sesgo y el residuo y escribe y. Las
  barras dibujan cada kernel con su lectura (claro) y su escritura (oscuro) en el mismo eje de tiempo; el cursor
  recorre la ejecución y cuenta los bytes movidos. Para el tamaño del laboratorio se superponen los tiempos medidos.
*/

type Variant = 'sep' | 'fus';

export default function FusionTimeline({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const english = locale === 'en';
  const [log2n, setLog2n] = useState(25);
  const [bf16, setBf16] = useState(false);
  const [mask, setMask] = useState(true);
  const [view, setView] = useState<'both' | Variant>('both');
  const narrow = useNarrow();
  const [ref, w] = useWidth<HTMLDivElement>(620, 280);
  const n = 2 ** log2n;
  const s = bf16 ? 2 : 4;
  const plan = useMemo(() => fusionPlan(n, REF.fusion.d, s, mask), [n, s, mask]);
  const B = REF.bandwidth * 1e9;
  const gap = REF.fusion.gapUs * 1e-6;
  const dur = (k: FusionKernel) => (k.read + k.write) / B;
  const sched = (ks: FusionKernel[]) => {
    let t = 0;
    return ks.map((k, i) => {
      const t0 = t + (i > 0 ? gap : 0);
      t = t0 + dur(k);
      return { ...k, t0, t1: t };
    });
  };
  const sep = sched(plan.sep);
  const fus = sched(plan.fus);
  const tSep = sep[sep.length - 1].t1;
  const tFus = fus[fus.length - 1].t1;
  const bytesSep = plan.sep.reduce((a, k) => a + k.read + k.write, 0);
  const bytesFus = plan.fus.reduce((a, k) => a + k.read + k.write, 0);

  const FR = 80;
  const stepper = useStepper(FR + 1, { interval: 70 });
  const now = (stepper.step / FR) * tSep;
  const movedBy = (sc: typeof sep) =>
    sc.reduce((a, k) => a + (now >= k.t1 ? k.read + k.write : now > k.t0 ? ((now - k.t0) / (k.t1 - k.t0)) * (k.read + k.write) : 0), 0);

  // geometría
  const left = narrow ? 70 : 96;
  const right = 10;
  const top = 26;
  const laneH = 34;
  const lanes: Variant[] = view === 'both' ? ['sep', 'fus'] : [view];
  const H = top + lanes.length * (laneH + 22) + 34;
  const TX = (t: number) => r2(left + (t / tSep) * (w - left - right));
  const labLike = log2n === 25 && !bf16;

  const reset = () => {
    setLog2n(25);
    setBf16(false);
    setMask(true);
    setView('both');
    stepper.reset();
  };

  const ratio = tSep / tFus;
  return (
    <Widget
      locale={locale}
      onReset={reset}
      hint={english ? 'Play and see how many bytes cross global memory in each variant. Reduce N until the fixed cost of each kernel dominates.' : 'Reproduce y mira cuántos bytes cruzan la memoria global en cada variante. Achica N hasta que mande el coste fijo de cada kernel.'}
      controls={
        <>
          <Segmented
            label={english ? 'Show' : 'Mostrar'}
            value={view}
            options={[
              { value: 'both', label: english ? 'Both' : 'Las dos' },
              { value: 'sep', label: english ? 'Separate' : 'Separados' },
              { value: 'fus', label: english ? 'Fused' : 'Fusionado' },
            ]}
            onChange={setView}
          />
          <Slider label={english ? 'Elements $N$ (rows × d, d = 4096)' : 'Elementos $N$ (filas × d, d = 4096)'} value={log2n} min={14} max={27} step={1} onChange={(v) => { setLog2n(v); stepper.reset(); }} format={(x) => `2^${x}`} />
          <Toggle label={english ? 'Tensors in bf16 (2 bytes)' : 'Tensores en bf16 (2 bytes)'} checked={bf16} onChange={setBf16} />
          <Toggle label={english ? 'Dropout saves its mask' : 'El dropout guarda su máscara'} checked={mask} onChange={setMask} />
        </>
      }
      readouts={
        <>
          <Readout label={english ? 'Bytes moved: separate' : 'Bytes movidos: separados'} value={fmtBytes(bytesSep)} color="var(--viz-8)" />
          <Readout label={english ? 'Bytes moved: fused' : 'Bytes movidos: fusionado'} value={fmtBytes(bytesFus)} color="var(--viz-3)" />
          <Readout label={english ? 'Model time (sep. / fused)' : 'Tiempo del modelo (sep. / fus.)'} value={`${fmtTime(tSep)} / ${fmtTime(tFus)}`} />
          <Readout label={english ? 'Predicted speedup' : 'Aceleración predicha'} value={`${num(ratio, 2)}×`} emphasis />
          <Readout label={labLike ? (english ? 'Measured (sep. / fused)' : 'Medido (sep. / fus.)') : (english ? 'Measured in the lab' : 'Medido en el laboratorio')} value={labLike ? `${fmtTime(REF.fusion.measured.sep)} / ${fmtTime(REF.fusion.measured.fus)}` : (english ? 'only for N = 2^25, float32' : 'solo con N = 2^25, float32')} />
          {labLike && <Readout label={english ? 'Measured with torch.compile' : 'Medido con torch.compile'} value={fmtTime(REF.fusion.measured.compile)} />}
          <Readout label={english ? 'Bytes moved at cursor (sep. / fused)' : 'Bytes movidos en el cursor (sep. / fus.)'} value={`${fmtBytes(movedBy(sep))} / ${fmtBytes(movedBy(fus))}`} />
        </>
      }
    >
      <div ref={ref} style={{ width: '100%', minWidth: 0 }}>
        <svg width={w} height={H} viewBox={`0 0 ${w} ${H}`} role="img" aria-label={english ? 'Timeline of separate and fused kernels, with global memory reads and writes' : 'Línea temporal de los kernels separados y del kernel fusionado, con lecturas y escrituras de memoria global'} style={{ display: 'block', fontFamily: 'var(--font-sans)' }}>
          {lanes.map((v, li) => {
            const sc = v === 'sep' ? sep : fus;
            const y = top + li * (laneH + 22);
            const color = v === 'sep' ? 'var(--viz-8)' : 'var(--viz-3)';
            return (
              <g key={v}>
                <text x={left - 8} y={y + laneH / 2 + 4} textAnchor="end" fontSize={11.5} fontWeight={650} fill="var(--ink)">{v === 'sep' ? (narrow ? (english ? 'separate' : 'separados') : '4 kernels') : narrow ? (english ? 'fused' : 'fusionado') : '1 kernel'}</text>
                {sc.map((k, i) => {
                  const x0 = TX(k.t0);
                  const xr = TX(k.t0 + k.read / B);
                  const x1 = TX(k.t1);
                  const done = now >= k.t1 ? 1 : now > k.t0 ? (now - k.t0) / (k.t1 - k.t0) : 0;
                  return (
                    <g key={i}>
                      <rect x={x0} y={y} width={r2(Math.max(0.5, xr - x0))} height={laneH} fill={color} fillOpacity={0.35} />
                      <rect x={xr} y={y} width={r2(Math.max(0.5, x1 - xr))} height={laneH} fill={color} fillOpacity={0.8} />
                      <rect x={x0} y={r2(y + laneH + 3)} width={r2(Math.max(0, (x1 - x0) * done))} height={3} fill={color} />
                      {x1 - x0 > (narrow ? 44 : 56) && (
                        <text x={r2((x0 + x1) / 2)} y={y + laneH / 2 + 4} textAnchor="middle" fontSize={narrow ? 9.5 : 10.5} fontWeight={650} fill="var(--ink)">{english && k.name === '+ residuo' ? '+ residual' : english && k.name === 'fusionado' ? 'fused' : k.name}</text>
                      )}
                    </g>
                  );
                })}
                {v === 'sep' && labLike && (
                  <line x1={TX(REF.fusion.measured.sep)} x2={TX(REF.fusion.measured.sep)} y1={y - 4} y2={y + laneH + 8} stroke="var(--ink)" strokeWidth={1.5} strokeDasharray="3 2" />
                )}
                {v === 'fus' && labLike && (
                  <line x1={TX(REF.fusion.measured.fus)} x2={TX(REF.fusion.measured.fus)} y1={y - 4} y2={y + laneH + 8} stroke="var(--ink)" strokeWidth={1.5} strokeDasharray="3 2" />
                )}
              </g>
            );
          })}
          <line x1={TX(now)} x2={TX(now)} y1={top - 8} y2={H - 30} stroke="var(--accent)" strokeWidth={1.5} />
          {[0, 0.25, 0.5, 0.75, 1].map((f) => (
            <g key={f}>
              <line x1={TX(f * tSep)} x2={TX(f * tSep)} y1={H - 30} y2={H - 26} stroke="var(--viz-text)" />
              <text x={TX(f * tSep)} y={H - 14} textAnchor={f === 0 ? 'start' : f === 1 ? 'end' : 'middle'} fontSize={10} fill="var(--viz-text)">{fmtTime(f * tSep)}</text>
            </g>
          ))}
        </svg>
      </div>
      <Player locale={locale} stepper={stepper} label={() => `t = ${fmtTime(now)}`} />
      <div style={{ marginTop: '0.35rem' }}>
        <Legend
          items={[
            { label: english ? 'global memory read' : 'lectura de memoria global', color: 'var(--ink-3)', kind: 'area' },
            { label: english ? 'write' : 'escritura', color: 'var(--ink)', kind: 'area' },
            ...(labLike ? [{ label: english ? 'time measured in the lab' : 'tiempo medido en el laboratorio', color: 'var(--ink)', kind: 'dash' as const }] : []),
          ]}
        />
      </div>
      <Callout tone={ratio > 2 ? 'good' : 'info'}>
        <RichText
          text={
            english ? n < 2 ** 18
              ? `With N = 2^${log2n}, each kernel moves so few bytes that the fixed cost of each launch (${num(REF.fusion.gapUs, 1)} µs in the model) matters as much as or more than memory: fusion primarily saves launches.`
              : `The separate chain moves ${num(bytesSep / bytesFus, 2)} times as many bytes as the fused kernel in this model. If transfer dominates launch and other costs, time can fall by a similar proportion; actual times require measurement. FlashAttention similarly avoids materializing in global memory what can be consumed in registers or shared memory.`
            : n < 2 ** 18
              ? `Con N = 2^${log2n}, cada kernel mueve tan pocos bytes que el coste fijo de cada lanzamiento (${num(REF.fusion.gapUs, 1)} µs en el modelo) pesa tanto o más que la memoria: fusionar ahorra sobre todo lanzamientos.`
              : `La cadena separada mueve ${num(bytesSep / bytesFus, 2)} veces los bytes del kernel fusionado en este modelo. Si la transferencia domina los lanzamientos y demás costes, el tiempo puede bajar en una proporción similar; los tiempos reales requieren medición. FlashAttention evita de forma análoga materializar en memoria global lo que se puede consumir en registros o memoria compartida.`
          }
        />
      </Callout>
    </Widget>
  );
}
