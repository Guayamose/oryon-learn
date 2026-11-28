import type { Locale } from '@/lib/i18n';
import { useWidgetLocale } from '@/widgets/kit/locale';
import { useMemo, useState } from 'react';
import { Widget, Slider, Select, Segmented, Readout, LineChart, Callout, fmtTime, num } from '@/widgets/kit';
import { PRESETS, callTime, cumulativeTimes, grp, type CostParams } from './lib';

/*
  Interactivo 4 de p10-l02: ¿cuándo se nota la caché en el reloj?
  Pregunta: si la caché elimina casi todo el trabajo repetido, ¿por qué la aceleración medida puede ser ~1?
  Modelo explícito (no una medición): cada llamada cuesta max(τ, tiempo de GPU), donde τ es el suelo de lanzar
  sus kernels desde Python y el tiempo de GPU suma un roofline por clase de operación (lib.ts). El lector mueve
  el suelo, el lote, el tipo de atención y la GPU efectiva, y ve el coste por llamada y la aceleración total.
*/

const INITIAL = { preset: 'smol', batch: 1, tauMs: 25, tflops: 15, gbs: 200, attn: 'eager' as 'eager' | 'fused', gLog: 11, P: 8 };
const GMAX = 4096;

/*
  Mediciones de la ejecución corta del laboratorio (SmolLM2-135M, bf16, lote 1, atención eager, prompt de 8 tokens,
  GPU de portátil compartida; coste por llamada como mediana de 5 y generación con una repetición). Se dibujan
  discontinuas solo cuando la configuración del modelo coincide con la medida.
*/
const MEASURED = {
  callSin: [[16, 20.1], [256, 23.9], [1024, 54.5]] as [number, number][],
  callCon: [[16, 25.7], [256, 23.7], [1024, 27.7]] as [number, number][],
  speed: [[16, 1.01], [64, 0.96], [256, 0.95]] as [number, number][],
};

export default function SpeedupModel({ locale }: { locale?: Locale } = {}) {
  const en = useWidgetLocale(locale) === 'en';
  const tr = (spanish: string, english: string) => en ? english : spanish;

  const [presetKey, setPresetKey] = useState(INITIAL.preset);
  const [batch, setBatch] = useState(INITIAL.batch);
  const [tauMs, setTauMs] = useState(INITIAL.tauMs);
  const [tflops, setTflops] = useState(INITIAL.tflops);
  const [gbs, setGbs] = useState(INITIAL.gbs);
  const [attn, setAttn] = useState(INITIAL.attn);
  const [gLog, setGLog] = useState(INITIAL.gLog);
  const m = PRESETS.find((p) => p.key === presetKey) ?? PRESETS[0];
  const P = INITIAL.P;
  const G = 2 ** gLog;

  const c: CostParams = useMemo(() => ({
    m, batch, tau: tauMs / 1e3, flops: tflops * 1e12, bw: gbs * 1e9, scoreBytes: attn === 'eager' ? 26 : 0,
  }), [m, batch, tauMs, tflops, gbs, attn]);

  const { perCall, speed, totals, crossover } = useMemo(() => {
    const cum = cumulativeTimes(c, P, GMAX);
    const ts: number[] = [];
    for (let t = 16; t <= GMAX + P; t = Math.round(t * 1.15) + 1) ts.push(t);
    const perCall = {
      sin: ts.map((t) => [t, 1e3 * callTime(c, t, t)] as [number, number]),
      con: ts.map((t) => [t, 1e3 * callTime(c, 1, t)] as [number, number]),
    };
    const gs: number[] = [];
    for (let g = 1; g <= GMAX; g = Math.max(g + 1, Math.round(g * 1.12))) gs.push(g);
    if (gs[gs.length - 1] !== GMAX) gs.push(GMAX);
    const speed = gs.map((g) => [g, cum.sin[g - 1] / cum.con[g - 1]] as [number, number]);
    let crossover = -1;
    for (let t = P; t <= 65536; t++) if (callTime(c, t, t) > c.tau * 1.0001) { crossover = t; break; }
    return { perCall, speed, totals: cum, crossover };
  }, [c, P]);

  const showMeasured = presetKey === 'smol' && batch === 1 && attn === 'eager';
  const tSin = totals.sin[G - 1];
  const tCon = totals.con[G - 1];
  const reset = () => {
    setPresetKey(INITIAL.preset); setBatch(INITIAL.batch); setTauMs(INITIAL.tauMs); setTflops(INITIAL.tflops);
    setGbs(INITIAL.gbs); setAttn(INITIAL.attn); setGLog(INITIAL.gLog);
  };

  return <Widget locale={locale}
    layout="bottom"
    onReset={reset}
    hint={tr("Baja el suelo $\\tau$ a 1 ms (lo que buscan los CUDA Graphs de la lección siguiente) y sube el lote: la aceleración aparece mucho antes. Cambia a atención fusionada y mira qué parte de la curva sin caché desaparece.", "Lower the floor $\\tau$ to 1 ms (the goal of CUDA Graphs in the next lesson) and increase the batch: the speedup appears much earlier. Switch to fused attention and see which part of the uncached curve disappears.")}
    controls={<>
      <Select label={tr("Modelo", "Model")} value={presetKey} onChange={setPresetKey} options={PRESETS.map((p) => ({ value: p.key, label: p.label }))} />
      <Segmented label={tr("Atención", "Attention")} value={attn} onChange={setAttn} options={[
        { value: 'eager', label: tr("Eager (materializa puntuaciones)", "Eager (materializes scores)") },
        { value: 'fused', label: tr("Fusionada", "Fused") },
      ]} />
      <Slider label={tr("Suelo por llamada $\\tau$", "Per-call floor $\\tau$")} value={tauMs} min={0.5} max={40} step={0.5} onChange={setTauMs} format={(v) => `${num(v, 1)} ms`} />
      <Slider label={tr("Lote $B$", "Batch $B$")} value={batch} min={1} max={32} step={1} onChange={setBatch} format={(v) => String(v)} />
      <Slider label={tr("Cómputo efectivo", "Effective compute")} value={tflops} min={2} max={60} step={1} onChange={setTflops} format={(v) => `${v} TFLOP/s`} />
      <Slider label={tr("Ancho de banda efectivo", "Effective bandwidth")} value={gbs} min={50} max={300} step={10} onChange={setGbs} format={(v) => `${v} GB/s`} />
      <Slider label={tr("Tokens generados $G$", "Generated tokens $G$")} value={gLog} min={2} max={12} step={1} onChange={setGLog} format={(v) => grp(2 ** v)} />
    </>}
    readouts={<>
      <Readout label={`${tr("Total sin caché, ", "Total without cache, ")}${grp(G)} tokens`} value={fmtTime(tSin)} color="var(--viz-8)" />
      <Readout label={`${tr("Total con caché, ", "Total with cache, ")}${grp(G)} tokens`} value={fmtTime(tCon)} color="var(--viz-1)" />
      <Readout label={tr("Aceleración del total", "Total speedup")} value={`${num(tSin / tCon, 2)}×`} emphasis />
      <Readout label={tr("La llamada sin caché supera el suelo desde", "Uncached call exceeds the floor from")} value={crossover < 0 ? tr("más de 65 536 posiciones", "more than 65,536 positions") : `${grp(crossover)}${tr(" posiciones", " positions")}`} />
    </>}
  >
    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 300px), 1fr))', gap: '12px', minWidth: 0 }}>
      <div style={{ minWidth: 0 }}>
        <p style={{ margin: '0 0 4px', fontSize: 'var(--text-xs)', color: 'var(--ink-2)' }}>{tr("Coste de una llamada", "Cost of one call")}</p>
        <LineChart height={240} endDots={false}
          series={[
            { name: tr("Sin caché: t posiciones", "Without cache: t positions"), points: perCall.sin, color: 'var(--viz-8)' },
            { name: tr("Con caché: 1 posición", "With cache: 1 position"), points: perCall.con, color: 'var(--viz-1)' },
            ...(showMeasured ? [
              { name: tr("Sin caché, medido", "Without cache, measured"), points: MEASURED.callSin, color: 'var(--viz-8)', dashed: true },
              { name: tr("Con caché, medido", "With cache, measured"), points: MEASURED.callCon, color: 'var(--viz-1)', dashed: true },
            ] : []),
          ]}
          x={{ label: tr("posiciones en el contexto t", "positions in context t"), log: true, format: (v) => grp(v) }}
          y={{ label: tr("ms por llamada", "ms per call"), log: true }} />
      </div>
      <div style={{ minWidth: 0 }}>
        <p style={{ margin: '0 0 4px', fontSize: 'var(--text-xs)', color: 'var(--ink-2)' }}>{tr("Aceleración del tiempo total", "Total-time speedup")}</p>
        <LineChart height={240} endDots={false} marker={G}
          series={[
            { name: tr("Modelo", "Model"), points: speed, color: 'var(--viz-5)' },
            ...(showMeasured ? [{ name: tr("Medido", "Measured"), points: MEASURED.speed, color: 'var(--ink-2)', dashed: true }] : []),
          ]}
          x={{ label: tr("tokens generados G", "generated tokens G"), log: true, format: (v) => grp(v) }}
          y={{ label: tr("aceleración (×)", "speedup (×)"), domain: [0, Math.max(2, Math.ceil(speed[speed.length - 1][1] * 1.1))] }} />
      </div>
    </div>
    <Callout tone="info">
      {tr("\n      Modelo explícito, no una medición: cada llamada dura el máximo entre el suelo de lanzamiento y la suma de los techos de cómputo y memoria de sus operaciones. Los valores iniciales se ajustaron a la primera ejecución corta del laboratorio (SmolLM2-135M, bf16, lote 1, prompt de ", "\n      Explicit model, not a measurement: each call takes the maximum of the launch floor and the sum of the compute and memory ceilings of its operations. Initial values were fitted to the first short lab run (SmolLM2-135M, bf16, batch 1, prompt of ")}{P} {tr(" tokens), cuyas mediciones aparecen discontinuas: unos 25 ms de suelo y 54.5 ms para una llamada sin caché con 1024 posiciones. Las mediciones solo se muestran con ese modelo, lote 1 y atención eager.\n    ", " tokens), whose measurements appear dashed: about 25 ms floor and 54.5 ms for an uncached call with 1024 positions. Measurements are shown only for that model, batch 1 and eager attention.\n    ")}</Callout>
  </Widget>;
}
