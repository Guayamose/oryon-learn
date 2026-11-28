import type { Locale } from '@/lib/i18n';
import { useMemo, useRef, useState } from 'react';
import { Widget, Plot, FunctionGraph, Curve, Segment, PointMark, Slider, Button, Readout, Callout, RichText, Legend, useAnimationFrame, useNarrow, num, r2 } from '@/widgets/kit';
import { PlotText, AxisText, prefersReducedMotion } from './lib';

/*
  Interactivo 6 de m09-l10: el efecto rueda de carro.
  Pregunta: ¿qué ve quien solo mira una señal en los instantes de muestreo?
  Una rueda gira a f vueltas por segundo y una cámara la fotografía a fₛ fotogramas por segundo; la misma f es la
  frecuencia de la sinusoide sin(2πft). Arriba, la sinusoide continua, las muestras y la sinusoide más lenta que
  pasa por ellas (frecuencia plegada). Abajo a la izquierda, la rueda en los fotogramas (con estela de los tres
  anteriores): su giro aparente es f − fₛ·round(f/fₛ), negativo = hacia atrás. Abajo a la derecha, el espectro
  |X_k| de N = 10·fₛ muestras (10 s, resolución 0.1 Hz exacta: sin fuga) calculado con fft() de lib.ts, con el
  pico en la frecuencia plegada |f_a| ≤ fₛ/2; a la derecha, la curva de plegado f ↦ |f_a| con el punto actual.
*/

const fold = (f: number, fs: number) => f - fs * Math.round(f / fs); // en [−fₛ/2, fₛ/2]

export default function AliasingWheel({ locale = 'es' }: { locale?: Locale }) {
  const tr = (es: string, en: string) => locale === 'en' ? en : es;
  const [f, setF] = useState(9);
  const [fs, setFs] = useState(10);
  const [frame, setFrame] = useState(6);
  const [playing, setPlaying] = useState(false);
  const acc = useRef(0);
  const narrow = useNarrow();

  const fa = fold(f, fs);
  const absA = Math.abs(fa);
  const T = 1; // ventana de la gráfica superior: 1 s

  useAnimationFrame((_t, dt) => {
    acc.current += Math.min(dt, 0.1);
    const per = 1 / fs;
    if (acc.current >= per) {
      const k = Math.floor(acc.current / per);
      acc.current -= k * per;
      setFrame((fr) => fr + k);
    }
  }, playing);

  // espectro: N = 10 fₛ muestras de sin(2π f n / fₛ), bins de 0.1 Hz exactos
  const spec = useMemo(() => {
    const Nn = Math.round(10 * fs);
    // DFT directa de N ≤ 200 puntos (≤ 40 000 operaciones); fft() exige potencias de 2
    const out: [number, number][] = [];
    for (let k = 0; k <= Nn / 2; k++) {
      let re = 0;
      let im = 0;
      for (let n = 0; n < Nn; n++) {
        const v = Math.sin((2 * Math.PI * f * n) / fs);
        const a = (-2 * Math.PI * k * n) / Nn;
        re += v * Math.cos(a);
        im += v * Math.sin(a);
      }
      out.push([(k * fs) / Nn, (2 * Math.hypot(re, im)) / Nn]);
    }
    return out;
  }, [f, fs]);

  const angle = (n: number) => 2 * Math.PI * f * (n / fs); // ángulo de la marca en el fotograma n
  const status = locale === 'en' ? (Math.abs(absA - fs / 2) < 1e-9 ? { tone: 'warn' as const, text: '$f$ is an odd multiple of $f_s/2$: every sample of $\\sin(2\\pi f t)$ is 0 and the signal disappears. A cosine would not: phase matters at Nyquist.' } : absA < 1e-9 ? { tone: 'warn' as const, text: '$f$ is a multiple of $f_s$: every sample lands at the same point and the wheel appears **still**. The sampled signal is constant.' } : f <= fs / 2 ? { tone: 'good' as const, text: '$f \\le f_s/2$: samples determine the sinusoid and the wheel turns forward at its true speed.' } : { tone: 'warn' as const, text: `$f > f_s/2$: aliasing. Samples match a ${num(absA, 1)} Hz sinusoid and the wheel appears to turn ${fa < 0 ? '**backward**' : 'forward'} at ${num(absA, 1)} turns/s.` }) :
    Math.abs(absA - fs / 2) < 1e-9
      ? { tone: 'warn' as const, text: `$f$ cae justo en un múltiplo impar de $f_s/2$: todas las muestras de $\\sin(2\\pi f t)$ valen 0 y la señal desaparece. Un coseno no desaparecería: en el límite de Nyquist la fase importa.` }
      : absA < 1e-9
      ? { tone: 'warn' as const, text: `$f$ es múltiplo de $f_s$: todas las muestras caen en el mismo punto y la rueda parece **quieta**. La señal muestreada es constante.` }
      : f <= fs / 2
        ? { tone: 'good' as const, text: `$f \\le f_s/2$: las muestras determinan la sinusoide y la rueda gira hacia delante a su velocidad real.` }
        : { tone: 'warn' as const, text: `$f > f_s/2$: aliasing. Las muestras son las de una sinusoide de ${num(absA, 1)} Hz y la rueda parece girar ${fa < 0 ? '**hacia atrás**' : 'hacia delante'} a ${num(absA, 1)} vueltas/s.` };

  const R = 1;
  const wheel = (
    <Plot x={[-1.35, 1.35]} y={[-1.35, 1.35]} height={narrow ? 170 : 200} grid={false} axes={false} ticks={false} ariaLabel={tr("Rueda fotografiada en los instantes de muestreo", "Wheel photographed at sample times")}>
      <Curve points={Array.from({ length: 73 }, (_, i) => [r2(R * Math.cos((i * Math.PI) / 36)), r2(R * Math.sin((i * Math.PI) / 36))] as [number, number])} color="var(--ink-2)" width={2.5} />
      <Segment from={[0, 0]} to={[r2(0.86 * Math.cos(angle(frame))), r2(0.86 * Math.sin(angle(frame)))]} color="var(--ink-2)" width={2} />
      <PointMark at={[0, 0]} r={3} color="var(--ink-2)" />
      {[3, 2, 1].map((back) => {
        const a = angle(frame - back);
        return <PointMark key={back} at={[r2(0.86 * Math.cos(a)), r2(0.86 * Math.sin(a))]} r={6} color="var(--viz-2)" hollow />;
      })}
      <PointMark at={[r2(0.86 * Math.cos(angle(frame))), r2(0.86 * Math.sin(angle(frame)))]} r={8} color="var(--viz-2)" />
      <PlotText at={[0, -1.25]}>{`${tr('fotograma', 'frame')} ${frame}`}</PlotText>
    </Plot>
  );

  return (
    <Widget locale={locale}
      onReset={() => {
        setF(9);
        setFs(10);
        setFrame(6);
        setPlaying(false);
      }}
      hint={tr("Sube $f$ por encima de $f_s/2$ y mira la rueda, las muestras y el pico del espectro.", "Raise $f$ above $f_s/2$ and watch the wheel, samples and spectral peak.")}
      controls={
        <>
          <Slider label={tr("Frecuencia de la señal $f$ (Hz)", "Signal frequency $f$ (Hz)")} value={f} min={0} max={30} step={0.1} onChange={setF} color="var(--viz-1)" format={(v) => num(v, 1)} />
          <Slider label={tr("Frecuencia de muestreo $f_s$ (Hz)", "Sampling frequency $f_s$ (Hz)")} value={fs} min={4} max={20} step={1} onChange={setFs} color="var(--viz-2)" format={(v) => String(v)} />
          <div style={{ display: 'flex', gap: '0.4rem', flexWrap: 'wrap' }}>
            <Button variant="primary" onClick={() => setPlaying((p) => !p)} disabled={prefersReducedMotion() && !playing}>
              {playing ? tr("Pausa", "Pause") : tr("Reproducir", "Play")}
            </Button>
            <Button onClick={() => setFrame((k) => k + 1)}>{tr("Fotograma +1", "Frame +1")}</Button>
          </div>
        </>
      }
      readouts={
        <>
          <Readout label={tr("Límite de Nyquist $f_s/2$", "Nyquist limit $f_s/2$")} value={`${num(fs / 2, 1)} Hz`} />
          <Readout label={tr("Frecuencia aparente $f - f_s\\,\\mathrm{round}(f/f_s)$", "Apparent frequency $f - f_s\\,\\mathrm{round}(f/f_s)$")} value={`${fa < 0 ? '−' : ''}${num(absA, 1)} Hz`} emphasis />
          <Readout label={tr("Giro por fotograma (real / aparente)", "Rotation per frame (actual / apparent)")} value={`${num((360 * f) / fs, 0)}° / ${num((360 * fa) / fs, 0)}°`} />
          <Callout tone={status.tone}>
            <RichText text={status.text} />
          </Callout>
        </>
      }
    >
      <div style={{ font: '600 0.78rem var(--font-sans)', color: 'var(--ink-2)', margin: '0 0 0.1rem 0.25rem' }}>
        <RichText text={tr("$\\sin(2\\pi f t)$ en un segundo, sus muestras y la sinusoide que dibujan", "$\\sin(2\\pi f t)$ over one second, its samples and the sinusoid they trace")} />
      </div>
      <Plot x={[0, T]} y={[-1.3, 1.3]} equal={false} height={narrow ? 150 : 170} grid={false} axes={false} ticks={false} margin={{ left: 8, bottom: 18 }} ariaLabel={tr("Señal continua y muestras", "Continuous signal and samples")}>
        <Segment from={[0, 0]} to={[T, 0]} color="var(--viz-axis)" width={1} />
        <FunctionGraph f={(t) => Math.sin(2 * Math.PI * f * t)} color="var(--viz-1)" width={1.25} opacity={0.45} samples={900} />
        <FunctionGraph f={(t) => Math.sin(2 * Math.PI * fa * t)} color="var(--viz-5)" width={2} dashed samples={300} />
        {Array.from({ length: Math.floor(T * fs) + 1 }, (_, n) => (
          <PointMark key={n} at={[n / fs, Math.sin((2 * Math.PI * f * n) / fs)]} r={4.5} color="var(--viz-2)" />
        ))}
        {[0, 0.25, 0.5, 0.75, 1].map((t) => (
          <AxisText key={t} at={[t, -1.3]} offset={[t === 0 ? 4 : t === 1 ? -4 : 0, 10]} anchor={t === 0 ? 'start' : t === 1 ? 'end' : 'middle'}>{`${t} s`}</AxisText>
        ))}
      </Plot>
      <div style={{ display: 'grid', gridTemplateColumns: narrow ? 'minmax(0, 1fr)' : 'minmax(0, 0.8fr) minmax(0, 1fr) minmax(0, 1fr)', gap: '0.6rem', marginTop: '0.4rem' }}>
        <div style={{ minWidth: 0 }}>
          <div style={{ font: '600 0.78rem var(--font-sans)', color: 'var(--ink-2)', margin: '0 0 0.1rem 0.25rem' }}>{tr("La rueda en los fotogramas", "The wheel in the frames")}</div>
          {wheel}
        </div>
        <div style={{ minWidth: 0 }}>
          <div style={{ font: '600 0.78rem var(--font-sans)', color: 'var(--ink-2)', margin: '0 0 0.1rem 0.25rem' }}>
            <RichText text={tr("Espectro $\\abs{X}$ de las muestras (Hz)", "Spectrum $\\abs{X}$ of the samples (Hz)")} />
          </div>
          <Plot x={[0, fs / 2]} y={[0, 1.15]} equal={false} height={narrow ? 150 : 180} grid={false} axes={false} ticks={false} margin={{ left: 10, bottom: 20, right: 10, top: 6 }} ariaLabel={tr("Espectro de las muestras", "Sample spectrum")}>
            <Segment from={[0, 0]} to={[fs / 2, 0]} color="var(--viz-axis)" width={1} />
            {spec.map(([fr, a], i) => (
              <Segment key={i} from={[fr, 0]} to={[fr, Math.min(a, 1.1)]} color="var(--viz-5)" width={a > 0.05 ? 3 : 1} />
            ))}
            {[0, fs / 4, fs / 2].map((t) => (
              <AxisText key={t} at={[t, 0]} offset={[t === 0 ? 4 : t === fs / 2 ? -4 : 0, 12]} anchor={t === 0 ? 'start' : t === fs / 2 ? 'end' : 'middle'}>{num(t, 1)}</AxisText>
            ))}
            {absA > 0.05 && <PlotText at={[absA, 1.08]} anchor={absA > fs / 4 ? 'end' : 'start'} offset={[absA > fs / 4 ? -6 : 6, 0]}>{`${tr('pico en', 'peak at')} ${num(absA, 1)} Hz`}</PlotText>}
          </Plot>
        </div>
        <div style={{ minWidth: 0 }}>
          <div style={{ font: '600 0.78rem var(--font-sans)', color: 'var(--ink-2)', margin: '0 0 0.1rem 0.25rem' }}>
            <RichText text={tr("Frecuencia aparente frente a $f$", "Apparent frequency versus $f$")} />
          </div>
          <Plot x={[0, 30]} y={[0, fs / 2 + 1]} equal={false} height={narrow ? 150 : 180} grid={false} axes={false} ticks={false} margin={{ left: 10, bottom: 20, right: 10, top: 6 }} ariaLabel={tr("Plegado de frecuencias", "Frequency folding")}>
            <Segment from={[0, 0]} to={[30, 0]} color="var(--viz-axis)" width={1} />
            <Segment from={[0, fs / 2]} to={[30, fs / 2]} color="var(--viz-2)" width={1} dashed />
            <Curve points={Array.from({ length: 301 }, (_, i) => [i / 10, Math.abs(fold(i / 10, fs))] as [number, number])} color="var(--ink-3)" width={1.5} />
            <Segment from={[f, 0]} to={[f, absA]} color="var(--viz-1)" width={1} dashed />
            <PointMark at={[f, absA]} r={5} color="var(--viz-1)" />
            <PlotText at={[30, fs / 2]} anchor="end" offset={[-2, -8]}>{'fₛ/2'}</PlotText>
            {[0, 10, 20, 30].map((t) => (
              <AxisText key={t} at={[t, 0]} offset={[t === 0 ? 4 : t === 30 ? -4 : 0, 12]} anchor={t === 0 ? 'start' : t === 30 ? 'end' : 'middle'}>{`${t}`}</AxisText>
            ))}
          </Plot>
        </div>
      </div>
      <div style={{ marginTop: '0.35rem' }}>
        <Legend
          items={[
            { label: tr("señal real", "actual signal"), color: 'var(--viz-1)', kind: 'line' },
            { label: tr("muestras / marca de la rueda", "samples / wheel marker"), color: 'var(--viz-2)', kind: 'dot' },
            { label: tr("alias que dibujan las muestras y su pico en el espectro", "alias traced by samples and its spectral peak"), color: 'var(--viz-5)', kind: 'line' },
            { label: tr('plegado: $\\abs{f - f_s\\,\\mathrm{round}(f/f_s)}$', 'folding: $\\abs{f - f_s\\,\\mathrm{round}(f/f_s)}$'), color: 'var(--ink-3)', kind: 'line' },
          ]}
        />
      </div>
    </Widget>
  );
}
