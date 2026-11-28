import { useMemo, useState } from 'react';
import {
  Widget,
  Plot,
  Curve,
  LineChart,
  Slider,
  Select,
  Button,
  Readout,
  Legend,
  Callout,
  RichText,
  num,
  rng,
  ROLE,
  type Vec2,
} from '@/widgets/kit';
import { HGRID, HN, HEAT_PRESETS, heatPreset, dft, kOf, synth, PlotText, sci, clamp, type HeatPresetKey, type Spec } from './lib';

/*
  Interactivo 5 de m03-l19: desenfocar es fácil, enfocar es difícil.
  Pregunta: ¿se puede deshacer la difusión? Cada modo k se multiplica por e^{-k²T} al avanzar y habría que multiplicarlo por
  e^{+k²T} al retroceder. El ruido de medida (o el redondeo del ordenador) entra en todos los modos con el mismo tamaño,
  y la amplificación lo dispara en las frecuencias altas. Un corte espectral (regularización) es el remedio.
*/

const KNY = kOf(HN / 2);
const MSHOW = 128;
const CAP = 1e150;

/** e^{k²T} como texto; por encima de 1e300 se da solo el orden de magnitud (Math.exp desborda en 1e308). */
const ampText = (k: number, T: number) => {
  const e10 = (k * k * T) / Math.LN10;
  return e10 > 300 ? `≈ 1e${Math.round(e10)}` : sci(Math.exp(k * k * T), 1);
};

const PRESETS = HEAT_PRESETS.filter((p) => p.value === 'spikes' || p.value === 'steps' || p.value === 'noise');

export default function BackwardHeat({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const [preset, setPreset] = useState<HeatPresetKey>('spikes');
  const [T, setT] = useState(0.08);
  const [lg, setLg] = useState(-9);
  const [kc, setKc] = useState(KNY);

  const u0 = useMemo(() => heatPreset(preset), [preset]);
  const spec0 = useMemo(() => dft(u0), [u0]);
  const noise = useMemo(() => {
    const r = rng(21);
    return dft(HGRID.map(() => r.normal()));
  }, []);
  const eps = 10 ** lg;

  const obs: Spec = useMemo(() => {
    const a: number[] = [];
    const b: number[] = [];
    for (let m = 0; m <= HN / 2; m++) {
      const d = Math.exp(-(kOf(m) ** 2) * T);
      a.push(spec0.a[m] * d + eps * noise.a[m]);
      b.push(spec0.b[m] * d + eps * noise.b[m]);
    }
    return { a, b };
  }, [spec0, noise, T, eps]);

  const uObs = useMemo(() => synth(obs, () => 1), [obs]);
  const noCut = kc >= KNY - 0.5;
  const rec = useMemo(() => synth(obs, (k) => (noCut || k <= kc ? Math.min(Math.exp(k * k * T), CAP) : 0)), [obs, T, kc, noCut]);

  const l2 = (v: number[]) => Math.sqrt(v.reduce((s, q) => s + q * q, 0));
  const err = l2(rec.map((v, i) => v - u0[i])) / l2(u0);
  const recMax = Math.max(...rec.map((v) => Math.abs(v)));

  // frecuencia de corte óptima: la primera en que la señal verdadera cae por debajo del ruido
  const noiseRms = useMemo(() => {
    let s = 0;
    for (let m = 1; m <= MSHOW; m++) s += noise.a[m] ** 2 + noise.b[m] ** 2;
    return eps * Math.sqrt(s / MSHOW);
  }, [noise, eps]);
  const kStar = useMemo(() => {
    for (let m = 1; m <= HN / 2; m++) {
      const amp = Math.sqrt(spec0.a[m] ** 2 + spec0.b[m] ** 2) * Math.exp(-(kOf(m) ** 2) * T);
      if (amp < noiseRms) return kOf(m);
    }
    return KNY;
  }, [spec0, T, noiseRms]);

  const series = useMemo(() => {
    const ptsOf = (f: (m: number) => number) => {
      const out: [number, number][] = [];
      for (let m = 1; m <= MSHOW; m++) {
        const v = f(m);
        out.push([kOf(m), clamp(v, 1e-17, 1e11)]);
      }
      return out;
    };
    const amp = (s: Spec, m: number) => Math.sqrt(s.a[m] ** 2 + s.b[m] ** 2);
    return [
      { name: en ? 'measured signal $|\\hat u(k, T)|$ (with noise)' : 'señal medida $|\\hat u(k, T)|$ (con ruido)', points: ptsOf((m) => amp(obs, m)), color: ROLE.u },
      { name: en ? 'noiseless signal' : 'señal sin ruido', points: ptsOf((m) => amp(spec0, m) * Math.exp(-(kOf(m) ** 2) * T)), color: ROLE.truth, dashed: true },
      { name: en ? 'reconstruction $|\\hat u(k, T)|\\,e^{k^2 T}$' : 'reconstrucción $|\\hat u(k, T)|\\,e^{k^2 T}$', points: ptsOf((m) => (noCut || kOf(m) <= kc ? amp(obs, m) * Math.min(Math.exp(kOf(m) ** 2 * T), CAP) : 1e-17)), color: ROLE.v },
    ];
  }, [obs, spec0, T, kc, noCut]);

  const pts = (u: number[]): Vec2[] => HGRID.map((x, i) => [x, clamp(u[i], -4, 4)]);
  const yTop = 1.6;

  const reset = () => {
    setPreset('spikes');
    setT(0.08);
    setLg(-9);
    setKc(KNY);
  };

  const note = noCut
    ? err > 0.5
      ? en ? `Without cutoff the reconstruction is garbage: mode $k = ${num(KNY, 1)}$ is multiplied by $e^{k^2T} \\approx 10^{${num((KNY * KNY * T) / Math.LN10, 0)}}$, amplifying the noise. Try lowering $\\varepsilon$ to $10^{-15}$: machine rounding alone is enough to spoil it.` : `Sin corte, la reconstrucción es basura: el modo de $k = ${num(KNY, 1)}$ se multiplica por $e^{k^2T} \\approx 10^{${num((KNY * KNY * T) / Math.LN10, 0)}}$ y arrastra el ruido. Prueba a bajar $\\varepsilon$ hasta $10^{-15}$: el redondeo de la máquina ya basta para estropearlo.`
      : (en ? 'With such low noise and a short time, reconstruction is still reasonable. Increase $T$ or the noise.' : 'Con este ruido tan pequeño y un tiempo tan corto, la reconstrucción aún sale razonable. Sube $T$ o el ruido.')
    : en ? `Cutting off at $k \\le ${num(kc, 1)}$ discards modes already erased by diffusion. Error is ${num(100 * err, 2)}%: high-frequency information is lost and cannot be recovered.` : `Cortando en $k \\le ${num(kc, 1)}$ se descartan los modos que la difusión ya había borrado. El error es ${num(100 * err, 2)} %: lo que se pierde es la información de las frecuencias altas, que no se puede recuperar.`;

  return (
    <Widget
      locale={locale}
      onReset={reset}
      hint={en ? "Increase noise or diffusion time and observe the reconstruction. Then lower the cutoff frequency, or press “Optimal cutoff”." : "Sube el ruido o el tiempo de difusión y observa la reconstrucción. Después baja la frecuencia de corte, o pulsa «Corte óptimo»."}
      controls={
        <>
          <Select label={en ? "Original profile" : "Perfil original"} value={preset} options={en ? PRESETS.map((v) => ({ ...v, label: ({ steps: 'Two steps', spikes: 'Narrow and wide peaks', comb: 'Comb (high frequency)', noise: 'Smooth noise', delta: 'Almost a delta' } as const)[v.value] })) : PRESETS} onChange={setPreset} />
          <Slider label={en ? "Diffusion time $T$" : "Tiempo de difusión $T$"} value={T} min={0.01} max={0.3} step={0.005} onChange={setT} format={(v) => num(v, 3)} color={ROLE.u} />
          <Slider label={en ? "Measurement noise $\\varepsilon = 10^x$" : "Ruido de medida $\\varepsilon = 10^x$"} value={lg} min={-15} max={-2} step={0.1} onChange={setLg} format={(v) => sci(10 ** v, 0)} color={ROLE.v} />
          <Slider label={en ? "Cutoff frequency $K$" : "Frecuencia de corte $K$"} value={kc} min={2} max={KNY} step={0.1} onChange={setKc} format={(v) => (v >= KNY - 0.5 ? (en ? 'no cutoff' : 'sin corte') : num(v, 1))} color={ROLE.e2} />
          <Button onClick={() => setKc(Math.max(2, Math.min(KNY, kStar)))}>{en ? 'Optimal cutoff' : 'Corte óptimo'}</Button>
        </>
      }
      readouts={
        <>
          <Readout label={(en ? 'Maximum amplification $e^{K^2 T}$' : 'Amplificación máxima $e^{K^2 T}$')} value={ampText(noCut ? KNY : kc, T)} />
          <Readout label={(en ? 'Noise level per mode' : 'Nivel de ruido por modo')} value={sci(noiseRms, 1)} />
          <Readout label={(en ? 'Optimal cutoff $k_*$ (signal = noise)' : 'Corte óptimo $k_*$ (señal = ruido)')} value={num(kStar, 1)} color={ROLE.e2} />
          <Readout label={(en ? 'Relative error $\\lVert u_{\\text{rec}} - u_0\\rVert / \\lVert u_0\\rVert$' : 'Error relativo $\\lVert u_{\\text{rec}} - u_0\\rVert / \\lVert u_0\\rVert$')} value={err > 1e4 ? sci(err, 0) : num(err, 4)} emphasis />
          <Callout tone={err > 0.5 ? 'warn' : 'good'}>
            <RichText text={note} />
          </Callout>
        </>
      }
    >
      <Plot x={[-8, 8]} y={[-0.3, yTop]} equal={false} height={220} xStep={2} yStep={0.5} xLabel="x" yLabel="u" margin={{ left: 44, bottom: 34, right: 12, top: 8 }} ariaLabel={en ? "Original, diffused and reconstructed profile" : "Perfil original, difundido y reconstruido"}>
        <Curve points={pts(u0)} color="var(--ink-3)" width={1.6} dashed />
        <Curve points={pts(uObs)} color={ROLE.u} width={2.4} />
        <Curve points={pts(rec)} color={ROLE.v} width={err > 0.5 ? 0.8 : 2.2} opacity={err > 0.5 ? 0.4 : 1} />
        {recMax > yTop * 1.6 && <PlotText at={[0, yTop - 0.12]} style={{ fill: 'var(--viz-8)' }}>{`${en ? 'reconstruction off scale (max.' : 'reconstrucción fuera de escala (máx.'} ${sci(recMax, 0)})`}</PlotText>}
      </Plot>
      <div style={{ marginTop: '0.3rem' }}>
        <Legend
          items={[
            { label: '$u_0$ original', color: 'var(--ink-3)', kind: 'dash' },
            { label: en ? 'measured: $u(\\cdot, T)$ with noise' : 'medido: $u(\\cdot, T)$ con ruido', color: ROLE.u, kind: 'line' },
            { label: en ? 'backward reconstruction' : 'reconstrucción hacia atrás', color: ROLE.v, kind: 'line' },
          ]}
        />
      </div>
      <div style={{ marginTop: '0.4rem' }}>
        <LineChart
          series={series}
          x={{ label: en ? 'wavenumber k' : 'número de onda k', domain: [0, KNY] }}
          y={{ label: en ? 'amplitude' : 'amplitud', log: true, domain: [1e-16, 1e10] }}
          height={220}
          marker={noCut ? undefined : kc}
          endDots={false}
        />
      </div>
    </Widget>
  );
}
