import type { Locale } from '@/lib/i18n';
import { useMemo, useState } from 'react';
import { Widget, Plot, Curve, Segment, PointMark, Segmented, Slider, Readout, Callout, RichText, Legend, useNarrow, num } from '@/widgets/kit';
import { fft, windowValues, AxisText, type WindowKind } from './lib';

/*
  Interactivo 7 de m09-l10: fuga espectral y ventanas.
  Pregunta: ¿por qué un tono fuerte puede ocultar otro débil en el espectro, y cómo lo arregla una ventana?
  Señal de N = 64 muestras: x[n] = sin(2π f₁ n/64) + A₂ sin(2π·20 n/64), con f₁ en «ciclos por ventana» (bins) y A₂
  en dB. Arriba, x·w repetida dos veces: la DFT ve esa extensión periódica y, si f₁ no es entero, un salto en
  n = 64. Abajo, el espectro en dB relativo al pico: la curva continua es la DTFT de x·w (FFT con relleno de ceros
  hasta 1024 puntos, fft() de lib.ts) y los puntos, los 33 valores de la DFT de 64 puntos. Con f₁ = 10.5 y
  rectangular, la fuga del tono fuerte en el bin 20 está a −30.5 dB del pico y tapa el tono de −50 dB; con Hann baja a
  −68.6 dB (las mismas cifras que la celda «Orden de frecuencias, aliasing y lóbulos de las ventanas»).
*/

const N = 64;
const NZ = 1024;
const F2 = 20;
const WINDOWS: { value: WindowKind; label: string }[] = [
  { value: 'rect', label: 'Rectangular' },
  { value: 'hann', label: 'Hann' },
  { value: 'blackman', label: 'Blackman' },
];
const FLOOR = -110;

export default function SpectralLeakage({ locale = 'es' }: { locale?: Locale }) {
  const tr = (es: string, en: string) => locale === 'en' ? en : es;
  const [f1, setF1] = useState(10.5);
  const [a2db, setA2db] = useState(-50);
  const [win, setWin] = useState<WindowKind>('rect');
  const narrow = useNarrow();

  const w = useMemo(() => windowValues(win, N), [win]);
  const xw = useMemo(() => {
    const a2 = 10 ** (a2db / 20);
    return Array.from({ length: N }, (_, n) => (Math.sin((2 * Math.PI * f1 * n) / N) + a2 * Math.sin((2 * Math.PI * F2 * n) / N)) * w[n]);
  }, [f1, a2db, w]);

  const spec = useMemo(() => {
    const re = [...xw, ...new Array(NZ - N).fill(0)];
    const [R, I] = fft(re, new Array(NZ).fill(0));
    const mag = R.slice(0, NZ / 2 + 1).map((r, k) => Math.hypot(r, I[k]));
    const peak = Math.max(...mag);
    const db = mag.map((m) => Math.max(FLOOR, 20 * Math.log10(m / peak + 1e-300)));
    return { db, peak };
  }, [xw]);

  // nivel de la fuga del tono fuerte en el bin 20 (sin el tono débil) y altura del tono débil
  const leakAt20 = useMemo(() => {
    let re = 0;
    let im = 0;
    let pk = 0;
    for (let n = 0; n < N; n++) {
      const v = Math.sin((2 * Math.PI * f1 * n) / N) * w[n];
      re += v * Math.cos((-2 * Math.PI * F2 * n) / N);
      im += v * Math.sin((-2 * Math.PI * F2 * n) / N);
    }
    // pico del tono fuerte en la rejilla fina
    const fine = fft([...Array.from({ length: N }, (_, n) => Math.sin((2 * Math.PI * f1 * n) / N) * w[n]), ...new Array(NZ - N).fill(0)], new Array(NZ).fill(0));
    for (let k = 0; k <= NZ / 2; k++) pk = Math.max(pk, Math.hypot(fine[0][k], fine[1][k]));
    return 20 * Math.log10(Math.hypot(re, im) / pk + 1e-300);
  }, [f1, w]);
  const visible = leakAt20 < a2db - 6;
  // pérdida de festoneo: altura del bin más cercano frente al pico verdadero
  const scallop = useMemo(() => {
    const kNear = Math.round(f1);
    return spec.db[kNear * (NZ / N)];
  }, [spec, f1]);

  const status = visible
    ? { tone: 'good' as const, text: (locale === 'en' ? `The weak tone in bin 20 (${num(a2db, 0)} dB) stands out: strong-tone leakage there is ${num(leakAt20, 0)} dB.` : `El tono débil del bin 20 (${num(a2db, 0)} dB) sobresale: la fuga del fuerte allí es de ${num(leakAt20, 0)} dB.`) }
    : { tone: 'warn' as const, text: (locale === 'en' ? `The weak tone (${num(a2db, 0)} dB) is buried under strong-tone leakage at ${num(leakAt20, 0)} dB in bin 20. It is a window artifact, not a signal component.` : `El tono débil (${num(a2db, 0)} dB) queda enterrado bajo la fuga del fuerte, que en el bin 20 está a ${num(leakAt20, 0)} dB. No es una componente de la señal: es la ventana.`) };

  return (
    <Widget locale={locale}
      onReset={() => {
        setF1(10.5);
        setA2db(-50);
        setWin('rect');
      }}
      hint={tr("Lleva $f_1$ a un entero y vuelve a 10.5; después cambia de ventana.", "Move $f_1$ to an integer and back to 10.5; then change the window.")}
      controls={
        <>
          <Slider label={tr("Tono fuerte $f_1$ (ciclos en la ventana)", "Strong tone $f_1$ (cycles in window)")} value={f1} min={8} max={12} step={0.05} onChange={setF1} color="var(--viz-1)" format={(v) => num(v, 2)} />
          <Slider label={tr("Tono débil en el bin 20 (dB)", "Weak tone in bin 20 (dB)")} value={a2db} min={-90} max={-10} step={1} onChange={setA2db} color="var(--viz-5)" format={(v) => `${v}`.replace('-', '−')} />
          <Segmented label={tr("Ventana", "Window")} options={WINDOWS} value={win} onChange={setWin} />
        </>
      }
      readouts={
        <>
          <Readout label={tr("Fuga del tono fuerte en el bin 20", "Strong-tone leakage in bin 20")} value={`${num(leakAt20, 1)} dB`} emphasis />
          <Readout label={tr("Bin más cercano a $f_1$ frente al pico", "Bin nearest $f_1$ versus peak")} value={`${num(scallop, 2)} dB`} />
          <Callout tone={status.tone}>
            <RichText text={status.text} />
          </Callout>
        </>
      }
    >
      <div style={{ font: '600 0.78rem var(--font-sans)', color: 'var(--ink-2)', margin: '0 0 0.1rem 0.25rem' }}>
        <RichText text={tr("$x[n]\\,w[n]$ y su extensión periódica (lo que ve la DFT)", "$x[n]\\,w[n]$ and its periodic extension (what the DFT sees)")} />
      </div>
      <Plot x={[0, 2 * N]} y={[-1.25, 1.25]} equal={false} height={narrow ? 110 : 130} grid={false} axes={false} ticks={false} margin={{ left: 6, bottom: 18, right: 6 }} ariaLabel={tr("Señal enventanada repetida", "Repeated windowed signal")}>
        <Segment from={[0, 0]} to={[2 * N, 0]} color="var(--viz-axis)" width={1} />
        <Segment from={[N, -1.2]} to={[N, 1.2]} color="var(--viz-grid)" width={1.5} />
        <Curve points={Array.from({ length: 2 * N }, (_, n) => [n, xw[n % N]] as [number, number])} color="var(--viz-1)" width={1.5} />
        <Curve points={Array.from({ length: 2 * N }, (_, n) => [n, w[n % N]] as [number, number])} color="var(--ink-3)" width={1} dashed />
        <AxisText at={[N / 2, -1.25]} offset={[0, 8]}>{tr("ventana observada", "observed window")}</AxisText>
        <AxisText at={[1.5 * N, -1.25]} offset={[0, 8]}>{tr("copia periódica", "periodic copy")}</AxisText>
      </Plot>
      <div style={{ font: '600 0.78rem var(--font-sans)', color: 'var(--ink-2)', margin: '0.45rem 0 0.1rem 0.25rem' }}>
        <RichText text={tr("Espectro en dB relativo al pico, bins $0$ a $32$", "Spectrum in dB relative to peak, bins $0$ to $32$")} />
      </div>
      <Plot x={[0, N / 2]} y={[FLOOR, 8]} equal={false} height={narrow ? 220 : 260} grid={false} axes={false} ticks={false} margin={{ left: 36, bottom: 18, right: 8, top: 6 }} ariaLabel={tr("Espectro en decibelios", "Spectrum in decibels")}>
        {[0, -20, -40, -60, -80, -100].map((y) => (
          <g key={y}>
            <Segment from={[0, y]} to={[N / 2, y]} color="var(--viz-grid)" width={1} />
            <AxisText at={[0, y]} offset={[-5, 0]} anchor="end">{`${y}`.replace('-', '−')}</AxisText>
          </g>
        ))}
        {[0, 4, 8, 12, 16, 20, 24, 28, 32].map((k) => (
          <AxisText key={k} at={[k, FLOOR]} offset={[0, 9]}>{String(k)}</AxisText>
        ))}
        <Segment from={[0, a2db]} to={[N / 2, a2db]} color="var(--viz-5)" width={1} dashed />
        <Curve points={spec.db.map((d, k) => [(k * N) / NZ, d] as [number, number])} color="var(--viz-1)" width={1.5} />
        {Array.from({ length: N / 2 + 1 }, (_, k) => (
          <PointMark key={k} at={[k, spec.db[(k * NZ) / N]]} r={3} color="var(--viz-2)" />
        ))}
        <Segment from={[F2, FLOOR]} to={[F2, 4]} color="var(--viz-5)" width={1} opacity={0.5} />
        <Segment from={[f1, FLOOR]} to={[f1, 4]} color="var(--viz-1)" width={1} opacity={0.5} />
      </Plot>
      <div style={{ marginTop: '0.3rem' }}>
        <Legend
          items={[
            { label: tr('DTFT de $x\\,w$ (relleno con ceros hasta 1024)', 'DTFT of $x\\,w$ (zero-padded to 1024)'), color: 'var(--viz-1)', kind: 'line' },
            { label: tr("DFT de 64 puntos", "64-point DFT"), color: 'var(--viz-2)', kind: 'dot' },
            { label: tr("nivel del tono débil", "weak-tone level"), color: 'var(--viz-5)', kind: 'dash' },
            { label: tr("ventana $w[n]$", "window $w[n]$"), color: 'var(--ink-3)', kind: 'dash' },
          ]}
        />
      </div>
    </Widget>
  );
}
