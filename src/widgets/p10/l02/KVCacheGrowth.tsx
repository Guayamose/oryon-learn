import type { Locale } from '@/lib/i18n';
import { useWidgetLocale } from '@/widgets/kit/locale';
import { useEffect, useState } from 'react';
import { Widget, Slider, Select, Readout, Legend, Player, useStepper, useWidth, fmtBytes, fmtCount, num, r2 } from '@/widgets/kit';
import { PRESETS, blockLinearParams, divisors, fmtFlop, grp, kvBytesPerToken, rowsWith, rowsWithout } from './lib';

/*
  Interactivo 2 de p10-l02: la caché crece token a token.
  Pregunta: ¿cuánta memoria ocupa la caché, de qué depende y qué trabajo evita?
  Cada fila es una capa con sus dos tensores (K arriba, V abajo) de capacidad C. El prefill escribe las P
  posiciones del prompt; cada paso de decodificación escribe una más. El lector cambia modelo, capas, cabezas KV,
  prompt y capacidad, y lee bytes por token, memoria válida frente a reservada, el efecto de GQA y los FLOP evitados.
*/

const INITIAL = { preset: 'smol', layers: 30, kv: 3, pLog: 7, cLog: 11 };
const MAX_FRAMES = 48;

export default function KVCacheGrowth({ locale }: { locale?: Locale } = {}) {
  const en = useWidgetLocale(locale) === 'en';
  const tr = (spanish: string, english: string) => en ? english : spanish;

  const [presetKey, setPresetKey] = useState(INITIAL.preset);
  const m = PRESETS.find((p) => p.key === presetKey) ?? PRESETS[0];
  const [layers, setLayers] = useState(INITIAL.layers);
  const [kvHeads, setKvHeads] = useState(INITIAL.kv);
  const [pLog, setPLog] = useState(INITIAL.pLog);
  const [cLog, setCLog] = useState(INITIAL.cLog);
  const [ref, width] = useWidth<HTMLDivElement>();

  const P = 2 ** pLog;
  const C = 2 ** cLog;
  const room = C - P;
  const decodeFrames = Math.min(room, MAX_FRAMES);
  const stepper = useStepper(decodeFrames + 2, { interval: 180, startAtEnd: false });
  const frame = Math.min(stepper.step, decodeFrames + 1);
  const decoded = frame <= 1 ? 0 : Math.ceil(((frame - 1) * room) / decodeFrames);
  const valid = frame === 0 ? 0 : P + decoded;
  const generated = frame === 0 ? 0 : decoded + 1; // el prefill ya produce el primer token

  const kvOptions = divisors(m.qHeads);
  const perToken = kvBytesPerToken(layers, kvHeads, m.headDim);
  const reserved = perToken * C;
  const used = perToken * valid;
  const mhaFactor = m.qHeads / kvHeads;
  const embedParams = m.params - m.layers * blockLinearParams(m, m.kvHeads);
  const weightBytes = 2 * (embedParams + layers * blockLinearParams(m, kvHeads));
  const avoidedRows = rowsWithout(P, generated) - rowsWith(P, generated);
  const avoidedFlop = avoidedRows * layers * 2 * blockLinearParams(m, kvHeads);

  // Estado inicial a mitad de la decodificación: se ven a la vez prefill, decodificación y reserva libre.
  const midway = Math.round((decodeFrames + 1) / 2);
  useEffect(() => { stepper.setStep(midway); }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const choosePreset = (key: string) => {
    const p = PRESETS.find((x) => x.key === key) ?? PRESETS[0];
    setPresetKey(p.key); setLayers(p.layers); setKvHeads(p.kvHeads);
  };
  const reset = () => {
    setPresetKey(INITIAL.preset); setLayers(INITIAL.layers); setKvHeads(INITIAL.kv);
    setPLog(INITIAL.pLog); setCLog(INITIAL.cLog); stepper.setPlaying(false); stepper.setStep(Math.round((Math.min(2 ** INITIAL.cLog - 2 ** INITIAL.pLog, MAX_FRAMES) + 1) / 2));
  };

  const left = 40;
  const right = 8;
  const top = 18;
  const plotW = Math.max(1, width - left - right);
  const rowH = Math.max(5, Math.min(12, Math.floor(260 / layers)));
  const chartH = top + layers * rowH + 6;
  const xOf = (pos: number) => r2(left + (plotW * pos) / C);
  const strip = Math.max(2, (rowH - 1) / 2);

  return <Widget locale={locale}
    layout="bottom"
    onReset={reset}
    hint={tr("Reproduce el prefill y la decodificación. Cambia a Llama 2 7B (atención multicabeza) y a Llama 3 8B (GQA) con la misma capacidad: compara los bytes por token.", "Play prefill and decoding. Switch between Llama 2 7B (multi-head attention) and Llama 3 8B (GQA) with the same capacity: compare bytes per token.")}
    controls={<>
      <Select label={tr("Modelo", "Model")} value={presetKey} onChange={choosePreset}
        options={PRESETS.map((p) => ({ value: p.key, label: p.label }))} />
      <Slider label={tr("Capas $L$", "Layers $L$")} value={layers} min={1} max={48} step={1} onChange={setLayers} format={(v) => String(v)} />
      <Slider label={`${tr("Cabezas KV ", "KV heads ")}$h_{kv}$ (de $h = ${m.qHeads}$)`} value={Math.max(0, kvOptions.indexOf(kvHeads))} min={0} max={kvOptions.length - 1} step={1}
        onChange={(i) => setKvHeads(kvOptions[i])} format={(i) => String(kvOptions[i])} />
      <Slider label={tr("Prompt $P$", "Prompt $P$")} value={pLog} min={4} max={14} step={1} format={(v) => grp(2 ** v)} onChange={(v) => {
        setPLog(v); if (v >= cLog) setCLog(v + 1); stepper.reset();
      }} />
      <Slider label={tr("Capacidad $C$", "Capacity $C$")} value={cLog} min={5} max={17} step={1} format={(v) => grp(2 ** v)} onChange={(v) => {
        setCLog(v); if (pLog >= v) setPLog(v - 1); stepper.reset();
      }} />
    </>}
    readouts={<>
      <Readout label={tr("Bytes de K y V por token (bf16)", "K and V bytes per token (bf16)")} value={fmtBytes(perToken)} emphasis />
      <Readout label={tr("Memoria válida", "Valid memory")} value={fmtBytes(used)} color="var(--viz-1)" />
      <Readout label={tr("Memoria reservada", "Reserved memory")} value={fmtBytes(reserved)} />
      <Readout label={tr("Con $h_{kv} = h$ (atención multicabeza)", "With $h_{kv} = h$ (multi-head attention)")} value={mhaFactor === 1 ? tr("es este caso", "this case") : `${fmtBytes(reserved * mhaFactor)} (×${num(mhaFactor, 0)})`} />
      <Readout label={tr("Pesos bf16, aprox.", "bf16 weights, approx.")} value={fmtBytes(weightBytes)} />
      <Readout label={tr("Contexto con KV igual a los pesos", "Context where KV equals weights")} value={`${fmtCount(Math.round(weightBytes / perToken))} tokens`} />
      <Readout label={tr("FLOP de matrices evitados hasta aquí", "Matrix FLOPs avoided so far")} value={fmtFlop(avoidedFlop)} color="var(--viz-3)" />
    </>}
  >
    <div ref={ref} style={{ width: '100%', minWidth: 0 }}>
      <svg width={width} height={chartH} viewBox={`0 0 ${width} ${chartH}`} role="img"
        aria-label={`${layers}${tr(" capas, ", " layers, ")}${valid}${tr(" posiciones válidas de ", " valid positions of ")}${C}${tr(" reservadas", " reserved")}`} style={{ display: 'block', maxWidth: '100%' }}>
        <text x={left - 5} y={11} textAnchor="end" fill="var(--ink-2)" fontSize="10">{tr("capa", "layer")}</text>
        <text x={left + 6} y={11} fill="var(--ink-2)" fontSize="10">{tr("posición 0 →", "position 0 →")}</text>
        <text x={width - right} y={11} textAnchor="end" fill="var(--ink-2)" fontSize="10">{`${tr("capacidad ", "capacity ")}${grp(C)}`}</text>
        {Array.from({ length: layers }, (_, i) => {
          const y = top + i * rowH;
          const showLabel = layers <= 12 || i === 0 || (i + 1) % 5 === 0;
          return <g key={i}>
            {showLabel && <text x={left - 5} y={r2(y + rowH * 0.75)} textAnchor="end" fill="var(--ink-2)" fontSize="9">{i + 1}</text>}
            {[0, 1].map((half) => {
              const yy = r2(y + half * strip);
              return <g key={half}>
                <rect x={left} y={yy} width={r2(plotW)} height={r2(strip - 0.4)} fill="var(--viz-surface)" stroke="var(--line)" strokeWidth={0.5} />
                {frame > 0 && <rect x={left} y={yy} width={r2((plotW * P) / C)} height={r2(strip - 0.4)} fill="var(--viz-1)" fillOpacity={half ? 0.7 : 1} />}
                {decoded > 0 && <rect x={xOf(P)} y={yy} width={r2((plotW * decoded) / C)} height={r2(strip - 0.4)} fill="var(--viz-3)" fillOpacity={half ? 0.7 : 1} />}
              </g>;
            })}
          </g>;
        })}
        {valid > 0 && <line x1={xOf(valid)} x2={xOf(valid)} y1={top - 3} y2={r2(top + layers * rowH)} stroke="var(--viz-2)" strokeWidth={2} />}
      </svg>
    </div>
    <Legend items={[
      { label: tr("Escrito en el prefill", "Written in prefill"), color: 'var(--viz-1)', kind: 'area' },
      { label: tr("Escrito en la decodificación", "Written during decoding"), color: 'var(--viz-3)', kind: 'area' },
      { label: tr("Siguiente posición de escritura", "Next write position"), color: 'var(--viz-2)', kind: 'line' },
      { label: tr("Reservado sin escribir", "Reserved but unwritten"), color: 'var(--line-strong)', kind: 'area' },
    ]} />
    <Player locale={locale} stepper={stepper} label={(s) => {
      if (s === 0) return tr("Caché vacía", "Empty cache");
      if (s === 1) return `Prefill: ${grp(P)}${tr(" posiciones, primer token", " positions, first token")}`;
      const d = Math.ceil(((Math.min(s, decodeFrames + 1) - 1) * room) / decodeFrames);
      return `${grp(P + d)}${tr(" posiciones válidas, ", " valid positions, ")}${grp(d + 1)}${tr(" tokens generados", " generated tokens")}`;
    }} />
    <p style={{ color: 'var(--ink-2)', fontSize: 'var(--text-xs)', margin: '0.5rem 0 0' }}>
      {tr("\n      Cada capa guarda dos tensores de forma (lote, cabezas KV, capacidad, d_h): la franja superior es K y la inferior V. Lote 1 y 2 bytes por componente. Los FLOP evitados cuentan las proyecciones Q, K, V, O y la MLP que la línea base sin caché vuelve a aplicar al prefijo (2 FLOP por peso y fila); no incluyen la atención ni la cabeza de salida.\n    ", "\n      Each layer stores two tensors shaped (batch, KV heads, capacity, d_h): the upper band is K and the lower band V. Batch 1 and 2 bytes per component. Avoided FLOPs count Q, K, V, O projections and the MLP that the uncached baseline reapplies to the prefix (2 FLOPs per weight and row); they exclude attention and the output head.\n    ")}</p>
  </Widget>;
}
