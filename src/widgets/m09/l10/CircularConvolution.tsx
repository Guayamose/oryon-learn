import type { Locale } from '@/lib/i18n';
import { useMemo, useState } from 'react';
import { Widget, Plot, Curve, Segment, PointMark, Polygon, Slider, Readout, Callout, RichText, Legend, useNarrow, num } from '@/widgets/kit';
import { dft, sci, PlotText, AxisText } from './lib';

/*
  Interactivo 8 de m09-l10: convolución circular frente a lineal.
  Pregunta: ¿qué sale si multiplicas DFT por DFT sin rellenar con ceros, y cuánto relleno hace falta?
  x tiene n = 48 muestras (un pulso al final y una pequeña campana al principio) y h es un filtro exponencial causal
  de longitud m. Se calcula y = IDFT(DFT(x̃)·DFT(h̃)) con x̃, h̃ rellenas con ceros hasta L = n + P (dft() de lib.ts) y
  se compara con la convolución lineal exacta (suma directa, longitud n + m − 1). Si L < n + m − 1, la cola de y
  da la vuelta y se suma al principio: las muestras contaminadas (sombreadas) son las de índice < n + m − 1 − L.
*/

const NX = 48;
const x = Array.from({ length: NX }, (_, i) => (i >= 32 && i <= 43 ? 1 : 0) + 0.45 * Math.exp(-(((i - 7) / 2.5) ** 2)));

export default function CircularConvolution({ locale = 'es' }: { locale?: Locale }) {
  const tr = (es: string, en: string) => locale === 'en' ? en : es;
  const [m, setM] = useState(16);
  const [P, setP] = useState(0);
  const narrow = useNarrow();

  const h = useMemo(() => {
    const raw = Array.from({ length: m }, (_, k) => Math.exp(-k / (m / 3)));
    const s = raw.reduce((a, b) => a + b, 0);
    return raw.map((v) => v / s);
  }, [m]);
  const lin = useMemo(() => {
    const y = new Array(NX + m - 1).fill(0);
    for (let i = 0; i < NX; i++) for (let k = 0; k < m; k++) y[i + k] += x[i] * h[k];
    return y;
  }, [h, m]);
  const L = NX + P;
  const circ = useMemo(() => {
    const xp = [...x, ...new Array(L - NX).fill(0)];
    // L ≥ n = 48 ≥ m, así que el filtro siempre cabe
    const hp = [...h, ...new Array(Math.max(0, L - m)).fill(0)].slice(0, L);
    const X = dft(xp);
    const H = dft(hp);
    const re = X[0].map((a, k) => a * H[0][k] - X[1][k] * H[1][k]);
    const im = X[0].map((a, k) => a * H[1][k] + X[1][k] * H[0][k]);
    return dft(re, im, 1)[0].map((v) => v / L);
  }, [h, L]);

  const need = NX + m - 1;
  const bad = Math.max(0, need - L); // índices 0..bad−1 contaminados
  // si L > n + m − 1, la lineal vale 0 en los índices sobrantes (la circular también, salvo redondeo)
  const errAll = Math.max(...circ.map((v, i) => Math.abs(v - (lin[i] ?? 0))));
  const nextPow2 = 2 ** Math.ceil(Math.log2(need));
  const ymax = 1.15;
  const xmaxPlot = NX + 24 + 30;

  return (
    <Widget locale={locale}
      onReset={() => {
        setM(16);
        setP(0);
      }}
      hint={tr("Sube el relleno $P$ hasta que la convolución circular coincida con la lineal en todas las muestras.", "Increase padding $P$ until circular convolution matches linear convolution at every sample.")}
      controls={
        <>
          <Slider label={tr("Longitud del filtro $m$", "Filter length $m$")} value={m} min={2} max={24} step={1} onChange={setM} color="var(--viz-2)" format={(v) => String(v)} />
          <Slider label={tr("Ceros de relleno $P$", "Padding zeros $P$")} value={P} min={0} max={32} step={1} onChange={setP} color="var(--viz-1)" format={(v) => `${v}  (L = ${NX + v})`} />
        </>
      }
      readouts={
        <>
          <Readout label={tr("Necesario: $L \\ge n + m - 1$", "Required: $L \\ge n + m - 1$")} value={`${need}`} />
          <Readout label={tr("Muestras contaminadas", "Contaminated samples")} value={`${bad}`} emphasis />
          <Readout label={tr("Error máximo frente a la lineal", "Maximum error versus linear")} value={sci(errAll, 1)} />
          <Readout label={tr("Potencia de 2 que usarías", "Power of 2 to use")} value={`${nextPow2}`} />
          <Callout tone={bad === 0 ? 'good' : 'warn'}>
            <RichText
              text={
                locale === 'en' ? (bad === 0 ? `With $L = ${L} \\ge ${need}$ there is no wraparound: circular **equals** linear except for rounding (${sci(errAll, 0)}).` : `With $L = ${L}$ the output tail (indices ${L} to ${need - 1}) wraps around and adds to the first ${bad} samples. ${bad} zeros are missing.`) : bad === 0
                  ? `Con $L = ${L} \\ge ${need}$ no hay vuelta: la circular **es** la lineal salvo redondeo (${sci(errAll, 0)}).`
                  : `Con $L = ${L}$ la cola de la salida (índices ${L} a ${need - 1}) da la vuelta y se suma a las ${bad} primeras muestras. Faltan ${bad} ceros.`
              }
            />
          </Callout>
        </>
      }
    >
      <div style={{ font: '600 0.78rem var(--font-sans)', color: 'var(--ink-2)', margin: '0 0 0.1rem 0.25rem' }}>
        <RichText text={tr("Entrada $x$ ($n = 48$) y filtro $h$ (abajo a la izquierda, escalado)", "Input $x$ ($n = 48$) and filter $h$ (bottom left, scaled)")} />
      </div>
      <Plot x={[-2, xmaxPlot]} y={[-0.15, ymax]} equal={false} height={narrow ? 100 : 120} grid={false} axes={false} ticks={false} margin={{ left: 6, right: 6, bottom: 4 }} ariaLabel={tr("Señal de entrada y filtro", "Input signal and filter")}>
        <Segment from={[-2, 0]} to={[xmaxPlot, 0]} color="var(--viz-axis)" width={1} />
        <Curve points={x.map((v, i) => [i, v] as [number, number])} color="var(--viz-1)" width={1.75} />
        {x.map((v, i) => <PointMark key={i} at={[i, v]} r={2} color="var(--viz-1)" />)}
        <Curve points={h.map((v, k) => [k + 0.0, (v / h[0]) * 0.35] as [number, number])} color="var(--viz-2)" width={1.5} />
        <PlotText at={[m, 0.3]} anchor="start" offset={[4, 0]}>{'h (×' + num(0.35 / h[0], 1) + ')'}</PlotText>
      </Plot>
      <div style={{ font: '600 0.78rem var(--font-sans)', color: 'var(--ink-2)', margin: '0.45rem 0 0.1rem 0.25rem' }}>
        <RichText text={tr("Salida: convolución lineal exacta frente a la circular de tamaño $L$", "Output: exact linear convolution versus circular convolution of size $L$")} />
      </div>
      <Plot x={[-2, xmaxPlot]} y={[-0.1, ymax * 0.95]} equal={false} height={narrow ? 190 : 230} grid={false} axes={false} ticks={false} margin={{ left: 6, right: 6, bottom: 18 }} ariaLabel={tr("Convolución lineal y circular", "Linear and circular convolution")}>
        {bad > 0 && <Polygon points={[[-0.5, -0.1], [bad - 0.5, -0.1], [bad - 0.5, ymax * 0.9], [-0.5, ymax * 0.9]]} fill="var(--viz-8)" fillOpacity={0.12} stroke="none" />}
        {bad > 0 && <Polygon points={[[L - 0.5, -0.1], [need - 0.5, -0.1], [need - 0.5, ymax * 0.9], [L - 0.5, ymax * 0.9]]} fill="var(--ink-3)" fillOpacity={0.12} stroke="none" />}
        <Segment from={[-2, 0]} to={[xmaxPlot, 0]} color="var(--viz-axis)" width={1} />
        <Segment from={[L - 0.5, -0.1]} to={[L - 0.5, ymax * 0.9]} color="var(--viz-1)" width={1.25} dashed />
        <PlotText at={[L - 0.5, ymax * 0.9]} offset={[4, 6]} anchor="start">{`L = ${L}`}</PlotText>
        <Curve points={lin.map((v, i) => [i, v] as [number, number])} color="var(--ink-2)" width={3} opacity={0.45} />
        {circ.map((v, i) => (
          <PointMark key={i} at={[i, v]} r={i < bad ? 3.8 : 2.6} color={i < bad ? 'var(--viz-8)' : 'var(--viz-3)'} />
        ))}
        {[0, 16, 32, 48, 64].map((t) => (
          <AxisText key={t} at={[t, -0.1]} offset={[0, 9]}>{String(t)}</AxisText>
        ))}
      </Plot>
      <div style={{ marginTop: '0.3rem' }}>
        <Legend
          items={[
            { label: tr("lineal exacta (longitud $n + m - 1$)", "exact linear (length $n + m - 1$)"), color: 'var(--ink-2)', kind: 'line' },
            { label: 'circular, $\\mathrm{IDFT}(\\mathrm{DFT}(x)\\cdot\\mathrm{DFT}(h))$', color: 'var(--viz-3)', kind: 'dot' },
            { label: tr("muestras contaminadas por la vuelta", "samples contaminated by wraparound"), color: 'var(--viz-8)', kind: 'dot' },
            { label: tr("cola que da la vuelta (se pierde)", "tail that wraps around (lost)"), color: 'var(--ink-3)', kind: 'area' },
          ]}
        />
      </div>
    </Widget>
  );
}
