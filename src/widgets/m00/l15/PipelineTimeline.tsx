import { useMemo, useState } from 'react';
import { Widget, ControlGroup, Slider, Toggle, Segmented, Readout, Callout, Legend, RichText } from '@/widgets/kit';
import { simulatePipeline, type PipeParams, r2, fmtMs, fmtBytes, fmtInt, pct, useWidth } from './lib';

/**
 * Interactivo 1 de m00-l15: la línea temporal del pipeline de datos.
 * Pregunta: ¿cuándo espera la GPU a los datos y a partir de cuántos trabajadores deja de servir añadir más?
 * Simula el protocolo real de torch.utils.data (reparto en turno rotatorio, W·prefetch_factor tareas en vuelo,
 * entrega en orden, hilo de pin_memory) con los anchos de banda medidos en el equipo del laboratorio.
 */

const C_LOAD = 'var(--viz-1)';
const C_COMP = 'var(--viz-2)';
const C_COPY = 'var(--viz-7)';
const C_WAIT = 'var(--viz-8)';
const C_QUEUE = 'var(--viz-3)';

const SHOWN = 12; // pasos dibujados
const STARTUP_MS = 4400; // arranque medido de los trabajadores (spawn + import torch, scipy) en el laboratorio
const EPOCH_N = 50000;

const DEFAULTS = { W: 0, c: 0.75, logB: 6, pf: 2, C: 15, P: 8, pin: true, u8: false, cv: 0.3, persistent: true };

export default function PipelineTimeline({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const [W, setW] = useState(DEFAULTS.W);
  const [c, setC] = useState(DEFAULTS.c);
  const [logB, setLogB] = useState(DEFAULTS.logB);
  const [pf, setPf] = useState(DEFAULTS.pf);
  const [C, setComp] = useState(DEFAULTS.C);
  const [P, setP] = useState(DEFAULTS.P);
  const [pin, setPin] = useState(DEFAULTS.pin);
  const [u8, setU8] = useState(DEFAULTS.u8);
  const [cv, setCv] = useState(DEFAULTS.cv);
  const [persistent, setPersistent] = useState(DEFAULTS.persistent);
  const [ref, width] = useWidth<HTMLDivElement>(640);

  const B = 2 ** logB;
  const sampleBytes = u8 ? 3 * 224 * 224 : 3 * 224 * 224 * 4;
  const params: PipeParams = { W, c, B, pf, C, P, pin, sampleBytes, cv };
  const sim = useMemo(() => simulatePipeline(params), [W, c, B, pf, C, P, pin, sampleBytes, cv]); // eslint-disable-line react-hooks/exhaustive-deps

  // curva de ocupación frente a num_workers
  const curve = useMemo(() => Array.from({ length: 13 }, (_, w) => simulatePipeline({ ...params, W: w }).util), [c, B, pf, C, P, pin, sampleBytes, cv]); // eslint-disable-line react-hooks/exhaustive-deps

  const ceilUtil = C / (C + sim.X);
  const Lbase = B * c + (B * sampleBytes) / 10e6;
  const wStar = Math.ceil(Lbase / (C + sim.X) - 1e-9);
  const throughput = (B / sim.step) * 1000;
  const stepsEpoch = Math.floor(EPOCH_N / B);
  const epochCompute = stepsEpoch * sim.step;
  const startup = W > 0 && !persistent ? STARTUP_MS : 0;
  const inflightBytes = W > 0 ? W * pf * B * sampleBytes : B * sampleBytes;

  /* ------------------------------ geometría del diagrama ------------------------------ */
  const narrow = width < 520;
  const LW = narrow ? 62 : 84;
  const PR = 10;
  const iw = width - LW - PR;
  const tEnd = sim.done[SHOWN - 1] * 1.02;
  const X = (t: number) => LW + (Math.min(t, tEnd) / tEnd) * iw;
  const nWorkerRows = W === 0 ? 0 : W;
  const rowH = W <= 4 ? 20 : W <= 8 ? 15 : 11;
  const gap = 4;
  const top = 6;
  const workerTop = top;
  const mainTop = workerTop + nWorkerRows * (rowH + 2) + (W > 0 ? gap : 0);
  const mainH = 20;
  const gpuTop = mainTop + mainH + gap + 2;
  const gpuH = 26;
  const qTop = gpuTop + gpuH + gap + 17;
  const qH = 30;
  const axisY = qTop + qH + 6;
  const H = axisY + 22;
  const qMax = Math.max(2, W > 0 ? W * pf : 1);

  const tick = (() => {
    const raw = tEnd / (narrow ? 4 : 7);
    const p10 = 10 ** Math.floor(Math.log10(raw));
    const m = raw / p10;
    return (m < 1.5 ? 1 : m < 3.5 ? 2 : m < 7.5 ? 5 : 10) * p10;
  })();
  const ticks: number[] = [];
  for (let t = 0; t <= tEnd + 1e-9; t += tick) ticks.push(t);

  const visible = (b: { t0: number; k: number }) => b.t0 < tEnd && b.k < SHOWN + W * pf + 2;

  // huecos de la GPU (ni copia ni cómputo) dentro de la ventana
  const busy = [...sim.copies, ...sim.computes].filter((b) => b.t0 < tEnd).sort((a, b) => a.t0 - b.t0);
  const gaps: [number, number][] = [];
  let cur = 0;
  for (const b of busy) {
    if (b.t0 > cur + 1e-6) gaps.push([cur, b.t0]);
    cur = Math.max(cur, b.t1);
  }

  const bar = (t0: number, t1: number, y: number, h: number, fill: string, key: string, label?: string, opacity = 0.9) => {
    const x0 = X(t0);
    const w = Math.max(0.8, X(t1) - x0);
    return (
      <g key={key}>
        <rect x={r2(x0)} y={r2(y)} width={r2(w)} height={h} rx={2} fill={fill} fillOpacity={opacity} stroke="var(--viz-surface)" strokeWidth={0.8} />
        {label && w > (label.length > 1 ? 17 : 11) && h >= 13 && (
          <text x={r2(x0 + w / 2)} y={r2(y + h / 2 + 3.8)} textAnchor="middle" fontSize={10.5} fontWeight={600} fill="var(--viz-surface)" style={{ pointerEvents: 'none' }}>
            {label}
          </text>
        )}
      </g>
    );
  };

  // cola de lotes listos: escalones
  const qPath = (() => {
    const pts = sim.queue.filter(([t]) => t <= tEnd);
    let d = `M${r2(X(0))},${r2(qTop + qH)}`;
    let last = 0;
    for (const [t, q] of pts) {
      d += ` L${r2(X(t))},${r2(qTop + qH - (last / qMax) * qH)} L${r2(X(t))},${r2(qTop + qH - (Math.min(q, qMax) / qMax) * qH)}`;
      last = Math.min(q, qMax);
    }
    d += ` L${r2(X(tEnd))},${r2(qTop + qH - (last / qMax) * qH)} L${r2(X(tEnd))},${r2(qTop + qH)} Z`;
    return d;
  })();

  /* ------------------------------ curva de ocupación ------------------------------ */
  const CH = narrow ? 150 : 165;
  const CL = 40;
  const CB = narrow ? 36 : 30;
  const CT = 12;
  const cw = width - CL - PR;
  const chh = CH - CB - CT;
  const cx = (w: number) => CL + (w / 12) * cw;
  const cy = (u: number) => CT + (1 - u) * chh;

  const regime = (() => {
    if (sim.wait > 0.15 * sim.step)
      return {
        tone: 'warn' as const,
        text:
          W === 0
            ? en ? `Data-bound: the main process loads each batch itself (${fmtMs(sim.L)}) while the GPU computes for ${fmtMs(C)}. Add workers: about ${wStar} are needed.` : `Limitado por los datos: el proceso principal carga cada lote él mismo (${fmtMs(sim.L)}) mientras la GPU calcula ${fmtMs(C)}. Añade trabajadores: harían falta unos ${wStar}.`
            : W < wStar
              ? en ? `Data-bound: ${W} workers produce a batch every ${fmtMs(sim.L / W)} and the GPU consumes one every ${fmtMs(C + sim.X)}. About ${wStar} are needed.` : `Limitado por los datos: ${W} trabajadores producen un lote cada ${fmtMs(sim.L / W)} y la GPU consume uno cada ${fmtMs(C + sim.X)}. Harían falta unos ${wStar}.`
              : en ? 'Workers are sufficient on average, but variable loading leaves gaps: increase prefetch_factor or add one or two workers.' : `Los trabajadores bastan en media, pero la variabilidad de la carga deja huecos: sube prefetch_factor o añade uno o dos trabajadores.`,
      };
    if (W > P) return { tone: 'info' as const, text: en ? `More workers than cores (${P}): they compete for CPU and each batch takes longer. This wastes RAM without improving performance.` : `Más trabajadores que núcleos (${P}): compiten por la CPU y cada lote tarda más. No mejora nada y gasta RAM.` };
    if (W > wStar + 1) return { tone: 'info' as const, text: en ? `GPU-bound from ${wStar} workers: the extra ${W - wStar} only fill the queue and use RAM.` : `Limitado por la GPU desde ${wStar} trabajadores: los ${W - wStar} de más solo llenan la cola y ocupan RAM.` };
    return { tone: 'good' as const, text: en ? `The GPU no longer waits: its own step is the limit (${fmtMs(C + sim.X)} including the copy). To go faster, accelerate the model, not the data.` : `La GPU ya no espera: el límite es su propio paso (${fmtMs(C + sim.X)} con la copia). Para ir más deprisa hay que acelerar el modelo, no los datos.` };
  })();

  const reset = () => {
    setW(DEFAULTS.W);
    setC(DEFAULTS.c);
    setLogB(DEFAULTS.logB);
    setPf(DEFAULTS.pf);
    setComp(DEFAULTS.C);
    setP(DEFAULTS.P);
    setPin(DEFAULTS.pin);
    setU8(DEFAULTS.u8);
    setCv(DEFAULTS.cv);
    setPersistent(DEFAULTS.persistent);
  };

  const rows: { y: number; h: number; label: string }[] = [];
  for (let w = 0; w < nWorkerRows; w++) rows.push({ y: workerTop + w * (rowH + 2), h: rowH, label: en ? `worker ${w + 1}` : narrow ? `trab. ${w + 1}` : `trabajador ${w + 1}` });
  rows.push({ y: mainTop, h: mainH, label: en ? 'main' : 'principal' });
  rows.push({ y: gpuTop, h: gpuH, label: 'GPU' });

  return (
    <Widget
      layout="bottom"
      onReset={reset}
      hint={en ? 'Increase num_workers from 0 and watch the gaps in the GPU row close. Then increase the cost per sample or decrease compute: the curve’s elbow moves.' : 'Sube num_workers desde 0 y mira cómo se cierran los huecos de la fila GPU. Después sube el coste por muestra o baja el cómputo: el codo de la curva se desplaza.'}
      controls={
        <>
          <ControlGroup title={en ? 'CPU loading' : 'Carga en la CPU'}>
            <Slider label="num_workers" value={W} min={0} max={12} step={1} onChange={setW} format={(v) => `${v}`} />
            <Slider label={en ? 'Cost per sample' : 'Coste por muestra'} value={c} min={0.05} max={3} step={0.05} onChange={setC} format={(v) => `${v.toFixed(2)} ms`} />
            <Slider label={en ? 'Loading variability' : 'Variabilidad de la carga'} value={cv} min={0} max={0.8} step={0.05} onChange={setCv} format={(v) => `${Math.round(v * 100)} %`} />
            <Slider label={en ? 'Available cores' : 'Núcleos libres'} value={P} min={1} max={16} step={1} onChange={setP} format={(v) => `${v}`} />
          </ControlGroup>
          <ControlGroup title={en ? 'Batch and GPU' : 'Lote y GPU'}>
            <Slider label="batch_size" value={logB} min={4} max={8} step={1} onChange={setLogB} format={() => `${B}`} />
            <Slider label={en ? 'Compute per step' : 'Cómputo por paso'} value={C} min={2} max={80} step={1} onChange={setComp} format={(v) => `${v} ms`} />
            <Segmented
              label={en ? 'Sample crossing PCIe (3×224×224)' : 'Muestra que cruza PCIe (3×224×224)'}
              value={u8 ? 'u8' : 'f32'}
              onChange={(v) => setU8(v === 'u8')}
              options={[
                { value: 'f32', label: 'float32, 588 KiB' },
                { value: 'u8', label: 'uint8, 147 KiB' },
              ]}
            />
          </ControlGroup>
          <ControlGroup title="DataLoader">
            <Slider label="prefetch_factor" value={pf} min={1} max={6} step={1} onChange={setPf} format={(v) => (W === 0 ? `${v} (${en ? 'no effect' : 'sin efecto'})` : `${v}`)} disabled={W === 0} />
            <Toggle label={en ? 'pin_memory and non_blocking' : 'pin_memory y non_blocking'} checked={pin} onChange={setPin} />
            <Toggle label="persistent_workers" checked={persistent} onChange={setPersistent} />
          </ControlGroup>
        </>
      }
      readouts={
        <>
          <Readout label={en ? 'GPU computing' : 'GPU calculando'} value={pct(sim.util)} emphasis color={C_COMP} />
          <Readout label={en ? 'step (steady state)' : 'paso (régimen estacionario)'} value={fmtMs(sim.step)} />
          <Readout label={en ? 'data wait per step' : 'espera de datos por paso'} value={fmtMs(sim.wait)} color={C_WAIT} />
          <Readout label={en ? 'throughput' : 'rendimiento'} value={`${fmtInt(throughput)} ${en ? 'samples/s' : 'muestras/s'}`} />
          <Readout label={en ? 'batch load in one process' : 'carga de un lote en un proceso'} value={fmtMs(sim.L)} color={C_LOAD} />
          <Readout label={en ? 'workers needed' : 'trabajadores necesarios'} value={`${wStar}${wStar > P ? en ? ` (${P} cores available)` : ` (hay ${P} núcleos)` : ''}`} />
          <Readout label={en ? 'batches in flight' : 'lotes en vuelo'} value={W > 0 ? `${W * pf} (${fmtBytes(inflightBytes)})` : `1 (${fmtBytes(inflightBytes)})`} />
          <Readout label={en ? `epoch of ${fmtInt(EPOCH_N)} samples` : `época de ${fmtInt(EPOCH_N)} muestras`} value={`${fmtMs(epochCompute + startup)}${startup ? `, ${pct(startup / (epochCompute + startup))} ${en ? 'starting up' : 'arrancando'}` : ''}`} />
          <Callout tone={regime.tone}>
            <RichText text={regime.text} />
          </Callout>
        </>
      }
    >
      <div ref={ref} style={{ minWidth: 0 }}>
        <div style={{ padding: '0 0.2rem 0.35rem', fontSize: 'var(--text-xs)', color: 'var(--ink-3)' }}>
          {en ? `First ${SHOWN} steps of an epoch${W > 0 ? `, with all ${W} workers already running` : ''}. Numbers are batch indices.` : `Primeros ${SHOWN} pasos de una época${W > 0 ? `, con los ${W} trabajadores ya vivos` : ''}. Los números son el índice del lote.`}
        </div>
        <svg width={width} height={H} viewBox={`0 0 ${width} ${H}`} style={{ display: 'block', maxWidth: '100%' }} role="img" aria-label={en ? 'Gantt chart of workers, main process and GPU' : 'Diagrama de Gantt de trabajadores, proceso principal y GPU'}>
          <defs>
            <pattern id="l15-hatch" width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
              <rect width="6" height="6" fill={C_WAIT} fillOpacity={0.12} />
              <line x1="0" y1="0" x2="0" y2="6" stroke={C_WAIT} strokeWidth={2} strokeOpacity={0.55} />
            </pattern>
          </defs>
          {/* rejilla temporal */}
          {ticks.map((t) => (
            <line key={`g${t}`} x1={r2(X(t))} x2={r2(X(t))} y1={top} y2={axisY} stroke="var(--line)" strokeWidth={1} />
          ))}
          {rows.map((r) => (
            <g key={r.label}>
              <rect x={LW} y={r2(r.y)} width={r2(iw)} height={r.h} fill="var(--ink-3)" fillOpacity={0.06} rx={2} />
              <text x={LW - 6} y={r2(r.y + r.h / 2 + 3.8)} textAnchor="end" fontSize={narrow ? 10 : 11} fill="var(--ink-2)" fontWeight={r.label === 'GPU' ? 700 : 400}>
                {r.label}
              </text>
            </g>
          ))}
          {/* huecos de la GPU */}
          {gaps.map(([a, b], i) => (
            <rect key={`h${i}`} x={r2(X(a))} y={gpuTop} width={r2(Math.max(0.5, X(b) - X(a)))} height={gpuH} fill="url(#l15-hatch)" />
          ))}
          {/* cargas */}
          {W > 0
            ? sim.loads.map((row, w) => row.filter(visible).map((b) => bar(b.t0, b.t1, workerTop + w * (rowH + 2), rowH, C_LOAD, `l${w}-${b.k}`, `${b.k}`)))
            : sim.loads[0].filter(visible).map((b) => bar(b.t0, b.t1, mainTop, mainH, C_LOAD, `l0-${b.k}`, `${b.k}`))}
          {/* esperas del principal */}
          {sim.waits.filter(visible).map((b, i) => (
            <rect key={`w${i}`} x={r2(X(b.t0))} y={mainTop} width={r2(Math.max(0.5, X(b.t1) - X(b.t0)))} height={mainH} fill="url(#l15-hatch)" />
          ))}
          {sim.stalls.filter(visible).map((b, i) => bar(b.t0, b.t1, mainTop + 5, mainH - 10, C_COPY, `s${i}`, undefined, 0.45))}
          {/* GPU */}
          {sim.copies.filter(visible).map((b) => bar(b.t0, b.t1, gpuTop, gpuH, C_COPY, `c${b.k}`))}
          {sim.computes.filter(visible).map((b) => bar(b.t0, b.t1, gpuTop, gpuH, C_COMP, `k${b.k}`, `${b.k}`))}
          {/* cola de lotes listos */}
          <text x={LW - 6} y={qTop + qH / 2 + 3.8} textAnchor="end" fontSize={narrow ? 10 : 11} fill="var(--ink-2)">
            {en ? (narrow ? 'ready' : 'ready batches') : (narrow ? 'listos' : 'lotes listos')}
          </text>
          <line x1={LW} x2={LW + iw} y1={qTop} y2={qTop} stroke={C_QUEUE} strokeDasharray="3 3" strokeWidth={1} opacity={0.8} />
          <path d={qPath} fill={C_QUEUE} fillOpacity={0.3} stroke={C_QUEUE} strokeWidth={1.4} />
          <text x={LW + iw - 2} y={qTop - 3} textAnchor="end" fontSize={10} fill="var(--ink-3)">
            {W > 0 ? `${en ? 'maximum' : 'máximo'} W·prefetch_factor = ${W * pf}` : en ? 'no queue: num_workers = 0' : 'sin cola: num_workers = 0'}
          </text>
          {/* eje */}
          <line x1={LW} x2={LW + iw} y1={axisY} y2={axisY} stroke="var(--ink-3)" />
          {ticks.map((t) => (
            <text key={`t${t}`} x={r2(X(t))} y={axisY + 14} textAnchor={t === 0 ? 'start' : 'middle'} fontSize={10.5} fill="var(--ink-3)" fontFamily="var(--font-mono)">
              {t >= 1000 ? `${r2(t / 1000)} s` : `${r2(t)}`}
            </text>
          ))}
          <text x={LW - 6} y={axisY + 14} textAnchor="end" fontSize={10.5} fill="var(--ink-3)">
            ms
          </text>
        </svg>
        <div style={{ padding: '0.15rem 0.2rem 0.5rem', minWidth: 0 }}>
          <Legend
            items={[
              { label: en ? 'batch loading and collation' : 'carga y collate de un lote', color: C_LOAD, kind: 'area' },
              { label: en ? 'CPU → GPU copy' : 'copia CPU → GPU', color: C_COPY, kind: 'area' },
              { label: en ? 'step compute' : 'cómputo del paso', color: C_COMP, kind: 'area' },
              { label: en ? 'waiting (GPU idle or main process blocked)' : 'espera (GPU ociosa o principal bloqueado)', color: C_WAIT, kind: 'area' },
            ]}
          />
        </div>

        {/* ocupación frente a num_workers */}
        <div style={{ font: '600 0.78rem var(--font-sans)', color: 'var(--ink-2)', margin: '0.3rem 0 0.1rem 0.2rem' }}>{en ? 'Fraction of time the GPU computes, by num_workers' : 'Fracción del tiempo que la GPU calcula, según num_workers'}</div>
        <svg width={width} height={CH} viewBox={`0 0 ${width} ${CH}`} style={{ display: 'block', maxWidth: '100%' }} role="img" aria-label={en ? 'GPU utilization versus number of workers' : 'Ocupación de la GPU frente al número de trabajadores'}>
          {[0, 0.25, 0.5, 0.75, 1].map((u) => (
            <g key={u}>
              <line x1={CL} x2={CL + cw} y1={r2(cy(u))} y2={r2(cy(u))} stroke="var(--line)" />
              <text x={CL - 6} y={r2(cy(u) + 3.5)} textAnchor="end" fontSize={10.5} fill="var(--ink-3)">{`${u * 100}%`}</text>
            </g>
          ))}
          {P < 12 && (
            <g>
              <rect x={r2(cx(P))} y={CT} width={r2(cx(12) - cx(P))} height={chh} fill="var(--ink-3)" fillOpacity={0.07} />
              <text x={r2(cx(12) - 4)} y={CT + chh - 6} textAnchor="end" fontSize={10.5} fill="var(--ink-3)">
                {en ? 'more workers than cores' : 'más trabajadores que núcleos'}
              </text>
            </g>
          )}
          <line x1={CL} x2={CL + cw} y1={r2(cy(ceilUtil))} y2={r2(cy(ceilUtil))} stroke={C_COMP} strokeDasharray="5 4" strokeWidth={1.3} opacity={0.8} />
          {/* la etiqueta del techo va en la mitad opuesta a la línea de W*, para no cruzarla */}
          <text
            x={wStar <= 6 ? CL + cw - 4 : CL + 4}
            y={r2(cy(ceilUtil) - 7)}
            textAnchor={wStar <= 6 ? 'end' : 'start'}
            fontSize={10.5}
            fill="var(--ink-2)"
            style={{ paintOrder: 'stroke', stroke: 'var(--viz-surface)', strokeWidth: 3 }}
          >
            {en ? `ceiling C/(C + copy) = ${pct(ceilUtil)}` : `techo C/(C + copia) = ${pct(ceilUtil)}`}
          </text>
          {wStar <= 12 && <line x1={r2(cx(wStar))} x2={r2(cx(wStar))} y1={CT} y2={CT + chh} stroke="var(--ink-2)" strokeDasharray="2 3" />}
          <path d={curve.map((u, w) => `${w ? 'L' : 'M'}${r2(cx(w))},${r2(cy(u))}`).join(' ')} fill="none" stroke={C_COMP} strokeWidth={2.2} />
          {curve.map((u, w) => (
            <circle key={w} cx={r2(cx(w))} cy={r2(cy(u))} r={w === W ? 5.5 : 3} fill={w === W ? C_COMP : 'var(--viz-surface)'} stroke={C_COMP} strokeWidth={1.6} />
          ))}
          {Array.from({ length: 13 }, (_, w) => w)
            .filter((w) => !narrow || w % 2 === 0)
            .map((w) => (
              <text key={w} x={r2(cx(w))} y={CT + chh + 15} textAnchor="middle" fontSize={10.5} fill="var(--ink-3)" fontFamily="var(--font-mono)">
                {w}
              </text>
            ))}
          <text x={CL + cw} y={CH - 2} textAnchor="end" fontSize={11} fill="var(--ink-2)">
            {wStar <= 12 ? en ? `num_workers (dotted line: ⌈L/(C + copy)⌉ = ${wStar})` : `num_workers (línea de puntos: ⌈L/(C + copia)⌉ = ${wStar})` : 'num_workers'}
          </text>
        </svg>
      </div>
    </Widget>
  );
}
