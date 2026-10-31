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

export default function SpeedupModel() {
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

  return <Widget
    layout="bottom"
    onReset={reset}
    hint="Baja el suelo $\tau$ a 1 ms (lo que buscan los CUDA Graphs de la lección siguiente) y sube el lote: la aceleración aparece mucho antes. Cambia a atención fusionada y mira qué parte de la curva sin caché desaparece."
    controls={<>
      <Select label="Modelo" value={presetKey} onChange={setPresetKey} options={PRESETS.map((p) => ({ value: p.key, label: p.label }))} />
      <Segmented label="Atención" value={attn} onChange={setAttn} options={[
        { value: 'eager', label: 'Eager (materializa puntuaciones)' },
        { value: 'fused', label: 'Fusionada' },
      ]} />
      <Slider label="Suelo por llamada $\tau$" value={tauMs} min={0.5} max={40} step={0.5} onChange={setTauMs} format={(v) => `${num(v, 1)} ms`} />
      <Slider label="Lote $B$" value={batch} min={1} max={32} step={1} onChange={setBatch} format={(v) => String(v)} />
      <Slider label="Cómputo efectivo" value={tflops} min={2} max={60} step={1} onChange={setTflops} format={(v) => `${v} TFLOP/s`} />
      <Slider label="Ancho de banda efectivo" value={gbs} min={50} max={300} step={10} onChange={setGbs} format={(v) => `${v} GB/s`} />
      <Slider label="Tokens generados $G$" value={gLog} min={2} max={12} step={1} onChange={setGLog} format={(v) => grp(2 ** v)} />
    </>}
    readouts={<>
      <Readout label={`Total sin caché, ${grp(G)} tokens`} value={fmtTime(tSin)} color="var(--viz-8)" />
      <Readout label={`Total con caché, ${grp(G)} tokens`} value={fmtTime(tCon)} color="var(--viz-1)" />
      <Readout label="Aceleración del total" value={`${num(tSin / tCon, 2)}×`} emphasis />
      <Readout label="La llamada sin caché supera el suelo desde" value={crossover < 0 ? 'más de 65 536 posiciones' : `${grp(crossover)} posiciones`} />
    </>}
  >
    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 300px), 1fr))', gap: '12px', minWidth: 0 }}>
      <div style={{ minWidth: 0 }}>
        <p style={{ margin: '0 0 4px', fontSize: 'var(--text-xs)', color: 'var(--ink-2)' }}>Coste de una llamada</p>
        <LineChart height={240} endDots={false}
          series={[
            { name: 'Sin caché: t posiciones', points: perCall.sin, color: 'var(--viz-8)' },
            { name: 'Con caché: 1 posición', points: perCall.con, color: 'var(--viz-1)' },
            ...(showMeasured ? [
              { name: 'Sin caché, medido', points: MEASURED.callSin, color: 'var(--viz-8)', dashed: true },
              { name: 'Con caché, medido', points: MEASURED.callCon, color: 'var(--viz-1)', dashed: true },
            ] : []),
          ]}
          x={{ label: 'posiciones en el contexto t', log: true, format: (v) => grp(v) }}
          y={{ label: 'ms por llamada', log: true }} />
      </div>
      <div style={{ minWidth: 0 }}>
        <p style={{ margin: '0 0 4px', fontSize: 'var(--text-xs)', color: 'var(--ink-2)' }}>Aceleración del tiempo total</p>
        <LineChart height={240} endDots={false} marker={G}
          series={[
            { name: 'Modelo', points: speed, color: 'var(--viz-5)' },
            ...(showMeasured ? [{ name: 'Medido', points: MEASURED.speed, color: 'var(--ink-2)', dashed: true }] : []),
          ]}
          x={{ label: 'tokens generados G', log: true, format: (v) => grp(v) }}
          y={{ label: 'aceleración (×)', domain: [0, Math.max(2, Math.ceil(speed[speed.length - 1][1] * 1.1))] }} />
      </div>
    </div>
    <Callout tone="info">
      Modelo explícito, no una medición: cada llamada dura el máximo entre el suelo de lanzamiento y la suma de los techos de cómputo y memoria de sus operaciones. Los valores iniciales se ajustaron a la primera ejecución corta del laboratorio (SmolLM2-135M, bf16, lote 1, prompt de {P} tokens), cuyas mediciones aparecen discontinuas: unos 25 ms de suelo y 54.5 ms para una llamada sin caché con 1024 posiciones. Las mediciones solo se muestran con ese modelo, lote 1 y atención eager.
    </Callout>
  </Widget>;
}
