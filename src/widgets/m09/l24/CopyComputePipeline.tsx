import { useMemo, useState } from 'react';
import { Widget, Slider, Segmented, Readout, Legend, Callout, useWidth, r2, num } from '@/widgets/kit';
import { simulatePipeline, type IssueOrder, type Engine } from './lib';

/*
  Interactivo 6 de m09-l24: canalización de copia y cómputo.
  Pregunta: ¿cuándo esconden los streams las transferencias por PCIe, y cuándo manda el bus?
  Modelo (el de la celda «Simular la canalización»): 128 MiB que suben a la GPU, se procesan y vuelven, partidos en trozos.
  Cada copia completa tarda 11 ms (128 MiB a unos 12 GB/s, el orden medido con memoria fijada) y el kernel completo, r veces eso.
  Cada motor (cómputo y uno o dos de copia) atiende sus operaciones en orden de emisión, y cada operación espera a la
  anterior de su stream. El lector cambia streams, trozos, la relación r, los motores de copia y el orden de emisión.
  Estado inicial: la RTX 4060 Laptop de la lección (un motor de copia) con 4 streams y emisión trozo a trozo: no se gana nada.
*/

const T_COPY = 11; // ms: 128 MiB a unos 12 GB/s, el orden de lo que mide el laboratorio con memoria fijada
const COLOR: Record<Engine, string> = { h2d: 'var(--viz-2)', k: 'var(--viz-1)', d2h: 'var(--viz-3)' };

export default function CopyComputePipeline({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const english = locale === 'en';
  const [streams, setStreams] = useState(4);
  const [chunks, setChunks] = useState(8);
  const [ratio, setRatio] = useState(0.6);
  const [engines, setEngines] = useState<1 | 2>(1);
  const [order, setOrder] = useState<IssueOrder>('chunk');
  const [ref, w] = useWidth<HTMLDivElement>(600, 280);

  const tK = ratio * T_COPY;
  const sim = useMemo(() => simulatePipeline(chunks, streams, T_COPY, tK, T_COPY, engines, order), [chunks, streams, tK, engines, order]);
  const seq = 2 * T_COPY + tK;
  const copyLoad = engines === 1 ? 2 * T_COPY : T_COPY;
  const bound = Math.max(copyLoad, tK);
  const bottleneck = english ? copyLoad >= tK ? (engines === 1 ? 'the copy engine (both directions)' : 'the PCIe bus in each direction') : 'compute' : copyLoad >= tK ? (engines === 1 ? 'el motor de copia (las dos direcciones)' : 'el bus PCIe en cada dirección') : 'el cómputo';

  const lanes = engines === 1 ? [{ id: 0, name: english ? 'copy' : 'copia' }, { id: 1, name: english ? 'compute' : 'cómputo' }] : [{ id: 0, name: 'CPU→GPU' }, { id: 1, name: english ? 'compute' : 'cómputo' }, { id: 2, name: 'GPU→CPU' }];
  const labelW = 70;
  const plotW = w - labelW - 8;
  const tMax = seq;
  const xs = (t: number) => r2(labelW + (t / tMax) * plotW);
  const laneH = 26;
  const top = 8;
  const seqY = top + lanes.length * (laneH + 6) + 14;
  const svgH = seqY + laneH + 30;
  const laneIndex = (lane: number) => lanes.findIndex((l) => l.id === lane);

  const reset = () => {
    setStreams(4);
    setChunks(8);
    setRatio(0.6);
    setEngines(1);
    setOrder('chunk');
  };

  const gain = seq / sim.makespan;
  const tickStep = tMax > 60 ? 10 : 5;

  return (
    <Widget
      locale={locale}
      onReset={reset}
      hint={english ? 'With one copy engine, change the issue order to “By phase”. Then increase r until compute dominates, and try two engines.' : 'Con un motor de copia, cambia el orden de emisión a «por fases». Después sube r hasta que el cómputo domine, y prueba con dos motores.'}
      controls={
        <>
          <Segmented label="Streams" value={String(streams)} options={['1', '2', '4'].map((v) => ({ value: v, label: v }))} onChange={(v) => setStreams(Number(v))} />
          <Slider label={english ? 'Chunks (batch is split into)' : 'Trozos (el lote se parte en)'} value={chunks} min={1} max={16} step={1} onChange={(v) => setChunks(Math.round(v))} format={(v) => `${Math.round(v)} ${english ? 'of' : 'de'} ${num(128 / Math.round(v), 1)} MiB`} />
          <Slider label={english ? 'r = kernel time / one copy time' : 'r = tiempo del kernel / tiempo de una copia'} value={ratio} min={0.1} max={3} step={0.05} onChange={setRatio} format={(v) => v.toFixed(2)} />
          <Segmented
            label={english ? 'Copy engines' : 'Motores de copia'}
            value={String(engines)}
            options={[
              { value: '1', label: english ? '1 (this RTX 4060)' : '1 (esta RTX 4060)' },
              { value: '2', label: english ? '2 (one per direction)' : '2 (uno por sentido)' },
            ]}
            onChange={(v) => setEngines(Number(v) as 1 | 2)}
          />
          <Segmented
            label={english ? 'Issue order' : 'Orden de emisión'}
            value={order}
            options={[
              { value: 'chunk', label: english ? 'Chunk by chunk' : 'Trozo a trozo' },
              { value: 'phase', label: english ? 'By phase' : 'Por fases' },
            ]}
            onChange={setOrder}
          />
        </>
      }
      readouts={
        <>
          <Readout label={english ? 'Total time' : 'Tiempo total'} value={`${num(sim.makespan, 1)} ms`} emphasis />
          <Readout label={english ? 'Without overlap (copy + kernel + copy)' : 'Sin solapar (copia + kernel + copia)'} value={`${num(seq, 1)} ms`} />
          <Readout label={english ? 'Speedup' : 'Aceleración'} value={`${num(gain, 2)}×`} />
          <Readout label={`${english ? 'Lower bound' : 'Cota inferior'}: ${bottleneck}`} value={`${num(bound, 1)} ms`} />
        </>
      }
    >
      <div ref={ref} style={{ width: '100%', minWidth: 0 }}>
        <svg width={w} height={r2(svgH)} viewBox={`0 0 ${w} ${r2(svgH)}`} role="img" aria-label={english ? 'Timeline of copies and kernels for each chunk on their engines' : 'Línea temporal de las copias y los kernels de cada trozo en sus motores'} style={{ display: 'block', fontFamily: 'var(--font-sans)' }}>
          {lanes.map((l, i) => (
            <g key={l.id}>
              <text x={labelW - 6} y={r2(top + i * (laneH + 6) + laneH * 0.65)} textAnchor="end" fontSize={10.5} fill="var(--viz-text)">{l.name}</text>
              <rect x={labelW} y={top + i * (laneH + 6)} width={r2(plotW)} height={laneH} fill="var(--viz-grid)" opacity={0.25} />
            </g>
          ))}
          {sim.ops.map((o, idx) => {
            const li = laneIndex(o.lane);
            const x0 = xs(o.start);
            const x1 = xs(o.end);
            const y = top + li * (laneH + 6);
            const wide = x1 - x0 > 14;
            return (
              <g key={idx}>
                <rect x={x0} y={r2(y + 1)} width={r2(Math.max(x1 - x0 - 0.8, 0.6))} height={laneH - 2} fill={COLOR[o.kind]} opacity={0.35 + 0.65 * ((o.stream + 1) / streams)} rx={2} />
                {wide && <text x={r2((x0 + x1) / 2)} y={r2(y + laneH * 0.65)} textAnchor="middle" fontSize={10} fill="var(--ink)">{o.chunk}</text>}
              </g>
            );
          })}
          <line x1={xs(sim.makespan)} x2={xs(sim.makespan)} y1={top - 4} y2={r2(top + lanes.length * (laneH + 6))} stroke="var(--ink)" strokeWidth={1.5} strokeDasharray="4 3" />
          {/* referencia: sin solapamiento */}
          <text x={labelW - 6} y={r2(seqY + laneH * 0.65)} textAnchor="end" fontSize={10.5} fill="var(--viz-text)">{english ? 'serial' : 'en serie'}</text>
          <rect x={xs(0)} y={seqY} width={r2(xs(T_COPY) - xs(0))} height={laneH} fill={COLOR.h2d} opacity={0.75} />
          <rect x={xs(T_COPY)} y={seqY} width={r2(xs(T_COPY + tK) - xs(T_COPY))} height={laneH} fill={COLOR.k} opacity={0.75} />
          <rect x={xs(T_COPY + tK)} y={seqY} width={r2(xs(seq) - xs(T_COPY + tK))} height={laneH} fill={COLOR.d2h} opacity={0.75} />
          {Array.from({ length: Math.floor(tMax / tickStep) + 1 }, (_, k) => k * tickStep).map((t) => (
            <g key={`t${t}`}>
              <line x1={xs(t)} x2={xs(t)} y1={r2(seqY + laneH + 2)} y2={r2(seqY + laneH + 6)} stroke="var(--viz-text)" />
              <text x={xs(t)} y={r2(seqY + laneH + 18)} textAnchor="middle" fontSize={10} fill="var(--viz-text)">{t}</text>
            </g>
          ))}
          <text x={r2(w - 8)} y={r2(seqY + laneH + 18)} textAnchor="end" fontSize={10} fill="var(--viz-text)">ms</text>
        </svg>
      </div>
      <div style={{ marginTop: '0.35rem' }}>
        <Legend
          items={[
            { label: english ? 'CPU→GPU copy' : 'copia CPU→GPU', color: COLOR.h2d, kind: 'area' },
            { label: 'kernel', color: COLOR.k, kind: 'area' },
            { label: english ? 'GPU→CPU copy' : 'copia GPU→CPU', color: COLOR.d2h, kind: 'area' },
            { label: english ? 'end (number is chunk; intensity is stream)' : 'fin (el número es el trozo; la intensidad, el stream)', color: 'var(--ink)', kind: 'dash' },
          ]}
        />
      </div>
      <Callout tone={gain > 1.15 ? 'good' : 'warn'}>
        {english ? streams === 1
          ? 'With one stream, each operation waits for the previous one: no overlap is possible, regardless of how many chunks you use.'
          : gain <= 1.05
            ? engines === 1 && order === 'chunk'
              ? 'False dependency: in the only copy queue, the return copy of chunk 0 waits for its kernel, and the upload of chunk 1 waits behind it. Everything runs in series.'
              : 'There is almost no gain: check the issue order and engines.'
            : sim.makespan < 1.1 * bound
              ? `Near the bound: ${bottleneck} dominates. More streams cannot reduce it below ${num(bound, 1)} ms.`
              : `Overlap saves ${num(seq - sim.makespan, 1)} ms, but gaps remain: filling and draining the pipeline cost one chunk each; try more chunks.`
        : streams === 1
          ? 'Con un solo stream cada operación espera a la anterior: no hay solapamiento posible, da igual cuántos trozos hagas.'
          : gain <= 1.05
            ? engines === 1 && order === 'chunk'
              ? 'Falsa dependencia: en la única cola de copia, la copia de vuelta del trozo 0 espera a su kernel, y la subida del trozo 1 espera detrás de ella. Todo queda en serie.'
              : 'Casi no se gana: revisa el orden de emisión y los motores.'
            : sim.makespan < 1.1 * bound
              ? `Cerca de la cota: manda ${bottleneck}. Más streams no pueden bajar de ${num(bound, 1)} ms.`
              : `El solapamiento ahorra ${num(seq - sim.makespan, 1)} ms, pero aún quedan huecos: el llenado y el vaciado de la canalización cuestan un trozo, prueba con más trozos.`}
      </Callout>
    </Widget>
  );
}
